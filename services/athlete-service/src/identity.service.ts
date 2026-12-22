import { createHash } from 'node:crypto';
import { BadRequestException, ConflictException, ForbiddenException, HttpException, HttpStatus, Injectable, NotFoundException } from '@nestjs/common';
import { Events, ProfileStatus, type ProfileReviewedEvent } from '@aci/contracts';
import { AuditService, OutboxService, RedisService, type AuthUser } from '@aci/nest-common';
import { canSelfCorrect, compareWithProfile, sameName, splitName, type AadhaarAddress, type AadhaarIdentity } from './aadhaar';
import { AthleteService, ageOn, EDITABLE, FULL, IdentityStatus, lockProfile, type FullProfile, type Tx, assertNotOwnProfile } from './athlete.service';
import { DigiLockerClient } from './digilocker.client';
import type { IdentityCompleteDto, IdentityDecisionDto, IdentityStartDto } from './dto';
import { PrismaService } from './prisma.service';
import { Prisma } from './generated/prisma';

/** Change this when the consent wording on the website changes, so each record says what was agreed to. */
export const CONSENT_VERSION = '2026-12-16';
const STATE_TTL_SECONDS = 600;
const STARTS_PER_HOUR = 10;

interface PendingStart {
  userId: string;
  verifier: string;
  consentBy: 'SELF' | 'GUARDIAN';
  guardianName: string | null;
  consentAt: string;
}

const stateKey = (state: string) => `athlete:identity:state:${createHash('sha256').update(state).digest('hex')}`;
/** With only a year of birth the exact age is unknown: the youngest and the oldest they can be. */
const ageRange = (dob: Date | null, year: number): [number, number] => {
  if (dob) return [ageOn(dob), ageOn(dob)];
  const oldest = new Date().getUTCFullYear() - year;
  return [oldest - 1, oldest];
};
const isoDay = (d: Date | null | undefined) => d?.toISOString().slice(0, 10) ?? null;

/** Aadhaar verification through DigiLocker. The rules are written down in docs/DIGILOCKER.md. */
@Injectable()
export class IdentityService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly redis: RedisService,
    private readonly digilocker: DigiLockerClient,
    private readonly athletes: AthleteService,
    private readonly outbox: OutboxService,
    private readonly audit: AuditService,
  ) {}

  /** What the athlete can do next about verification (for the portal's buttons). */
  options(p: FullProfile) {
    const s = p.identity?.status;
    return {
      available: this.digilocker.enabled,
      canStart: this.digilocker.enabled && p.status !== ProfileStatus.REJECTED && s !== IdentityStatus.VERIFIED && s !== IdentityStatus.REJECTED,
      canAcceptAadhaar: s === IdentityStatus.REVIEW && EDITABLE.includes(p.status) && canSelfCorrect(p.identity!.mismatch),
    };
  }

  private assertCanStart(p: FullProfile) {
    if (p.identity?.status === IdentityStatus.VERIFIED) {
      throw new ConflictException({ message: 'Your account is already Aadhaar verified', code: 'ALREADY_VERIFIED' });
    }
    if (p.identity?.status === IdentityStatus.REJECTED || p.status === ProfileStatus.REJECTED) {
      throw new ConflictException({ message: 'Aadhaar verification is closed for this account. Please contact support.', code: 'IDENTITY_REJECTED' });
    }
  }

  async start(user: AuthUser, dto: IdentityStartDto): Promise<{ url: string }> {
    if (!this.digilocker.enabled) {
      throw new ConflictException({ message: 'Aadhaar verification is not available right now. Please upload your documents instead.', code: 'DIGILOCKER_DISABLED' });
    }
    const p = await this.athletes.getOrCreate(user);
    this.assertCanStart(p);
    const guardianName = dto.guardianName?.replace(/\s+/g, ' ').trim() || null;
    if (dto.consentBy === 'GUARDIAN' && !guardianName) {
      throw new BadRequestException({ message: "Please enter the parent or guardian's name", code: 'GUARDIAN_REQUIRED' });
    }
    if (dto.consentBy === 'SELF' && p.dateOfBirth && ageOn(p.dateOfBirth) < 18) {
      throw new BadRequestException({ message: 'You are under 18, so a parent or guardian must agree to this.', code: 'GUARDIAN_CONSENT_REQUIRED' });
    }
    const hit = await this.redis.hit(`athlete:identity:start:${user.id}`, STARTS_PER_HOUR, 3600);
    if (hit.limited) {
      throw new HttpException({ message: 'Too many tries. Please wait an hour, or upload your documents instead.', code: 'RATE_LIMITED' }, HttpStatus.TOO_MANY_REQUESTS);
    }
    const { state, verifier } = this.digilocker.newVerifier();
    const pending: PendingStart = {
      userId: user.id,
      verifier,
      consentBy: dto.consentBy,
      guardianName: dto.consentBy === 'GUARDIAN' ? guardianName : null,
      consentAt: new Date().toISOString(),
    };
    await this.redis.client.set(stateKey(state), JSON.stringify(pending), 'EX', STATE_TTL_SECONDS);
    return { url: this.digilocker.authorizeUrl(state, verifier) };
  }

  async complete(user: AuthUser, dto: IdentityCompleteDto): Promise<FullProfile> {
    // Read and deleted in one step: a return link works once.
    const raw = await this.redis.client.getdel(stateKey(dto.state));
    if (!raw) {
      throw new BadRequestException({ message: 'This DigiLocker sign-in has expired or was already used. Please start again.', code: 'DIGILOCKER_STATE_INVALID' });
    }
    const pending = JSON.parse(raw) as PendingStart;
    if (pending.userId !== user.id) {
      throw new ForbiddenException({ message: 'You started this with a different account. Please start again from this one.', code: 'DIGILOCKER_WRONG_ACCOUNT' });
    }
    const current = await this.athletes.getOrCreate(user);
    this.assertCanStart(current);

    const { subjectHash, personHash, identity } = await this.digilocker.fetchAadhaar(dto.code, pending.verifier);
    const dob = identity.dob ? new Date(`${identity.dob}T00:00:00.000Z`) : null;
    const [age, oldest] = ageRange(dob, identity.year);
    if (oldest < 10 || age > 40) {
      throw new BadRequestException({
        message: "This does not look like the athlete's own Aadhaar (the age does not fit). Please use the athlete's Aadhaar, not a parent's.",
        code: 'AADHAAR_AGE',
      });
    }
    if (age < 18 && pending.consentBy !== 'GUARDIAN') {
      throw new BadRequestException({
        message: dob
          ? 'The Aadhaar shows you are under 18, so a parent or guardian must agree. Nothing was saved. Please start again with their consent.'
          : 'The Aadhaar shows only a year of birth, and you may be under 18, so a parent or guardian must agree. Nothing was saved. Please start again with their consent.',
        code: 'GUARDIAN_CONSENT_REQUIRED',
      });
    }
    if (age < 18 && sameName(pending.guardianName ?? '', identity.name)) {
      throw new BadRequestException({ message: "Please enter the parent or guardian's name, not the athlete's. Nothing was saved.", code: 'GUARDIAN_CONSENT_REQUIRED' });
    }

    // The same person through a second DigiLocker account is still the same person.
    const used = await this.prisma.identityVerification.findFirst({
      where: { profileId: { not: current.id }, OR: [{ subjectHash }, ...(personHash ? [{ personHash }] : [])] },
      select: { id: true },
    });
    if (used) return this.refuseDuplicate(user, current.id);

    try {
      return await this.prisma.$transaction(async (tx) => {
        const p = await lockProfile(tx, current.id);
        this.assertCanStart(p);
        const mismatch = compareWithProfile(p, identity);
        const ok = mismatch.length === 0;
        const data = {
          status: ok ? IdentityStatus.VERIFIED : IdentityStatus.REVIEW,
          subjectHash,
          personHash,
          verifiedName: identity.name,
          verifiedDateOfBirth: dob,
          verifiedYearOfBirth: identity.year,
          verifiedGender: identity.gender,
          mismatch,
          pendingAddress: ok ? Prisma.DbNull : ({ ...identity.address } as Prisma.InputJsonObject),
          consentAt: new Date(pending.consentAt),
          consentBy: pending.consentBy,
          consentGuardianName: pending.guardianName,
          consentVersion: CONSENT_VERSION,
          verifiedAt: ok ? new Date() : null,
          decidedById: null,
          decidedAt: null,
          remarks: null,
        };
        await tx.identityVerification.upsert({ where: { profileId: p.id }, update: data, create: { ...data, profileId: p.id } });
        const filled = ok ? await this.fill(tx, p.id, identity.address, false) : [];
        await this.audit.log(
          user,
          { action: ok ? 'identity.verified' : 'identity.review', entityType: 'AthleteProfile', entityId: p.id, after: { mismatch, filled, consentBy: pending.consentBy } },
          tx,
        );
        return this.athletes.refreshSteps(tx, p.id);
      });
    } catch (e) {
      if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === 'P2002') return this.refuseDuplicate(user, current.id);
      throw e;
    }
  }

  private async refuseDuplicate(user: AuthUser, profileId: string): Promise<never> {
    await this.audit.log(user, { action: 'identity.duplicate_refused', entityType: 'AthleteProfile', entityId: profileId });
    throw new ConflictException({
      message: 'This Aadhaar is already used on another athlete account. Log in with the mobile number you used before, or contact support.',
      code: 'IDENTITY_IN_USE',
    });
  }

  /** The athlete agrees their own typing was wrong and takes the Aadhaar value. Only for a single slip. */
  async acceptAadhaar(user: AuthUser): Promise<FullProfile> {
    const current = await this.athletes.getOrCreate(user);
    return this.prisma.$transaction(async (tx) => {
      const p = await lockProfile(tx, current.id);
      if (!this.options(p).canAcceptAadhaar) {
        throw new ConflictException({ message: 'Our team needs to check this first. We will update your profile.', code: 'IDENTITY_NEEDS_STAFF' });
      }
      return this.approve(tx, p, user, 'identity.corrected_by_athlete');
    });
  }

  async decide(profileId: string, dto: IdentityDecisionDto, actor: AuthUser): Promise<FullProfile> {
    const remarks = dto.remarks?.trim() || undefined;
    if (dto.decision !== 'APPROVE' && !remarks) throw new BadRequestException({ message: 'Please write the reason', code: 'REMARKS_REQUIRED' });
    return this.prisma.$transaction(async (tx) => {
      const p = await lockProfile(tx, profileId);
      assertNotOwnProfile(p, actor);
      const id = p.identity;
      if (!id) throw new NotFoundException({ message: 'This athlete has no Aadhaar check', code: 'NOT_FOUND' });

      if (dto.decision === 'APPROVE') {
        if (id.status !== IdentityStatus.REVIEW) {
          throw new ConflictException({ message: 'Only a check waiting for review can be approved', code: 'IDENTITY_NOT_IN_REVIEW' });
        }
        return this.reopenIfIncomplete(tx, await this.approve(tx, p, actor, 'identity.approved', remarks), remarks);
      }
      if (dto.decision === 'RESET') {
        await tx.identityVerification.delete({ where: { profileId } });
      } else {
        await tx.identityVerification.update({
          where: { profileId },
          data: { status: IdentityStatus.REJECTED, verifiedAt: null, pendingAddress: Prisma.DbNull, decidedById: actor.id, decidedAt: new Date(), remarks },
        });
      }
      await this.audit.log(
        actor,
        { action: dto.decision === 'RESET' ? 'identity.reset' : 'identity.rejected', entityType: 'AthleteProfile', entityId: profileId, before: { status: id.status }, after: { remarks } },
        tx,
      );
      return this.reopenIfIncomplete(tx, await tx.athleteProfile.findUniqueOrThrow({ where: { id: profileId }, include: FULL }), remarks);
    });
  }

  private async approve(tx: Tx, p: FullProfile, actor: AuthUser, action: string, remarks?: string): Promise<FullProfile> {
    const row = await tx.identityVerification.findUniqueOrThrow({ where: { profileId: p.id } });
    await this.fill(tx, p.id, (row.pendingAddress ?? null) as AadhaarAddress | null, true);
    await tx.identityVerification.update({
      where: { profileId: p.id },
      data: { status: IdentityStatus.VERIFIED, verifiedAt: new Date(), mismatch: [], pendingAddress: Prisma.DbNull, decidedById: actor.id, decidedAt: new Date(), remarks: remarks ?? null },
    });
    const before = { firstName: p.firstName, lastName: p.lastName, dateOfBirth: isoDay(p.dateOfBirth), gender: p.gender };
    await this.audit.log(actor, { action, entityType: 'AthleteProfile', entityId: p.id, before, after: { corrected: row.mismatch, remarks } }, tx);
    return this.athletes.refreshSteps(tx, p.id);
  }

  /**
   * Copies verified details to the profile. Normally only empty fields are filled. With `correct`, the fields that
   * differ (name, date of birth, gender) are replaced as well; contact details are never replaced.
   */
  private async fill(tx: Tx, profileId: string, address: AadhaarAddress | null, correct: boolean): Promise<string[]> {
    const p = await tx.athleteProfile.findUniqueOrThrow({ where: { id: profileId }, include: { identity: true } });
    const id = p.identity!;
    const data: Prisma.AthleteProfileUpdateInput = {};
    const wrong = correct
      ? compareWithProfile(p, { name: id.verifiedName, dob: isoDay(id.verifiedDateOfBirth), year: id.verifiedYearOfBirth, gender: id.verifiedGender as AadhaarIdentity['gender'] })
      : [];
    if (!p.firstName?.trim() || wrong.includes('name')) Object.assign(data, splitName(id.verifiedName));
    // A year alone cannot correct a wrong date: it is cleared, and the athlete enters it again inside the verified year.
    if (!p.dateOfBirth || wrong.includes('dateOfBirth')) data.dateOfBirth = id.verifiedDateOfBirth;
    if ((!p.gender && id.verifiedGender) || wrong.includes('gender')) data.gender = id.verifiedGender;
    // The address is one unit: a typed street with an Aadhaar city would be an address that does not exist.
    if (address && !p.addressLine && !p.city && !p.state && !p.zipCode) Object.assign(data, address, { country: 'India' });
    if (ageRange(id.verifiedDateOfBirth, id.verifiedYearOfBirth)[0] < 18 && !p.guardianName && id.consentGuardianName) data.guardianName = id.consentGuardianName;
    const fields = Object.keys(data);
    if (fields.length) await tx.athleteProfile.update({ where: { id: profileId }, data });
    return fields;
  }

  /** A submitted profile that relied on Aadhaar is no longer complete without it: give it back to the athlete. */
  private async reopenIfIncomplete(tx: Tx, p: FullProfile, remarks?: string): Promise<FullProfile> {
    if (p.status !== ProfileStatus.SUBMITTED && p.status !== ProfileStatus.VERIFIED) return p;
    const { missing } = this.athletes.completeness(p);
    if (!missing.length) return p;
    const note = [remarks, `Please add: ${missing.join(', ')}.`].filter(Boolean).join(' ').slice(0, 1000);
    const updated = await tx.athleteProfile.update({ where: { id: p.id }, data: { status: ProfileStatus.CHANGES_REQUESTED, reviewRemarks: note }, include: FULL });
    await this.outbox.add<ProfileReviewedEvent>(tx, Events.ProfileReviewed, { userId: p.userId, profileId: p.id, status: ProfileStatus.CHANGES_REQUESTED, remarks: note });
    return updated;
  }
}
