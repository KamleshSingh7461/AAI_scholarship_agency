import { BadRequestException, Body, ConflictException, Controller, Get, HttpCode, Inject, Injectable, Logger, NotFoundException, type OnApplicationBootstrap, type OnApplicationShutdown, Param, ParseUUIDPipe, Patch, Post, Query, Res, ServiceUnavailableException } from '@nestjs/common';
import type { Response } from 'express';
import { ApiProperty, ApiPropertyOptional, ApiTags } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { Equals, IsArray, IsBoolean, IsDefined, IsIn, IsOptional, IsString, IsUUID, MaxLength, ValidateNested } from 'class-validator';
import { ofUniversity, Events, Role, SHARE_CONSENT_VERSION, UNIVERSITY_REQUEST_STATUSES, type StaffPushRequestedEvent, type UniversityAlertEvent, type UniversityRequestChangedEvent } from '@aci/contracts';
import { API, APP_CONFIG, AuditService, Can, CurrentUser, Internal, OutboxService, PageQuery, RedisService, Roles, toPage, type AuthUser } from '@aci/nest-common';
import { ApplicationService } from './application.service';
import { renderAthleteSummary } from './athlete-summary-pdf';
import { Clients, type AthleteNeeds } from './clients';
import type { ApplicationConfig } from './config';
import { DEAD, REQUEST_ACTIVE, freeLimitReached, limitMessage } from './free-limits';
import { PrismaService } from './prisma.service';
import { askCount, canAskNow, reminderDue, sendingHours, universitiesText } from './request-rules';
import { UNIVERSITY_SEES, UNIVERSITY_VISIBLE_REQUESTS } from './university-view';
import type { Prisma, UniversityRequest } from './generated/prisma';

const STATUSES: string[] = [...UNIVERSITY_REQUEST_STATUSES];
/** The outcomes staff can record from each status. CONVERTED has its own action; WITHDRAWN is the athlete's. */
const NEXT: Record<string, string[]> = {
  NEW: ['IN_REVIEW', 'SENT', 'NOT_SELECTED'],
  IN_REVIEW: ['SENT', 'NOT_SELECTED'],
  SENT: ['INTERESTED', 'NOT_SELECTED'],
  INTERESTED: ['NOT_SELECTED'],
  NOT_SELECTED: ['IN_REVIEW'],
};
const STAFF_STATUSES = ['IN_REVIEW', 'SENT', 'INTERESTED', 'NOT_SELECTED'];
/** Nobody started with a new request, or the university has not answered: staff are reminded after this many days. */
const LATE_NEW_DAYS = 2;
const LATE_ANSWER_DAYS = 7;
const SENT_VIA = ['EMAIL', 'WHATSAPP', 'PHONE', 'IN_PERSON', 'PORTAL'];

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
  @ApiPropertyOptional() @IsOptional() @IsUUID() universityId?: string;
  @ApiPropertyOptional() @IsOptional() @IsUUID() athleteUserId?: string;
}

class UpdateRequestDto {
  @ApiPropertyOptional({ enum: STAFF_STATUSES }) @IsOptional() @IsIn(STAFF_STATUSES) status?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(2000) staffNote?: string;
  /** With SENT: who at the university received it, and how */
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(200) sentTo?: string;
  @ApiPropertyOptional({ enum: SENT_VIA }) @IsOptional() @IsIn(SENT_VIA) sentVia?: string;
}

class ReceivedQuery extends PageQuery {
  @ApiPropertyOptional({ enum: UNIVERSITY_VISIBLE_REQUESTS }) @IsOptional() @IsIn(UNIVERSITY_VISIBLE_REQUESTS) status?: string;
}

class AnswerRequestDto {
  @ApiProperty() @IsBoolean() interested: boolean;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(1000) note?: string;
}

class ApplicantsDto {
  @IsArray() userIds: string[];
}

class ConvertRequestDto {
  @ApiProperty() @IsUUID() programId: string;
}

/** What the athlete may see: no staff notes or staff ids. */
const athleteView = (r: UniversityRequest) => ({ id: r.id, universityId: r.universityId, universityName: r.universityName, status: r.status, requestedAt: r.requestedAt, applicationId: r.applicationId });

/** What the university gets: no staff notes, phone or email. Contact details are in the summary PDF, which records who opened it. */
const universityView = (r: UniversityRequest) => ({
  id: r.id, athleteCode: r.athleteCode, athleteName: r.athleteName, sport: r.sport, status: r.status, requestedAt: r.requestedAt, sentAt: r.sentAt,
  answeredAt: r.answeredAt, universityNote: r.universityNote, applicationId: r.applicationId,
});

@Injectable()
export class UniversityRequestService implements OnApplicationBootstrap, OnApplicationShutdown {
  private readonly logger = new Logger(UniversityRequestService.name);
  private timer?: NodeJS.Timeout;
  private first?: NodeJS.Timeout;

  constructor(
    @Inject(APP_CONFIG) private readonly config: ApplicationConfig,
    private readonly prisma: PrismaService,
    private readonly clients: Clients,
    private readonly redis: RedisService,
    private readonly audit: AuditService,
    private readonly outbox: OutboxService,
    private readonly applications: ApplicationService,
  ) {}

  private get autoAsk() {
    return this.config.env.AUTO_DOCUMENT_REQUESTS === 'on';
  }

  onApplicationBootstrap() {
    const run = () => void this.remind().catch((e: Error) => this.logger.warn(`Document reminders failed: ${e.message}`));
    this.first = setTimeout(run, 60_000);
    this.timer = setInterval(run, 15 * 60_000);
  }
  onApplicationShutdown() {
    clearTimeout(this.first);
    clearInterval(this.timer);
  }

  /** The list and applying must work without it, so a failure only leaves the profile details out. */
  private async needsOf(userIds: string[]): Promise<Map<string, AthleteNeeds>> {
    const ids = [...new Set(userIds)];
    const rows = ids.length
      ? await this.clients.athleteNeeds(ids).catch((e: Error) => {
          this.logger.warn(`Could not read what applicants still need: ${e.message}`);
          return [];
        })
      : [];
    return new Map(rows.map((r) => [r.userId, r]));
  }

  private openRequests(athleteUserId?: string) {
    return this.prisma.universityRequest.findMany({ where: { status: { in: REQUEST_ACTIVE }, ...(athleteUserId ? { athleteUserId } : {}) }, orderBy: { requestedAt: 'desc' } });
  }

  /** One WhatsApp message naming what is missing, counted on all of the athlete's open requests. */
  private async askDocuments(rows: UniversityRequest[], needs: AthleteNeeds) {
    await this.prisma.$transaction(async (tx) => {
      await tx.universityRequest.updateMany({ where: { id: { in: rows.map((r) => r.id) } }, data: { docsAskedAt: new Date(), docsAskCount: askCount(rows) + 1 } });
      await this.announce(tx, { ...rows[0], universityName: universitiesText(rows.map((r) => r.universityName)) }, 'DOCUMENTS', { missing: needs.missingText });
    });
  }

  /** Applicants whose profile still misses something get at most 3 messages, in the daytime (request-rules.ts). */
  async remind(now = new Date()): Promise<{ asked: number }> {
    if (!this.autoAsk || !sendingHours(now)) return { asked: 0 };
    const done = await this.redis.withLock('request-reminders', 10 * 60_000, async () => {
      const byAthlete = new Map<string, UniversityRequest[]>();
      for (const r of await this.openRequests()) byAthlete.set(r.athleteUserId, [...(byAthlete.get(r.athleteUserId) ?? []), r]);
      const due = [...byAthlete].filter(([, rows]) => reminderDue(rows, now));
      let asked = 0;
      for (let i = 0; i < due.length; i += 500) {
        const part = due.slice(i, i + 500);
        const needs = await this.needsOf(part.map(([id]) => id));
        for (const [id, rows] of part) {
          const n = needs.get(id);
          if (!n?.missing.length) continue;
          await this.askDocuments(rows, n);
          asked++;
        }
      }
      if (asked) this.logger.log(`Asked ${asked} applicant(s) for missing documents`);
      return { asked };
    });
    return done ?? { asked: 0 };
  }

  /** Staff press "Ask for documents". */
  async askNow(id: string, actor: AuthUser) {
    const r = await this.prisma.universityRequest.findUnique({ where: { id } });
    if (!r) throw new NotFoundException({ message: 'Request not found', code: 'NOT_FOUND' });
    const done = await this.redis.withLock(`request-ask:${r.athleteUserId}`, 30_000, async () => {
      const rows = await this.openRequests(r.athleteUserId);
      if (!rows.length) throw new ConflictException({ message: 'This application is closed', code: 'INVALID_TRANSITION' });
      if (!canAskNow(rows)) throw new ConflictException({ message: 'This athlete was already asked in the last day', code: 'ALREADY_ASKED' });
      const [n] = await this.clients.athleteNeeds([r.athleteUserId]);
      if (!n?.missing.length) {
        throw new ConflictException({ message: 'Nothing is missing, or the profile is locked. To get a document again, open the profile and press Request changes.', code: 'NOTHING_MISSING' });
      }
      await this.askDocuments(rows, n);
      await this.audit.log(actor, { action: 'university_request.ask_documents', entityType: 'UniversityRequest', entityId: id, after: { missing: n.missing } });
      return { asked: n.missingText };
    });
    if (!done) throw new ConflictException({ message: 'Someone else is doing this now. Reload the page.', code: 'BUSY' });
    return done;
  }

  /** One-page PDF for the university. Only once our team has verified the profile, and only with the athlete's consent. */
  async summary(id: string, actor: AuthUser) {
    const r = await this.prisma.universityRequest.findUnique({ where: { id } });
    if (!r) throw new NotFoundException({ message: 'Request not found', code: 'NOT_FOUND' });
    if (r.status === 'WITHDRAWN') throw new ConflictException({ message: 'The athlete has withdrawn this request', code: 'WITHDRAWN' });
    if (!r.consentAt) throw new ConflictException({ message: 'This athlete has not agreed to share their details', code: 'NO_CONSENT' });
    const a = await this.clients.athleteBrief(r.athleteUserId);
    if (a.status !== 'VERIFIED') throw new ConflictException({ message: "Verify the athlete's profile and documents first", code: 'ATHLETE_NOT_VERIFIED' });
    const photo = a.photoDocumentId ? await this.clients.documentContent(a.photoDocumentId).catch(() => null) : null;
    const pdf = await renderAthleteSummary(a, r.universityName, photo, this.config.env.COMPANY_LEGAL_NAME);
    await this.audit.log(actor, { action: 'university_request.summary', entityType: 'UniversityRequest', entityId: id });
    return { pdf, fileName: `${r.athleteCode}-summary.pdf` };
  }

  /** Which of these athletes have an application that is still open or succeeded (for membership messages). */
  async applicants(userIds: string[]): Promise<string[]> {
    const athleteUserId = { in: userIds.filter((x) => typeof x === 'string').slice(0, 30_000) };
    const [a, b] = await Promise.all([
      this.prisma.universityRequest.findMany({ where: { athleteUserId, status: { in: [...REQUEST_ACTIVE, 'CONVERTED'] } }, select: { athleteUserId: true }, distinct: ['athleteUserId'] }),
      this.prisma.application.findMany({ where: { athleteUserId, status: { notIn: DEAD } }, select: { athleteUserId: true }, distinct: ['athleteUserId'] }),
    ]);
    return [...new Set([...a, ...b].map((x) => x.athleteUserId))];
  }

  /** Tells the athlete (and, for a new one, our team) through notification-service. */
  private announce(tx: Prisma.TransactionClient, r: UniversityRequest, status: UniversityRequestChangedEvent['status'], extra: Pick<UniversityRequestChangedEvent, 'profileComplete' | 'missing'> = {}) {
    return this.outbox.add<UniversityRequestChangedEvent>(tx, Events.UniversityRequestChanged, {
      requestId: r.id,
      athleteUserId: r.athleteUserId,
      athleteCode: r.athleteCode,
      athleteName: r.athleteName,
      sport: r.sport,
      universityName: r.universityName,
      status,
      ...extra,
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

    const needs = this.autoAsk ? (await this.needsOf([user.id])).get(user.id) : undefined;
    const missing = needs?.missing.length ? needs.missingText : undefined;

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
        sentAt: null,
        sentById: null,
        sentTo: null,
        sentVia: null,
        universityNote: null,
        answeredAt: null,
        // The message that confirms the application already names what is missing, so it counts as the first one.
        docsAskedAt: missing ? new Date() : null,
        docsAskCount: missing ? 1 : 0,
      };
      return this.prisma.$transaction(async (tx) => {
        const r = existing
          ? await tx.universityRequest.update({ where: { id: existing.id }, data: { ...data, handledById: null, handledAt: null } })
          : await tx.universityRequest.create({ data: { ...data, athleteUserId: user.id, universityId } });
        await this.announce(tx, r, 'NEW', { missing });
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
    const picked = ofUniversity(q.universityId);
    const where: Prisma.UniversityRequestWhereInput = {
      ...picked,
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
      this.prisma.universityRequest.groupBy({ by: ['status'], where: picked, _count: { _all: true } }),
    ]);
    const needs = await this.needsOf(items.map((r) => r.athleteUserId));
    return { ...toPage(items.map((r) => ({ ...r, profile: needs.get(r.athleteUserId) ?? null })), total, q), statusCounts: Object.fromEntries(counts.map((c) => [c.status, c._count._all])) };
  }

  /** The university's side: athletes our team has sent to it. One who was turned down by us before that never shows. */
  async received(q: ReceivedQuery, u: AuthUser) {
    const mine = { universityId: u.universityId, sentAt: { not: null }, status: { in: UNIVERSITY_VISIBLE_REQUESTS } } satisfies Prisma.UniversityRequestWhereInput;
    const where: Prisma.UniversityRequestWhereInput = {
      ...mine,
      ...(q.status ? { status: q.status } : {}),
      ...(q.q ? { OR: [{ athleteName: { contains: q.q, mode: 'insensitive' } }, { athleteCode: { contains: q.q, mode: 'insensitive' } }] } : {}),
    };
    const [items, total, counts] = await Promise.all([
      this.prisma.universityRequest.findMany({ where, orderBy: [{ memberUntil: { sort: 'desc', nulls: 'last' } }, { sentAt: 'asc' }], skip: q.skip, take: q.pageSize }),
      this.prisma.universityRequest.count({ where }),
      this.prisma.universityRequest.groupBy({ by: ['status'], where: mine, _count: { _all: true } }),
    ]);
    // A converted request leads to its application only once that has reached the university too.
    const reached = await this.prisma.application.findMany({
      where: { id: { in: items.flatMap((r) => r.applicationId ?? []) }, ...UNIVERSITY_SEES },
      select: { id: true },
    });
    const open = new Set(reached.map((a) => a.id));
    return {
      ...toPage(items.map((r) => ({ ...universityView(r), applicationId: r.applicationId && open.has(r.applicationId) ? r.applicationId : null })), total, q),
      statusCounts: Object.fromEntries(counts.map((c) => [c.status, c._count._all])),
    };
  }

  /** The request as the university may use it; anything else is "not found", so it learns nothing about it. */
  private async receivedOne(id: string, u: AuthUser): Promise<UniversityRequest> {
    const r = await this.prisma.universityRequest.findUnique({ where: { id } });
    if (!r || !u.universityId || r.universityId !== u.universityId || !r.sentAt || !UNIVERSITY_VISIBLE_REQUESTS.includes(r.status)) {
      throw new NotFoundException({ message: 'Request not found', code: 'NOT_FOUND' });
    }
    return r;
  }

  async answer(id: string, dto: AnswerRequestDto, u: AuthUser) {
    const r = await this.receivedOne(id, u);
    if (r.status !== 'SENT') throw new ConflictException({ message: 'This athlete was already answered. Reload the page.', code: 'INVALID_TRANSITION' });
    return universityView(await this.update(id, { status: dto.interested ? 'INTERESTED' : 'NOT_SELECTED' }, u, { universityNote: dto.note?.trim() || null, answeredAt: new Date() }));
  }

  async receivedSummary(id: string, u: AuthUser) {
    await this.receivedOne(id, u);
    return this.summary(id, u);
  }

  /** What waits too long, and what was sent and answered in the last 7 days. */
  async kpis(u: AuthUser, now = Date.now()) {
    const ago = (days: number) => new Date(now - days * 86_400_000);
    const [counts, oldest, late, noAnswer, sent, sentMine] = await Promise.all([
      this.prisma.universityRequest.groupBy({ by: ['status'], where: ofUniversity(), _count: { _all: true } }),
      this.prisma.universityRequest.findFirst({ where: { ...ofUniversity(), status: 'NEW' }, orderBy: { requestedAt: 'asc' }, select: { requestedAt: true } }),
      this.prisma.universityRequest.count({ where: { ...ofUniversity(), status: 'NEW', requestedAt: { lt: ago(LATE_NEW_DAYS) } } }),
      this.prisma.universityRequest.count({ where: { ...ofUniversity(), status: 'SENT', sentAt: { lt: ago(LATE_ANSWER_DAYS) } } }),
      this.prisma.universityRequest.count({ where: { ...ofUniversity(), sentAt: { gte: ago(7) } } }),
      this.prisma.universityRequest.count({ where: { ...ofUniversity(), sentAt: { gte: ago(7) }, sentById: u.id } }),
    ]);
    return {
      status: Object.fromEntries(STATUSES.map((s) => [s, counts.find((c) => c.status === s)?._count._all ?? 0])),
      oldestNewAt: oldest?.requestedAt ?? null,
      late: { days: LATE_NEW_DAYS, count: late },
      noAnswer: { days: LATE_ANSWER_DAYS, count: noAnswer },
      sentWeek: { team: sent, mine: sentMine },
    };
  }

  async one(id: string) {
    const r = await this.prisma.universityRequest.findUnique({ where: { id } });
    if (!r) throw new NotFoundException({ message: 'Request not found', code: 'NOT_FOUND' });
    return { ...r, profile: (await this.needsOf([r.athleteUserId])).get(r.athleteUserId) ?? null };
  }

  async update(id: string, dto: UpdateRequestDto, actor: AuthUser, answer: { universityNote?: string | null; answeredAt?: Date } = {}) {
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
    const sentTo = dto.sentTo?.trim() || (dto.sentVia === 'PORTAL' ? 'University portal' : undefined);
    const athlete = status === 'INTERESTED' || status === 'SENT' ? await this.clients.athleteByUser(before.athleteUserId) : null;
    if (status === 'SENT') {
      if (!sentTo || !dto.sentVia) throw new BadRequestException({ message: 'Enter who at the university received it, and how', code: 'SENT_TO_REQUIRED' });
      if (!before.consentAt) throw new ConflictException({ message: 'This athlete has not agreed to share their details', code: 'NO_CONSENT' });
      if (athlete!.status !== 'VERIFIED') throw new ConflictException({ message: "Verify the athlete's profile and documents before sending them to the university", code: 'ATHLETE_NOT_VERIFIED' });
    }
    return this.prisma.$transaction(async (tx) => {
      // Only from the status just checked, so a withdrawal at the same moment is never overwritten.
      const { count } = await tx.universityRequest.updateMany({
        where: { id, ...(status ? { status: before.status } : {}) },
        data: { ...(status ? { status, handledById: actor.id, handledAt: new Date() } : {}), ...(status === 'SENT' ? { sentAt: new Date(), sentById: actor.id, sentTo, sentVia: dto.sentVia, universityNote: null, answeredAt: null } : {}), ...answer, ...(dto.staffNote !== undefined ? { staffNote: dto.staffNote.trim() || null } : {}) },
      });
      if (!count) throw new ConflictException({ message: 'This request was just changed. Reload the page.', code: 'INVALID_TRANSITION' });
      const after = await tx.universityRequest.findUniqueOrThrow({ where: { id } });
      if (status === 'INTERESTED') await this.announce(tx, after, 'INTERESTED', { profileComplete: ['SUBMITTED', 'VERIFIED'].includes(athlete!.status) });
      if (status === 'SENT') {
        await this.announce(tx, after, 'SENT');
        await this.outbox.add<UniversityAlertEvent>(tx, Events.UniversityAlert, { universityId: after.universityId, kind: 'REQUEST_NEW', reference: after.athleteCode });
      }
      if (status === 'NOT_SELECTED') await this.announce(tx, after, 'NOT_SELECTED');
      // Answered by the university itself: the team has not seen it yet
      if (actor.role === Role.UNIVERSITY_REP && (status === 'INTERESTED' || status === 'NOT_SELECTED')) {
        await this.outbox.add<StaffPushRequestedEvent>(tx, Events.StaffPushRequested, { kind: `REQUEST_${status}`, userIds: [], may: 'requests.manage', role: Role.REVIEWER });
      }
      await this.audit.log(actor, { action: 'university_request.update', entityType: 'UniversityRequest', entityId: id, before: { status: before.status, staffNote: before.staffNote }, after: { status: after.status, staffNote: after.staffNote, ...(status === 'SENT' ? { sentTo, sentVia: dto.sentVia } : {}) } }, tx);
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
      const app = open ?? (await this.applications.staffCreate(actor, { athleteUserId: r.athleteUserId, programId: dto.programId, waiveFee: true, note: `From the athlete's application to ${r.universityName}` }, true));
      await this.prisma.$transaction(async (tx) => {
        // The short form never asked for a course or the fee terms. One they applied for themselves already has both.
        const made = await tx.application.findUniqueOrThrow({ where: { id: app.id } });
        if (!made.agencyConsentAt && !made.confirmAskedAt) await this.applications.askToConfirm(tx, made);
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
@Can('requests.manage')
export class StaffUniversityRequestsController {
  constructor(private readonly svc: UniversityRequestService) {}

  @Get()
  list(@Query() q: RequestQuery) {
    return this.svc.list(q);
  }

  @Get('kpis')
  kpis(@CurrentUser() u: AuthUser) {
    return this.svc.kpis(u);
  }

  @Get(':id')
  one(@Param('id', ParseUUIDPipe) id: string) {
    return this.svc.one(id);
  }

  @Patch(':id')
  update(@Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdateRequestDto, @CurrentUser() u: AuthUser) {
    return this.svc.update(id, dto, u);
  }

  @Post(':id/ask-documents')
  @HttpCode(200)
  ask(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() u: AuthUser) {
    return this.svc.askNow(id, u);
  }

  @Get(':id/summary')
  async summary(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() u: AuthUser, @Res() res: Response) {
    const { pdf, fileName } = await this.svc.summary(id, u);
    res.setHeader('content-type', 'application/pdf');
    res.setHeader('content-disposition', `attachment; filename="${fileName}"`);
    res.setHeader('cache-control', 'private, no-store');
    res.send(Buffer.from(pdf));
  }

  @Post(':id/convert')
  @HttpCode(200)
  convert(@Param('id', ParseUUIDPipe) id: string, @Body() dto: ConvertRequestDto, @CurrentUser() u: AuthUser) {
    return this.svc.convert(id, dto, u);
  }
}

/** The university's own side of these requests, for its portal and app. */
@ApiTags('applications (university)')
@Controller(`${API}/applications/received-requests`)
@Can('requests.answer')
export class ReceivedRequestsController {
  constructor(private readonly svc: UniversityRequestService) {}

  @Get()
  list(@Query() q: ReceivedQuery, @CurrentUser() u: AuthUser) {
    return this.svc.received(q, u);
  }

  @Post(':id/answer')
  @HttpCode(200)
  answer(@Param('id', ParseUUIDPipe) id: string, @Body() dto: AnswerRequestDto, @CurrentUser() u: AuthUser) {
    return this.svc.answer(id, dto, u);
  }

  @Get(':id/summary')
  async summary(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() u: AuthUser, @Res() res: Response) {
    const { pdf, fileName } = await this.svc.receivedSummary(id, u);
    res.setHeader('content-type', 'application/pdf');
    res.setHeader('content-disposition', `attachment; filename="${fileName}"`);
    res.setHeader('cache-control', 'private, no-store');
    res.send(Buffer.from(pdf));
  }
}

@Controller('internal/university-requests')
@Internal()
export class InternalUniversityRequestsController {
  constructor(private readonly svc: UniversityRequestService) {}

  @Post('applicants')
  @HttpCode(200)
  applicants(@Body() dto: ApplicantsDto) {
    return this.svc.applicants(dto.userIds);
  }
}
