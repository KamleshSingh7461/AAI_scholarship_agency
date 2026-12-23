import {
  BadRequestException,
  Body,
  ConflictException,
  Controller,
  ForbiddenException,
  Get,
  HttpCode,
  NotFoundException,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { SAMPLE_UNIVERSITY_ID, can, Role, STAFF_ROLES } from '@aci/contracts';
import { API, assertSecondPerson, AuditService, Can, CurrentUser, OutboxService, toPage, type AuthUser } from '@aci/nest-common';
import { PrismaService } from './prisma.service';
import { slugify } from './program.service';
import { assertVersion, changesFrom, hold, NOTHING_WAITING, ownRemarks, prepared, stale, tell } from './second-person';
import type { Prisma } from './generated/prisma';
import {
  CreateAgreementDto,
  CreateAllocationDto,
  CreateUniversityDto,
  PublishDto,
  ReturnDto,
  UniversityProfileDto,
  UniversityQuery,
  UpdateAgreementDto,
  UpdateAllocationDto,
  UpdateUniversityDto,
} from './dto';

/** University reps only ever see their own university. */
export function assertUniversityScope(u: AuthUser, universityId: string) {
  if (u.role === Role.UNIVERSITY_REP && u.universityId !== universityId) {
    throw new ForbiddenException({ message: 'You can only access your own university', code: 'FORBIDDEN' });
  }
}

/** Our own notes on an agreement stay with us. */
const agreementFor = <T extends { notes: string | null }>(u: AuthUser, a: T): T => (u.role === Role.UNIVERSITY_REP ? { ...a, notes: null } : a);

const date = (v?: string) => (v ? new Date(v) : undefined);

function addYears(d: Date, y: number) {
  const r = new Date(d);
  r.setUTCFullYear(r.getUTCFullYear() + y);
  return r;
}

@ApiTags('universities')
@Controller(`${API}/universities`)
@Can('catalogue.read')
export class UniversityController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly outbox: OutboxService,
  ) {}

  @Get()
  async list(@Query() q: UniversityQuery, @CurrentUser() u: AuthUser) {
    const where = {
      ...(q.waiting ? { submittedAt: { not: null } } : {}),
      ...(u.role === Role.UNIVERSITY_REP ? { id: u.universityId } : {}),
      ...(q.q ? { OR: [{ name: { contains: q.q, mode: 'insensitive' as const } }, { city: { contains: q.q, mode: 'insensitive' as const } }] } : {}),
    };
    const [items, total] = await Promise.all([
      this.prisma.university.findMany({
        where,
        orderBy: { name: 'asc' },
        skip: q.skip,
        take: q.pageSize,
        include: { _count: { select: { programs: true, agreements: true } } },
      }),
      this.prisma.university.count({ where }),
    ]);
    return toPage(items.map((x) => ownRemarks(x, u)), total, q);
  }

  /**
   * Inventory: how many scholarships are still left to award, split by length (4-year / 3-year / 2-year),
   * per university. Drives the "Scholarships Still Left To Be Awarded" dashboard card.
   */
  @Get('inventory')
  async inventory(@CurrentUser() u: AuthUser) {
    const programs = await this.prisma.scholarshipProgram.findMany({
      where: { status: { in: ['PUBLISHED', 'CLOSED', 'DRAFT'] }, ...(u.role === Role.UNIVERSITY_REP ? { universityId: u.universityId } : {}) },
      include: { university: { select: { id: true, name: true } } },
    });
    const byUni = new Map<string, { universityId: string; universityName: string; byDuration: Record<string, { total: number; awarded: number; reserved: number; left: number }> }>();
    const totals: Record<string, { total: number; awarded: number; reserved: number; left: number }> = {};
    for (const p of programs) {
      const key = `${p.durationYears}`;
      const row = byUni.get(p.universityId) ?? { universityId: p.universityId, universityName: p.university.name, byDuration: {} };
      const left = Math.max(0, p.seatsTotal - p.seatsAwarded - p.seatsReserved);
      for (const target of [row.byDuration, totals]) {
        const cell = (target[key] ??= { total: 0, awarded: 0, reserved: 0, left: 0 });
        cell.total += p.seatsTotal;
        cell.awarded += p.seatsAwarded;
        cell.reserved += p.seatsReserved;
        cell.left += left;
      }
      byUni.set(p.universityId, row);
    }
    const universities = [...byUni.values()]
      .map((r) => ({ ...r, totalLeft: Object.values(r.byDuration).reduce((s, c) => s + c.left, 0) }))
      .sort((a, b) => b.totalLeft - a.totalLeft);
    return {
      totals,
      totalLeft: Object.values(totals).reduce((s, c) => s + c.left, 0),
      totalAwarded: Object.values(totals).reduce((s, c) => s + c.awarded, 0),
      universities,
    };
  }

  @Get(':id')
  async get(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() u: AuthUser) {
    assertUniversityScope(u, id);
    const mou = can(u, 'partnerships.read');
    const uni = await this.prisma.university.findUnique({
      where: { id },
      include: {
        agreements: { orderBy: { effectiveDate: 'desc' } },
        allocations: { orderBy: { academicYear: 'desc' } },
        programs: { orderBy: { createdAt: 'desc' } },
      },
    });
    if (!uni) throw new NotFoundException({ message: 'University not found', code: 'NOT_FOUND' });
    return { ...ownRemarks(uni, u), agreements: mou ? uni.agreements.map((a) => agreementFor(u, a)) : [] };
  }

  @Can('catalogue.edit')
  @Post()
  async create(@Body() dto: CreateUniversityDto, @CurrentUser() u: AuthUser) {
    let slug = slugify(dto.shortName ? `${dto.shortName}-${dto.city ?? ''}` : dto.name);
    if (await this.prisma.university.findUnique({ where: { slug } })) slug = `${slug}-${Date.now().toString(36).slice(-4)}`;
    const { socialLinks, ...rest } = dto;
    const uni = await this.prisma.university.create({ data: { ...rest, ...(socialLinks ? { socialLinks: { ...socialLinks } } : {}), slug, status: 'DRAFT', ...prepared(null, u) } });
    await this.audit.log(u, { action: 'university.create', entityType: 'University', entityId: uni.id, after: uni });
    return uni;
  }

  @Can('catalogue.edit')
  @Patch(':id')
  async update(@Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdateUniversityDto, @CurrentUser() u: AuthUser) {
    // Taking a page down, and what goes on the homepage, is for people who may publish. Both apply at once.
    const { status, featured, contactName, contactEmail, contactPhone, ...page } = dto;
    if ((status !== undefined || featured !== undefined) && !can(u, 'catalogue.publish')) {
      throw new ForbiddenException({ message: 'Ask an admin to change this', code: 'FORBIDDEN' });
    }
    if (status === 'INACTIVE' && (await this.prisma.university.findUniqueOrThrow({ where: { id } })).status !== 'ACTIVE') {
      throw new ConflictException({ message: 'Only a public university can be taken down', code: 'NOT_PUBLIC' });
    }
    return this.savePage(id, page, u, 'university.update', { status, featured, contactName, contactEmail, contactPhone });
  }

  /**
   * Saves an edit. A university that is not public is changed directly. For a public one the edit waits, and the public
   * page stays as it is until a second person publishes it. `now` holds internal fields, which never wait.
   */
  private async savePage(id: string, dto: object, u: AuthUser, action: string, now: Prisma.UniversityUpdateInput = {}) {
    return this.prisma.$transaction(async (tx) => {
      const before = await tx.university.findUniqueOrThrow({ where: { id } });
      const page = Object.fromEntries(Object.entries(dto).filter(([, v]) => v !== undefined).map(([k, v]) => [k, k === 'socialLinks' && v ? { ...v } : v]));
      const edited = Object.keys(changesFrom(before, page)).length > 0;
      const draft = edited ? { ...page, ...prepared(before, u) } : {};
      const data = before.status === 'ACTIVE' || before.pendingChanges ? (Object.keys(page).length ? hold(before, page, u) : {}) : draft;
      const { count } = await tx.university.updateMany({ where: { id, updatedAt: before.updatedAt }, data: { ...now, ...data } as Prisma.UniversityUpdateManyMutationInput });
      if (count !== 1) throw stale();
      const uni = await tx.university.findUniqueOrThrow({ where: { id } });
      await this.audit.log(u, { action, entityType: 'University', entityId: id, before, after: uni }, tx);
      if (uni.submittedAt && !before.submittedAt) await tell(this.outbox, tx, 'APPROVAL_WAITING', uni.preparedByIds, u, { universityId: uni.id, kind: 'PAGE', reference: uni.name });
      return uni;
    });
  }

  /** Tells the people who publish that a draft is ready. */
  @Can('catalogue.edit', 'universities.profile')
  @Post(':id/submit')
  @HttpCode(200)
  async submit(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() u: AuthUser) {
    assertUniversityScope(u, id);
    return this.prisma.$transaction(async (tx) => {
      const { count } = await tx.university.updateMany({ where: { id, status: { not: 'ACTIVE' } }, data: { submittedById: u.id, submittedAt: new Date(), returnNote: null } });
      if (count !== 1) throw new ConflictException({ message: 'This university is already public. Edits to it are sent for approval by themselves.', code: 'ALREADY_PUBLIC' });
      await this.audit.log(u, { action: 'university.submit', entityType: 'University', entityId: id }, tx);
      const uni = await tx.university.findUniqueOrThrow({ where: { id } });
      await tell(this.outbox, tx, 'APPROVAL_WAITING', uni.preparedByIds, u, { universityId: uni.id, kind: 'PAGE', reference: uni.name });
      return uni;
    });
  }

  /** Second person: makes a draft public, or puts the waiting edits on the public page. */
  @Can('catalogue.publish')
  @Post(':id/publish')
  @HttpCode(200)
  async publish(@Param('id', ParseUUIDPipe) id: string, @Body() dto: PublishDto, @CurrentUser() u: AuthUser) {
    if (id === SAMPLE_UNIVERSITY_ID) throw new ConflictException({ message: 'This is sample data for the app stores. It is never published.', code: 'SAMPLE' });
    return this.prisma.$transaction(async (tx) => {
      const before = await tx.university.findUniqueOrThrow({ where: { id } });
      assertVersion(before, dto.version);
      if (before.status === 'ACTIVE' && !before.pendingChanges) throw new ConflictException({ message: 'There is nothing waiting to be published', code: 'NOTHING_WAITING' });
      const alone = assertSecondPerson(u, before.preparedByIds, dto.soloReason);
      const { count } = await tx.university.updateMany({
        where: { id, updatedAt: before.updatedAt },
        data: { ...((before.pendingChanges as object | null) ?? {}), ...NOTHING_WAITING, status: 'ACTIVE' },
      });
      if (count !== 1) throw stale();
      const uni = await tx.university.findUniqueOrThrow({ where: { id } });
      await this.audit.log(u, { action: 'university.publish', entityType: 'University', entityId: id, before, after: { ...uni, ...(alone ? { approvedAlone: alone } : {}) } }, tx);
      await tell(this.outbox, tx, 'APPROVED', before.preparedByIds, u, { universityId: uni.id, kind: 'PAGE', reference: uni.name });
      return uni;
    });
  }

  /** Second person: sends it back. Waiting edits to a public page are kept, so the editor can correct and resend them. */
  @Can('catalogue.publish')
  @Post(':id/return')
  @HttpCode(200)
  async sendBack(@Param('id', ParseUUIDPipe) id: string, @Body() dto: ReturnDto, @CurrentUser() u: AuthUser) {
    return this.prisma.$transaction(async (tx) => {
      const { count } = await tx.university.updateMany({ where: { id, submittedAt: { not: null } }, data: { submittedAt: null, submittedById: null, returnNote: dto.note } });
      if (count !== 1) throw new ConflictException({ message: 'Nothing is waiting for approval here. Reload the page.', code: 'NOTHING_WAITING' });
      await this.audit.log(u, { action: 'university.return', entityType: 'University', entityId: id, after: { note: dto.note } }, tx);
      const uni = await tx.university.findUniqueOrThrow({ where: { id } });
      await tell(this.outbox, tx, 'RETURNED', uni.preparedByIds, u, { universityId: uni.id, kind: 'PAGE', reference: uni.name });
      return uni;
    });
  }

  /** Public profile (logo, cover, gallery, details). Edited by staff and by the university's own login; edits to a public page wait for a second person. */
  @Can('catalogue.edit', 'universities.profile')
  @Patch(':id/profile')
  async updateProfile(@Param('id', ParseUUIDPipe) id: string, @Body() dto: UniversityProfileDto, @CurrentUser() u: AuthUser) {
    assertUniversityScope(u, id);
    return this.savePage(id, dto, u, 'university.profile.update');
  }

  // ---------------- Partnership agreements (MoUs & letters) ----------------

  @Can('partnerships.read')
  @Get(':id/agreements')
  async agreements(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() u: AuthUser) {
    assertUniversityScope(u, id);
    return (await this.prisma.partnershipAgreement.findMany({ where: { universityId: id }, orderBy: { effectiveDate: 'desc' } })).map((a) => agreementFor(u, a));
  }

  @Can('partnerships.manage')
  @Post(':id/agreements')
  async createAgreement(@Param('id', ParseUUIDPipe) id: string, @Body() dto: CreateAgreementDto, @CurrentUser() u: AuthUser) {
    await this.prisma.university.findUniqueOrThrow({ where: { id } });
    const effective = new Date(dto.effectiveDate);
    const a = await this.prisma.partnershipAgreement.create({
      data: {
        ...dto,
        universityId: id,
        signedDate: date(dto.signedDate),
        effectiveDate: effective,
        expiresAt: dto.termYears ? addYears(effective, dto.termYears) : undefined,
      },
    });
    await this.audit.log(u, { action: 'agreement.create', entityType: 'PartnershipAgreement', entityId: a.id, after: a });
    return a;
  }

  // ---------------- Annual allocations (Scholarship Transfer Letter) ----------------

  @Get(':id/allocations')
  async allocations(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() u: AuthUser) {
    assertUniversityScope(u, id);
    const rows = await this.prisma.scholarshipAllocation.findMany({
      where: { universityId: id },
      orderBy: { academicYear: 'desc' },
      include: { programs: { select: { id: true, name: true, seatsTotal: true, seatsAwarded: true, seatsReserved: true, durationYears: true, status: true } } },
    });
    return rows.map((a) => {
      const assigned = a.programs.filter((p) => p.status !== 'ARCHIVED').reduce((s, p) => s + p.seatsTotal, 0);
      const awarded = a.programs.reduce((s, p) => s + p.seatsAwarded, 0);
      return { ...a, capacity: a.totalSeats + a.rolledOverSeats, assignedToPrograms: assigned, awarded, unassigned: a.totalSeats + a.rolledOverSeats - assigned };
    });
  }

  @Can('partnerships.manage')
  @Post(':id/allocations')
  async createAllocation(@Param('id', ParseUUIDPipe) id: string, @Body() dto: CreateAllocationDto, @CurrentUser() u: AuthUser) {
    await this.prisma.university.findUniqueOrThrow({ where: { id } });
    const a = await this.prisma.scholarshipAllocation.create({
      data: {
        ...dto,
        universityId: id,
        valuationPerSeatAnnual: dto.valuationPerSeatAnnual !== undefined ? BigInt(dto.valuationPerSeatAnnual) : undefined,
      },
    });
    await this.audit.log(u, { action: 'allocation.create', entityType: 'ScholarshipAllocation', entityId: a.id, after: a });
    return a;
  }
}

@ApiTags('universities')
@Controller(API)
@Can('partnerships.manage')
export class AgreementAllocationController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  @Patch('agreements/:id')
  async updateAgreement(@Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdateAgreementDto, @CurrentUser() u: AuthUser) {
    const before = await this.prisma.partnershipAgreement.findUniqueOrThrow({ where: { id } });
    const effective = dto.effectiveDate ? new Date(dto.effectiveDate) : before.effectiveDate;
    const termYears = dto.termYears ?? before.termYears;
    const a = await this.prisma.partnershipAgreement.update({
      where: { id },
      data: {
        ...dto,
        signedDate: date(dto.signedDate),
        effectiveDate: dto.effectiveDate ? effective : undefined,
        expiresAt: termYears ? addYears(effective, termYears) : undefined,
      },
    });
    await this.audit.log(u, { action: 'agreement.update', entityType: 'PartnershipAgreement', entityId: id, before, after: a });
    return a;
  }

  @Patch('allocations/:id')
  async updateAllocation(@Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdateAllocationDto, @CurrentUser() u: AuthUser) {
    const before = await this.prisma.scholarshipAllocation.findUniqueOrThrow({ where: { id }, include: { programs: true } });
    if (before.status !== 'OPEN') throw new ConflictException({ message: 'Allocation is closed', code: 'ALLOCATION_CLOSED' });
    if (dto.totalSeats !== undefined) {
      const assigned = before.programs.filter((p) => p.status !== 'ARCHIVED').reduce((s, p) => s + p.seatsTotal, 0);
      if (dto.totalSeats + before.rolledOverSeats < assigned) {
        throw new ConflictException({ message: `Programs already use ${assigned} seats from this allocation`, code: 'SEATS_IN_USE' });
      }
    }
    const a = await this.prisma.scholarshipAllocation.update({
      where: { id },
      data: { ...dto, valuationPerSeatAnnual: dto.valuationPerSeatAnnual !== undefined ? BigInt(dto.valuationPerSeatAnnual) : undefined },
    });
    await this.audit.log(u, { action: 'allocation.update', entityType: 'ScholarshipAllocation', entityId: id, before, after: a });
    return a;
  }

  /**
   * Year-end close. Seats not awarded are either forfeited or rolled into the next academic
   * year's allocation, according to the allocation's rolloverPolicy.
   */
  @Post('allocations/:id/close')
  @HttpCode(200)
  async closeAllocation(@Param('id', ParseUUIDPipe) id: string, @Body() body: { nextAcademicYear?: string }, @CurrentUser() u: AuthUser) {
    const a = await this.prisma.scholarshipAllocation.findUniqueOrThrow({ where: { id }, include: { programs: true } });
    if (a.status !== 'OPEN') throw new ConflictException({ message: 'Allocation already closed', code: 'ALLOCATION_CLOSED' });
    if (a.programs.some((p) => p.seatsReserved > 0)) {
      throw new ConflictException({ message: 'Some seats are still pending agreement signatures', code: 'SEATS_PENDING' });
    }
    const awarded = a.programs.reduce((s, p) => s + p.seatsAwarded, 0);
    const unused = Math.max(0, a.totalSeats + a.rolledOverSeats - awarded);
    const [startY] = a.academicYear.split('-').map(Number);
    const nextYear = body?.nextAcademicYear ?? `${startY + 1}-${String((startY + 2) % 100).padStart(2, '0')}`;
    if (!/^\d{4}-\d{2}$/.test(nextYear)) throw new BadRequestException({ message: 'Invalid next academic year' });

    return this.prisma.$transaction(async (tx) => {
      let rolledTo: string | null = null;
      if (a.rolloverPolicy === 'ROLLOVER' && unused > 0) {
        const next = await tx.scholarshipAllocation.upsert({
          where: { universityId_academicYear: { universityId: a.universityId, academicYear: nextYear } },
          update: { rolledOverSeats: { increment: unused } },
          create: {
            universityId: a.universityId,
            agreementId: a.agreementId,
            academicYear: nextYear,
            totalSeats: 0,
            rolledOverSeats: unused,
            rolloverPolicy: a.rolloverPolicy,
            valuationPerSeatAnnual: a.valuationPerSeatAnnual,
            valuationCurrency: a.valuationCurrency,
            notes: `Created by rollover from ${a.academicYear}`,
          },
        });
        rolledTo = next.id;
      }
      await tx.scholarshipProgram.updateMany({ where: { allocationId: id, status: 'PUBLISHED' }, data: { status: 'CLOSED' } });
      const closed = await tx.scholarshipAllocation.update({
        where: { id },
        data: {
          status: 'CLOSED',
          closedAt: new Date(),
          forfeitedSeats: a.rolloverPolicy === 'FORFEIT' ? unused : 0,
          rolledToAllocationId: rolledTo,
        },
      });
      await this.audit.log(u, { action: 'allocation.close', entityType: 'ScholarshipAllocation', entityId: id, after: { awarded, unused, policy: a.rolloverPolicy, rolledTo } }, tx);
      return { ...closed, awarded, unused };
    });
  }
}

export { STAFF_ROLES };
