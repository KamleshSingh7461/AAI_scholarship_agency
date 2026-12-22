import { BadRequestException, ConflictException, ForbiddenException, Inject, Injectable, NotFoundException } from '@nestjs/common';
import { randomInt } from 'node:crypto';
import {
  canonicalSport,
  courseList,
  convert,
  Events,
  quoteFee,
  Role,
  type Currency,
  type FeeConfig,
} from '@aci/contracts';
import { APP_CONFIG, assertSecondPerson, AuditService, OutboxService, type AuthUser } from '@aci/nest-common';
import type { UniversityConfig } from './config';
import { PrismaService } from './prisma.service';
import { FxClient } from './fx.client';
import type { CreateProgramDto, PublishDto, UpdateProgramDto } from './dto';
import { assertVersion, changesFrom, hold, NOTHING_WAITING, prepared, stale, tell } from './second-person';
import type { Prisma, ScholarshipProgram, University } from './generated/prisma';

const aboutProgram = (p: ScholarshipProgram) => ({ universityId: p.universityId, kind: 'SCHOLARSHIP' as const, reference: p.name });

const n = (v: bigint | number | null | undefined) => Number(v ?? 0);

export function slugify(s: string): string {
  return s
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 80);
}

/** Per-year value components that form part of the award (anything the student pays is excluded). */
export function programValue(p: ScholarshipProgram) {
  const part = (amount: bigint, bearer: string) => (bearer === 'STUDENT' ? 0 : n(amount));
  const tuition = part(p.tuitionPerYear, p.tuitionBorneBy);
  const room = part(p.roomPerYear, p.roomBorneBy);
  const food = part(p.foodPerYear, p.foodBorneBy);
  const other = part(p.otherPerYear, p.otherBorneBy);
  const annual = tuition + room + food + other;
  return {
    currency: p.currency as Currency,
    tuitionPerYear: tuition,
    roomPerYear: room,
    foodPerYear: food,
    otherPerYear: other,
    annualValue: annual,
    totalValue: annual * p.durationYears,
    universityFundedAnnual:
      (p.tuitionBorneBy === 'UNIVERSITY' ? tuition : 0) +
      (p.roomBorneBy === 'UNIVERSITY' ? room : 0) +
      (p.foodBorneBy === 'UNIVERSITY' ? food : 0) +
      (p.otherBorneBy === 'UNIVERSITY' ? other : 0),
    companyFundedAnnual:
      (p.tuitionBorneBy === 'COMPANY' ? tuition : 0) +
      (p.roomBorneBy === 'COMPANY' ? room : 0) +
      (p.foodBorneBy === 'COMPANY' ? food : 0) +
      (p.otherBorneBy === 'COMPANY' ? other : 0),
  };
}

export function feeConfig(p: ScholarshipProgram): FeeConfig {
  return {
    feeType: p.feeType as FeeConfig['feeType'],
    feeFlatInr: n(p.feeFlatInr),
    feePercentBps: p.feePercentBps,
    feePercentBase: p.feePercentBase as FeeConfig['feePercentBase'],
    feeMinInr: n(p.feeMinInr),
    feeMaxInr: n(p.feeMaxInr),
    taxBps: p.taxBps,
  };
}

export function isOpen(p: ScholarshipProgram, now = new Date()): boolean {
  if (p.status !== 'PUBLISHED') return false;
  if (p.applicationOpensAt && p.applicationOpensAt > now) return false;
  if (p.applicationClosesAt && p.applicationClosesAt < now) return false;
  return p.seatsReserved + p.seatsAwarded < p.seatsTotal;
}

@Injectable()
export class ProgramService {
  constructor(
    @Inject(APP_CONFIG) private readonly config: UniversityConfig,
    private readonly prisma: PrismaService,
    private readonly fx: FxClient,
    private readonly audit: AuditService,
    private readonly outbox: OutboxService,
  ) {}

  /** Full representation incl. computed values in native currency, INR and USD, plus the fee quote. */
  async present(p: ScholarshipProgram & { university?: University | null }, rate4?: number) {
    const r = rate4 ?? (await this.fx.usdInrRate4());
    const v = programValue(p);
    const toInr = (x: number) => convert(x, v.currency, 'INR', r);
    const toUsd = (x: number) => convert(x, v.currency, 'USD', r);
    const fee = quoteFee(feeConfig(p), { annualValue: v.annualValue, totalValue: v.totalValue, currency: v.currency }, r);
    return {
      ...p,
      value: {
        ...v,
        inr: { annualValue: toInr(v.annualValue), totalValue: toInr(v.totalValue), tuitionPerYear: toInr(v.tuitionPerYear), roomPerYear: toInr(v.roomPerYear), foodPerYear: toInr(v.foodPerYear), otherPerYear: toInr(v.otherPerYear) },
        usd: { annualValue: toUsd(v.annualValue), totalValue: toUsd(v.totalValue) },
        usdInrRate4: r,
      },
      fee,
      /** Admin fee the athlete pays only if awarded: a share of the total scholarship value (INR estimate). */
      agencyFee: { bps: this.config.env.AGENCY_FEE_BPS, taxBps: this.config.env.AGENCY_FEE_TAX_BPS, estimateInr: Math.round((toInr(v.totalValue) * this.config.env.AGENCY_FEE_BPS) / 10000) },
      seatsLeft: Math.max(0, p.seatsTotal - p.seatsReserved - p.seatsAwarded),
      isOpen: isOpen(p),
    };
  }

  private computeTuition(full: number, bps: number): bigint {
    return BigInt(Math.round((full * bps) / 10000));
  }

  private async assertAllocationCapacity(allocationId: string, seatsDelta: number, excludeProgramId?: string) {
    const alloc = await this.prisma.scholarshipAllocation.findUnique({ where: { id: allocationId }, include: { programs: true } });
    if (!alloc) throw new BadRequestException({ message: 'Allocation not found', code: 'ALLOCATION_NOT_FOUND' });
    if (alloc.status !== 'OPEN') throw new ConflictException({ message: 'This allocation is closed', code: 'ALLOCATION_CLOSED' });
    const used = alloc.programs.filter((p) => p.id !== excludeProgramId && p.status !== 'ARCHIVED').reduce((s, p) => s + p.seatsTotal, 0);
    const capacity = alloc.totalSeats + alloc.rolledOverSeats;
    if (used + seatsDelta > capacity) {
      throw new ConflictException({
        message: `The ${alloc.academicYear} allocation has ${capacity - used} seats left to assign to programs`,
        code: 'ALLOCATION_EXCEEDED',
      });
    }
    return alloc;
  }

  async create(dto: CreateProgramDto, actor: AuthUser) {
    this.assertMayPromise(actor, null, dto);
    // The application fee no longer exists; nobody outside our team may set one.
    if (actor.role === Role.UNIVERSITY_REP) for (const k of Object.keys(dto)) if (k.startsWith('fee') || k === 'taxBps') delete (dto as unknown as Record<string, unknown>)[k];
    const uni = await this.prisma.university.findUnique({ where: { id: dto.universityId } });
    if (!uni) throw new BadRequestException({ message: 'University not found', code: 'UNIVERSITY_NOT_FOUND' });
    if (dto.allocationId) {
      const alloc = await this.assertAllocationCapacity(dto.allocationId, dto.seatsTotal);
      if (alloc.universityId !== dto.universityId) throw new BadRequestException({ message: 'Allocation belongs to another university' });
    }
    const code = `${(uni.shortName ?? uni.name).replace(/[^A-Za-z]/g, '').slice(0, 5).toUpperCase()}-${dto.durationYears}Y-${dto.academicYear.slice(2, 4)}${dto.academicYear.slice(5, 7)}-${randomInt(100, 999)}`;
    const slug = `${slugify(uni.shortName ?? uni.name)}-${slugify(dto.name)}-${code.slice(-3)}`;
    const p = await this.prisma.scholarshipProgram.create({
      data: {
        ...(this.mapDto(dto) as Prisma.ScholarshipProgramUncheckedCreateInput),
        universityId: dto.universityId,
        allocationId: dto.allocationId,
        name: dto.name,
        durationYears: dto.durationYears,
        academicYear: dto.academicYear,
        seatsTotal: dto.seatsTotal,
        code,
        slug,
        createdById: actor.id,
        ...prepared(null, actor),
      },
      include: { university: true },
    });
    await this.audit.log(actor, { action: 'program.create', entityType: 'ScholarshipProgram', entityId: p.id, after: p });
    return this.present(p);
  }

  /** A draft is changed directly. Once athletes have seen it, an edit waits until a second person publishes it. */
  async update(id: string, dto: UpdateProgramDto, actor: AuthUser) {
    const before = await this.prisma.scholarshipProgram.findUnique({ where: { id } });
    if (!before) throw new NotFoundException({ message: 'Program not found', code: 'NOT_FOUND' });
    if (before.status === 'ARCHIVED') throw new ConflictException({ message: 'This scholarship is archived', code: 'ARCHIVED' });
    if (dto.eligibleSports) dto.eligibleSports = [...new Set(dto.eligibleSports.map(canonicalSport).filter((s): s is string => !!s))];
    // Fields of the application fee, which no longer exists: older clients still send them.
    const asked = Object.fromEntries(Object.entries(dto).filter(([k]) => !k.startsWith('fee') && k !== 'taxBps')) as UpdateProgramDto;
    this.assertMayPromise(actor, before, asked);
    const isPublic = before.status === 'PUBLISHED' || !!before.publishedAt;
    const waiting = isPublic ? { ...((before.pendingChanges as object | null) ?? {}), ...asked } : asked;
    await this.assertUpdate(before, changesFrom(before, waiting) as UpdateProgramDto);
    const p = await this.prisma.$transaction(async (tx) => {
      const edited = Object.keys(changesFrom(before, asked)).length > 0;
      const data = isPublic ? hold(before, asked, actor) : { ...this.updateData(before, asked), ...(edited ? prepared(before, actor) : {}) };
      const { count } = await tx.scholarshipProgram.updateMany({ where: { id, updatedAt: before.updatedAt }, data: data as Prisma.ScholarshipProgramUncheckedUpdateManyInput });
      if (count !== 1) throw stale();
      const after = await tx.scholarshipProgram.findUniqueOrThrow({ where: { id }, include: { university: true } });
      await this.audit.log(actor, { action: isPublic ? 'program.update_waiting' : 'program.update', entityType: 'ScholarshipProgram', entityId: id, before, after }, tx);
      if (after.submittedAt && !before.submittedAt) await tell(this.outbox, tx, 'APPROVAL_WAITING', after.preparedByIds, actor, aboutProgram(after));
      return after;
    });
    return this.present(p);
  }

  /** A university proposes what it gives itself. Money from us is only promised by our own team. */
  private assertMayPromise(actor: AuthUser, before: ScholarshipProgram | null, dto: UpdateProgramDto) {
    if (actor.role !== Role.UNIVERSITY_REP) return;
    const was = { ...(before ?? {}), ...((before?.pendingChanges as object | null) ?? {}) } as Record<string, unknown>;
    const next = { ...was, ...Object.fromEntries(Object.entries(dto).filter(([, v]) => v !== undefined)) } as Record<string, unknown>;
    for (const [bearer, amount] of [['tuitionBorneBy', 'tuitionFullPerYear'], ['roomBorneBy', 'roomPerYear'], ['foodBorneBy', 'foodPerYear'], ['otherBorneBy', 'otherPerYear']]) {
      const ours = (next[bearer] ?? (bearer === 'roomBorneBy' || bearer === 'foodBorneBy' ? 'COMPANY' : null)) === 'COMPANY' && Number(next[amount] ?? 0) > 0;
      const same = was[bearer] === next[bearer] && Number(was[amount] ?? 0) === Number(next[amount] ?? 0);
      if (ours && !same) throw new ForbiddenException({ message: 'Only Alumni Connect India can add costs that it pays itself. Choose University or Student, or ask us.', code: 'COMPANY_COST' });
    }
  }

  private updateData(before: ScholarshipProgram, dto: UpdateProgramDto): Prisma.ScholarshipProgramUncheckedUpdateManyInput {
    return {
      ...(this.mapDto({ ...before, ...dto } as any) as Prisma.ScholarshipProgramUncheckedUpdateManyInput),
      name: dto.name,
      allocationId: dto.allocationId,
      durationYears: dto.durationYears,
      academicYear: dto.academicYear,
      seatsTotal: dto.seatsTotal,
    };
  }

  /** `dto` holds only what differs from the live scholarship. Checked when saved and again when published. */
  private async assertUpdate(before: ScholarshipProgram, dto: UpdateProgramDto) {
    const id = before.id;
    const committed = before.seatsReserved + before.seatsAwarded;
    if (dto.seatsTotal !== undefined && dto.seatsTotal < committed) {
      throw new ConflictException({ message: `Cannot reduce seats below ${committed} already reserved/awarded`, code: 'SEATS_IN_USE' });
    }
    // Once anyone holds or has been awarded a seat, the valuation terms are frozen (they are in signed agreements).
    const valuationKeys = ['currency', 'tuitionFullPerYear', 'tuitionCoverageBps', 'roomPerYear', 'foodPerYear', 'otherPerYear', 'durationYears', 'tuitionBorneBy', 'roomBorneBy', 'foodBorneBy', 'otherBorneBy'];
    if (committed > 0 && valuationKeys.some((k) => (dto as any)[k] !== undefined)) {
      throw new ConflictException({ message: 'Scholarship value and duration cannot change after seats are reserved or awarded. Create a new program instead.', code: 'VALUATION_FROZEN' });
    }
    const allocationId = dto.allocationId ?? before.allocationId;
    if (allocationId && (dto.seatsTotal !== undefined || dto.allocationId)) {
      const alloc = await this.assertAllocationCapacity(allocationId, dto.seatsTotal ?? before.seatsTotal, id);
      if (alloc.universityId !== before.universityId) throw new BadRequestException({ message: 'Allocation belongs to another university', code: 'WRONG_UNIVERSITY' });
    }
  }

  /** Tells the people who publish that a draft is ready. */
  async submit(id: string, actor: AuthUser) {
    const p = await this.prisma.$transaction(async (tx) => {
      const { count } = await tx.scholarshipProgram.updateMany({ where: { id, status: 'DRAFT' }, data: { submittedById: actor.id, submittedAt: new Date(), returnNote: null } });
      if (count !== 1) throw new ConflictException({ message: 'Only a draft can be sent for approval. Edits to a published scholarship are sent by themselves.', code: 'NOT_DRAFT' });
      await this.audit.log(actor, { action: 'program.submit', entityType: 'ScholarshipProgram', entityId: id }, tx);
      const after = await tx.scholarshipProgram.findUniqueOrThrow({ where: { id }, include: { university: true } });
      await tell(this.outbox, tx, 'APPROVAL_WAITING', after.preparedByIds, actor, aboutProgram(after));
      return after;
    });
    return this.present(p);
  }

  /** Second person: sends it back. Waiting edits are kept, so the editor can correct and resend them. */
  async sendBack(id: string, note: string, actor: AuthUser) {
    const p = await this.prisma.$transaction(async (tx) => {
      const { count } = await tx.scholarshipProgram.updateMany({ where: { id, submittedAt: { not: null } }, data: { submittedAt: null, submittedById: null, returnNote: note } });
      if (count !== 1) throw new ConflictException({ message: 'Nothing is waiting for approval here. Reload the page.', code: 'NOTHING_WAITING' });
      await this.audit.log(actor, { action: 'program.return', entityType: 'ScholarshipProgram', entityId: id, after: { note } }, tx);
      const after = await tx.scholarshipProgram.findUniqueOrThrow({ where: { id }, include: { university: true } });
      await tell(this.outbox, tx, 'RETURNED', after.preparedByIds, actor, aboutProgram(after));
      return after;
    });
    return this.present(p);
  }

  /** Second person: publishes a draft, reopens a closed scholarship, or puts the waiting edits live. */
  async publish(id: string, dto: PublishDto, actor: AuthUser) {
    const p = await this.prisma.scholarshipProgram.findUnique({ where: { id }, include: { university: true } });
    if (!p) throw new NotFoundException({ message: 'Program not found', code: 'NOT_FOUND' });
    assertVersion(p, dto.version);
    if (p.status === 'ARCHIVED') throw new ConflictException({ message: 'This scholarship is archived', code: 'ARCHIVED' });
    if (p.status === 'PUBLISHED' && !p.pendingChanges) throw new ConflictException({ message: 'There is nothing waiting to be published', code: 'NOTHING_WAITING' });
    const changes = (p.pendingChanges ?? {}) as UpdateProgramDto;
    await this.assertUpdate(p, changes);
    const data = this.updateData(p, changes);
    const next = { ...p, ...Object.fromEntries(Object.entries(data).filter(([, v]) => v !== undefined)) } as ScholarshipProgram;
    if (programValue(next).annualValue <= 0) throw new BadRequestException({ message: 'Set the scholarship value before publishing', code: 'VALUE_REQUIRED' });
    if (p.university.status !== 'ACTIVE') throw new ConflictException({ message: 'Publish the university first', code: 'UNIVERSITY_INACTIVE' });
    const noAllocation = dto.noAllocationReason?.trim() ?? '';
    if (!p.publishedAt && !next.allocationId && noAllocation.length < 10) {
      throw new BadRequestException({ message: 'Choose the seat allocation this comes from, or write why there is none', code: 'ALLOCATION_REQUIRED' });
    }
    const alone = assertSecondPerson(actor, p.preparedByIds, dto.soloReason);
    const updated = await this.prisma.$transaction(async (tx) => {
      const { count } = await tx.scholarshipProgram.updateMany({
        where: { id, updatedAt: p.updatedAt },
        data: { ...data, ...NOTHING_WAITING, status: 'PUBLISHED', publishedAt: p.publishedAt ?? new Date() },
      });
      if (count !== 1) throw stale();
      const after = await tx.scholarshipProgram.findUniqueOrThrow({ where: { id }, include: { university: true } });
      if (p.status !== 'PUBLISHED') await this.outbox.add(tx, Events.ProgramPublished, { programId: id, universityId: p.universityId, name: after.name });
      await this.audit.log(
        actor,
        {
          action: 'program.published',
          entityType: 'ScholarshipProgram',
          entityId: id,
          before: { status: p.status, preparedByIds: p.preparedByIds },
          after: { status: 'PUBLISHED', changes, ...(noAllocation && !next.allocationId ? { noAllocationReason: noAllocation } : {}), ...(alone ? { approvedAlone: alone } : {}) },
        },
        tx,
      );
      await tell(this.outbox, tx, 'APPROVED', p.preparedByIds, actor, aboutProgram(after));
      return after;
    });
    return this.present(updated);
  }

  private mapDto(d: Partial<CreateProgramDto> & Record<string, any>): Prisma.ScholarshipProgramUncheckedUpdateInput {
    const big = (v: any) => (v === undefined || v === null ? undefined : BigInt(v));
    const date = (v: any) => (v ? new Date(v) : v === null ? null : undefined);
    const out: Prisma.ScholarshipProgramUncheckedUpdateInput = {
      description: d.description,
      scholarshipType: d.scholarshipType,
      coverageType: d.coverageType,
      intakeDate: date(d.intakeDate),
      applicationOpensAt: date(d.applicationOpensAt),
      applicationClosesAt: date(d.applicationClosesAt),
      // Shared catalogue names, de-duplicated, so athletes' primary sports match them.
      eligibleSports: d.eligibleSports && [...new Set(d.eligibleSports.map(canonicalSport).filter(Boolean))],
      eligibilityCriteria: d.eligibilityCriteria,
      minAge: d.minAge,
      maxAge: d.maxAge,
      genderEligibility: d.genderEligibility,
      courses: d.courses && courseList(d.courses),
      currency: d.currency,
      tuitionFullPerYear: big(d.tuitionFullPerYear),
      tuitionCoverageBps: d.tuitionCoverageBps,
      roomPerYear: big(d.roomPerYear),
      foodPerYear: big(d.foodPerYear),
      otherPerYear: big(d.otherPerYear),
      otherCostsNote: d.otherCostsNote,
      tuitionBorneBy: d.tuitionBorneBy,
      roomBorneBy: d.roomBorneBy,
      foodBorneBy: d.foodBorneBy,
      otherBorneBy: d.otherBorneBy,
      // No application fee any more: athletes pay only the admin fee (AGENCY_FEE_BPS of the total value) once awarded.
      // Fee fields sent by older clients are ignored and stored as "no fee".
      feeType: 'NONE',
      feeFlatInr: 0n,
      feePercentBps: 0,
      feeMinInr: 0n,
      feeMaxInr: 0n,
      feeRefundableOnRejection: false,
    };
    if (d.tuitionFullPerYear !== undefined && d.tuitionCoverageBps !== undefined) {
      out.tuitionPerYear = this.computeTuition(Number(d.tuitionFullPerYear), Number(d.tuitionCoverageBps));
    }
    return out;
  }

  /** Taking a scholarship down needs one person. Putting one up goes through publish(). */
  async setStatus(id: string, status: 'CLOSED' | 'ARCHIVED', actor: AuthUser) {
    const p = await this.prisma.scholarshipProgram.findUnique({ where: { id }, include: { university: true } });
    if (!p) throw new NotFoundException({ message: 'Program not found', code: 'NOT_FOUND' });
    if (status === 'ARCHIVED' && p.seatsReserved > 0) {
      throw new ConflictException({ message: 'Program has reserved seats pending signature', code: 'SEATS_IN_USE' });
    }
    const updated = await this.prisma.$transaction(async (tx) => {
      const u = await tx.scholarshipProgram.update({
        where: { id },
        data: { status },
        include: { university: true },
      });
      await this.audit.log(actor, { action: `program.${status.toLowerCase()}`, entityType: 'ScholarshipProgram', entityId: id, before: { status: p.status }, after: { status } }, tx);
      return u;
    });
    return this.present(updated);
  }
}
