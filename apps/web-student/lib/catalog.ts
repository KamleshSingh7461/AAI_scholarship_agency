export interface CatalogProgram {
  id: string;
  slug: string;
  code: string;
  name: string;
  description: string | null;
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
  tuitionCoverageBps: number;
  benefitsInr: { annualValue: number; totalValue: number; tuitionPerYear: number; roomPerYear: number; foodPerYear: number; otherPerYear: number };
  bearers: { tuition: string; room: string; food: string; other: string };
  fee: { baseInr: number; taxInr: number; totalInr: number; explanation: string };
  feeRefundableOnRejection: boolean;
  /** Admin fee payable only if awarded: bps of the total value, and an INR estimate. */
  agencyFee: { bps: number; taxBps?: number; estimateInr: number };
  seatsLeft: number;
  seatsTotal: number;
  isOpen: boolean;
  university: { id: string; name: string; city: string | null; state: string | null } | null;
}

/** A partner university as listed publicly. */
export interface CatalogUniversity {
  id: string;
  slug: string;
  name: string;
  shortName: string | null;
  city: string | null;
  state: string | null;
  logoUrl: string | null;
  sportsOffered: string[];
  openPrograms: number;
}
