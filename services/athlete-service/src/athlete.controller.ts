import { BadRequestException, Body, Controller, ForbiddenException, Get, HttpCode, NotFoundException, Param, ParseUUIDPipe, Patch, Post, Put, Query } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { can, Role } from '@aci/contracts';
import { API, Can, CONTACT_DOCUMENT_TYPES, CurrentUser, fetchUniversityLinks, fetchUniversityScope, Internal, InternalHttpClient, isUniversityRep, Roles, toPage, type AuthUser } from '@aci/nest-common';
import { AthleteService, ageOn, FULL, isAadhaarVerified, requiredDocuments, type FullProfile } from './athlete.service';
import { applyReadiness } from './apply-ready';
import { athleteNeeds, needsText } from './athlete-needs';
import { searchAthletes } from './athlete-search';
import { IdentityService } from './identity.service';
import { PrismaService } from './prisma.service';
import { ReviewTrailService } from './review-trail.service';
import { countStates, reviewState } from './review-status';
import {
  AcademicInfoDto,
  AthleteQuery, AthleteStatsQuery,
  DocumentsDto,
  IdentityCompleteDto,
  IdentityDecisionDto,
  IdentityStartDto,
  PersonalInfoDto,
  QuickDto,
  ReferencesDto,
  ReviewDto,
  SportsInfoDto,
  VerifyDocumentDto,
} from './dto';
import type { Prisma } from './generated/prisma';

const LITE = { sports: true, identity: { select: { status: true } } } satisfies Prisma.AthleteProfileInclude;

/** A sent profile should be decided within this many days. */
const LATE_CHECK_DAYS = 2;

/** What reviewState needs. */
const CHECKS = {
  documents: { select: { type: true, verificationStatus: true } },
  identity: { select: { status: true, verifiedDateOfBirth: true } },
} satisfies Prisma.AthleteProfileSelect;

const LIST = { sports: true, identity: CHECKS.identity, documents: { orderBy: { createdAt: 'asc' } } } satisfies Prisma.AthleteProfileInclude;

/** Compact representation used by other services (application snapshot, finance, notifications). */
export function summary(p: FullProfile | (Prisma.AthleteProfileGetPayload<{ include: typeof LITE }>)) {
  return {
    profileId: p.id,
    userId: p.userId,
    athleteCode: p.athleteCode,
    status: p.status,
    /** The short form is complete, so this athlete may apply. */
    canApply: applyReadiness(p).ready,
    currentClass: p.currentClass,
    aadhaarVerified: isAadhaarVerified(p),
    fullName: [p.firstName, p.lastName].filter(Boolean).join(' ') || null,
    firstName: p.firstName,
    lastName: p.lastName,
    dateOfBirth: p.dateOfBirth,
    age: p.dateOfBirth ? ageOn(p.dateOfBirth) : null,
    isMinor: p.dateOfBirth ? ageOn(p.dateOfBirth) < 18 : false,
    gender: p.gender,
    email: p.email,
    phone: p.phone,
    whatsappNumber: p.whatsappNumber ?? p.phone,
    nationality: p.nationality,
    addressLine: p.addressLine,
    city: p.city,
    state: p.state,
    zipCode: p.zipCode,
    country: p.country,
    primarySport: p.sports?.primarySport ?? null,
    guardian: p.guardianName ? { name: p.guardianName, relation: p.guardianRelation, phone: p.guardianPhone, email: p.guardianEmail } : null,
    profilePhotoDocumentId: p.profilePhotoDocumentId,
    submittedAt: p.submittedAt,
  };
}

/** For staff who help or bill an athlete but do not check them: who it is and where they stand. No address, birth date, guardian or files. */
export function basics(p: Prisma.AthleteProfileGetPayload<{ include: typeof LITE }>) {
  const { profileId, userId, athleteCode, status, currentClass, aadhaarVerified, fullName, firstName, lastName, phone, primarySport, submittedAt, isMinor } = summary(p);
  return { profileId, userId, athleteCode, status, currentClass, aadhaarVerified, fullName, firstName, lastName, phone, primarySport, submittedAt, isMinor };
}

/** Every field of a profile that lets somebody reach the athlete, or their family, without us. */
const CONTACT_FIELDS = ['phone', 'whatsappNumber', 'email', 'addressLine', 'zipCode'] as const;
const GUARDIAN_CONTACT = ['guardianPhone', 'guardianEmail'] as const;

/** Before a scholarship is awarded the university reaches the athlete through us: no phone, email, address or guardian contact. */
export function withoutContacts<T extends Record<string, any>>(row: T, open: boolean): T & { contactsShared: boolean } {
  if (open) return { ...row, contactsShared: true };
  const out: Record<string, any> = { ...row, contactsShared: false };
  for (const k of CONTACT_FIELDS) if (k in out) out[k] = null;
  if (out.guardian && typeof out.guardian === 'object') out.guardian = { name: out.guardian.name ?? null, relation: out.guardian.relation ?? null, phone: null, email: null };
  return out as T & { contactsShared: boolean };
}

/** The full profile for a university: also the references' and guardian's contacts, and the files with an address on them. */
export function profileForUniversity<T extends Record<string, any>>(p: T, open: boolean) {
  if (open) return { ...p, contactsShared: true };
  const out: Record<string, any> = withoutContacts(p, false);
  for (const k of GUARDIAN_CONTACT) if (k in out) out[k] = null;
  if (Array.isArray(out.references)) out.references = out.references.map((r: any) => ({ ...r, phone: null, email: null }));
  if (Array.isArray(out.documents)) out.documents = out.documents.filter((d: any) => !CONTACT_DOCUMENT_TYPES.includes(d.type));
  return out;
}

@ApiTags('athlete (self)')
@Controller(`${API}/athletes/me`)
@Roles(Role.ATHLETE)
export class AthleteSelfController {
  constructor(
    private readonly svc: AthleteService,
    private readonly identity: IdentityService,
  ) {}

  private view(p: FullProfile) {
    return { profile: p, completeness: this.svc.completeness(p), verification: this.identity.options(p) };
  }

  @Get()
  async me(@CurrentUser() u: AuthUser) {
    const p = await this.svc.getOrCreate(u);
    return this.view(p);
  }

  @Put('personal')
  async personal(@CurrentUser() u: AuthUser, @Body() dto: PersonalInfoDto) {
    const p = await this.svc.savePersonal(u, dto);
    return this.view(p);
  }

  @Put('academic')
  async academic(@CurrentUser() u: AuthUser, @Body() dto: AcademicInfoDto) {
    const p = await this.svc.saveAcademic(u, dto);
    return this.view(p);
  }

  @Put('sports')
  async sports(@CurrentUser() u: AuthUser, @Body() dto: SportsInfoDto) {
    const p = await this.svc.saveSports(u, dto);
    return this.view(p);
  }

  @Put('documents')
  async documents(@CurrentUser() u: AuthUser, @Body() dto: DocumentsDto) {
    const p = await this.svc.saveDocuments(u, dto);
    return this.view(p);
  }

  @Put('references')
  async references(@CurrentUser() u: AuthUser, @Body() dto: ReferencesDto) {
    const p = await this.svc.saveReferences(u, dto);
    return this.view(p);
  }

  /** Short registration: any subset of the required answers. */
  @Put('quick')
  async quick(@CurrentUser() u: AuthUser, @Body() dto: QuickDto) {
    return this.view(await this.svc.saveQuick(u, dto));
  }

  /** Returns the DigiLocker page to open. */
  @Post('identity/digilocker/start')
  @HttpCode(200)
  startIdentity(@CurrentUser() u: AuthUser, @Body() dto: IdentityStartDto) {
    return this.identity.start(u, dto);
  }

  /** Called by the portal's return page with the code DigiLocker sent back. */
  @Post('identity/digilocker/complete')
  @HttpCode(200)
  async completeIdentity(@CurrentUser() u: AuthUser, @Body() dto: IdentityCompleteDto) {
    return this.view(await this.identity.complete(u, dto));
  }

  /** "My typing was wrong, use my Aadhaar details." */
  @Post('identity/accept')
  @HttpCode(200)
  async acceptIdentity(@CurrentUser() u: AuthUser) {
    return this.view(await this.identity.acceptAadhaar(u));
  }

  @Post('submit')
  @HttpCode(200)
  async submit(@CurrentUser() u: AuthUser) {
    const p = await this.svc.submit(u);
    return this.view(p);
  }
}

@ApiTags('athletes (staff)')
@Controller(`${API}/athletes`)
@Can('athletes.basics')
export class AthleteAdminController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly svc: AthleteService,
    private readonly identity: IdentityService,
    private readonly http: InternalHttpClient,
    private readonly trail: ReviewTrailService,
  ) {}

  /** University reps only see athletes whose application reached their university; staff see everyone. */
  private async scope(u: AuthUser, universityId?: string): Promise<Prisma.AthleteProfileWhereInput> {
    return (await this.repScope(u, universityId)).where;
  }

  /** Also whose contact details the university may see: only athletes whose scholarship there is awarded. */
  private async repScope(u: AuthUser, universityId?: string): Promise<{ where: Prisma.AthleteProfileWhereInput; contacts: (userId: string) => boolean }> {
    if (!isUniversityRep(u)) {
      if (!universityId) return { where: {}, contacts: () => true };
      // Who applied where is for the people who may see applications.
      if (!can(u, 'applications.read')) throw new ForbiddenException({ message: 'You cannot filter by university', code: 'FORBIDDEN' });
      return { where: { userId: { in: (await fetchUniversityLinks(this.http, universityId)).athleteUserIds } }, contacts: () => true };
    }
    const s = await fetchUniversityScope(this.http, u);
    const open = new Set(s.contactUserIds ?? []);
    return { where: { userId: { in: s.athleteUserIds } }, contacts: (id) => open.has(id) };
  }

  private missing(p: FullProfile) {
    return athleteNeeds({ status: p.status, remaining: this.svc.completeness(p).progress.remaining, documents: p.documents });
  }

  @Get()
  async list(@Query() q: AthleteQuery, @CurrentUser() u: AuthUser) {
    const rep = await this.repScope(u, q.universityId);
    const where: Prisma.AthleteProfileWhereInput = {
      ...rep.where,
      ...(q.status === 'ALL' ? {} : { status: q.status ?? { not: 'DRAFT' } }),
      ...(q.sport ? { sports: { primarySport: { equals: q.sport, mode: 'insensitive' } } } : {}),
      ...searchAthletes(q.q),
    };
    // How far staff are with the documents is for the people who check them.
    const staff = can(u, 'athletes.verify');
    if (staff && q.review) {
      const rows = await this.prisma.athleteProfile.findMany({ where: { AND: [where, { status: 'SUBMITTED' }] }, select: { id: true, ...CHECKS } });
      where.id = { in: rows.filter((r) => reviewState(r.documents, requiredDocuments(r)) === q.review).map((r) => r.id) };
    }
    const [items, total] = await Promise.all([
      this.prisma.athleteProfile.findMany({ where, include: LIST, orderBy: [{ submittedAt: { sort: 'desc', nulls: 'last' } }, { createdAt: 'desc' }], skip: q.skip, take: q.pageSize }),
      this.prisma.athleteProfile.count({ where }),
    ]);
    if (!can(u, 'athletes.profile')) return toPage(items.map((p) => withoutContacts(basics(p), rep.contacts(p.userId))), total, q);
    const reviews = staff ? await this.trail.forList(items) : null;
    return toPage(items.map((p) => ({ ...withoutContacts(summary(p), rep.contacts(p.userId)), ...(reviews ? { review: reviews.get(p.id) } : {}) })), total, q);
  }

  @Get('stats')
  async stats(@Query() q: AthleteStatsQuery, @CurrentUser() u: AuthUser) {
    const scope = await this.scope(u, q.universityId);
    const [byStatus, submitted, bySport] = await Promise.all([
      this.prisma.athleteProfile.groupBy({ by: ['status'], where: scope, _count: { _all: true } }),
      can(u, 'athletes.verify') ? this.prisma.athleteProfile.findMany({ where: { ...scope, status: 'SUBMITTED' }, select: CHECKS }) : null,
      this.prisma.sportsProfile.groupBy({ by: ['primarySport'], where: { profile: scope }, _count: { _all: true }, orderBy: { _count: { primarySport: 'desc' } }, take: 20 }),
    ]);
    return {
      byStatus: Object.fromEntries(byStatus.map((r) => [r.status, r._count._all])),
      ...(submitted ? { review: countStates(submitted.map((r) => reviewState(r.documents, requiredDocuments(r)))) } : {}),
      bySport: bySport.map((r) => ({ sport: r.primarySport, count: r._count._all })),
    };
  }

  /** Profiles waiting too long for a check, and the decisions of the last 7 days. */
  @Can('athletes.verify')
  @Get('kpis')
  async kpis(@CurrentUser() u: AuthUser) {
    const DAY = 86_400_000;
    const late = new Date(Date.now() - LATE_CHECK_DAYS * DAY);
    const decided = { action: { in: ['profile.verified', 'profile.changes_requested', 'profile.rejected'] }, entityType: 'AthleteProfile', createdAt: { gte: new Date(Date.now() - 7 * DAY) } };
    const [waiting, lateCount, oldest, week, mine] = await Promise.all([
      this.prisma.athleteProfile.count({ where: { status: 'SUBMITTED' } }),
      this.prisma.athleteProfile.count({ where: { status: 'SUBMITTED', submittedAt: { lt: late } } }),
      this.prisma.athleteProfile.findFirst({ where: { status: 'SUBMITTED', submittedAt: { not: null } }, orderBy: { submittedAt: 'asc' }, select: { submittedAt: true } }),
      this.prisma.auditLog.count({ where: decided }),
      this.prisma.auditLog.count({ where: { ...decided, actorId: u.id } }),
    ]);
    return { waiting, late: { days: LATE_CHECK_DAYS, count: lateCount }, oldestAt: oldest?.submittedAt ?? null, decidedWeek: { team: week, mine } };
  }

  /**
   * Also what the athlete still has to add, and which documents are checked, so whoever helps them can say it. Only the
   * kind and the state of a document: the file itself needs documents.personal.
   */
  @Get(':id/basics')
  async basic(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() u: AuthUser) {
    const rep = await this.repScope(u);
    const p = await this.prisma.athleteProfile.findFirst({ where: { id, ...rep.where }, include: FULL });
    if (!p) throw new NotFoundException({ message: 'Athlete not found', code: 'NOT_FOUND' });
    return { ...withoutContacts(basics(p), rep.contacts(p.userId)), missing: this.missing(p), documents: p.documents.map((d) => ({ type: d.type, status: d.verificationStatus })) };
  }

  @Can('athletes.profile')
  @Get(':id')
  async get(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() u: AuthUser) {
    const rep = await this.repScope(u);
    const p = await this.prisma.athleteProfile.findFirst({
      where: { id, ...rep.where },
      include: FULL,
    });
    if (!p) throw new NotFoundException({ message: 'Athlete not found', code: 'NOT_FOUND' });
    const completeness = this.svc.completeness(p);
    // Universities see whether the athlete is verified, not the details of the check.
    if (isUniversityRep(u)) {
      const identity = isAadhaarVerified(p) ? { status: p.identity!.status, verifiedAt: p.identity!.verifiedAt } : null;
      return { profile: profileForUniversity({ ...p, identity }, rep.contacts(p.userId)), completeness };
    }
    await this.trail.opened(p.id, u);
    return { profile: p, completeness };
  }

  /** Who opened, verified or rejected what on this profile, newest first. */
  @Can('athletes.verify')
  @Get(':id/activity')
  async activity(@Param('id', ParseUUIDPipe) id: string) {
    const p = await this.prisma.athleteProfile.findUnique({ where: { id }, select: { id: true, submittedAt: true, documents: true } });
    if (!p) throw new NotFoundException({ message: 'Athlete not found', code: 'NOT_FOUND' });
    return { items: await this.trail.activity(p) };
  }

  @Can('athletes.verify')
  @Post(':id/review')
  @HttpCode(200)
  review(@Param('id', ParseUUIDPipe) id: string, @Body() dto: ReviewDto, @CurrentUser() u: AuthUser) {
    return this.svc.review(id, dto, u);
  }

  @Can('athletes.verify')
  @Post(':id/identity/decision')
  @HttpCode(200)
  decideIdentity(@Param('id', ParseUUIDPipe) id: string, @Body() dto: IdentityDecisionDto, @CurrentUser() u: AuthUser) {
    return this.identity.decide(id, dto, u);
  }

  @Can('athletes.verify')
  @Patch(':id/documents/:docId')
  verifyDoc(
    @Param('id', ParseUUIDPipe) id: string,
    @Param('docId', ParseUUIDPipe) docId: string,
    @Body() dto: VerifyDocumentDto,
    @CurrentUser() u: AuthUser,
  ) {
    return this.svc.verifyDocument(id, docId, dto, u);
  }
}

@Controller('internal/athletes')
@Internal()
export class InternalAthleteController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly svc: AthleteService,
  ) {}

  /** For university requests: where each athlete's profile stands and what they still have to add. */
  @Post('needs')
  @HttpCode(200)
  async needs(@Body() body: { userIds: string[] }) {
    const ids = Array.isArray(body?.userIds) ? body.userIds.filter((x) => typeof x === 'string').slice(0, 1000) : [];
    if (!ids.length) return [];
    const rows = await this.prisma.athleteProfile.findMany({ where: { userId: { in: ids } }, include: FULL });
    return rows.map((p) => {
      const missing = athleteNeeds({ status: p.status, remaining: this.svc.completeness(p).progress.remaining, documents: p.documents });
      return {
        userId: p.userId,
        status: p.status,
        review: reviewState(p.documents, requiredDocuments(p)),
        documents: p.documents.length,
        verified: p.documents.filter((d) => d.verificationStatus === 'VERIFIED').length,
        missing,
        missingText: needsText(missing),
      };
    });
  }

  /** What the athlete agreed to share with a university (contracts shareConsentText), and nothing else. */
  @Get('by-user/:userId/brief')
  async brief(@Param('userId', ParseUUIDPipe) userId: string) {
    const p = await this.prisma.athleteProfile.findUnique({ where: { userId }, include: FULL });
    if (!p) throw new NotFoundException({ message: 'Athlete profile not found', code: 'PROFILE_NOT_FOUND' });
    const s = p.sports;
    return {
      athleteCode: p.athleteCode,
      status: p.status,
      fullName: [p.firstName, p.lastName].filter(Boolean).join(' '),
      age: p.dateOfBirth ? ageOn(p.dateOfBirth) : null,
      phone: p.phone,
      email: p.email,
      city: p.city,
      state: p.state,
      currentClass: p.currentClass,
      photoDocumentId: p.profilePhotoDocumentId,
      sport: s?.primarySport ?? null,
      level: s?.rankingLevel ?? null,
      ranking: s?.rankingValue ?? null,
      ageGroup: s?.ageGroup ?? null,
      club: s?.currentClub ?? null,
      yearsOfTraining: s?.yearsOfTraining ?? null,
      bestPerformance: s?.bestPerformance ?? null,
      medals: { gold: s?.medalsGold ?? 0, silver: s?.medalsSilver ?? 0, bronze: s?.medalsBronze ?? 0 },
      international: s?.internationalParticipation ? s.internationalDetails || 'Yes' : null,
    };
  }

  /** Athletes who have submitted their profile, and when (marketing-service gates rewards on this). */
  @Get('completions')
  async completions() {
    const rows = await this.prisma.athleteProfile.findMany({ where: { submittedAt: { not: null } }, select: { userId: true, submittedAt: true } });
    return rows.map((r) => ({ userId: r.userId, submittedAt: r.submittedAt!.toISOString() }));
  }

  @Get('by-user/:userId')
  async byUser(@Param('userId', ParseUUIDPipe) userId: string) {
    const p = await this.prisma.athleteProfile.findUnique({ where: { userId }, include: LITE });
    if (!p) throw new NotFoundException({ message: 'Athlete profile not found', code: 'PROFILE_NOT_FOUND' });
    return summary(p);
  }

  /**
   * The name an athlete types just before paying, when their profile has none yet: it goes on the payment receipt,
   * the GST invoice and the profile. A name already on the profile is kept (it is changed in My profile).
   */
  @Post('by-user/:userId/name')
  @HttpCode(200)
  async setName(@Param('userId', ParseUUIDPipe) userId: string, @Body() body: { firstName?: unknown; lastName?: unknown }) {
    const clean = (v: unknown) => (typeof v === 'string' ? v.replace(/\s+/g, ' ').trim() : '');
    const firstName = clean(body?.firstName);
    const lastName = clean(body?.lastName);
    if (!firstName || !lastName || firstName.length > 60 || lastName.length > 60) {
      throw new BadRequestException({ message: 'Please enter your first and last name', code: 'INVALID_NAME' });
    }
    const p = await this.prisma.athleteProfile.findUnique({ where: { userId }, include: LITE });
    if (!p) throw new NotFoundException({ message: 'Athlete profile not found', code: 'PROFILE_NOT_FOUND' });
    if (p.firstName?.trim()) return summary(p);
    return summary(await this.prisma.athleteProfile.update({ where: { id: p.id }, data: { firstName, lastName }, include: LITE }));
  }

  /**
   * The athlete with this WhatsApp / mobile number (E.164) or user id, with their profile stage: for the staff
   * WhatsApp inbox, which shows who is writing. Returns null when nobody matches.
   */
  @Post('find')
  @HttpCode(200)
  async find(@Body() body: { phone?: string; userId?: string }) {
    const phone = typeof body?.phone === 'string' && /^\+\d{8,15}$/.test(body.phone) ? body.phone : null;
    const userId = typeof body?.userId === 'string' && /^[0-9a-f-]{36}$/i.test(body.userId) ? body.userId : null;
    if (!phone && !userId) return null;
    const p = await this.prisma.athleteProfile.findFirst({
      where: { OR: [...(userId ? [{ userId }] : []), ...(phone ? [{ whatsappNumber: phone }, { phone }] : [])] },
      include: LITE,
      orderBy: { updatedAt: 'desc' },
    });
    if (!p) return null;
    return { ...summary(p), stage: stageOf(p.status, p.stepsCompleted), stepsCompleted: p.stepsCompleted.length, stepsTotal: ALL_STEPS.length, updatedAt: p.updatedAt };
  }

  @Post('lookup')
  @HttpCode(200)
  async lookup(@Body() body: { userIds: string[] }) {
    const ids = Array.isArray(body?.userIds) ? body.userIds.slice(0, 1000) : [];
    const rows = await this.prisma.athleteProfile.findMany({ where: { userId: { in: ids } }, include: LITE });
    return rows.map(summary);
  }

  /** Current profile stage of these users (for WhatsApp automation results: who moved on after a message). */
  @Post('stages')
  @HttpCode(200)
  async stages(@Body() body: { userIds: string[] }) {
    const ids = Array.isArray(body?.userIds) ? body.userIds.filter((x) => typeof x === 'string').slice(0, 20_000) : [];
    if (!ids.length) return [];
    const rows = await this.prisma.athleteProfile.findMany({ where: { userId: { in: ids } }, select: { userId: true, status: true, stepsCompleted: true } });
    return rows.map((r) => ({ userId: r.userId, stage: stageOf(r.status, r.stepsCompleted) }));
  }

  /** Values to filter a WhatsApp broadcast audience by, with how many athletes have each. */
  @Get('audience/options')
  async audienceOptions() {
    const [sports, states, genders, statuses, total, stageCounts] = await Promise.all([
      this.prisma.sportsProfile.groupBy({ by: ['primarySport'], _count: { _all: true } }),
      this.prisma.athleteProfile.groupBy({ by: ['state'], _count: { _all: true } }),
      this.prisma.athleteProfile.groupBy({ by: ['gender'], _count: { _all: true } }),
      this.prisma.athleteProfile.groupBy({ by: ['status'], _count: { _all: true } }),
      this.prisma.athleteProfile.count(),
      Promise.all(PROFILE_STAGES.map(async (st) => ({ value: st, count: await this.prisma.athleteProfile.count({ where: stageWhere(st) }) }))),
    ]);
    const list = <T extends { _count: { _all: number } }>(rows: T[], key: (r: T) => string | null) =>
      rows
        .filter((r) => key(r))
        .map((r) => ({ value: key(r) as string, count: r._count._all }))
        .sort((a, b) => b.count - a.count);
    return {
      total,
      sports: list(sports, (r) => r.primarySport),
      states: list(states, (r) => r.state),
      genders: list(genders, (r) => r.gender),
      statuses: list(statuses, (r) => r.status),
      stages: stageCounts,
    };
  }

  /**
   * Athletes matching a broadcast audience filter, with the fields a message can be personalised with.
   * `countOnly` returns just the count. At most 50,000 rows.
   */
  @Post('audience')
  @HttpCode(200)
  async audience(@Body() f: AudienceFilter & { countOnly?: boolean }) {
    const where = audienceWhere(f ?? {});
    if (f?.countOnly) return { count: await this.prisma.athleteProfile.count({ where }) };
    const rows = await this.prisma.athleteProfile.findMany({
      where,
      select: { userId: true, firstName: true, lastName: true, phone: true, whatsappNumber: true, city: true, state: true, gender: true, dateOfBirth: true, status: true, stepsCompleted: true, updatedAt: true, sports: { select: { primarySport: true } } },
      orderBy: { createdAt: 'asc' },
      take: 50_000,
    });
    return {
      count: rows.length,
      rows: rows.map((r) => ({
        userId: r.userId,
        firstName: r.firstName,
        fullName: [r.firstName, r.lastName].filter(Boolean).join(' ') || null,
        whatsapp: r.whatsappNumber || r.phone,
        sport: r.sports?.primarySport ?? null,
        city: r.city,
        state: r.state,
        gender: r.gender,
        dateOfBirth: r.dateOfBirth ? r.dateOfBirth.toISOString().slice(0, 10) : null,
        stage: stageOf(r.status, r.stepsCompleted),
        stepsLeft: r.status === 'DRAFT' ? Math.max(0, PROFILE_STEPS - new Set(r.stepsCompleted).size) : 0,
        updatedAt: r.updatedAt,
      })),
    };
  }
}

export interface AudienceFilter {
  sports?: string[];
  states?: string[];
  genders?: string[];
  statuses?: string[];
  /** Where the athlete is with their profile (see PROFILE_STAGES) */
  stages?: string[];
  /** Only athletes whose profile has not changed for at least this many days */
  idleDays?: number;
  /** ISO dates, inclusive: when the athlete signed up */
  joinedFrom?: string;
  joinedTo?: string;
  /** Only athletes with a date of birth showing they are 18 or older today */
  adultsOnly?: boolean;
}

const strs = (v: unknown) => (Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string' && x.length > 0).slice(0, 200) : []);

export function audienceWhere(f: AudienceFilter): Prisma.AthleteProfileWhereInput {
  const sports = strs(f.sports);
  const states = strs(f.states);
  const genders = strs(f.genders);
  const statuses = strs(f.statuses);
  const stages = strs(f.stages).filter((x): x is ProfileStage => (PROFILE_STAGES as readonly string[]).includes(x));
  const idle = Number(f.idleDays);
  const idleBefore = Number.isFinite(idle) && idle > 0 ? new Date(Date.now() - Math.min(idle, 3650) * 86_400_000) : undefined;
  const day = (s: string | undefined, end: boolean) => {
    if (!s || !/^\d{4}-\d{2}-\d{2}$/.test(s)) return undefined;
    const d = new Date(`${s}T00:00:00.000Z`);
    return end ? new Date(d.getTime() + 86_400_000) : d;
  };
  const from = day(f.joinedFrom, false);
  const to = day(f.joinedTo, true);
  const adultCutoff = new Date();
  adultCutoff.setUTCFullYear(adultCutoff.getUTCFullYear() - 18);
  return {
    ...(sports.length ? { sports: { primarySport: { in: sports } } } : {}),
    ...(states.length ? { state: { in: states } } : {}),
    ...(genders.length ? { gender: { in: genders } } : {}),
    ...(statuses.length ? { status: { in: statuses } } : {}),
    ...(from || to ? { createdAt: { ...(from ? { gte: from } : {}), ...(to ? { lt: to } : {}) } } : {}),
    ...(f.adultsOnly ? { dateOfBirth: { lte: adultCutoff } } : {}),
    ...(idleBefore ? { updatedAt: { lte: idleBefore } } : {}),
    ...(stages.length ? { AND: [{ OR: stages.map(stageWhere) }] } : {}),
  };
}

/** Profile steps an athlete fills in: personal, academic, sports, documents & reference. */
export const PROFILE_STEPS = 4;

/**
 * Where an athlete is with their profile. A profile is created empty the first time they open the app after signing up.
 * NOT_STARTED: nothing filled · IN_PROGRESS: some steps · READY: every step done but not submitted ·
 * then the review statuses.
 */
export const PROFILE_STAGES = ['NOT_STARTED', 'IN_PROGRESS', 'READY', 'SUBMITTED', 'CHANGES_REQUESTED', 'VERIFIED', 'REJECTED'] as const;
export type ProfileStage = (typeof PROFILE_STAGES)[number];

const ALL_STEPS = Array.from({ length: PROFILE_STEPS }, (_, i) => i + 1);

export function stageWhere(stage: ProfileStage): Prisma.AthleteProfileWhereInput {
  if (stage === 'NOT_STARTED') return { status: 'DRAFT', stepsCompleted: { isEmpty: true } };
  if (stage === 'IN_PROGRESS') return { status: 'DRAFT', NOT: [{ stepsCompleted: { isEmpty: true } }, { stepsCompleted: { hasEvery: ALL_STEPS } }] };
  if (stage === 'READY') return { status: 'DRAFT', stepsCompleted: { hasEvery: ALL_STEPS } };
  return { status: stage };
}

export function stageOf(status: string, steps: number[]): ProfileStage {
  if (status !== 'DRAFT') return (PROFILE_STAGES as readonly string[]).includes(status) ? (status as ProfileStage) : 'SUBMITTED';
  if (!steps.length) return 'NOT_STARTED';
  return ALL_STEPS.every((s) => steps.includes(s)) ? 'READY' : 'IN_PROGRESS';
}
