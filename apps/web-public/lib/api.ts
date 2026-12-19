/** Applying to a university in the athlete portal. It stays chosen through login and sign-up. */
export const applyUrl = (slug: string) => `${STUDENT_APP_URL}/universities/${encodeURIComponent(slug)}/apply`;

/** Server-side fetch to the gateway (public, unauthenticated catalog endpoints). */
const API = process.env.API_GATEWAY_URL ?? 'http://localhost:8080';
export const STUDENT_APP_URL = process.env.NEXT_PUBLIC_STUDENT_APP_URL ?? 'http://localhost:3001';

/** True when the athlete portal has marked this browser as signed in (cookie shared on the parent domain). */
export async function athleteSignedIn(): Promise<boolean> {
  const { cookies } = await import('next/headers');
  return (await cookies()).get('aci_signed_in')?.value === 'athlete';
}

/**
 * The /start quiz result saved in this browser (cookie aci_quiz, written by @aci/web-shared/tracking saveQuiz), or null.
 * Read here as well because server components cannot call the client-side helper.
 */
export async function savedQuiz(): Promise<{ sport: string; matches: number } | null> {
  const { cookies } = await import('next/headers');
  const raw = (await cookies()).get('aci_quiz')?.value;
  if (!raw) return null;
  try {
    const q = JSON.parse(decodeURIComponent(raw)) as { sport?: unknown; matches?: unknown };
    return typeof q.sport === 'string' ? { sport: q.sport.slice(0, 80), matches: Number(q.matches) || 0 } : null;
  } catch {
    return null;
  }
}

/**
 * Catalog data for a page. Fetched fresh by default (revalidate 0), so what staff save in the portal (a new or removed
 * cover photo, logo, programme) shows on the next page load; pass seconds to cache instead (the sitemap does).
 */
export async function publicApi<T>(path: string, revalidate = 0): Promise<T | null> {
  try {
    const res = await fetch(`${API}/api/v1${path}`, revalidate > 0 ? { next: { revalidate } } : { cache: 'no-store' });
    if (!res.ok) return null;
    return (await res.json()) as T;
  } catch {
    return null;
  }
}

export interface CatalogProgram {
  id: string;
  slug: string;
  code: string;
  name: string;
  description: string | null;
  scholarshipType: string;
  coverageType: string;
  tuitionCoverageBps: number;
  durationYears: number;
  academicYear: string;
  intakeDate: string | null;
  applicationClosesAt: string | null;
  eligibleSports: string[];
  eligibilityCriteria: string | null;
  minAge: number | null;
  maxAge: number | null;
  genderEligibility: string;
  courses: string[];
  otherCostsNote: string | null;
  benefitsInr: { annualValue: number; totalValue: number; tuitionPerYear: number; roomPerYear: number; foodPerYear: number; otherPerYear: number };
  bearers: { tuition: string; room: string; food: string; other: string };
  fee: { baseInr: number; taxInr: number; totalInr: number; explanation: string };
  feeRefundableOnRejection: boolean;
  /** Admin fee payable only if awarded: bps of the total value, and an INR estimate. */
  agencyFee: { bps: number; taxBps?: number; estimateInr: number };
  seatsLeft: number;
  seatsTotal: number;
  isOpen: boolean;
  university: { id: string; slug?: string; name: string; shortName: string | null; city: string | null; state: string | null; logoUrl: string | null; website: string | null } | null;
}

export interface CatalogStats {
  universities: number;
  openPrograms: number;
  seatsLeft: number;
  availableValueInr: number;
  sports: string[];
}

export const inr = (minor: number, compact = false) =>
  new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: compact ? 1 : 0, notation: compact ? 'compact' : 'standard' }).format(minor / 100);

/** University as listed in the public directory. */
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

/** Public university profile page. */
export interface UniversityProfile extends CatalogUniversity {
  country: string;
  description: string | null;
  accreditations: string | null;
  address: string | null;
  publicEmail: string | null;
  publicPhone: string | null;
  highlights: string[];
  facilities: string[];
  galleryUrls: string[];
  socialLinks: Partial<Record<'instagram' | 'facebook' | 'youtube' | 'linkedin' | 'x', string>> | null;
}
