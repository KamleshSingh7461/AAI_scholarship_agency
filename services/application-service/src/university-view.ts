import { can, Role } from '@aci/contracts';
import { AWARDED_STATUSES, type AuthUser } from '@aci/nest-common';

/** Application statuses a university rep may see: once the application has been forwarded to their university. */
export const UNIVERSITY_VISIBLE_STATUSES = ['FORWARDED_TO_UNIVERSITY', 'UNIVERSITY_APPROVED', 'UNIVERSITY_REJECTED', 'AGREEMENTS_PENDING', 'AWARDED'];
/** EXPIRED counts once we had sent the application: the university approved it, but the athlete did not sign in time. */
export const universitySees = (a: { status: string; forwardedAt?: Date | null }) => UNIVERSITY_VISIBLE_STATUSES.includes(a.status) || (a.status === 'EXPIRED' && !!a.forwardedAt);
/** The same rule for a query */
export const UNIVERSITY_SEES = { OR: [{ status: { in: UNIVERSITY_VISIBLE_STATUSES } }, { status: 'EXPIRED', forwardedAt: { not: null } }] };
/** Direct requests a university may see: those our team has sent to it. */
export const UNIVERSITY_VISIBLE_REQUESTS = ['SENT', 'INTERESTED', 'NOT_SELECTED', 'CONVERTED'];

/** The only notes a university reads: its own decision. What our staff write at other steps stays with us. */
const DECISIONS = ['UNIVERSITY_APPROVED', 'UNIVERSITY_REJECTED'];
export const noteForUniversity = (toStatus: string, note: string | null) => (DECISIONS.includes(toStatus) ? note : null);

/**
 * What a university gets of an application. A list of what is allowed, so a column added later stays with us until
 * somebody decides otherwise: no fees, no consent record, no staff ids and no staff notes.
 */
const APPLICATION_FIELDS = [
  'id', 'applicationNo', 'athleteUserId', 'athleteProfileId', 'athleteCode', 'athleteName', 'athletePhone', 'whatsappNumber', 'athleteEmail',
  'sport', 'isMinor', 'guardian', 'memberUntil', 'programId', 'programName', 'universityId', 'universityName', 'academicYear', 'durationYears',
  'currency', 'annualValue', 'totalValue', 'usdInrRate4', 'statement', 'preferredCourse', 'status', 'submittedAt', 'forwardedAt',
  'universityDecisionAt', 'universityDecisionNote', 'universityApprovalDocumentId', 'approvalRecordedAt', 'approvalRecordedByRole', 'approvalNote',
  'approvalDocumentId', 'approvalReturnedAt', 'approvalReturnReason', 'rejectionReason', 'createdAt', 'updatedAt',
];

const AWARD_FIELDS = [
  'id', 'awardNo', 'applicationId', 'athleteUserId', 'athleteCode', 'athleteName', 'whatsappNumber', 'athleteEmail', 'sport', 'isMinor', 'guardian',
  'universityId', 'universityName', 'programId', 'programName', 'academicYear', 'durationYears', 'currency', 'tuitionPerYear', 'roomPerYear',
  'foodPerYear', 'otherPerYear', 'annualValue', 'totalValue', 'universityFundedAnnual', 'companyFundedAnnual', 'usdInrRate4', 'status', 'currentYear',
  'offeredAt', 'agreementsDeadline', 'grantDate', 'startDate', 'endDate', 'scholarshipSignedAt', 'scholarshipSignedDocumentId',
  // Whether the athlete signed with us, not the agreement itself: it holds their admin fee.
  'agencySignedAt',
  'universityConfirmationStatus', 'universityConfirmedAt', 'universityConfirmationDocumentId', 'universityConfirmationNote',
  'suspendedAt', 'suspensionReason', 'revokedAt', 'revokeReason', 'completedAt', 'createdAt', 'updatedAt',
];

type Row = Record<string, any>;
const pick = (row: Row, fields: string[]): Row => Object.fromEntries(fields.filter((f) => row[f] !== undefined).map((f) => [f, row[f]]));

export function universityApplication(a: Row): Row {
  return {
    ...pick(a, APPLICATION_FIELDS),
    ...(a.history
      ? {
          history: a.history
            .filter((h: Row) => UNIVERSITY_VISIBLE_STATUSES.includes(h.toStatus) || h.toStatus === 'EXPIRED')
            .map((h: Row) => ({
              id: h.id,
              fromStatus: UNIVERSITY_VISIBLE_STATUSES.includes(h.fromStatus) ? h.fromStatus : null,
              toStatus: h.toStatus,
              actorRole: h.actorRole,
              note: noteForUniversity(h.toStatus, h.note),
              createdAt: h.createdAt,
            })),
        }
      : {}),
    ...(a.award !== undefined ? { award: a.award && universityAward(a.award) } : {}),
  };
}

export function universityAward(a: Row): Row {
  return {
    ...pick(a, AWARD_FIELDS),
    ...(a.years ? { years: a.years.map(({ agencyEnvelopeId, reminderSentAt, ...y }: Row) => y) } : {}),
    ...(a.application ? { application: universityApplication(a.application) } : {}),
  };
}

export const isRep = (u: AuthUser) => u.role === Role.UNIVERSITY_REP;

/**
 * Until the scholarship is awarded (approved, signed and our admin fee settled) a university contacts the athlete only
 * through us, so it gets no phone, email or guardian contact. After that, colleagues who work with athletes do.
 */
const awarded = (row: Row, kind: 'application' | 'award'): boolean =>
  kind === 'award' ? AWARDED_STATUSES.includes(row.status) : row.status === 'AWARDED' || (!!row.award && AWARDED_STATUSES.includes(row.award.status));
const contacts = (u: AuthUser, row: Row, kind: 'application' | 'award'): Row => {
  const open = can(u, 'athletes.profile') && awarded(row, kind);
  const guardian = row.guardian && typeof row.guardian === 'object' ? { name: row.guardian.name ?? null, relation: row.guardian.relation ?? null } : null;
  return {
    ...row,
    ...(open ? {} : { ...Object.fromEntries(['athletePhone', 'whatsappNumber', 'athleteEmail'].filter((k) => k in row).map((k) => [k, null])), ...('guardian' in row ? { guardian } : {}) }),
    // Same rule for what hangs below, judged by the award or application above it
    ...(row.award ? { award: contacts(u, { ...row.award, status: row.award.status }, 'award') } : {}),
    ...(row.application ? { application: contacts(u, { ...row.application, award: { status: row.status } }, 'application') } : {}),
    contactsShared: open,
  };
};
export const applicationFor = (u: AuthUser, a: Row): any => (isRep(u) ? contacts(u, universityApplication(a), 'application') : a);
export const awardFor = (u: AuthUser, a: Row): any => (isRep(u) ? contacts(u, universityAward(a), 'award') : a);

/** Approvals one person recorded and a second has to confirm */
export const AWAITING_APPROVAL = { status: 'FORWARDED_TO_UNIVERSITY' as const, approvalRecordedAt: { not: null } };
