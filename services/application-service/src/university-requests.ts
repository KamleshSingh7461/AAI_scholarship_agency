import { BadRequestException, Body, ConflictException, Controller, Get, HttpCode, Injectable, NotFoundException, Param, ParseUUIDPipe, Patch, Post, Query, ServiceUnavailableException } from '@nestjs/common';
import { ApiProperty, ApiPropertyOptional, ApiTags } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { Equals, IsDefined, IsIn, IsOptional, IsString, IsUUID, MaxLength, ValidateNested } from 'class-validator';
import { Events, Role, SHARE_CONSENT_VERSION, UNIVERSITY_REQUEST_STATUSES, type UniversityRequestChangedEvent } from '@aci/contracts';
import { API, AuditService, CurrentUser, OutboxService, PageQuery, RedisService, Roles, toPage, type AuthUser } from '@aci/nest-common';
import { ApplicationService } from './application.service';
import { Clients } from './clients';
import { DEAD, REQUEST_ACTIVE, freeLimitReached, limitMessage } from './free-limits';
import { PrismaService } from './prisma.service';
import type { Prisma, UniversityRequest } from './generated/prisma';

const STATUSES: string[] = [...UNIVERSITY_REQUEST_STATUSES];
/** The outcomes staff can record from each status. CONVERTED has its own action; WITHDRAWN is the athlete's. */
const NEXT: Record<string, string[]> = {
  NEW: ['IN_REVIEW', 'INTERESTED', 'NOT_SELECTED'],
  IN_REVIEW: ['INTERESTED', 'NOT_SELECTED'],
  INTERESTED: ['NOT_SELECTED'],
  NOT_SELECTED: ['IN_REVIEW'],
};
const STAFF_STATUSES = ['IN_REVIEW', 'INTERESTED', 'NOT_SELECTED'];

class ShareConsentDto {
  @ApiProperty() @Equals(true, { message: 'Please agree to share your details with the university' }) accepted: boolean;
  @ApiProperty() @IsString() @MaxLength(40) version: string;
  /** The parent or guardian who agreed, when the athlete is under 18 */
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(120) guardianName?: string;
}

class RequestUniversityDto {
  @ApiProperty() @IsUUID() universityId: string;
  @ApiProperty({ type: ShareConsentDto }) @IsDefined({ message: 'Please agree to share your details with the university' }) @ValidateNested() @Type(() => ShareConsentDto) consent: ShareConsentDto;
}

class RequestQuery extends PageQuery {
  @ApiPropertyOptional({ enum: STATUSES }) @IsOptional() @IsIn(STATUSES) status?: string;
  @ApiPropertyOptional() @IsOptional() @IsUUID() athleteUserId?: string;
}

class UpdateRequestDto {
  @ApiPropertyOptional({ enum: STAFF_STATUSES }) @IsOptional() @IsIn(STAFF_STATUSES) status?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(2000) staffNote?: string;
}

class ConvertRequestDto {
  @ApiProperty() @IsUUID() programId: string;
}

/** What the athlete may see: no staff notes or staff ids. */
const athleteView = (r: UniversityRequest) => ({ id: r.id, universityId: r.universityId, universityName: r.universityName, status: r.status, requestedAt: r.requestedAt, applicationId: r.applicationId });

@Injectable()
export class UniversityRequestService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly clients: Clients,
    private readonly redis: RedisService,
    private readonly audit: AuditService,
    private readonly outbox: OutboxService,
    private readonly applications: ApplicationService,
  ) {}

  /** Tells the athlete (and, for a new one, our team) through notification-service. */
  private announce(tx: Prisma.TransactionClient, r: UniversityRequest, status: UniversityRequestChangedEvent['status'], profileComplete?: boolean) {
    return this.outbox.add<UniversityRequestChangedEvent>(tx, Events.UniversityRequestChanged, {
      requestId: r.id,
      athleteUserId: r.athleteUserId,
      athleteCode: r.athleteCode,
      athleteName: r.athleteName,
      sport: r.sport,
      universityName: r.universityName,
      status,
      profileComplete,
    });
  }

  async mine(userId: string) {
    const rows = await this.prisma.universityRequest.findMany({ where: { athleteUserId: userId }, orderBy: { requestedAt: 'desc' } });
    return { items: rows.map(athleteView) };
  }

  /** The athlete asks to be put forward to a university. Same free limits and the same lock as a scholarship application. */
  async create(user: AuthUser, { universityId, consent }: RequestUniversityDto) {
    const [athlete, university] = await Promise.all([this.clients.athleteByUser(user.id), this.clients.university(universityId)]);
    if (university.status !== 'ACTIVE') throw new NotFoundException({ message: 'University not found', code: 'NOT_FOUND' });
    if (!athlete.canApply) {
      throw athlete.status === 'REJECTED'
        ? new ConflictException({ message: 'Your profile was not approved. Please contact us.', code: 'PROFILE_REJECTED' })
        : new BadRequestException({ message: 'Fill in the short form first', code: 'PROFILE_INCOMPLETE' });
    }
    if (consent.version !== SHARE_CONSENT_VERSION) {
      throw new ConflictException({ message: 'This page is out of date. Please reload it and try again.', code: 'CONSENT_OUTDATED' });
    }
    const guardianName = consent.guardianName?.trim();
    if (athlete.isMinor && !guardianName) {
      throw new BadRequestException({ message: 'You are under 18: a parent or guardian must agree and enter their name', code: 'GUARDIAN_CONSENT_REQUIRED' });
    }

    const saved = await this.redis.withLock(`apply:${user.id}`, 30_000, async () => {
      const [existing, applications, requests, ms] = await Promise.all([
        this.prisma.universityRequest.findUnique({ where: { athleteUserId_universityId: { athleteUserId: user.id, universityId } } }),
        this.prisma.application.findMany({ where: { athleteUserId: user.id, status: { notIn: DEAD } }, select: { universityId: true, status: true } }),
        this.prisma.universityRequest.findMany({ where: { athleteUserId: user.id, status: { in: REQUEST_ACTIVE } }, select: { universityId: true, status: true } }),
        this.clients.membership(user.id),
      ]);
      // A second tap is not an error: the first one already did it.
      if (existing && REQUEST_ACTIVE.includes(existing.status)) return existing;
      if (!ms) throw new ServiceUnavailableException({ message: 'We could not check your membership just now. Please try again in a minute.', code: 'MEMBERSHIP_CHECK_UNAVAILABLE' });
      if (!ms.member) {
        const hit = freeLimitReached(ms.limits, applications, requests, universityId);
        if (hit) throw new ConflictException({ message: limitMessage(hit), code: 'MEMBERSHIP_REQUIRED', limit: hit.limit });
      }
      const data = {
        athleteProfileId: athlete.profileId,
        athleteCode: athlete.athleteCode,
        athleteName: athlete.fullName ?? 'Athlete',
        athletePhone: athlete.phone,
        athleteEmail: athlete.email,
        sport: athlete.primarySport,
        universityName: university.name,
        memberUntil: ms.member && ms.endsAt ? new Date(ms.endsAt) : null,
        status: 'NEW',
        requestedAt: new Date(),
        consentAt: new Date(),
        consentBy: athlete.isMinor ? 'GUARDIAN' : 'SELF',
        consentName: athlete.isMinor ? guardianName! : athlete.fullName,
        consentVersion: consent.version,
        applicationId: null,
      };
      return this.prisma.$transaction(async (tx) => {
        const r = existing
          ? await tx.universityRequest.update({ where: { id: existing.id }, data: { ...data, handledById: null, handledAt: null } })
          : await tx.universityRequest.create({ data: { ...data, athleteUserId: user.id, universityId } });
        await this.announce(tx, r, 'NEW');
        return r;
      });
    });
    if (!saved) throw new ConflictException({ message: 'Another application is being submitted. Please wait a moment and try again.', code: 'APPLY_IN_PROGRESS' });
    return athleteView(saved);
  }

  async withdraw(id: string, user: AuthUser) {
    const r = await this.prisma.universityRequest.findUnique({ where: { id } });
    if (!r || r.athleteUserId !== user.id) throw new NotFoundException({ message: 'Application not found', code: 'NOT_FOUND' });
    if (!REQUEST_ACTIVE.includes(r.status)) return athleteView(r);
    return athleteView(await this.prisma.universityRequest.update({ where: { id }, data: { status: 'WITHDRAWN' } }));
  }

  async list(q: RequestQuery) {
    const where: Prisma.UniversityRequestWhereInput = {
      ...(q.status ? { status: q.status } : {}),
      ...(q.athleteUserId ? { athleteUserId: q.athleteUserId } : {}),
      ...(q.q
        ? {
            OR: [
              { athleteName: { contains: q.q, mode: 'insensitive' } },
              { athleteCode: { contains: q.q, mode: 'insensitive' } },
              { athletePhone: { contains: q.q } },
              { universityName: { contains: q.q, mode: 'insensitive' } },
            ],
          }
        : {}),
    };
    const [items, total, counts] = await Promise.all([
      // Members first (membership perk), then whoever has waited longest.
      this.prisma.universityRequest.findMany({ where, orderBy: [{ memberUntil: { sort: 'desc', nulls: 'last' } }, { requestedAt: 'asc' }], skip: q.skip, take: q.pageSize }),
      this.prisma.universityRequest.count({ where }),
      this.prisma.universityRequest.groupBy({ by: ['status'], _count: { _all: true } }),
    ]);
    return { ...toPage(items, total, q), statusCounts: Object.fromEntries(counts.map((c) => [c.status, c._count._all])) };
  }

  async update(id: string, dto: UpdateRequestDto, actor: AuthUser) {
    const before = await this.prisma.universityRequest.findUnique({ where: { id } });
    if (!before) throw new NotFoundException({ message: 'Request not found', code: 'NOT_FOUND' });
    const status = dto.status && dto.status !== before.status ? dto.status : undefined;
    if (status && !NEXT[before.status]?.includes(status)) {
      throw new ConflictException(
        before.status === 'WITHDRAWN'
          ? { message: 'The athlete has withdrawn this request', code: 'WITHDRAWN' }
          : { message: 'This request has already moved on. Reload the page.', code: 'INVALID_TRANSITION' },
      );
    }
    const athlete = status === 'INTERESTED' ? await this.clients.athleteByUser(before.athleteUserId) : null;
    return this.prisma.$transaction(async (tx) => {
      // Only from the status just checked, so a withdrawal at the same moment is never overwritten.
      const { count } = await tx.universityRequest.updateMany({
        where: { id, ...(status ? { status: before.status } : {}) },
        data: { ...(status ? { status, handledById: actor.id, handledAt: new Date() } : {}), ...(dto.staffNote !== undefined ? { staffNote: dto.staffNote.trim() || null } : {}) },
      });
      if (!count) throw new ConflictException({ message: 'This request was just changed. Reload the page.', code: 'INVALID_TRANSITION' });
      const after = await tx.universityRequest.findUniqueOrThrow({ where: { id } });
      if (status === 'INTERESTED') await this.announce(tx, after, 'INTERESTED', ['SUBMITTED', 'VERIFIED'].includes(athlete!.status));
      if (status === 'NOT_SELECTED') await this.announce(tx, after, 'NOT_SELECTED');
      await this.audit.log(actor, { action: 'university_request.update', entityType: 'UniversityRequest', entityId: id, before: { status: before.status, staffNote: before.staffNote }, after: { status: after.status, staffNote: after.staffNote } }, tx);
      return after;
    });
  }

  /**
   * The university wants this athlete: opens a scholarship application in one of its programmes, which then follows the
   * normal path (documents verified, forwarded, decision, agreements). The request stays as the record of where it came from.
   */
  async convert(id: string, dto: ConvertRequestDto, actor: AuthUser) {
    const result = await this.redis.withLock(`request:${id}`, 30_000, async () => {
      const r = await this.prisma.universityRequest.findUnique({ where: { id } });
      if (!r) throw new NotFoundException({ message: 'Request not found', code: 'NOT_FOUND' });
      if (r.status !== 'INTERESTED') throw new ConflictException({ message: 'Record that the university is interested first', code: 'INVALID_TRANSITION' });
      const program = await this.clients.program(dto.programId);
      if (program.universityId !== r.universityId) throw new BadRequestException({ message: 'That scholarship belongs to another university', code: 'WRONG_UNIVERSITY' });
      // Already applied to this scholarship (or an earlier try stopped half way): use that application.
      const open = await this.prisma.application.findFirst({ where: { athleteUserId: r.athleteUserId, programId: dto.programId, status: { notIn: DEAD } }, select: { id: true } });
      const app = open ?? (await this.applications.staffCreate(actor, { athleteUserId: r.athleteUserId, programId: dto.programId, waiveFee: true, note: `From the athlete's application to ${r.universityName}` }));
      await this.prisma.$transaction(async (tx) => {
        await tx.universityRequest.update({ where: { id }, data: { status: 'CONVERTED', applicationId: app.id, handledById: actor.id, handledAt: new Date() } });
        await this.audit.log(actor, { action: 'university_request.convert', entityType: 'UniversityRequest', entityId: id, before: { status: r.status }, after: { status: 'CONVERTED', applicationId: app.id } }, tx);
      });
      return { applicationId: app.id };
    });
    if (!result) throw new ConflictException({ message: 'Someone else is doing this now. Reload the page.', code: 'BUSY' });
    return result;
  }
}

@ApiTags('applications (athlete)')
@Controller(`${API}/applications/mine/university-requests`)
@Roles(Role.ATHLETE)
export class MyUniversityRequestsController {
  constructor(private readonly svc: UniversityRequestService) {}

  @Get()
  list(@CurrentUser() u: AuthUser) {
    return this.svc.mine(u.id);
  }

  @Post()
  create(@CurrentUser() u: AuthUser, @Body() dto: RequestUniversityDto) {
    return this.svc.create(u, dto);
  }

  @Post(':id/withdraw')
  @HttpCode(200)
  withdraw(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() u: AuthUser) {
    return this.svc.withdraw(id, u);
  }
}

@ApiTags('applications (staff)')
@Controller(`${API}/applications/university-requests`)
@Roles(Role.ADMIN, Role.REVIEWER)
export class StaffUniversityRequestsController {
  constructor(private readonly svc: UniversityRequestService) {}

  @Get()
  list(@Query() q: RequestQuery) {
    return this.svc.list(q);
  }

  @Patch(':id')
  update(@Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdateRequestDto, @CurrentUser() u: AuthUser) {
    return this.svc.update(id, dto, u);
  }

  @Post(':id/convert')
  @HttpCode(200)
  convert(@Param('id', ParseUUIDPipe) id: string, @Body() dto: ConvertRequestDto, @CurrentUser() u: AuthUser) {
    return this.svc.convert(id, dto, u);
  }
}
