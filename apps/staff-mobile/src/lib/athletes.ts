import type { Tone } from './format';

/** Profiles to check, as answered by /athletes. */
export type ReviewState = 'NOT_CHECKED' | 'IN_PROGRESS' | 'SEND_BACK' | 'READY';
export interface CheckRow {
  profileId: string;
  athleteCode: string | null;
  fullName: string | null;
  primarySport: string | null;
  isMinor: boolean;
  status: string;
  submittedAt: string | null;
  review?: { state: ReviewState; documents: { type: string; status: string }[]; last: { action: string; by: string | null; at: string } | null };
}
/** What everybody who helps athletes may see. */
export interface AthleteBasics {
  profileId: string;
  userId: string;
  athleteCode: string | null;
  status: string;
  fullName: string | null;
  phone: string;
  primarySport: string | null;
  isMinor: boolean;
  aadhaarVerified: boolean;
  submittedAt: string | null;
}
export interface AthleteDoc {
  id: string;
  type: string;
  documentId: string;
  verificationStatus: 'PENDING' | 'VERIFIED' | 'REJECTED';
  remarks: string | null;
}
export interface Reference {
  id: string;
  name: string;
  designation: string;
  organization: string;
  relationship: string | null;
  phone: string;
  email: string | null;
}
type Num = string | number | null;
export interface Sports {
  primarySport: string | null;
  currentClub: string | null;
  coachName: string | null;
  coachContact: string | null;
  yearsOfTraining: number | null;
  heightCm: Num;
  weightKg: Num;
  wingspanCm: Num;
  chestCm: Num;
  waistCm: Num;
  bodyFatPct: Num;
  fitnessLevel: string | null;
  rankingLevel: string | null;
  rankingValue: string | null;
  ageGroup: string | null;
  bestPerformance: string | null;
  medalsGold: number;
  medalsSilver: number;
  medalsBronze: number;
  internationalParticipation: boolean;
  internationalDetails: string | null;
  previousInjuries: boolean;
  injuryDetails: string | null;
  recoveryStatus: string | null;
}
export interface Academic {
  id: string;
  level: string;
  institutionName: string;
  boardOrUniversity: string | null;
  stream: string | null;
  degree: string | null;
  major: string | null;
  yearOfPassing: number | null;
  isExpectedYear: boolean;
  scoreType: string | null;
  scoreValue: string | null;
}
export interface Dossier {
  profile: {
    /** False for a university before the scholarship is awarded: no phone, email, address or contacts */
    contactsShared?: boolean;
    id: string;
    userId: string;
    athleteCode: string | null;
    status: string;
    updatedAt: string;
    firstName: string | null;
    lastName: string | null;
    dateOfBirth: string | null;
    gender: string | null;
    nationality: string | null;
    phone: string;
    whatsappNumber: string | null;
    profilePhotoDocumentId: string | null;
    currentClass: string | null;
    country: string;
    guardianEmail: string | null;
    submittedAt: string | null;
    reviewedAt: string | null;
    email: string | null;
    addressLine: string | null;
    city: string | null;
    state: string | null;
    zipCode: string | null;
    guardianName: string | null;
    guardianRelation: string | null;
    guardianPhone: string | null;
    reviewRemarks: string | null;
    sports: Sports | null;
    academics: Academic[];
    references: Reference[];
    documents: AthleteDoc[];
    identity: {
      status: 'VERIFIED' | 'REVIEW' | 'REJECTED';
      verifiedName: string;
      verifiedDateOfBirth: string | null;
      verifiedYearOfBirth: number;
      verifiedGender: string | null;
      mismatch: string[];
      consentBy: string;
      consentGuardianName: string | null;
      consentAt: string;
      verifiedAt: string | null;
      remarks: string | null;
    } | null;
  };
  completeness: { missing: string[]; isMinor: boolean; requiredDocuments: string[] };
}
export interface Activity {
  at: string;
  by: string | null;
  action: string;
  documentType: string | null;
  remarks: string | null;
}

export const PROFILE_STATUS: Record<string, { label: string; tone: Tone }> = {
  DRAFT: { label: 'Not finished', tone: 'gray' },
  SUBMITTED: { label: 'Waits for a check', tone: 'amber' },
  CHANGES_REQUESTED: { label: 'Sent back', tone: 'red' },
  VERIFIED: { label: 'Verified', tone: 'green' },
  REJECTED: { label: 'Rejected', tone: 'red' },
};
export const REVIEW: Record<ReviewState, { label: string; tone: Tone }> = {
  NOT_CHECKED: { label: 'Not checked', tone: 'amber' },
  IN_PROGRESS: { label: 'Started', tone: 'blue' },
  SEND_BACK: { label: 'To send back', tone: 'red' },
  READY: { label: 'Ready to verify', tone: 'green' },
};
export const DOC_STATUS: Record<AthleteDoc['verificationStatus'], { label: string; tone: Tone }> = {
  PENDING: { label: 'To check', tone: 'amber' },
  VERIFIED: { label: 'Verified', tone: 'green' },
  REJECTED: { label: 'Rejected', tone: 'red' },
};

/** Same names as in the web portal (packages/web-shared/src/status.ts). */
const DOC_LABEL: Record<string, string> = {
  PROFILE_PHOTO: 'Profile photo',
  GOVT_ID: 'Government ID',
  DOB_PROOF: 'Date of birth proof',
  ADDRESS_PROOF: 'Address proof',
  SPORTS_ID: 'Sports ID / Federation card',
  PERFORMANCE_CERTIFICATE: 'Performance certificates',
  COACH_RECOMMENDATION: 'Coach recommendation',
  MEDICAL_FITNESS: 'Medical fitness certificate',
  INJURY_RECORDS: 'Injury / medical records',
  PLAYER_CONTRACT: 'Player contract',
  MARKSHEET_10: '10th marksheet',
  MARKSHEET_12: '12th marksheet',
  GRADUATION_CERTIFICATE: 'Graduation certificate',
  STUDENT_ID_CARD: 'Student ID card',
  MEDICAL_CLEARANCE: 'Medical clearance',
  COACH_CERTIFICATION: 'Coach certification',
  GUARDIAN_ID: 'Parent / guardian ID',
};
export const docLabel = (t: string) => DOC_LABEL[t] ?? t.replace(/_/g, ' ').toLowerCase().replace(/^\w/, (c) => c.toUpperCase());

/** A date without a time, whatever the phone's time zone. */
export const day = (d: string | null | undefined) => (d ? new Date(d).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' }) : '—');

/** Why the profile cannot be verified yet; null when it can. The server checks the same again. */
export function notReady({ profile: p, completeness }: Pick<Dossier, 'completeness'> & { profile: Pick<Dossier['profile'], 'identity' | 'documents'> }): string | null {
  if (p.identity?.status === 'REVIEW') return 'Decide the Aadhaar check first.';
  const left = completeness.requiredDocuments.filter((t) => p.documents.find((d) => d.type === t)?.verificationStatus !== 'VERIFIED');
  return left.length ? `Still to verify: ${left.map(docLabel).join(', ')}.` : null;
}

const ACTION: Record<string, string> = {
  OPENED: 'opened',
  PROFILE_OPENED: 'opened the profile',
  DOCUMENT_VERIFIED: 'verified',
  DOCUMENT_REJECTED: 'rejected',
  DOCUMENT_PENDING: 'took back the decision on',
  PROFILE_VERIFIED: 'verified the profile',
  PROFILE_REJECTED: 'rejected the profile',
  PROFILE_CHANGES_REQUESTED: 'asked for changes',
};
export const activityLine = (a: Activity) => (a.action === 'SUBMITTED' ? 'The athlete sent the profile' : [a.by ?? 'Staff', ACTION[a.action] ?? a.action.toLowerCase(), a.documentType ? docLabel(a.documentType) : null].filter(Boolean).join(' '));
