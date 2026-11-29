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
  phone: string;
  email: string | null;
  city: string | null;
  state: string | null;
  reviewRemarks: string | null;
  sports: { primarySport: string } | null;
}

export interface Completeness {
  steps: { personal: boolean; academic: boolean; sports: boolean; documents: boolean };
  missing: string[];
  missingDocuments: string[];
  isMinor: boolean;
  canSubmit: boolean;
}

export interface MeResponse {
  profile: AthleteProfile;
  completeness: Completeness;
}

export interface Application {
  id: string;
  applicationNo: string;
  programId: string;
  programName: string;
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
  createdAt: string;
  updatedAt: string;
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
  status: EnvelopeStatus;
  expiresAt: string;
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
