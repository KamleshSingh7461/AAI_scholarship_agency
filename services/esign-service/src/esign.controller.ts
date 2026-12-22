import { Body, Controller, ForbiddenException, Get, HttpCode, Injectable, NotFoundException, Param, ParseUUIDPipe, Post, Query, Req, type RawBodyRequest } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { Cron } from '@nestjs/schedule';
import type { Request } from 'express';
import { IsBoolean, IsIn, IsOptional, IsString, IsUUID, Length, Matches, MaxLength } from 'class-validator';
import { AgreementType, EnvelopeStatus, Role } from '@aci/contracts';
import { API, AuditService, Can, ClientIp, CurrentUser, fetchUniversityLinks, fetchUniversityScope, Internal, InternalHttpClient, isUniversityRep, PageQuery, Public, RedisService, Roles, toPage, type AuthUser } from '@aci/nest-common';
import { EsignService, type CreateEnvelopeInput } from './esign.service';
import { PrismaService } from './prisma.service';
import type { Prisma } from './generated/prisma';

class SessionDto {
  @IsOptional() @IsIn(['signer', 'guardian']) as?: 'signer' | 'guardian';
}

class InAppSignDto {
  @IsString() @Length(2, 120) typedName: string;
  @IsOptional() @IsString() @MaxLength(120) guardianTypedName?: string;
  @IsBoolean() agree: boolean;
  /** One-time code sent to the signer's phone (required when ESIGN_PROVIDER=inapp). */
  @IsOptional() @Matches(/^\d{6}$/, { message: 'Code must be 6 digits' }) otp?: string;
}

class DeclineDto {
  @IsString() @Length(3, 500) reason: string;
}

class EnvelopeQuery extends PageQuery {
  @IsOptional() @IsIn(Object.values(EnvelopeStatus)) status?: string;
  @IsOptional() @IsIn(Object.values(AgreementType)) agreementType?: string;
  @IsOptional() @IsUUID() signerUserId?: string;
  @IsOptional() @IsUUID() referenceId?: string;
  /** Our staff only: a university always sees its own */
  @IsOptional() @IsUUID() universityId?: string;
}

class TemplateDto {
  @IsIn(Object.values(AgreementType)) type: string;
  @IsString() @Length(3, 200) title: string;
  @IsString() @Length(50, 60000) body: string;
  @IsOptional() @IsUUID() universityId?: string;
  @IsOptional() @IsBoolean() activate?: boolean;
}

/** Agreements a university may read. The others are between the athlete and us, and hold the athlete's admin fee: it sees whether they are signed. */
const UNIVERSITY_AGREEMENTS = Object.values(AgreementType).filter((t) => !t.startsWith('AGENCY')) as string[];
const statusOnly = (e: any) => ({
  id: e.id, agreementType: e.agreementType, referenceType: e.referenceType, referenceId: e.referenceId, title: e.title, status: e.status, signerUserId: e.signerUserId,
  signerName: e.signerName, sentAt: e.sentAt, viewedAt: e.viewedAt, signedAt: e.signedAt, expiresAt: e.expiresAt, createdAt: e.createdAt, updatedAt: e.updatedAt,
});
/** A university never gets the signer's email, phone or guardian contact from here: it reaches the athlete through us. */
const noContacts = (e: any) => {
  const { signerEmail, signerPhone, guardian, ...rest } = view(e);
  return { ...rest, guardian: guardian && typeof guardian === 'object' ? { name: (guardian as any).name ?? null } : null };
};
const viewFor = (u: AuthUser, e: any) => (!isUniversityRep(u) ? view(e) : UNIVERSITY_AGREEMENTS.includes(e.agreementType) ? noContacts(e) : statusOnly(e));

function view(e: any) {
  const { mergeFields, signatureAnchors, signOtpHash, signOtpExpiresAt, signOtpAttempts, ...rest } = e;
  return rest;
}

@ApiTags('esign (athlete)')
@Controller(`${API}/esign/envelopes`)
export class AthleteEnvelopeController {
  constructor(
    private readonly svc: EsignService,
    private readonly prisma: PrismaService,
  ) {}

  @Roles(Role.ATHLETE)
  @Get('mine')
  async mine(@CurrentUser() u: AuthUser) {
    const rows = await this.prisma.envelope.findMany({ where: { signerUserId: u.id }, orderBy: { createdAt: 'desc' } });
    return rows.map(view);
  }

  @Roles(Role.ATHLETE)
  @Get('mine/:id')
  async one(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() u: AuthUser) {
    const e = await this.svc.getOwned(id, u);
    return { ...view(e), content: await this.svc.content(e), provider: this.svc.provider.name };
  }

  @Roles(Role.ATHLETE)
  @Post('mine/:id/session')
  @HttpCode(200)
  async session(@Param('id', ParseUUIDPipe) id: string, @Body() dto: SessionDto, @CurrentUser() u: AuthUser, @ClientIp() ip: string, @Req() req: Request) {
    const e = await this.svc.getOwned(id, u);
    return this.svc.signingSession(e, dto.as ?? 'signer', { ip, ua: req.headers['user-agent'] });
  }

  /** In-app signing, step 1: send a one-time code to the signer's phone. */
  @Roles(Role.ATHLETE)
  @Post('mine/:id/otp')
  @HttpCode(200)
  async otp(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() u: AuthUser, @ClientIp() ip: string, @Req() req: Request) {
    const e = await this.svc.getOwned(id, u);
    return this.svc.requestSignOtp(e, { ip, ua: req.headers['user-agent'] });
  }

  /** In-app signing, step 2 (INAPP / local MOCK). With DocuSign the athlete signs inside DocuSign's embedded view. */
  @Roles(Role.ATHLETE)
  @Post('mine/:id/sign')
  @HttpCode(200)
  async sign(@Param('id', ParseUUIDPipe) id: string, @Body() dto: InAppSignDto, @CurrentUser() u: AuthUser, @ClientIp() ip: string, @Req() req: Request) {
    const e = await this.svc.getOwned(id, u);
    return view(await this.svc.inAppSign(e, dto, { ip, ua: req.headers['user-agent'] }));
  }

  /** Called when DocuSign redirects back to the portal: re-checks status with DocuSign. */
  @Roles(Role.ATHLETE)
  @Post('mine/:id/sync')
  @HttpCode(200)
  async sync(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() u: AuthUser) {
    return view(await this.svc.sync(await this.svc.getOwned(id, u)));
  }

  @Roles(Role.ATHLETE)
  @Post('mine/:id/decline')
  @HttpCode(200)
  async decline(@Param('id', ParseUUIDPipe) id: string, @Body() dto: DeclineDto, @CurrentUser() u: AuthUser, @ClientIp() ip: string, @Req() req: Request) {
    return view(await this.svc.decline(await this.svc.getOwned(id, u), dto.reason, { ip, ua: req.headers['user-agent'] }));
  }
}

/** "Signed Paperwork" admin page. */
@ApiTags('esign (staff)')
@Controller(`${API}/esign`)
@Can('agreements.read')
export class StaffEnvelopeController {
  constructor(
    private readonly svc: EsignService,
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly http: InternalHttpClient,
  ) {}

  /** University reps only see envelopes for their university's awards and award years; staff see everything. */
  private async scope(u: AuthUser, universityId?: string): Promise<Prisma.EnvelopeWhereInput> {
    if (!isUniversityRep(u) && !universityId) return {};
    const s = isUniversityRep(u) ? await fetchUniversityScope(this.http, u) : await fetchUniversityLinks(this.http, universityId!);
    return {
      OR: [
        { referenceType: 'AWARD', referenceId: { in: s.awardIds } },
        { referenceType: 'AWARD_YEAR', referenceId: { in: s.awardYearIds } },
      ],
    };
  }

  @Get('envelopes')
  async list(@Query() q: EnvelopeQuery, @CurrentUser() u: AuthUser) {
    const scope = await this.scope(u, q.universityId);
    const where: Prisma.EnvelopeWhereInput = {
      AND: [scope],
      ...(q.status ? { status: q.status } : {}),
      ...(q.agreementType ? { agreementType: q.agreementType } : {}),
      ...(q.signerUserId ? { signerUserId: q.signerUserId } : {}),
      ...(q.referenceId ? { referenceId: q.referenceId } : {}),
      ...(q.q ? { OR: [{ signerName: { contains: q.q, mode: 'insensitive' } }, { signerEmail: { contains: q.q, mode: 'insensitive' } }, { title: { contains: q.q, mode: 'insensitive' } }] } : {}),
    };
    const [items, total, counts] = await Promise.all([
      this.prisma.envelope.findMany({ where, orderBy: { createdAt: 'desc' }, skip: q.skip, take: q.pageSize }),
      this.prisma.envelope.count({ where }),
      this.prisma.envelope.groupBy({ by: ['status'], where: scope, _count: { _all: true } }),
    ]);
    return { ...toPage(items.map((e) => viewFor(u, e)), total, q), statusCounts: Object.fromEntries(counts.map((c) => [c.status, c._count._all])) };
  }

  @Get('envelopes/:id')
  async get(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() u: AuthUser) {
    const e = await this.prisma.envelope.findFirst({ where: { id, AND: [await this.scope(u)] }, include: { events: { orderBy: { createdAt: 'asc' } } } });
    if (!e) throw new NotFoundException({ message: 'Envelope not found', code: 'NOT_FOUND' });
    if (isUniversityRep(u) && !UNIVERSITY_AGREEMENTS.includes(e.agreementType)) {
      throw new ForbiddenException({ message: 'This agreement is between the athlete and Alumni Connect India', code: 'FORBIDDEN' });
    }
    if (isUniversityRep(u)) {
      // The text names the athlete's address, phone and email: only once the scholarship is awarded.
      const s = await fetchUniversityScope(this.http, u);
      const open = !!e.signerUserId && (s.contactUserIds ?? []).includes(e.signerUserId);
      const { events, ...rest } = e;
      return { ...noContacts(rest), events: events.map((x: any) => ({ id: x.id, event: x.event, createdAt: x.createdAt })), content: open ? await this.svc.content(e) : null, contactsShared: open };
    }
    return { ...view(e), content: await this.svc.content(e) };
  }

  @Can('agreements.remind')
  @Post('envelopes/:id/remind')
  @HttpCode(200)
  remind(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() u: AuthUser) {
    return this.svc.remind(id, u);
  }

  @Can('agreements.manage')
  @Post('envelopes/:id/sync')
  @HttpCode(200)
  async sync(@Param('id', ParseUUIDPipe) id: string) {
    return view(await this.svc.sync(await this.prisma.envelope.findUniqueOrThrow({ where: { id } })));
  }

  // ---------------- Templates (versioned legal text) ----------------

  @Can('agreements.manage')
  @Get('templates')
  templates() {
    return this.prisma.agreementTemplate.findMany({ orderBy: [{ type: 'asc' }, { version: 'desc' }], include: { _count: { select: { envelopes: true } } } });
  }

  /** Templates are immutable once used: editing always creates a new version. */
  @Can('agreements.manage')
  @Post('templates')
  async createTemplate(@Body() dto: TemplateDto, @CurrentUser() u: AuthUser) {
    const latest = await this.prisma.agreementTemplate.findFirst({ where: { type: dto.type, universityId: dto.universityId ?? null }, orderBy: { version: 'desc' } });
    const t = await this.prisma.$transaction(async (tx) => {
      if (dto.activate) await tx.agreementTemplate.updateMany({ where: { type: dto.type, universityId: dto.universityId ?? null }, data: { active: false } });
      return tx.agreementTemplate.create({
        data: { type: dto.type, title: dto.title, body: dto.body, universityId: dto.universityId, version: (latest?.version ?? 0) + 1, active: !!dto.activate, createdById: u.id },
      });
    });
    await this.audit.log(u, { action: 'template.create', entityType: 'AgreementTemplate', entityId: t.id, after: { type: t.type, version: t.version, active: t.active } });
    return t;
  }

  @Can('agreements.manage')
  @Post('templates/:id/activate')
  @HttpCode(200)
  async activate(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() u: AuthUser) {
    const t = await this.prisma.agreementTemplate.findUniqueOrThrow({ where: { id } });
    await this.prisma.$transaction([
      this.prisma.agreementTemplate.updateMany({ where: { type: t.type, universityId: t.universityId }, data: { active: false } }),
      this.prisma.agreementTemplate.update({ where: { id }, data: { active: true } }),
    ]);
    await this.audit.log(u, { action: 'template.activate', entityType: 'AgreementTemplate', entityId: id, after: { type: t.type, version: t.version } });
    return { activated: true };
  }
}

@ApiTags('esign (webhooks)')
@Controller(`${API}/esign/webhooks`)
@Public()
export class EsignWebhookController {
  constructor(private readonly svc: EsignService) {}

  @Post('docusign')
  @HttpCode(200)
  docusign(@Req() req: RawBodyRequest<Request>) {
    return this.svc.handleWebhook(req.headers, req.rawBody ?? Buffer.from(''));
  }
}

@Controller('internal/envelopes')
@Internal()
export class InternalEnvelopeController {
  constructor(
    private readonly svc: EsignService,
    private readonly prisma: PrismaService,
  ) {}

  /** The signed scholarship agreements of these awards and award years (document-service: what a university may open) */
  @Post('signed-documents')
  @HttpCode(200)
  async signedDocuments(@Body() body: { awardIds?: string[]; awardYearIds?: string[] }): Promise<string[]> {
    const ids = (x?: string[]) => ({ in: (x ?? []).filter((id) => typeof id === 'string') });
    const rows = await this.prisma.envelope.findMany({
      where: { OR: [{ referenceType: 'AWARD', referenceId: ids(body?.awardIds) }, { referenceType: 'AWARD_YEAR', referenceId: ids(body?.awardYearIds) }], agreementType: { in: UNIVERSITY_AGREEMENTS }, signedDocumentId: { not: null } },
      select: { signedDocumentId: true },
    });
    return rows.map((r) => r.signedDocumentId!);
  }

  @Post()
  @HttpCode(200)
  async create(@Body() body: CreateEnvelopeInput) {
    return view(await this.svc.create(body));
  }

  @Post(':id/void')
  @HttpCode(200)
  async void(@Param('id', ParseUUIDPipe) id: string, @Body() body: { reason?: string }) {
    return view(await this.svc.void(id, body?.reason ?? 'Voided'));
  }
}

@Injectable()
export class EnvelopeExpiryJob {
  constructor(
    private readonly svc: EsignService,
    private readonly redis: RedisService,
  ) {}

  @Cron('0 15 * * * *')
  async run() {
    await this.redis.withLock('envelope-expiry', 10 * 60_000, () => this.svc.expireOverdue());
  }
}
