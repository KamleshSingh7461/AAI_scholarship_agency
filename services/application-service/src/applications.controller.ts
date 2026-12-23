import { Body, Controller, Get, Headers, HttpCode, NotFoundException, Param, ParseUUIDPipe, Post, Query } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { ofUniversity, can, Role } from '@aci/contracts';
import { API, AWARDED_STATUSES, Can, ClientIp, CurrentUser, Internal, PageQuery, Roles, toPage, type AuthUser, type UniversityLinks, type UniversityScope } from '@aci/nest-common';
import { PrismaService } from './prisma.service';
import { ApplicationService } from './application.service';
import { AwardService } from './award.service';
import { ConfirmApprovalDto,
  ApplicationQuery,
  ConfirmApplicationDto,
  ConsentQuery,
  CreateApplicationDto,
  NoteDto,
  RejectDto,
  StaffCreateApplicationDto,
  TransitionDto,
  UniversityDecisionDto,
} from './dto';
import { waitsForAthlete } from './consent';
import { applicationFor, AWAITING_APPROVAL, UNIVERSITY_SEES } from './university-view';
import type { Prisma } from './generated/prisma';

/** Fields an athlete may see about their own application (no internal notes, no reviewer ids). */
function athleteView(a: any) {
  const {
    reviewerId, universityDecisionById, createdByStaffId, notes, programSnapshot,
    // Not decided until a second person confirms it, so the athlete does not see it yet.
    approvalRecordedById, approvalRecordedByRole, approvalRecordedAt, approvalNote, approvalDocumentId, approvalReturnedAt, approvalReturnReason,
    ...rest
  } = a;
  // Made by our team after "Apply here": the athlete still has to choose a course and accept the fee terms.
  return { ...rest, toConfirm: waitsForAthlete(a) };
}

@ApiTags('applications (athlete)')
@Controller(`${API}/applications/mine`)
@Roles(Role.ATHLETE)
export class MyApplicationsController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly svc: ApplicationService,
    private readonly awards: AwardService,
  ) {}

  @Get()
  async list(@CurrentUser() u: AuthUser, @Query() q: PageQuery) {
    const where = { athleteUserId: u.id };
    const [items, total] = await Promise.all([
      this.prisma.application.findMany({ where, orderBy: { createdAt: 'desc' }, skip: q.skip, take: q.pageSize, include: { award: true } }),
      this.prisma.application.count({ where }),
    ]);
    return toPage(items.map(athleteView), total, q);
  }

  /** Agency-fee terms to show (and accept) before applying to a program. Declared before ':id'. */
  @Get('consent')
  consent(@CurrentUser() u: AuthUser, @Query() q: ConsentQuery) {
    return this.svc.consentFor(u, q.programId);
  }

  @Get(':id')
  async get(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() u: AuthUser) {
    const a = await this.prisma.application.findUnique({
      where: { id },
      include: { history: { orderBy: { createdAt: 'asc' } }, award: { include: { years: { orderBy: { yearNumber: 'asc' } } } } },
    });
    if (!a || a.athleteUserId !== u.id) throw new NotFoundException({ message: 'Application not found', code: 'NOT_FOUND' });
    return athleteView(a);
  }

  @Post()
  create(@CurrentUser() u: AuthUser, @Body() dto: CreateApplicationDto, @ClientIp() ip: string, @Headers('user-agent') userAgent?: string) {
    return this.svc.create(u, dto, { ip, userAgent });
  }

  /** An application our team made after "Apply here": the courses and the fee terms the athlete has to confirm. */
  @Get(':id/confirm')
  confirmTerms(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() u: AuthUser) {
    return this.svc.confirmTerms(id, u);
  }

  @Post(':id/confirm')
  @HttpCode(200)
  async confirm(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() u: AuthUser, @Body() dto: ConfirmApplicationDto, @ClientIp() ip: string, @Headers('user-agent') userAgent?: string) {
    return athleteView(await this.svc.confirm(id, u, dto, { ip, userAgent }));
  }

  @Post(':id/pay')
  @HttpCode(200)
  pay(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() u: AuthUser) {
    return this.svc.initiatePayment(id, u);
  }

  /** Pay the admin fee (e.g. 6% of the total value) once the university has approved the scholarship. */
  @Post(':id/agency-fee/pay')
  @HttpCode(200)
  payAgencyFee(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() u: AuthUser) {
    return this.awards.initiateAgencyFeePayment(id, u);
  }

  @Post(':id/withdraw')
  @HttpCode(200)
  withdraw(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() u: AuthUser, @Body() dto: TransitionDto) {
    return this.svc.withdraw(id, u, dto.note);
  }
}


/** The parent or guardian's details are for people who may see the athlete's profile. */
const forViewer = <T extends { guardian: unknown }>(a: T, u: AuthUser): T => (can(u, 'athletes.profile') ? a : { ...a, guardian: null });

/** Our staff looking at one university only */

@ApiTags('applications (staff)')
@Controller(`${API}/applications`)
@Can('applications.read')
export class StaffApplicationsController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly svc: ApplicationService,
  ) {}

  @Get()
  async list(@Query() q: ApplicationQuery, @CurrentUser() u: AuthUser) {
    const where: Prisma.ApplicationWhereInput = {
      ...(u.role === Role.UNIVERSITY_REP
        ? { universityId: u.universityId, AND: [UNIVERSITY_SEES, q.status ? { status: q.status } : {}] }
        : { ...(q.status ? { status: q.status } : {}), ...ofUniversity(q.universityId) }),
      ...(q.programId ? { programId: q.programId } : {}),
      ...(q.approval === 'waiting' ? AWAITING_APPROVAL : q.approval === 'none' ? { approvalRecordedAt: null } : {}),
      ...(q.athleteUserId ? { athleteUserId: q.athleteUserId } : {}),
      ...(q.q
        ? {
            OR: [
              { applicationNo: { contains: q.q, mode: 'insensitive' } },
              { athleteName: { contains: q.q, mode: 'insensitive' } },
              { athleteCode: { contains: q.q, mode: 'insensitive' } },
              { athletePhone: { contains: q.q } },
            ],
          }
        : {}),
    };
    const [items, total, counts, awaitingApproval] = await Promise.all([
      this.prisma.application.findMany({
        where,
        // Universities see members' applications first (membership perk); staff keep newest activity first.
        orderBy: u.role === Role.UNIVERSITY_REP ? [{ memberUntil: { sort: 'desc', nulls: 'last' } }, { updatedAt: 'desc' }] : { updatedAt: 'desc' },
        skip: q.skip,
        take: q.pageSize,
        omit: { programSnapshot: true },
      }),
      this.prisma.application.count({ where }),
      this.prisma.application.groupBy({
        by: ['status'],
        _count: { _all: true },
        where: u.role === Role.UNIVERSITY_REP ? { universityId: u.universityId, ...UNIVERSITY_SEES } : ofUniversity(q.universityId),
      }),
      this.prisma.application.count({ where: { ...AWAITING_APPROVAL, ...(u.role === Role.UNIVERSITY_REP ? { universityId: u.universityId } : ofUniversity(q.universityId)) } }),
    ]);
    return { ...toPage(items.map((a) => applicationFor(u, forViewer(a, u))), total, q), awaitingApproval, statusCounts: Object.fromEntries(counts.map((c) => [c.status, c._count._all])) };
  }

  /** What waits for our team, for how long, and what was decided in the last 7 days. For the staff app's home screen. */
  @Can('applications.review')
  @Get('kpis')
  async kpis(@CurrentUser() u: AuthUser) {
    const ago = (days: number) => new Date(Date.now() - days * 86_400_000);
    const NEW_DAYS = 2;
    const ANSWER_DAYS = 7;
    const decided = { application: ofUniversity(), createdAt: { gte: ago(7) }, toStatus: { in: ['FORWARDED_TO_UNIVERSITY', 'REJECTED'] } };
    const [counts, oldest, late, noAnswer, team, mine, renewals] = await Promise.all([
      this.prisma.application.groupBy({ by: ['status'], where: ofUniversity(), _count: { _all: true } }),
      this.prisma.application.findFirst({ where: { ...ofUniversity(), status: 'SUBMITTED', submittedAt: { not: null } }, orderBy: { submittedAt: 'asc' }, select: { submittedAt: true } }),
      this.prisma.application.count({ where: { ...ofUniversity(), status: 'SUBMITTED', submittedAt: { lt: ago(NEW_DAYS) } } }),
      // With the university, and nothing has happened since it was sent
      this.prisma.application.count({ where: { ...ofUniversity(), status: 'FORWARDED_TO_UNIVERSITY', approvalRecordedAt: null, history: { none: { createdAt: { gte: ago(ANSWER_DAYS) } } } } }),
      this.prisma.applicationStatusHistory.count({ where: { ...decided, actorId: { not: null } } }),
      this.prisma.applicationStatusHistory.count({ where: { ...decided, actorId: u.id } }),
      this.prisma.awardYear.groupBy({ by: ['status'], where: { award: ofUniversity(), yearNumber: { gt: 1 }, status: { in: ['DUE', 'OVERDUE'] } }, _count: { _all: true } }),
    ]);
    const by = (s: string) => counts.find((c) => c.status === s)?._count._all ?? 0;
    const years = (s: string) => renewals.find((r) => r.status === s)?._count._all ?? 0;
    return {
      status: Object.fromEntries(['SUBMITTED', 'UNDER_REVIEW', 'FORWARDED_TO_UNIVERSITY', 'AGREEMENTS_PENDING'].map((s) => [s, by(s)])),
      oldestNewAt: oldest?.submittedAt ?? null,
      late: { days: NEW_DAYS, count: late },
      noAnswer: { days: ANSWER_DAYS, count: noAnswer },
      decidedWeek: { team, mine },
      renewals: { due: years('DUE'), overdue: years('OVERDUE') },
    };
  }

  @Get(':id')
  async get(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() u: AuthUser) {
    const a = await this.prisma.application.findUnique({
      where: { id },
      include: {
        history: { orderBy: { createdAt: 'asc' } },
        notes: { orderBy: { createdAt: 'desc' } },
        award: { include: { years: { orderBy: { yearNumber: 'asc' } } } },
      },
    });
    if (!a) throw new NotFoundException({ message: 'Application not found', code: 'NOT_FOUND' });
    this.svc.assertCanView(a, u);
    return applicationFor(u, forViewer(a, u));
  }

  @Can('applications.create')
  @Post()
  staffCreate(@Body() dto: StaffCreateApplicationDto, @CurrentUser() u: AuthUser) {
    return this.svc.staffCreate(u, dto);
  }

  @Can('applications.review')
  @Post(':id/notes')
  async note(@Param('id', ParseUUIDPipe) id: string, @Body() dto: NoteDto, @CurrentUser() u: AuthUser) {
    await this.svc.get(id);
    return this.prisma.applicationNote.create({ data: { applicationId: id, authorId: u.id, authorName: u.name ?? u.phone, body: dto.body } });
  }

  @Can('applications.review')
  @Post(':id/review')
  @HttpCode(200)
  review(@Param('id', ParseUUIDPipe) id: string, @Body() dto: TransitionDto, @CurrentUser() u: AuthUser) {
    return this.svc.startReview(id, u, dto.note);
  }

  @Can('applications.review')
  @Post(':id/forward')
  @HttpCode(200)
  forward(@Param('id', ParseUUIDPipe) id: string, @Body() dto: TransitionDto, @CurrentUser() u: AuthUser) {
    return this.svc.forward(id, u, dto.note);
  }

  @Can('applications.review')
  @Post(':id/reject')
  @HttpCode(200)
  reject(@Param('id', ParseUUIDPipe) id: string, @Body() dto: RejectDto, @CurrentUser() u: AuthUser) {
    return this.svc.reject(id, u, dto.reason);
  }

  /** Records the university's decision. University reps decide for their own university. An approval then waits for a second person. */
  @Can('awards.record')
  @Post(':id/university-decision')
  @HttpCode(200)
  async decide(@Param('id', ParseUUIDPipe) id: string, @Body() dto: UniversityDecisionDto, @CurrentUser() u: AuthUser) {
    return applicationFor(u, await this.svc.universityDecision(id, dto, u));
  }

  /** Second person: confirms the recorded approval, which creates the award and sends the agreements. */
  @Can('awards.confirm')
  @Post(':id/university-decision/confirm')
  @HttpCode(200)
  confirmApproval(@Param('id', ParseUUIDPipe) id: string, @Body() dto: ConfirmApprovalDto, @CurrentUser() u: AuthUser) {
    return this.svc.confirmApproval(id, dto, u);
  }

  /** Second person: sends the recorded approval back, with the reason. The application stays with the university. */
  @Can('awards.confirm')
  @Post(':id/university-decision/return')
  @HttpCode(200)
  returnApproval(@Param('id', ParseUUIDPipe) id: string, @Body() dto: RejectDto, @CurrentUser() u: AuthUser) {
    return this.svc.returnApproval(id, dto.reason, u);
  }

  @Can('awards.manage')
  @Post(':id/withdraw')
  @HttpCode(200)
  withdraw(@Param('id', ParseUUIDPipe) id: string, @Body() dto: TransitionDto, @CurrentUser() u: AuthUser) {
    return this.svc.withdraw(id, u, dto.note ?? 'Withdrawn by staff');
  }
}

/**
 * What a university rep may see in other services (athlete profiles, documents, e-sign envelopes):
 * athletes whose application reached their university, plus that university's awards and award years.
 */
@Controller('internal/universities')
@Internal()
export class InternalUniversityScopeController {
  constructor(private readonly prisma: PrismaService) {}

  /** For our own staff's university filter in other services. Not for what a university login may see: that is the scope below. */
  @Get(':universityId/links')
  async links(@Param('universityId', ParseUUIDPipe) universityId: string): Promise<UniversityLinks> {
    const where = { universityId };
    const [apps, requests, awards] = await Promise.all([
      this.prisma.application.findMany({ where, select: { id: true, athleteUserId: true } }),
      this.prisma.universityRequest.findMany({ where, select: { athleteUserId: true } }),
      this.prisma.award.findMany({ where, select: { id: true, athleteUserId: true, years: { select: { id: true } } } }),
    ]);
    return {
      athleteUserIds: [...new Set([...apps, ...requests, ...awards].map((x) => x.athleteUserId))],
      applicationIds: apps.map((a) => a.id),
      awardIds: awards.map((a) => a.id),
      awardYearIds: awards.flatMap((a) => a.years.map((y) => y.id)),
    };
  }

  @Get(':universityId/scope')
  async scope(@Param('universityId', ParseUUIDPipe) universityId: string): Promise<UniversityScope> {
    const [apps, awards] = await Promise.all([
      this.prisma.application.findMany({
        where: { universityId, ...UNIVERSITY_SEES },
        select: { athleteUserId: true, universityApprovalDocumentId: true, approvalDocumentId: true },
      }),
      this.prisma.award.findMany({
        where: { universityId },
        select: { id: true, athleteUserId: true, status: true, scholarshipSignedDocumentId: true, universityConfirmationDocumentId: true, years: { select: { id: true, registrationDocumentId: true } } },
      }),
    ]);
    const awarded = awards.filter((a) => AWARDED_STATUSES.includes(a.status));
    return {
      universityId,
      athleteUserIds: [...new Set([...apps.map((a) => a.athleteUserId), ...awards.map((a) => a.athleteUserId)])],
      contactUserIds: [...new Set(awarded.map((a) => a.athleteUserId))],
      awardIds: awards.map((a) => a.id),
      documentIds: [
        ...apps.flatMap((a) => [a.universityApprovalDocumentId, a.approvalDocumentId]),
        // The signed scholarship agreement names the athlete's address, phone and email: only once it is awarded.
        ...awards.flatMap((a) => [AWARDED_STATUSES.includes(a.status) ? a.scholarshipSignedDocumentId : null, a.universityConfirmationDocumentId, ...a.years.map((y) => y.registrationDocumentId)]),
      ].filter((id): id is string => !!id),
      awardYearIds: awards.flatMap((a) => a.years.map((y) => y.id)),
    };
  }
}
