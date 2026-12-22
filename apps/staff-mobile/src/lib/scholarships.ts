import type { Page } from './types';

/** Applications, students, agreements and yearly renewals, as answered by the server. Amounts are in paise or cents. */
export interface Application {
  /** False for a university before the scholarship is awarded: it reaches the athlete through us */
  contactsShared?: boolean;
  id: string;
  applicationNo: string;
  athleteUserId: string;
  athleteProfileId: string;
  athleteCode: string;
  athleteName: string;
  athletePhone: string;
  athleteEmail: string | null;
  sport: string | null;
  isMinor: boolean;
  memberUntil: string | null;
  programId: string;
  programName: string;
  universityId: string;
  universityName: string;
  academicYear: string;
  durationYears: number;
  currency: string;
  annualValue: number;
  totalValue: number;
  statement: string | null;
  preferredCourse: string | null;
  status: string;
  feeTotalInr: number;
  feeWaived: boolean;
  paymentStatus: string;
  submittedAt: string | null;
  updatedAt: string;
  approvalRecordedAt: string | null;
  approvalNote: string | null;
  universityDecisionNote: string | null;
  rejectionReason: string | null;
  createdByStaffId: string | null;
  /** Made from an "Apply here" request: when the athlete was last asked to choose a course and accept the fee */
  confirmAskedAt?: string | null;
  confirmAskCount?: number;
  agencyConsentAt?: string | null;
}
export interface Consent {
  feeBps: number;
  estimatedFee: number;
  currency: string;
  acceptedByName: string | null;
  acceptedAt: string;
  version: string;
  textSha256: string;
  ip: string | null;
  userAgent: string | null;
  text: string;
}
export interface ApplicationDetail extends Application {
  agencyConsent: Consent | null;
  history: { id: string; fromStatus: string | null; toStatus: string; note: string | null; actorRole: string | null; createdAt: string }[];
  notes: { id: string; authorName: string | null; body: string; createdAt: string }[];
  award: { id: string; awardNo: string; status: string } | null;
}
export type ApplicationList = Page<Application> & { statusCounts: Record<string, number>; awaitingApproval: number };

export interface AwardYear {
  id: string;
  yearNumber: number;
  academicYear: string;
  dueDate: string;
  status: string;
  amount: number;
  currentCourse: string | null;
  currentSemester: string | null;
  academicScore: string | null;
  registrationDocumentId: string | null;
  registrationSubmittedAt: string | null;
  scholarshipSignedAt: string | null;
  agencySignedAt: string | null;
  renewedAt: string | null;
}
export interface Award {
  /** False for a university before the scholarship is awarded */
  contactsShared?: boolean;
  id: string;
  awardNo: string;
  applicationId: string;
  athleteUserId: string;
  athleteCode: string;
  athleteName: string;
  whatsappNumber: string;
  athleteEmail: string | null;
  sport: string | null;
  isMinor: boolean;
  guardian: { name?: string; relation?: string; phone?: string } | null;
  universityName: string;
  programName: string;
  durationYears: number;
  currency: string;
  tuitionPerYear: number;
  roomPerYear: number;
  foodPerYear: number;
  otherPerYear: number;
  annualValue: number;
  totalValue: number;
  status: string;
  currentYear: number;
  offeredAt: string;
  agreementsDeadline: string;
  startDate: string | null;
  endDate: string | null;
  scholarshipSignedAt: string | null;
  scholarshipSignedDocumentId: string | null;
  agencySignedAt: string | null;
  agencySignedDocumentId: string | null;
  lastReminderAt: string | null;
  agencyFeeTotalInr: number;
  agencyFeeStatus: string;
  universityConfirmationStatus: string;
  universityConfirmationNote: string | null;
  suspensionReason: string | null;
  revokeReason: string | null;
  years?: AwardYear[];
}
export type AwardList = Page<Award> & { statusCounts: Record<string, number> };

export interface Envelope {
  id: string;
  agreementType: string;
  title: string;
  signerName: string;
  signerEmail: string;
  status: string;
  signedDocumentId: string | null;
  sentAt: string | null;
  viewedAt: string | null;
  signedAt: string | null;
  declineReason: string | null;
  voidReason: string | null;
  expiresAt: string;
  remindersSent: number;
  lastReminderAt: string | null;
  createdAt: string;
}
export type EnvelopeList = Page<Envelope> & { statusCounts: Record<string, number> };

export interface Renewal extends AwardYear {
  daysUntilDue: number;
  award: { id: string; awardNo: string; athleteName: string; athleteCode: string; universityName: string; sport: string | null; status: string };
}
export type RenewalList = Page<Renewal> & { summary: Record<string, number>; policy: { graceDays: number } };

/** Same names as in the web portal. */
export const AGREEMENT: Record<string, string> = {
  SCHOLARSHIP_AWARD: 'Scholarship agreement',
  AGENCY: 'Representation agreement',
  SCHOLARSHIP_RENEWAL: 'Scholarship agreement, renewal',
  AGENCY_RENEWAL: 'Representation agreement, renewal',
};

export const STAGES = ['Submitted', 'Check', 'University', 'Signatures', 'Awarded'];
const STAGE_OF: Record<string, number> = { SUBMITTED: 0, UNDER_REVIEW: 1, FORWARDED_TO_UNIVERSITY: 2, UNIVERSITY_APPROVED: 3, AGREEMENTS_PENDING: 3, AWARDED: 5 };
/** Stages that are done; null when the application ended early or is not paid yet. */
export const stageOf = (status: string): number | null => STAGE_OF[status] ?? null;

/** What a verifier may do now, and what happens next in words. The server allows the same steps. */
/** Made from an "Apply here" request and the athlete has not yet chosen a course and accepted the fee. Same rule as the server. */
export const waitsForAthlete = (a: { status: string; confirmAskedAt?: string | null; agencyConsentAt?: string | null }) =>
  !!a.confirmAskedAt && !a.agencyConsentAt && ['SUBMITTED', 'UNDER_REVIEW'].includes(a.status);

export function applicationStep(a: Pick<Application, 'status' | 'approvalRecordedAt' | 'rejectionReason'> & { confirmAskedAt?: string | null; agencyConsentAt?: string | null }): { can: ('review' | 'forward' | 'reject')[]; next: string } {
  if (a.status === 'UNDER_REVIEW' && waitsForAthlete(a)) return { can: ['reject'], next: 'The athlete still has to choose a course and accept the admin fee. They got a WhatsApp message with a link, and reminders.' };
  switch (a.status) {
    case 'SUBMITTED':
      return { can: ['review', 'reject'], next: 'Start the check to take this application.' };
    case 'UNDER_REVIEW':
      return { can: ['forward', 'reject'], next: 'Verify the profile and documents, then send the application to the university.' };
    case 'FORWARDED_TO_UNIVERSITY':
      return { can: [], next: a.approvalRecordedAt ? 'The approval of the university is recorded. A second person has to confirm it.' : 'The university decides. An admin records the answer in the web portal.' };
    case 'UNIVERSITY_APPROVED':
    case 'AGREEMENTS_PENDING':
      return { can: [], next: 'The athlete has to sign the agreements.' };
    case 'AWARDED':
      return { can: [], next: 'Done. The scholarship is awarded.' };
    case 'PAYMENT_PENDING':
      return { can: [], next: 'The athlete has to pay the application fee first.' };
    default:
      return { can: [], next: a.rejectionReason ? `Closed: ${a.rejectionReason}` : 'This application is closed.' };
  }
}

export const mayRemindAward = (status: string) => ['PENDING_SIGNATURE', 'RENEWAL_DUE', 'SUSPENDED'].includes(status);
export const mayRemindEnvelope = (status: string) => status === 'SENT' || status === 'VIEWED';

export function dueText(days: number): string {
  if (days === 0) return 'due today';
  const n = Math.abs(days);
  const s = n === 1 ? '1 day' : `${n} days`;
  return days > 0 ? `due in ${s}` : `${s} late`;
}
export const withCount = (label: string, n: number | undefined) => (n ? `${label} (${n})` : label);
