export interface Award {
  id: string;
  awardNo: string;
  /** Admin fee due once the university approves (INR paise). NOT_REQUIRED | PENDING | PAID | WAIVED */
  agencyFeeBps?: number;
  agencyFeeBaseInr?: number;
  agencyFeeTaxInr?: number;
  agencyFeeTotalInr?: number;
  agencyFeeStatus?: string;
  agencyFeePaidAt?: string | null;
  agencyFeeNote?: string | null;
  agencyFeeInvoiceNo?: string | null;
  agencyFeeInvoiceDocumentId?: string | null;
  applicationId: string;
  athleteUserId: string;
  athleteCode: string;
  athleteName: string;
  whatsappNumber: string;
  athleteEmail: string | null;
  sport: string | null;
  isMinor: boolean;
  universityId: string;
  universityName: string;
  programId: string;
  programName: string;
  academicYear: string;
  durationYears: number;
  currency: string;
  tuitionPerYear: number;
  roomPerYear: number;
  foodPerYear: number;
  otherPerYear: number;
  annualValue: number;
  totalValue: number;
  usdInrRate4: number;
  status: string;
  currentYear: number;
  offeredAt: string;
  agreementsDeadline: string;
  grantDate: string | null;
  startDate: string | null;
  endDate: string | null;
  scholarshipSignedAt: string | null;
  scholarshipSignedDocumentId: string | null;
  agencySignedAt: string | null;
  agencySignedDocumentId: string | null;
  universityConfirmationStatus: string;
  universityConfirmedAt: string | null;
  universityConfirmationDocumentId: string | null;
  universityConfirmationNote: string | null;
  suspensionReason: string | null;
  revokeReason: string | null;
  years?: AwardYear[];
}

export interface AwardYear {
  id: string;
  awardId: string;
  yearNumber: number;
  academicYear: string;
  periodStart: string;
  periodEnd: string;
  dueDate: string;
  status: string;
  amount: number;
  registrationSubmittedAt: string | null;
  scholarshipSignedAt: string | null;
  agencySignedAt: string | null;
  renewedAt: string | null;
  currentCourse: string | null;
  academicScore: string | null;
  registrationDocumentId: string | null;
  daysUntilDue?: number;
  award?: Pick<Award, 'id' | 'awardNo' | 'athleteName' | 'athleteCode' | 'whatsappNumber' | 'universityName' | 'sport' | 'status' | 'athleteUserId'>;
}

/** Agency-fee consent the athlete (or guardian) accepted before applying. */
export interface AgencyConsent {
  version: string;
  feeBps: number;
  currency: string;
  totalValue: number;
  estimatedFee: number;
  guardianName: string | null;
  text: string;
  textSha256: string;
  acceptedBy: 'ATHLETE' | 'GUARDIAN';
  acceptedByName: string;
  acceptedAt: string;
  ip: string | null;
  userAgent: string | null;
}

export interface Application {
  id: string;
  applicationNo: string;
  agencyConsent?: AgencyConsent | null;
  agencyConsentAt?: string | null;
  createdByStaffId?: string | null;
  confirmAskedAt?: string | null;
  confirmAskCount?: number;
  athleteUserId: string;
  athleteProfileId: string;
  athleteCode: string;
  athleteName: string;
  athletePhone: string;
  whatsappNumber: string;
  athleteEmail: string | null;
  sport: string | null;
  isMinor: boolean;
  programId: string;
  programName: string;
  universityId: string;
  universityName: string;
  academicYear: string;
  durationYears: number;
  currency: string;
  annualValue: number;
  totalValue: number;
  usdInrRate4: number;
  statement: string | null;
  preferredCourse: string | null;
  status: string;
  /** Not sent to a university */
  feeTotalInr?: number;
  paymentStatus?: string;
  paymentOrderId: string | null;
  submittedAt: string | null;
  rejectionReason: string | null;
  universityDecisionNote: string | null;
  /** The university's approval as recorded by one person, until a second person confirms it. */
  approvalRecordedAt?: string | null;
  approvalRecordedById?: string | null;
  approvalRecordedByRole?: string | null;
  approvalNote?: string | null;
  approvalDocumentId?: string | null;
  /** Our team could not confirm the university's own approval, and why (the university reads it). */
  approvalReturnedAt?: string | null;
  approvalReturnReason?: string | null;
  createdAt: string;
  updatedAt: string;
  history?: { id: string; fromStatus: string | null; toStatus: string; note: string | null; actorRole: string | null; createdAt: string }[];
  notes?: { id: string; authorName: string | null; body: string; createdAt: string }[];
  award?: Award | null;
}

export interface Paged<T> {
  items: T[];
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
  statusCounts?: Record<string, number>;
}

/** Prepared by one person, published by another. `pendingChanges` are edits the public site does not show yet. */
export interface Prepared {
  updatedAt: string;
  pendingChanges?: Record<string, unknown> | null;
  preparedByIds?: string[];
  submittedAt?: string | null;
  returnNote?: string | null;
}

export interface University extends Prepared {
  id: string;
  name: string;
  shortName: string | null;
  slug: string;
  city: string | null;
  state: string | null;
  country: string;
  website: string | null;
  description: string | null;
  contactName: string | null;
  contactEmail: string | null;
  contactPhone: string | null;
  logoUrl?: string | null;
  tagline?: string | null;
  coverImageUrl?: string | null;
  establishedYear?: number | null;
  accreditations?: string | null;
  address?: string | null;
  publicEmail?: string | null;
  publicPhone?: string | null;
  highlights?: string[];
  facilities?: string[];
  sportsOffered?: string[];
  galleryUrls?: string[];
  socialLinks?: Record<string, string> | null;
  featured?: boolean;
  status: string;
  _count?: { programs: number; agreements: number };
}

export interface Program extends Prepared {
  /** Admin fee athletes pay if awarded (bps of total value) — from the server's AGENCY_FEE_BPS. */
  agencyFee?: { bps: number; taxBps?: number; estimateInr: number };
  id: string;
  code: string;
  slug: string;
  name: string;
  description: string | null;
  universityId: string;
  allocationId: string | null;
  university?: University;
  scholarshipType: string;
  coverageType: string;
  durationYears: number;
  academicYear: string;
  intakeDate: string | null;
  applicationOpensAt: string | null;
  applicationClosesAt: string | null;
  eligibleSports: string[];
  eligibilityCriteria: string | null;
  minAge: number | null;
  maxAge: number | null;
  genderEligibility: string;
  courses: string[];
  currency: string;
  tuitionFullPerYear: number;
  tuitionCoverageBps: number;
  tuitionPerYear: number;
  roomPerYear: number;
  foodPerYear: number;
  otherPerYear: number;
  otherCostsNote: string | null;
  tuitionBorneBy: string;
  roomBorneBy: string;
  foodBorneBy: string;
  otherBorneBy: string;
  feeType: string;
  feeFlatInr: number;
  feePercentBps: number;
  feePercentBase: string;
  feeMinInr: number;
  feeMaxInr: number;
  taxBps: number;
  feeRefundableOnRejection: boolean;
  seatsTotal: number;
  seatsReserved: number;
  seatsAwarded: number;
  seatsLeft: number;
  status: string;
  publishedAt: string | null;
  isOpen: boolean;
  value: {
    currency: string;
    annualValue: number;
    totalValue: number;
    usdInrRate4: number;
    inr: { annualValue: number; totalValue: number };
    usd: { annualValue: number; totalValue: number };
  };
  fee: { baseInr: number; taxInr: number; totalInr: number; explanation: string };
}
