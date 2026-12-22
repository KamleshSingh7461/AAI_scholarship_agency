import { formatMoney, toMajor, type Currency } from '@aci/contracts';
import { statusLabel, type Tone } from './format.ts';

/** What a university and a scholarship share: a draft or an edit waits until a second person publishes it. */
export interface Publishable {
  id: string;
  name: string;
  status: string;
  updatedAt: string;
  publishedAt?: string | null;
  allocationId?: string | null;
  currency?: string;
  pendingChanges: Record<string, unknown> | null;
  preparedByIds: string[];
  submittedAt: string | null;
  returnNote: string | null;
}

export interface University extends Publishable {
  shortName: string | null;
  city: string | null;
  state: string | null;
  website: string | null;
  tagline: string | null;
  description: string | null;
  address: string | null;
  establishedYear: number | null;
  accreditations: string | null;
  publicEmail: string | null;
  publicPhone: string | null;
  highlights: string[];
  facilities: string[];
  sportsOffered: string[];
  logoUrl: string | null;
  coverImageUrl: string | null;
  galleryUrls: string[];
  socialLinks: Record<string, string> | null;
  programs?: Scholarship[];
  /** Who we talk to there; not public */
  contactName?: string | null;
  contactEmail?: string | null;
  contactPhone?: string | null;
  /** Empty for those who may not see partnerships */
  agreements?: { id: string; title: string; referenceNo: string | null; effectiveDate: string; expiresAt: string | null; status: string; documentId: string | null }[];
}
export interface Allocation {
  id: string;
  capacity: number;
  assignedToPrograms: number;
  awarded: number;
  transferLetterDocumentId: string | null;
  valuationLetterDocumentId: string | null;
  academicYear: string;
  totalSeats: number;
  rolledOverSeats: number;
  status: string;
}

export interface Scholarship extends Publishable {
  universityId: string;
  university?: { id: string; name: string; status: string } | null;
  code: string;
  description: string | null;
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
  roomPerYear: number;
  foodPerYear: number;
  otherPerYear: number;
  otherCostsNote: string | null;
  tuitionBorneBy: string;
  roomBorneBy: string;
  foodBorneBy: string;
  otherBorneBy: string;
  seatsTotal: number;
  seatsReserved: number;
  seatsAwarded: number;
  value?: { annualValue: number; totalValue: number; currency: Currency };
}

export const isLive = (x: Pick<Publishable, 'status'>) => x.status === 'ACTIVE' || x.status === 'PUBLISHED';

export function stateOf(x: Pick<Publishable, 'status' | 'submittedAt' | 'returnNote'>): { label: string; tone: Tone } {
  if (x.returnNote) return { label: 'Sent back', tone: 'red' };
  if (x.submittedAt) return { label: 'Waits for approval', tone: 'amber' };
  if (isLive(x)) return { label: 'Public', tone: 'green' };
  return { label: x.status === 'INACTIVE' ? 'Taken down' : statusLabel(x.status), tone: 'gray' };
}

/** The item as it will be once the waiting edits are approved: what the editor goes on working on. */
export const withChanges = <T extends Publishable>(x: T): T => ({ ...x, ...(x.pendingChanges ?? {}) });

// ---- Showing a changed field
const NAMES: Record<string, string> = {
  logoUrl: 'Logo',
  tagline: 'Line under the name',
  accreditations: 'Accreditation',
  publicEmail: 'Email on the page',
  publicPhone: 'Phone on the page',
  sportsOffered: 'Sports',
  establishedYear: 'Founded in',
  coverImageUrl: 'Cover photo',
  galleryUrls: 'Gallery',
  allocationId: 'Seat allocation',
  seatsTotal: 'Seats',
  tuitionFullPerYear: 'Full tuition per year',
  tuitionCoverageBps: 'Tuition covered',
};
export const fieldName = (k: string) => NAMES[k] ?? statusLabel(k.replace(/([A-Z])/g, '_$1').toUpperCase());

export function fieldValue(key: string, v: unknown, currency = 'INR'): string {
  if (v === null || v === undefined || v === '' || (Array.isArray(v) && !v.length)) return 'empty';
  if (/PerYear$/.test(key)) return formatMoney(Number(v), currency as Currency);
  if (/Bps$/.test(key)) return `${Number(v) / 100}%`;
  if (/Url$/.test(key)) return 'A picture';
  if (/Urls$/.test(key)) return `${(v as unknown[]).length} pictures`;
  if (key === 'allocationId') return 'chosen';
  if (typeof v === 'string' && /(At|Date)$/.test(key)) return toDmy(v);
  if (Array.isArray(v)) return v.join(', ');
  if (typeof v === 'object') return Object.entries(v).map(([k, x]) => `${k}: ${x}`).join(', ');
  return String(v);
}

/** The pictures a field holds, if it is a field with pictures. */
export const pictures = (key: string, v: unknown) => (/Urls?$/.test(key) ? (Array.isArray(v) ? v : [v]).filter((x): x is string => typeof x === 'string' && !!x) : []);

// ---- Typing dates, money and lists
/** 2027-05-31 as people here write it: 31/05/2027 */
export const toDmy = (iso: string | null | undefined) => (iso ? new Date(iso).toLocaleDateString('en-GB', { day: '2-digit', month: '2-digit', year: 'numeric', timeZone: 'Asia/Kolkata' }) : '');

/** 31/05/2027 to 2027-05-31; null when it is not a real date. */
export function fromDmy(s: string): string | null {
  const m = /^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})$/.exec(s.trim());
  if (!m) return null;
  const iso = `${m[3]}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}`;
  const d = new Date(`${iso}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().startsWith(iso) ? iso : null;
}

export const lines = (s: string) => s.split('\n').map((x) => x.trim()).filter(Boolean);
export const commas = (s: string) => s.split(',').map((x) => x.trim()).filter(Boolean);

/** Rupees or dollars as typed ("1,50,000") to paise or cents; null when it is not a number. */
export function toMinorTyped(s: string): number | null {
  const t = s.replace(/[,\s₹$]/g, '');
  if (!t) return 0;
  return /^\d+(\.\d{1,2})?$/.test(t) ? Math.round(Number(t) * 100) : null;
}
export const money = (minor: number, currency = 'INR') => formatMoney(minor, currency as Currency);
export const typed = (minor: number) => String(toMajor(minor));

/** Only the fields that differ, so an edit never puts back what a colleague changed meanwhile. */
export function changed<T extends object>(before: T, now: T): Partial<T> {
  return Object.fromEntries(Object.entries(now).filter(([k, v]) => JSON.stringify(v) !== JSON.stringify((before as Record<string, unknown>)[k]))) as Partial<T>;
}
