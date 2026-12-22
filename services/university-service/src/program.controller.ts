import { Body, Controller, Get, HttpCode, NotFoundException, Param, ParseUUIDPipe, Patch, Post, Query } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { Role } from '@aci/contracts';
import { API, Can, CurrentUser, Internal, Public, toPage, type AuthUser } from '@aci/nest-common';
import { PrismaService } from './prisma.service';
import { isOpen, programValue, ProgramService } from './program.service';
import { SeatService } from './seat.service';
import { FxClient } from './fx.client';
import { CatalogQuery, CreateProgramDto, ProgramQuery, PublishDto, ReturnDto, SeatDto, UpdateProgramDto } from './dto';
import { assertUniversityScope } from './university.controller';
import { ownRemarks } from './second-person';
import type { Prisma } from './generated/prisma';

/** The admin fee is between us and the athlete: a university's login does not get it. */
function seenBy<T extends { agencyFee: unknown }>(u: AuthUser, p: T): Omit<T, 'agencyFee'> {
  if (u.role !== Role.UNIVERSITY_REP) return p;
  const { agencyFee, ...rest } = p;
  return rest;
}

@ApiTags('programs (staff)')
@Controller(`${API}/programs`)
@Can('catalogue.read')
export class ProgramController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly programs: ProgramService,
    private readonly fx: FxClient,
  ) {}

  private async assertOwn(id: string, u: AuthUser) {
    const p = await this.prisma.scholarshipProgram.findUnique({ where: { id }, select: { universityId: true } });
    if (!p) throw new NotFoundException({ message: 'Program not found', code: 'NOT_FOUND' });
    assertUniversityScope(u, p.universityId);
  }

  @Get()
  async list(@Query() q: ProgramQuery, @CurrentUser() u: AuthUser) {
    const where: Prisma.ScholarshipProgramWhereInput = {
      ...(u.role === Role.UNIVERSITY_REP ? { universityId: u.universityId } : q.universityId ? { universityId: q.universityId } : {}),
      ...(q.status ? { status: q.status } : { status: { not: 'ARCHIVED' } }),
      ...(q.waiting ? { submittedAt: { not: null } } : {}),
      ...(q.durationYears ? { durationYears: q.durationYears } : {}),
      ...(q.sport ? { eligibleSports: { has: q.sport } } : {}),
      ...(q.q ? { OR: [{ name: { contains: q.q, mode: 'insensitive' } }, { code: { contains: q.q, mode: 'insensitive' } }] } : {}),
    };
    const [items, total, rate] = await Promise.all([
      this.prisma.scholarshipProgram.findMany({ where, include: { university: true }, orderBy: { createdAt: 'desc' }, skip: q.skip, take: q.pageSize }),
      this.prisma.scholarshipProgram.count({ where }),
      this.fx.usdInrRate4(),
    ]);
    return toPage(await Promise.all(items.map(async (p) => seenBy(u, await this.programs.present(ownRemarks(p, u), rate)))), total, q);
  }

  @Get(':id')
  async get(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() u: AuthUser) {
    const p = await this.prisma.scholarshipProgram.findUnique({ where: { id }, include: { university: true, allocation: true } });
    if (!p) throw new NotFoundException({ message: 'Program not found', code: 'NOT_FOUND' });
    assertUniversityScope(u, p.universityId);
    return seenBy(u, await this.programs.present(ownRemarks(p, u)));
  }

  /** Our team for any university; a university's own people propose for theirs. Either way a second person of ours publishes it. */
  @Can('catalogue.edit', 'catalogue.propose')
  @Post()
  async create(@Body() dto: CreateProgramDto, @CurrentUser() u: AuthUser) {
    assertUniversityScope(u, dto.universityId);
    return seenBy(u, await this.programs.create(dto, u));
  }

  @Can('catalogue.edit', 'catalogue.propose')
  @Patch(':id')
  async update(@Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdateProgramDto, @CurrentUser() u: AuthUser) {
    await this.assertOwn(id, u);
    return seenBy(u, await this.programs.update(id, dto, u));
  }

  @Can('catalogue.publish')
  @Post(':id/publish')
  @HttpCode(200)
  publish(@Param('id', ParseUUIDPipe) id: string, @Body() dto: PublishDto, @CurrentUser() u: AuthUser) {
    return this.programs.publish(id, dto, u);
  }

  /** Tells the people who publish that a draft is ready. */
  @Can('catalogue.edit', 'catalogue.propose')
  @Post(':id/submit')
  @HttpCode(200)
  async submit(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() u: AuthUser) {
    await this.assertOwn(id, u);
    return seenBy(u, await this.programs.submit(id, u));
  }

  /** Second person: sends a draft or a waiting edit back with what has to change. */
  @Can('catalogue.publish')
  @Post(':id/return')
  @HttpCode(200)
  sendBack(@Param('id', ParseUUIDPipe) id: string, @Body() dto: ReturnDto, @CurrentUser() u: AuthUser) {
    return this.programs.sendBack(id, dto.note, u);
  }

  @Can('catalogue.publish')
  @Post(':id/close')
  @HttpCode(200)
  close(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() u: AuthUser) {
    return this.programs.setStatus(id, 'CLOSED', u);
  }

  @Can('catalogue.publish')
  @Post(':id/archive')
  @HttpCode(200)
  archive(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() u: AuthUser) {
    return this.programs.setStatus(id, 'ARCHIVED', u);
  }
}

/** Public catalog for the landing page and student portal. Values shown in INR. */
@ApiTags('catalog (public)')
@Controller(`${API}/catalog`)
@Public()
export class CatalogController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly programs: ProgramService,
    private readonly fx: FxClient,
  ) {}

  private publicView(p: Awaited<ReturnType<ProgramService['present']>>) {
    return {
      id: p.id,
      slug: p.slug,
      code: p.code,
      name: p.name,
      description: p.description,
      scholarshipType: p.scholarshipType,
      coverageType: p.coverageType,
      tuitionCoverageBps: p.tuitionCoverageBps,
      durationYears: p.durationYears,
      academicYear: p.academicYear,
      intakeDate: p.intakeDate,
      applicationOpensAt: p.applicationOpensAt,
      applicationClosesAt: p.applicationClosesAt,
      eligibleSports: p.eligibleSports,
      eligibilityCriteria: p.eligibilityCriteria,
      minAge: p.minAge,
      maxAge: p.maxAge,
      genderEligibility: p.genderEligibility,
      courses: p.courses,
      otherCostsNote: p.otherCostsNote,
      benefitsInr: p.value.inr,
      bearers: { tuition: p.tuitionBorneBy, room: p.roomBorneBy, food: p.foodBorneBy, other: p.otherBorneBy },
      fee: p.fee,
      feeRefundableOnRejection: p.feeRefundableOnRejection,
      agencyFee: p.agencyFee,
      seatsLeft: p.seatsLeft,
      seatsTotal: p.seatsTotal,
      isOpen: p.isOpen,
      university: p.university
        ? { id: p.university.id, slug: p.university.slug, name: p.university.name, shortName: p.university.shortName, city: p.university.city, state: p.university.state, logoUrl: p.university.logoUrl, website: p.university.website }
        : null,
    };
  }

  @Get('programs')
  async list(@Query() q: CatalogQuery) {
    const where: Prisma.ScholarshipProgramWhereInput = {
      status: 'PUBLISHED',
      university: { status: 'ACTIVE', ...(q.university ? { OR: [{ slug: q.university }, { name: { contains: q.university, mode: 'insensitive' } }] } : {}) },
      ...(q.durationYears ? { durationYears: q.durationYears } : {}),
      ...(q.sport ? { OR: [{ eligibleSports: { has: q.sport } }, { eligibleSports: { isEmpty: true } }] } : {}),
      ...(q.q ? { AND: [{ OR: [{ name: { contains: q.q, mode: 'insensitive' } }, { university: { name: { contains: q.q, mode: 'insensitive' } } }] }] } : {}),
    };
    const [items, total, rate] = await Promise.all([
      this.prisma.scholarshipProgram.findMany({ where, include: { university: true }, orderBy: [{ applicationClosesAt: 'asc' }, { createdAt: 'desc' }], skip: q.skip, take: q.pageSize }),
      this.prisma.scholarshipProgram.count({ where }),
      this.fx.usdInrRate4(),
    ]);
    const presented = await Promise.all(items.map((p) => this.programs.present(p, rate)));
    return toPage(presented.map((p) => this.publicView(p)), total, q);
  }

  @Get('programs/:slug')
  async get(@Param('slug') slug: string) {
    const p = await this.prisma.scholarshipProgram.findFirst({
      // A closed one that was never published was made for a single athlete: it has no public page of its own.
      where: { OR: [{ slug, publishedAt: { not: null } }, ...(/^[0-9a-f-]{36}$/.test(slug) ? [{ id: slug }] : [])], status: { in: ['PUBLISHED', 'CLOSED'] } },
      include: { university: true },
    });
    if (!p) throw new NotFoundException({ message: 'Scholarship not found', code: 'NOT_FOUND' });
    return this.publicView(await this.programs.present(p));
  }

  @Get('universities')
  async universities() {
    const rows = await this.prisma.university.findMany({
      where: { status: 'ACTIVE' },
      orderBy: [{ featured: 'desc' }, { name: 'asc' }],
      select: {
        id: true, name: true, shortName: true, slug: true, city: true, state: true, logoUrl: true, coverImageUrl: true, tagline: true,
        website: true, featured: true, sportsOffered: true, establishedYear: true,
        _count: { select: { programs: { where: { status: 'PUBLISHED' } } } },
      },
    });
    return rows.map(({ _count, ...u }) => ({ ...u, openPrograms: _count.programs }));
  }

  /** Public university profile (no internal contacts, agreements or money terms). */
  @Get('universities/:slug')
  async university(@Param('slug') slug: string) {
    const u = await this.prisma.university.findFirst({
      where: { status: 'ACTIVE', OR: [{ slug }, ...(/^[0-9a-f-]{36}$/.test(slug) ? [{ id: slug }] : [])] },
      select: {
        id: true, name: true, shortName: true, slug: true, city: true, state: true, country: true, website: true, description: true,
        logoUrl: true, coverImageUrl: true, tagline: true, establishedYear: true, accreditations: true, address: true,
        publicEmail: true, publicPhone: true, highlights: true, facilities: true, sportsOffered: true, galleryUrls: true, socialLinks: true, featured: true,
        _count: { select: { programs: { where: { status: 'PUBLISHED' } } } },
      },
    });
    if (!u) throw new NotFoundException({ message: 'University not found', code: 'NOT_FOUND' });
    const { _count, ...rest } = u;
    return { ...rest, openPrograms: _count.programs };
  }

  /** Headline numbers for the landing page. */
  @Get('stats')
  async stats() {
    const [programs, universities, rate] = await Promise.all([
      this.prisma.scholarshipProgram.findMany({ where: { status: 'PUBLISHED', university: { status: 'ACTIVE' } } }),
      this.prisma.university.count({ where: { status: 'ACTIVE' } }),
      this.fx.usdInrRate4(),
    ]);
    let seatsLeft = 0;
    let valueInr = 0;
    const sports = new Set<string>();
    for (const p of programs) {
      const left = Math.max(0, p.seatsTotal - p.seatsAwarded - p.seatsReserved);
      seatsLeft += left;
      const v = programValue(p);
      valueInr += left * (v.currency === 'USD' ? Math.round((v.totalValue * rate) / 10000) : v.totalValue);
      p.eligibleSports.forEach((s) => sports.add(s));
    }
    return { universities, openPrograms: programs.filter((p) => isOpen(p)).length, seatsLeft, availableValueInr: valueInr, sports: [...sports].sort() };
  }
}

@Controller('internal')
@Internal()
export class InternalUniversityController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly programs: ProgramService,
    private readonly seats: SeatService,
  ) {}

  /** Programs athletes can apply to right now, with who is eligible (for "you are eligible for…" WhatsApp messages). */
  @Get('programs/open')
  async openPrograms() {
    const rows = await this.prisma.scholarshipProgram.findMany({
      where: { status: 'PUBLISHED', university: { status: 'ACTIVE' } },
      include: { university: { select: { name: true, shortName: true } } },
      orderBy: { publishedAt: 'desc' },
    });
    return rows
      .filter((p) => isOpen(p))
      .map((p) => ({
        id: p.id,
        name: p.name,
        university: p.university.shortName || p.university.name,
        eligibleSports: p.eligibleSports,
        genderEligibility: p.genderEligibility,
        minAge: p.minAge,
        maxAge: p.maxAge,
        seatsLeft: Math.max(0, p.seatsTotal - p.seatsAwarded - p.seatsReserved),
        closesAt: p.applicationClosesAt,
      }));
  }

  @Get('programs/:id')
  async program(@Param('id', ParseUUIDPipe) id: string) {
    const p = await this.prisma.scholarshipProgram.findUnique({ where: { id }, include: { university: true } });
    if (!p) throw new NotFoundException({ message: 'Program not found', code: 'NOT_FOUND' });
    return this.programs.present(p);
  }

  /** The agreements and letters of one university (document-service: which files its own people may open) */
  @Get('universities/:id/documents')
  async documents(@Param('id', ParseUUIDPipe) universityId: string): Promise<string[]> {
    const [agreements, allocations] = await Promise.all([
      this.prisma.partnershipAgreement.findMany({ where: { universityId }, select: { documentId: true } }),
      this.prisma.scholarshipAllocation.findMany({ where: { universityId }, select: { transferLetterDocumentId: true, valuationLetterDocumentId: true } }),
    ]);
    return [...agreements.map((a) => a.documentId), ...allocations.flatMap((a) => [a.transferLetterDocumentId, a.valuationLetterDocumentId])].filter((id): id is string => !!id);
  }

  @Get('universities/:id')
  university(@Param('id', ParseUUIDPipe) id: string) {
    return this.prisma.university.findUniqueOrThrow({ where: { id } });
  }

  @Post('seats/reserve')
  @HttpCode(200)
  reserve(@Body() dto: SeatDto) {
    return this.seats.reserve(dto.programId!, dto.applicationId);
  }

  @Post('seats/confirm')
  @HttpCode(200)
  confirm(@Body() dto: SeatDto) {
    return this.seats.confirm(dto.applicationId);
  }

  @Post('seats/release')
  @HttpCode(200)
  release(@Body() dto: SeatDto & { returnAwarded?: boolean }) {
    return this.seats.release(dto.applicationId, dto.reason ?? 'released', false);
  }

  @Post('seats/return')
  @HttpCode(200)
  returnSeat(@Body() dto: SeatDto) {
    return this.seats.release(dto.applicationId, dto.reason ?? 'award revoked', true);
  }
}
