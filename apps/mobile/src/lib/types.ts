/**
 * Response shapes the app reads. Status unions come from @aci/contracts, so a renamed status breaks the build here
 * instead of silently showing the wrong label. Only the fields the app uses are listed.
 */
import type { ApplicationStatus, AwardStatus, AwardYearStatus, EnvelopeStatus, OtpChannel, ProfileStatus, Role } from '@aci/contracts';

export interface SessionUser {
  id: string;
  phone: string;
  email: string | null;
  fullName: string | null;
  role: Role;
  status: string;
  universityId: string | null;
}

export interface OtpChallenge {
  challengeId: string;
  channel: OtpChannel;
  maskedPhone: string;
  /** false: SMS cannot reach this number (outside India), so only WhatsApp is offered */
  smsAvailable?: boolean;
  expiresInSeconds: number;
  resendAfterSeconds: number;
  devCode?: string;
}

export interface VerifyOtpResponse {
  accessToken: string;
  expiresIn: number;
  isNewUser: boolean;
  user: SessionUser;
  /** Present only when auth-service supports `x-aci-client: mobile`. */
  refreshToken?: string;
  refreshTokenExpiresAt?: string;
}

export interface Page<T> {
  items: T[];
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
}

export interface AthleteProfile {
  id: string;
  athleteCode: string | null;
  status: ProfileStatus;
  firstName: string | null;
  lastName: string | null;
  dateOfBirth: string | null;
  gender: string | null;
  nationality: string | null;
  profilePhotoDocumentId: string | null;
  email: string | null;
  phone: string;
  whatsappNumber: string | null;
  currentClass?: string | null;
  addressLine: string | null;
  city: string | null;
  state: string | null;
  zipCode: string | null;
  country: string;
  guardianName: string | null;
  guardianRelation: string | null;
  guardianPhone: string | null;
  guardianEmail: string | null;
  reviewRemarks: string | null;
  academics: AcademicRecord[];
  sports: SportsProfile | null;
  documents: ProfileDocument[];
  references: Reference[];
  /** The Aadhaar check, if one was made. */
  identity: {
    status: 'VERIFIED' | 'REVIEW' | 'REJECTED';
    verifiedName: string;
    /** Null when the Aadhaar shows only a year of birth */
    verifiedDateOfBirth: string | null;
    verifiedYearOfBirth: number;
    verifiedGender: string | null;
    mismatch: string[];
    verifiedAt: string | null;
    remarks: string | null;
  } | null;
}

export interface ProfileDocument {
  id: string;
  type: string;
  documentId: string;
  verificationStatus: string;
  remarks: string | null;
}

export interface AcademicRecord {
  level: 'HIGH_SCHOOL' | 'INTERMEDIATE' | 'GRADUATION';
  institutionName: string;
  boardOrUniversity?: string | null;
  stream?: string | null;
  degree?: string | null;
  major?: string | null;
  yearOfPassing?: number | null;
  isExpectedYear?: boolean;
  scoreType?: string | null;
  scoreValue?: string | null;
  certificateDocumentId?: string | null;
}

/** Numbers come back from the API as numbers or decimal strings. */
export interface SportsProfile {
  primarySport: string;
  currentClub?: string | null;
  coachName?: string | null;
  coachContact?: string | null;
  yearsOfTraining?: number | null;
  heightCm?: number | string | null;
  weightKg?: number | string | null;
  wingspanCm?: number | string | null;
  chestCm?: number | string | null;
  waistCm?: number | string | null;
  bodyFatPct?: number | string | null;
  fitnessLevel?: string | null;
  rankingLevel?: string | null;
  rankingValue?: string | null;
  ageGroup?: string | null;
  bestPerformance?: string | null;
  medalsGold?: number;
  medalsSilver?: number;
  medalsBronze?: number;
  internationalParticipation?: boolean;
  internationalDetails?: string | null;
  previousInjuries?: boolean;
  injuryDetails?: string | null;
  recoveryStatus?: string | null;
  medicalClearanceDocumentId?: string | null;
  sportsIdDocumentId?: string | null;
  coachCertificationDocumentId?: string | null;
}

export interface Reference {
  position: number;
  name: string;
  designation: string;
  organization: string;
  relationship?: string | null;
  phone: string;
  email?: string | null;
  certificationDocumentId?: string | null;
}

export interface Completeness {
  steps: { personal: boolean; academic: boolean; sports: boolean; documents: boolean };
  missing: string[];
  missingDocuments: string[];
  requiredDocuments: string[];
  aadhaarVerified: boolean;
  /** Whether the athlete can apply now, and what the short form before applying still has to ask. */
  apply: { ready: boolean; remaining: { key: string; label: string }[] };
  /** The complete profile, which our team checks before a university gets it. */
  progress: { percent: number; remaining: { key: string; label: string }[] };
  isMinor: boolean;
  canSubmit: boolean;
}

export interface MeResponse {
  profile: AthleteProfile;
  completeness: Completeness;
  /** Aadhaar verification through DigiLocker: what the athlete can do now. */
  verification: { available: boolean; canStart: boolean; canAcceptAadhaar: boolean };
}

export interface Application {
  id: string;
  applicationNo: string;
  programId: string;
  programName: string;
  universityId: string;
  universityName: string;
  academicYear: string;
  durationYears: number;
  currency: string;
  annualValue: number;
  totalValue: number;
  status: ApplicationStatus;
  paymentStatus: string;
  submittedAt: string | null;
  rejectionReason: string | null;
  /** Made by our team after "Apply here": choose a course and accept the fee terms before it goes to the university */
  toConfirm?: boolean;
  createdAt: string;
  updatedAt: string;
  feeBaseInr?: number;
  feeTaxInr?: number;
  feeTotalInr?: number;
  feeExplanation?: string | null;
  statement?: string | null;
  preferredCourse?: string | null;
  history?: { id: string; fromStatus: string | null; toStatus: string; note: string | null; createdAt: string }[];
  award?: ApplicationAward | null;
}

/** The award attached to an application (once approved). Admin fee amounts are INR paise. */
export interface ApplicationAward {
  awardNo: string;
  status?: string;
  agencyFeeBps?: number;
  agencyFeeTaxInr?: number;
  agencyFeeTotalInr?: number;
  agencyFeeStatus?: string;
  agencyFeeInvoiceNo?: string | null;
  agencyFeeInvoiceDocumentId?: string | null;
  scholarshipSignedAt?: string | null;
  agencySignedAt?: string | null;
}

/** GET /applications/mine/consent?programId= : the admin-fee terms shown before applying. */
export interface ConsentTerms {
  version: string;
  feeBps: number;
  currency: string;
  totalValue: number;
  estimatedFee: number;
  requiresGuardian: boolean;
  guardianName: string | null;
  text: string;
}

export interface Award {
  id: string;
  awardNo: string;
  applicationId: string;
  universityName: string;
  programName: string;
  sport: string | null;
  durationYears: number;
  currency: string;
  annualValue: number;
  totalValue: number;
  status: AwardStatus;
  agreementsDeadline: string;
  scholarshipSignedAt: string | null;
  agencySignedAt: string | null;
  /** NOT_REQUIRED | PENDING | PAID | WAIVED */
  agencyFeeStatus: string;
  years: { id: string; yearNumber: number; academicYear: string; status: AwardYearStatus; dueDate: string }[];
  progress?: {
    yearsCompleted: number;
    yearsRenewed: number;
    releasedValue: number;
    remainingValue: number;
    nextRenewal: { yearId: string; yearNumber: number; dueDate: string; status: AwardYearStatus } | null;
  };
}

export interface Envelope {
  id: string;
  agreementType: string;
  title: string;
  status: EnvelopeStatus | 'COMPLETED';
  provider?: string;
  referenceType?: 'AWARD' | 'AWARD_YEAR';
  referenceId?: string;
  signerName?: string;
  guardian?: { name: string } | null;
  sentAt?: string | null;
  viewedAt?: string | null;
  expiresAt: string;
  signedAt: string | null;
  declinedAt?: string | null;
  signedDocumentId: string | null;
  unsignedDocumentId?: string | null;
}

/** GET /esign/envelopes/mine/:id : the agreement text to read before signing. */
export interface EnvelopeDetail extends Envelope {
  provider: string;
  content: { title: string; body: string; templateVersion: number; sha256: string; reference?: string | null; companyName?: string; letterhead?: string[] };
}

/** Public catalog entry (GET /catalog/programs). Money is INR paise. */
export interface CatalogProgram {
  id: string;
  slug: string;
  code: string;
  name: string;
  description: string | null;
  scholarshipType: string;
  coverageType: 'FULL' | 'PARTIAL';
  tuitionCoverageBps: number;
  durationYears: number;
  academicYear: string;
  applicationClosesAt: string | null;
  eligibleSports: string[];
  eligibilityCriteria: string | null;
  minAge: number | null;
  maxAge: number | null;
  genderEligibility: string;
  courses: string[];
  otherCostsNote: string | null;
  benefitsInr: { annualValue: number; totalValue: number; tuitionPerYear: number; roomPerYear: number; foodPerYear: number; otherPerYear: number };
  /** Who pays each part: UNIVERSITY | COMPANY | STUDENT */
  bearers?: { tuition: string; room: string; food: string; other: string };
  fee: { baseInr: number; taxInr: number; totalInr: number; explanation: string | null };
  agencyFee: { bps: number; taxBps: number; estimateInr: number };
  seatsLeft: number | null;
  seatsTotal: number | null;
  isOpen: boolean;
  university: { id: string; slug: string; name: string; shortName: string | null; city: string | null; state: string | null; logoUrl: string | null; website: string | null };
}

export interface CatalogStats {
  universities: number;
  openPrograms: number;
  seatsLeft: number;
  availableValueInr: number;
  sports: string[];
}

/** GET /catalog/universities */
export interface CatalogUniversity {
  id: string;
  name: string;
  shortName: string | null;
  slug: string;
  city: string | null;
  state: string | null;
  logoUrl: string | null;
  coverImageUrl: string | null;
  tagline: string | null;
  website: string | null;
  featured: boolean;
  sportsOffered: string[];
  establishedYear: number | null;
  openPrograms: number;
}

/** GET /catalog/universities/:slug (public profile only). */
export interface UniversityDetail extends CatalogUniversity {
  country: string | null;
  description: string | null;
  accreditations: string | null;
  address: string | null;
  publicEmail: string | null;
  publicPhone: string | null;
  highlights: string[];
  facilities: string[];
  galleryUrls: string[];
}

/** A payment order (GET /payments/mine, /payments/:id, POST /payments/:id/verify). Money in paise. */
export interface PaymentOrder {
  id: string;
  orderNo: string;
  purpose: string;
  referenceType: 'APPLICATION' | 'AWARD' | string;
  referenceId: string;
  amount: number;
  taxAmount: number;
  currency: string;
  description: string;
  provider: string;
  providerPaymentId: string | null;
  status: 'CREATED' | 'PENDING' | 'PAID' | 'FAILED' | 'EXPIRED' | 'REFUNDED' | 'PARTIALLY_REFUNDED';
  expiresAt: string | null;
  paidAt: string | null;
  failureReason: string | null;
  refundedAmount: number;
  createdAt: string;
}

/** GET /payments/:id/receipt */
export interface PaymentReceipt {
  receiptNo: string;
  issuedAt: string;
  seller: { legalName: string; brand: string; gstin: string | null; address: string | null };
  customer: { name: string; email?: string | null; phone?: string | null };
  description: string;
  baseAmount: number;
  taxAmount: number;
  total: number;
  currency: string;
  provider: string;
  providerPaymentId: string | null;
  refundedAmount: number;
}

/** GET /renewals/mine : one scholarship year after the first. Amount in minor units of the award currency. */
export interface RenewalYear {
  id: string;
  yearNumber: number;
  academicYear: string;
  periodStart: string;
  periodEnd: string;
  dueDate: string;
  /** Due date plus the grace period; after it the scholarship is suspended. */
  deadline: string;
  status: 'UPCOMING' | 'DUE' | 'OVERDUE' | 'SUSPENDED' | 'RENEWED' | 'CANCELLED';
  amount: number;
  registrationSubmittedAt: string | null;
  scholarshipSignedAt: string | null;
  agencySignedAt: string | null;
  renewedAt: string | null;
  award?: { id: string; awardNo: string; universityName: string; programName: string; status: string; currency: string };
}
