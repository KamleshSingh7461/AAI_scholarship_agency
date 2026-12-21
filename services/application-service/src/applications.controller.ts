import { Body, Controller, Get, Headers, HttpCode, NotFoundException, Param, ParseUUIDPipe, Post, Query } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { can, Role } from '@aci/contracts';
import { API, Can, ClientIp, CurrentUser, Internal, PageQuery, Roles, toPage, type AuthUser, type UniversityScope } from '@aci/nest-common';
import { PrismaService } from './prisma.service';
import { ApplicationService } from './application.service';
import { AwardService } from './award.service';
import { ConfirmApprovalDto,
  ApplicationQuery,
  ConsentQuery,
  CreateApplicationDto,
  NoteDto,
  RejectDto,
  StaffCreateApplicationDto,
  TransitionDto,
  UniversityDecisionDto,
} from './dto';
import type { Prisma } from './generated/prisma';

/** Application statuses a university rep may see: once the application has been forwarded to their university. */
export const UNIVERSITY_VISIBLE_STATUSES = ['FORWARDED_TO_UNIVERSITY', 'UNIVERSITY_APPROVED', 'UNIVERSITY_REJECTED', 'AGREEMENTS_PENDING', 'AWARDED'];

/** Fields an athlete may see about their own application (no internal notes, no reviewer ids). */
function athleteView(a: any) {
  const {
    reviewerId, universityDecisionById, createdByStaffId, notes, programSnapshot,
    // Not decided until a second person confirms it, so the athlete does not see it yet.
    approvalRecordedById, approvalRecordedByRole, approvalRecordedAt, approvalNote, approvalDocumentId,
    ...rest
  } = a;
  return rest;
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

const AWAITING_APPROVAL = { status: 'FORWARDED_TO_UNIVERSITY', approvalRecordedAt: { not: null } } satisfies Prisma.ApplicationWhereInput;

/** The parent or guardian's details are for people who may see the athlete's profile. */
const forViewer = <T extends { guardian: unknown }>(a: T, u: AuthUser): T => (can(u, 'athletes.profile') ? a : { ...a, guardian: null });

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
        ? { universityId: u.universityId, status: { in: q.status ? UNIVERSITY_VISIBLE_STATUSES.filter((s) => s === q.status) : UNIVERSITY_VISIBLE_STATUSES } }
        : { ...(q.status ? { status: q.status } : {}), ...(q.universityId ? { universityId: q.universityId } : {}) }),
      ...(q.programId ? { programId: q.programId } : {}),
      ...(q.approval ? AWAITING_APPROVAL : {}),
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
        where: u.role === Role.UNIVERSITY_REP ? { universityId: u.universityId } : {},
      }),
      this.prisma.application.count({ where: { ...AWAITING_APPROVAL, ...(u.role === Role.UNIVERSITY_REP ? { universityId: u.universityId } : {}) } }),
    ]);
    return { ...toPage(items.map((a) => forViewer(a, u)), total, q), awaitingApproval, statusCounts: Object.fromEntries(counts.map((c) => [c.status, c._count._all])) };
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
    return forViewer(u.role === Role.UNIVERSITY_REP ? { ...a, notes: [] } : a, u);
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
  decide(@Param('id', ParseUUIDPipe) id: string, @Body() dto: UniversityDecisionDto, @CurrentUser() u: AuthUser) {
    return this.svc.universityDecision(id, dto, u);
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

  @Get(':universityId/scope')
  async scope(@Param('universityId', ParseUUIDPipe) universityId: string): Promise<UniversityScope> {
    const [apps, awards] = await Promise.all([
      this.prisma.application.findMany({
        where: { universityId, status: { in: UNIVERSITY_VISIBLE_STATUSES } },
        select: { athleteUserId: true },
        distinct: ['athleteUserId'],
      }),
      this.prisma.award.findMany({ where: { universityId }, select: { id: true, athleteUserId: true, years: { select: { id: true } } } }),
    ]);
    return {
      universityId,
      athleteUserIds: [...new Set([...apps.map((a) => a.athleteUserId), ...awards.map((a) => a.athleteUserId)])],
      awardIds: awards.map((a) => a.id),
      awardYearIds: awards.flatMap((a) => a.years.map((y) => y.id)),
    };
  }
}
