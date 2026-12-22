import { BadRequestException, ConflictException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import {
  canonicalSport,
  Events,
  MANDATORY_ATHLETE_DOCUMENTS,
  normalizePhone,
  splitE164,
  toE164,
  ProfileStatus,
  type ProfileReviewedEvent,
  type ProfileSubmittedEvent,
} from '@aci/contracts';
import { AuditService, InternalHttpClient, OutboxService, type AuthUser } from '@aci/nest-common';
import { PrismaService } from './prisma.service';
import { ageOn, applyReadiness } from './apply-ready';
import { genderConflict, sameName, splitName } from './aadhaar';
import type { AcademicInfoDto, DocumentsDto, PersonalInfoDto, QuickDto, ReferencesDto, ReviewDto, SportsInfoDto, VerifyDocumentDto } from './dto';
import type { Prisma } from './generated/prisma';

export { ageOn };

export const IdentityStatus = { VERIFIED: 'VERIFIED', REVIEW: 'REVIEW', REJECTED: 'REJECTED' } as const;

/** The Aadhaar check as it may leave this service: never the subject hash or the waiting address. */
export const IDENTITY_VIEW = {
  status: true,
  verifiedName: true,
  verifiedDateOfBirth: true,
  verifiedYearOfBirth: true,
  verifiedGender: true,
  mismatch: true,
  verifiedAt: true,
  consentBy: true,
  consentGuardianName: true,
  decidedAt: true,
  remarks: true,
} satisfies Prisma.IdentityVerificationSelect;


export const FULL = {
  academics: { orderBy: { level: 'asc' } },
  sports: true,
  documents: { orderBy: { type: 'asc' } },
  references: { orderBy: { position: 'asc' } },
  identity: { select: IDENTITY_VIEW },
} satisfies Prisma.AthleteProfileInclude;

export type FullProfile = Prisma.AthleteProfileGetPayload<{ include: typeof FULL }>;

export const EDITABLE: string[] = [ProfileStatus.DRAFT, ProfileStatus.CHANGES_REQUESTED];

export type Tx = Prisma.TransactionClient;

/** Nobody decides on their own profile, documents or Aadhaar check. */
export function assertNotOwnProfile(p: { userId: string }, actor: AuthUser) {
  if (p.userId === actor.id) throw new ForbiddenException({ message: 'You cannot check your own profile. Someone else has to do it.', code: 'OWN_PROFILE' });
}

/** Holds the profile row until the transaction ends, so an edit, a submit and an Aadhaar check cannot cross each other. */
export async function lockProfile(tx: Tx, id: string): Promise<FullProfile> {
  await tx.$queryRaw`SELECT "id" FROM "athlete_profiles" WHERE "id" = ${id}::uuid FOR UPDATE`;
  const p = await tx.athleteProfile.findUnique({ where: { id }, include: FULL });
  if (!p) throw new NotFoundException({ message: 'Athlete not found', code: 'NOT_FOUND' });
  return p;
}

export const isAadhaarVerified = (p: { identity?: { status: string } | null }) => p.identity?.status === IdentityStatus.VERIFIED;

/** Documents a verified Aadhaar stands in for. One with only a year of birth does not prove the date. */
const aadhaarCovers = (p: { identity?: { status: string; verifiedDateOfBirth: Date | null } | null }): string[] =>
  !isAadhaarVerified(p) ? [] : p.identity!.verifiedDateOfBirth ? ['GOVT_ID', 'ADDRESS_PROOF', 'DOB_PROOF'] : ['GOVT_ID', 'ADDRESS_PROOF'];

/** Mandatory documents this athlete has to have, less those a verified Aadhaar stands in for. */
export const requiredDocuments = (p: Parameters<typeof aadhaarCovers>[0]): string[] => {
  const covered = aadhaarCovers(p);
  return MANDATORY_ATHLETE_DOCUMENTS.filter((t) => !covered.includes(t));
};

@Injectable()
export class AthleteService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly outbox: OutboxService,
    private readonly http: InternalHttpClient,
    private readonly audit: AuditService,
  ) {}

  /** Returns the athlete's profile, creating an empty draft on first access. */
  async getOrCreate(user: AuthUser): Promise<FullProfile> {
    const existing = await this.prisma.athleteProfile.findUnique({ where: { userId: user.id }, include: FULL });
    if (existing) return existing;
    return this.prisma.$transaction(async (tx) => {
      const p = await tx.athleteProfile.create({ data: { userId: user.id, phone: user.phone, whatsappNumber: user.phone } });
      return tx.athleteProfile.update({
        where: { id: p.id },
        data: { athleteCode: `AC-${String(p.athleteNumber).padStart(5, '0')}` },
        include: FULL,
      });
    });
  }

  private async editable(user: AuthUser): Promise<FullProfile> {
    const p = await this.getOrCreate(user);
    this.assertEditable(p);
    return p;
  }

  private assertEditable(p: FullProfile) {
    if (!EDITABLE.includes(p.status)) {
      throw new ConflictException({
        message: 'Your profile has been submitted and is locked. Contact support if something needs to change.',
        code: 'PROFILE_LOCKED',
      });
    }
  }

  /** Once Aadhaar verified, the name, date of birth and gender must stay what was verified. */
  private assertIdentityUnchanged(p: FullProfile, next: { firstName?: string | null; lastName?: string | null; dateOfBirth?: Date | null; gender?: string | null }) {
    if (!isAadhaarVerified(p)) return;
    const full = (a?: string | null, b?: string | null) => [a, b].filter(Boolean).join(' ');
    const { verifiedDateOfBirth, verifiedYearOfBirth, verifiedGender } = p.identity!;
    // With only a year on the Aadhaar the athlete still gives the day and month, inside that year.
    if (!verifiedDateOfBirth && next.dateOfBirth && next.dateOfBirth.getUTCFullYear() !== verifiedYearOfBirth) {
      throw new ConflictException({ message: `Your Aadhaar shows ${verifiedYearOfBirth} as your year of birth. Please enter a date in that year.`, code: 'IDENTITY_LOCKED' });
    }
    const changed =
      !sameName(full(next.firstName, next.lastName), full(p.firstName, p.lastName)) ||
      (!!verifiedDateOfBirth && next.dateOfBirth?.getTime() !== p.dateOfBirth?.getTime()) ||
      genderConflict(next.gender, verifiedGender);
    if (changed) {
      throw new ConflictException({
        message: 'Your name, date of birth and gender are verified with Aadhaar and cannot be changed. Contact support if something is wrong.',
        code: 'IDENTITY_LOCKED',
      });
    }
  }

  /**
   * The ID and date of birth papers were checked against the name and birth date in the profile. When either changes,
   * those checks no longer say anything, so the papers go back to waiting.
   */
  private async recheckIdentityPapers(tx: Tx, before: FullProfile, next: { firstName?: string | null; lastName?: string | null; dateOfBirth?: Date | null }) {
    const full = (x: { firstName?: string | null; lastName?: string | null }) => [x.firstName, x.lastName].filter(Boolean).join(' ');
    const renamed = !sameName(full(before), full(next));
    const newDob = before.dateOfBirth?.getTime() !== next.dateOfBirth?.getTime();
    if (!renamed && !newDob) return;
    await tx.athleteDocument.updateMany({
      where: { profileId: before.id, verificationStatus: 'VERIFIED', type: { in: ['GOVT_ID', 'DOB_PROOF', ...(renamed ? ['ADDRESS_PROOF'] : [])] } },
      data: { verificationStatus: 'PENDING', verifiedAt: null, verifiedById: null },
    });
  }

  /** Some people have one name only. That is complete when Aadhaar says so. */
  private hasName(p: Pick<FullProfile, 'firstName' | 'lastName' | 'identity'>): boolean {
    return !!p.firstName && (!!p.lastName || (isAadhaarVerified(p) && !splitName(p.identity!.verifiedName).lastName));
  }

  /** Marks the steps that are now complete (never un-marks one), so staff lists and reminders see the same progress. */
  async refreshSteps(tx: Tx, profileId: string): Promise<FullProfile> {
    const p = await tx.athleteProfile.findUniqueOrThrow({ where: { id: profileId }, include: FULL });
    const { steps } = this.completeness(p);
    const done = [steps.personal && 1, steps.academic && 2, steps.sports && 3, steps.documents && 4].filter((x): x is number => !!x);
    const next = Array.from(new Set([...p.stepsCompleted, ...done])).sort();
    if (next.length === p.stepsCompleted.length) return p;
    return tx.athleteProfile.update({ where: { id: profileId }, data: { stepsCompleted: next }, include: FULL });
  }

  private markStep(steps: number[], step: number): number[] {
    return Array.from(new Set([...steps, step])).sort();
  }

  /** Ensures referenced document ids exist, finished uploading and belong to this athlete. */
  private async assertDocs(userId: string, ids: (string | null | undefined)[]) {
    const list = ids.filter((x): x is string => !!x);
    if (!list.length) return;
    const res = await this.http.post<{ id: string; ok: boolean }[]>('document', '/internal/documents/validate', { ids: list, ownerUserId: userId });
    const bad = res.filter((r) => !r.ok).map((r) => r.id);
    if (bad.length) throw new BadRequestException({ message: 'Some documents are missing or not uploaded yet', code: 'INVALID_DOCUMENTS', ids: bad });
  }

  /** A number typed without its country code belongs to the athlete's own country, not always to India. */
  private phoneOf(p: { phone: string }, typed: string): string | null {
    return toE164(splitE164(p.phone).country.iso, typed) ?? normalizePhone(typed.trim().startsWith('+') ? typed : '');
  }

  async savePersonal(user: AuthUser, dto: PersonalInfoDto) {
    const p = await this.editable(user);
    await this.assertDocs(user.id, [dto.profilePhotoDocumentId]);
    const dob = new Date(dto.dateOfBirth);
    const age = ageOn(dob);
    if (age < 10 || age > 40) throw new BadRequestException({ message: 'Please check your date of birth', code: 'INVALID_DOB' });
    const country = dto.country?.trim() || 'India';
    if (country === 'India' && !(dto.state && dto.zipCode)) {
      throw new BadRequestException({ message: 'State and PIN code are required for an address in India', code: 'ADDRESS_INCOMPLETE' });
    }
    const whatsapp = dto.whatsappNumber ? this.phoneOf(p, dto.whatsappNumber) : p.phone;
    if (!whatsapp) throw new BadRequestException({ message: 'Check the WhatsApp number, or type it with its country code, like +44…', code: 'INVALID_PHONE' });
    const guardianPhone = dto.guardianPhone ? this.phoneOf(p, dto.guardianPhone) : null;
    if (dto.guardianPhone && !guardianPhone) throw new BadRequestException({ message: 'Check the guardian mobile number, or type it with its country code, like +44…', code: 'INVALID_PHONE' });
    if (age < 18 && (!dto.guardianName || !guardianPhone)) {
      throw new BadRequestException({
        message: 'Athletes under 18 must provide a parent/guardian name and phone. The guardian will co-sign the agreements.',
        code: 'GUARDIAN_REQUIRED',
      });
    }
    const firstName = dto.firstName.trim();
    const lastName = dto.lastName?.trim() || null;
    return this.prisma.$transaction(async (tx) => {
      const fresh = await lockProfile(tx, p.id);
      this.assertEditable(fresh);
      this.assertIdentityUnchanged(fresh, { firstName, lastName, dateOfBirth: dob, gender: dto.gender });
      if (!this.hasName({ firstName, lastName, identity: fresh.identity })) {
        throw new BadRequestException({ message: 'Please enter your first and last name', code: 'INVALID_NAME' });
      }
      await this.recheckIdentityPapers(tx, fresh, { firstName, lastName, dateOfBirth: dob });
      return tx.athleteProfile.update({
        where: { id: p.id },
        data: {
          firstName,
          lastName,
          dateOfBirth: dob,
          gender: dto.gender,
          nationality: dto.nationality,
          profilePhotoDocumentId: dto.profilePhotoDocumentId,
          email: dto.email.toLowerCase(),
          whatsappNumber: whatsapp,
          addressLine: dto.addressLine,
          city: dto.city,
          state: dto.state ?? null,
          zipCode: dto.zipCode ?? null,
          country,
          guardianName: dto.guardianName,
          guardianRelation: dto.guardianRelation,
          guardianPhone,
          guardianEmail: dto.guardianEmail,
          stepsCompleted: this.markStep(fresh.stepsCompleted, 1),
        },
        include: FULL,
      });
    });
  }

  /**
   * The short registration form: saves whichever answers are sent and leaves everything else as it is (other school
   * records, the second reference, sports details). What is still needed is worked out by `completeness`.
   */
  async saveQuick(user: AuthUser, dto: QuickDto) {
    const p = await this.editable(user);
    const data: Prisma.AthleteProfileUncheckedUpdateInput = {};
    for (const k of ['firstName', 'lastName', 'gender', 'nationality', 'addressLine', 'city', 'state', 'zipCode', 'country', 'guardianName', 'guardianRelation', 'currentClass'] as const) {
      const v = dto[k]?.trim();
      if (v) data[k] = v;
    }
    if (dto.email) data.email = dto.email.trim().toLowerCase();
    const dob = dto.dateOfBirth ? new Date(dto.dateOfBirth.slice(0, 10)) : null;
    if (dob) {
      const age = ageOn(dob);
      if (age < 10 || age > 40) throw new BadRequestException({ message: 'Please check your date of birth', code: 'INVALID_DOB' });
      data.dateOfBirth = dob;
    }
    if (dto.guardianPhone) {
      const phone = this.phoneOf(p, dto.guardianPhone);
      if (!phone) throw new BadRequestException({ message: 'Check the guardian mobile number, or type it with its country code, like +44…', code: 'INVALID_PHONE' });
      data.guardianPhone = phone;
    }
    const refPhone = dto.reference ? this.phoneOf(p, dto.reference.phone) : null;
    if (dto.reference && !refPhone) {
      throw new BadRequestException({ message: "Check your reference's contact number, or type it with its country code, like +44…", code: 'INVALID_PHONE' });
    }
    if (refPhone && refPhone === p.phone) {
      throw new BadRequestException({ message: "Your reference's number cannot be your own number", code: 'REFERENCE_IS_SELF' });
    }

    return this.prisma.$transaction(async (tx) => {
      const fresh = await lockProfile(tx, p.id);
      this.assertEditable(fresh);
      const next = {
        firstName: dto.firstName?.trim() || fresh.firstName,
        lastName: dto.lastName?.trim() || fresh.lastName,
        dateOfBirth: dob ?? fresh.dateOfBirth,
        gender: dto.gender ?? fresh.gender,
      };
      this.assertIdentityUnchanged(fresh, next);
      await this.recheckIdentityPapers(tx, fresh, next);
      if (Object.keys(data).length) await tx.athleteProfile.update({ where: { id: p.id }, data });
      if (dto.primarySport?.trim()) {
        const primarySport = canonicalSport(dto.primarySport.trim());
        await tx.sportsProfile.upsert({ where: { profileId: p.id }, update: { primarySport }, create: { profileId: p.id, primarySport } });
      }
      // Needs the sport, which the same form asks for (or already has).
      if (dto.rankingLevel) await tx.sportsProfile.updateMany({ where: { profileId: p.id }, data: { rankingLevel: dto.rankingLevel } });
      if (dto.schoolName?.trim()) {
        const institutionName = dto.schoolName.trim();
        await tx.academicRecord.upsert({
          where: { profileId_level: { profileId: p.id, level: 'HIGH_SCHOOL' } },
          update: { institutionName },
          create: { profileId: p.id, level: 'HIGH_SCHOOL', institutionName },
        });
      }
      if (dto.reference) {
        const ref = { name: dto.reference.name.trim(), designation: dto.reference.designation, organization: dto.reference.organization.trim(), phone: refPhone! };
        await tx.athleteReference.upsert({
          where: { profileId_position: { profileId: p.id, position: 1 } },
          update: ref,
          create: { ...ref, profileId: p.id, position: 1 },
        });
      }
      return this.refreshSteps(tx, p.id);
    });
  }

  async saveAcademic(user: AuthUser, dto: AcademicInfoDto) {
    const p = await this.editable(user);
    const levels = dto.records.map((r) => r.level);
    if (new Set(levels).size !== levels.length) throw new BadRequestException({ message: 'Each academic level can only appear once', code: 'DUPLICATE_LEVEL' });
    if (!levels.includes('HIGH_SCHOOL')) throw new BadRequestException({ message: 'High School (10th) details are required', code: 'HIGH_SCHOOL_REQUIRED' });
    await this.assertDocs(user.id, dto.records.map((r) => r.certificateDocumentId));
    return this.prisma.$transaction(async (tx) => {
      await tx.academicRecord.deleteMany({ where: { profileId: p.id } });
      await tx.academicRecord.createMany({ data: dto.records.map((r) => ({ ...r, profileId: p.id })) });
      return tx.athleteProfile.update({ where: { id: p.id }, data: { stepsCompleted: this.markStep(p.stepsCompleted, 2) }, include: FULL });
    });
  }

  async saveSports(user: AuthUser, dto: SportsInfoDto) {
    const p = await this.editable(user);
    await this.assertDocs(user.id, [dto.medicalClearanceDocumentId, dto.sportsIdDocumentId, dto.coachCertificationDocumentId]);
    if (dto.previousInjuries && !dto.injuryDetails) {
      throw new BadRequestException({ message: 'Please describe your previous injuries', code: 'INJURY_DETAILS_REQUIRED' });
    }
    // Store the shared catalogue name ("Swimming" → "Aquatics (…)") so it matches programmes' eligible sports.
    dto = { ...dto, primarySport: canonicalSport(dto.primarySport) };
    return this.prisma.$transaction(async (tx) => {
      await tx.sportsProfile.upsert({ where: { profileId: p.id }, update: dto, create: { ...dto, profileId: p.id } });
      return tx.athleteProfile.update({ where: { id: p.id }, data: { stepsCompleted: this.markStep(p.stepsCompleted, 3) }, include: FULL });
    });
  }

  async saveDocuments(user: AuthUser, dto: DocumentsDto) {
    const p = await this.editable(user);
    await this.assertDocs(user.id, dto.documents.map((d) => d.documentId));
    return this.prisma.$transaction(async (tx) => {
      for (const d of dto.documents) {
        await tx.athleteDocument.upsert({
          where: { profileId_type: { profileId: p.id, type: d.type } },
          update: { documentId: d.documentId, verificationStatus: 'PENDING', verifiedAt: null, verifiedById: null, remarks: null },
          create: { profileId: p.id, type: d.type, documentId: d.documentId },
        });
      }
      const photo = dto.documents.find((d) => d.type === 'PROFILE_PHOTO');
      if (photo) await tx.athleteProfile.update({ where: { id: p.id }, data: { profilePhotoDocumentId: photo.documentId } });
      return this.refreshSteps(tx, p.id);
    });
  }

  async saveReferences(user: AuthUser, dto: ReferencesDto) {
    const p = await this.editable(user);
    if (!dto.references.some((r) => r.position === 1)) throw new BadRequestException({ message: 'Reference 1 is required', code: 'REFERENCE_REQUIRED' });
    await this.assertDocs(user.id, dto.references.map((r) => r.certificationDocumentId));
    return this.prisma.$transaction(async (tx) => {
      await tx.athleteReference.deleteMany({ where: { profileId: p.id } });
      await tx.athleteReference.createMany({
        data: dto.references.map((r) => ({ ...r, phone: this.phoneOf(p, r.phone) ?? r.phone, profileId: p.id })),
      });
      return tx.athleteProfile.update({ where: { id: p.id }, data: { stepsCompleted: this.markStep(p.stepsCompleted, 4) }, include: FULL });
    });
  }

  completeness(p: FullProfile) {
    const missing: string[] = [];
    const step1 = !!(this.hasName(p) && p.dateOfBirth && p.gender && p.nationality && p.email && p.addressLine && p.city && (p.country !== 'India' || (p.state && p.zipCode)));
    if (!step1) missing.push('Personal info (Step 1)');
    const minor = p.dateOfBirth ? ageOn(p.dateOfBirth) < 18 : false;
    if (minor && !(p.guardianName && p.guardianPhone)) missing.push('Guardian details (athlete is under 18)');
    const step2 = p.academics.some((a) => a.level === 'HIGH_SCHOOL');
    if (!step2) missing.push('Academic info (Step 2)');
    const step3 = !!p.sports?.primarySport;
    if (!step3) missing.push('Sports metrics (Step 3)');
    const types = new Set(p.documents.map((d) => d.type));
    const verified = isAadhaarVerified(p);
    const needed = requiredDocuments(p);
    const missingDocs = needed.filter((t) => !types.has(t));
    if (missingDocs.length) missing.push(`Mandatory documents: ${missingDocs.join(', ')}`);
    const step4 = !missingDocs.length && p.references.some((r) => r.position === 1);
    if (!p.references.some((r) => r.position === 1)) missing.push('Reference 1');
    // One entry per thing the athlete has to do, for the progress bar and the form that completes the profile.
    const address = !!(p.addressLine && p.city && (p.country !== 'India' || (p.state && p.zipCode)));
    const todo: [string, string, boolean][] = [
      ['name', 'Your name', this.hasName(p)],
      ['dateOfBirth', 'Date of birth', !!p.dateOfBirth],
      ['gender', 'Gender', !!p.gender],
      ['address', 'Address', address],
      ['GOVT_ID', 'Government ID', !missingDocs.includes('GOVT_ID')],
      ['DOB_PROOF', 'Date of birth proof', !missingDocs.includes('DOB_PROOF')],
      ['ADDRESS_PROOF', 'Address proof', !missingDocs.includes('ADDRESS_PROOF')],
      ['nationality', 'Nationality', !!p.nationality],
      ['email', 'Email', !!p.email],
      ['PROFILE_PHOTO', 'Your photo', !missingDocs.includes('PROFILE_PHOTO')],
      ['sport', 'Your sport', step3],
      ['school', 'Your school', step2],
      ['reference', 'One reference', p.references.some((r) => r.position === 1)],
      ...(minor ? ([['guardian', 'Parent or guardian', !!(p.guardianName && p.guardianPhone)]] as [string, string, boolean][]) : []),
    ];
    const done = todo.filter(([, , ok]) => ok).length;
    const sent = p.status === ProfileStatus.SUBMITTED || p.status === ProfileStatus.VERIFIED;
    return {
      /** Whether the athlete can apply now, and what the short form still has to ask. */
      apply: applyReadiness(p),
      /** The complete profile, checked by staff before a university gets it. The last 5% is pressing Submit. */
      progress: {
        percent: sent ? 100 : Math.floor((done / todo.length) * 95),
        remaining: todo.filter(([, , ok]) => !ok).map(([key, label]) => ({ key, label })),
      },
      aadhaarVerified: verified,
      requiredDocuments: needed as string[],
      steps: { personal: step1, academic: step2, sports: step3, documents: step4 },
      missing,
      missingDocuments: missingDocs,
      isMinor: minor,
      canSubmit: missing.length === 0 && EDITABLE.includes(p.status),
    };
  }

  async submit(user: AuthUser) {
    const { id } = await this.editable(user);
    return this.prisma.$transaction(async (tx) => {
      const p = await lockProfile(tx, id);
      this.assertEditable(p);
      const c = this.completeness(p);
      if (c.missing.length) throw new BadRequestException({ message: 'Your profile is incomplete', code: 'PROFILE_INCOMPLETE', missing: c.missing });
      const updated = await tx.athleteProfile.update({
        where: { id: p.id },
        data: { status: ProfileStatus.SUBMITTED, submittedAt: new Date() },
        include: FULL,
      });
      await this.outbox.add<ProfileSubmittedEvent>(tx, Events.ProfileSubmitted, {
        userId: p.userId,
        profileId: p.id,
        athleteCode: p.athleteCode!,
        fullName: [p.firstName, p.lastName].filter(Boolean).join(' '),
      });
      return updated;
    });
  }

  /** `dto.version` is the profile's updatedAt as the reviewer saw it, so a decision never lands on something newer. */
  async review(id: string, dto: ReviewDto, actor: AuthUser) {
    return this.prisma.$transaction(async (tx) => {
      const p = await lockProfile(tx, id);
      assertNotOwnProfile(p, actor);
      if (p.updatedAt.getTime() !== new Date(dto.version).getTime()) {
        throw new ConflictException({ message: 'This profile was changed or decided by someone else after you opened it. Reload it and check again.', code: 'STALE' });
      }
      if (p.status === ProfileStatus.DRAFT) throw new ConflictException({ message: 'Profile has not been submitted yet', code: 'NOT_SUBMITTED' });
      if (dto.decision === 'VERIFIED' && p.identity?.status === IdentityStatus.REVIEW) {
        throw new ConflictException({ message: 'Decide the Aadhaar check before verifying the profile', code: 'IDENTITY_IN_REVIEW' });
      }
      const needed = this.completeness(p).requiredDocuments;
      if (dto.decision === 'VERIFIED' && needed.some((t) => p.documents.find((d) => d.type === t)?.verificationStatus !== 'VERIFIED')) {
        throw new ConflictException({ message: 'Verify all mandatory documents before verifying the profile', code: 'DOCUMENTS_UNVERIFIED' });
      }
      const updated = await tx.athleteProfile.update({
        where: { id },
        data: { status: dto.decision, reviewedAt: new Date(), reviewedById: actor.id, reviewRemarks: dto.remarks },
        include: FULL,
      });
      await this.outbox.add<ProfileReviewedEvent>(tx, Events.ProfileReviewed, {
        userId: p.userId,
        profileId: p.id,
        status: dto.decision,
        remarks: dto.remarks,
      });
      await this.audit.log(actor, { action: `profile.${dto.decision.toLowerCase()}`, entityType: 'AthleteProfile', entityId: id, before: { status: p.status }, after: { status: dto.decision, remarks: dto.remarks } }, tx);
      return updated;
    });
  }

  async verifyDocument(profileId: string, docRowId: string, dto: VerifyDocumentDto, actor: AuthUser) {
    const changed = () =>
      new ConflictException({ message: 'The athlete replaced this file, or someone else decided on it, after you opened the page. Reload it and look at the new file.', code: 'STALE' });
    const row = await this.prisma.athleteDocument.findFirst({ where: { id: docRowId, profileId }, include: { profile: { select: { userId: true } } } });
    if (!row) throw new NotFoundException({ message: 'Document not found', code: 'NOT_FOUND' });
    assertNotOwnProfile(row.profile, actor);
    // The row stays the same when the athlete uploads another file, so the decision names the file itself.
    if (row.documentId !== dto.documentId) throw changed();
    if (dto.verificationStatus !== 'PENDING') {
      const views = await this.http.post<{ userId: string | null }[]>('document', '/internal/documents/views', { ids: [dto.documentId] });
      if (!views.some((v) => v.userId === actor.id)) {
        throw new ConflictException({ message: 'Open the document before you decide on it', code: 'DOCUMENT_NOT_OPENED' });
      }
    }
    return this.prisma.$transaction(async (tx) => {
      const { count } = await tx.athleteDocument.updateMany({
        where: { id: docRowId, documentId: dto.documentId, updatedAt: row.updatedAt },
        data: { verificationStatus: dto.verificationStatus, remarks: dto.remarks ?? null, verifiedById: actor.id, verifiedAt: new Date() },
      });
      if (count !== 1) throw changed();
      await this.audit.log(actor, { action: 'document.verify', entityType: 'AthleteDocument', entityId: docRowId, before: { status: row.verificationStatus }, after: dto }, tx);
      return tx.athleteDocument.findUniqueOrThrow({ where: { id: docRowId } });
    });
  }
}
