import { formatMoney, type Currency } from '@aci/contracts';

/** API money is minor units (paise/cents). */
export const money = (minor: number | null | undefined, currency: string = 'INR', compact = false) =>
  formatMoney(Math.round(Number(minor ?? 0)), (currency as Currency) || 'INR', { compact });

export function date(d: string | Date | null | undefined): string {
  if (!d) return '—';
  const v = typeof d === 'string' ? new Date(d) : d;
  return Number.isNaN(v.getTime()) ? '—' : v.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
}

export function daysUntil(d: string | Date): number {
  return Math.ceil((new Date(d).getTime() - Date.now()) / 86_400_000);
}

export type Tone = 'gray' | 'green' | 'amber' | 'red' | 'blue' | 'violet';

/** Same wording as the web portals (packages/web-shared/src/status.ts); keep the two in step. */
const STATUS: Record<string, [string, Tone]> = {
  DRAFT: ['Draft', 'gray'],
  PAYMENT_PENDING: ['Payment pending', 'amber'],
  SUBMITTED: ['Submitted', 'blue'],
  UNDER_REVIEW: ['Under review', 'blue'],
  FORWARDED_TO_UNIVERSITY: ['With university', 'violet'],
  UNIVERSITY_APPROVED: ['University approved', 'green'],
  AGREEMENTS_PENDING: ['Awaiting signatures', 'amber'],
  AWARDED: ['Awarded', 'green'],
  REJECTED: ['Not approved', 'red'],
  UNIVERSITY_REJECTED: ['Rejected by university', 'red'],
  WITHDRAWN: ['Withdrawn', 'gray'],
  EXPIRED: ['Expired', 'gray'],
  PENDING_SIGNATURE: ['Pending signature', 'amber'],
  ACTIVE: ['Active', 'green'],
  RENEWAL_DUE: ['Renewal due', 'amber'],
  SUSPENDED: ['Suspended', 'red'],
  COMPLETED: ['Completed', 'violet'],
  REVOKED: ['Revoked', 'red'],
  UPCOMING: ['Upcoming', 'gray'],
  DUE: ['Due soon', 'amber'],
  OVERDUE: ['Overdue', 'red'],
  RENEWED: ['Renewed', 'green'],
  CANCELLED: ['Cancelled', 'gray'],
  SENT: ['Pending', 'amber'],
  VIEWED: ['Viewed', 'blue'],
  SIGNED: ['Signed', 'green'],
  DECLINED: ['Declined', 'red'],
  PENDING: ['Pending', 'amber'],
  PAID: ['Paid', 'green'],
  FAILED: ['Failed', 'red'],
  NOT_REQUIRED: ['No fee', 'gray'],
  VERIFIED: ['Verified', 'green'],
  CHANGES_REQUESTED: ['Changes requested', 'amber'],
  OPEN: ['Open', 'green'],
  CLOSED: ['Closed', 'gray'],
};

export function statusLabel(s: string | null | undefined): string {
  if (!s) return '—';
  return STATUS[s]?.[0] ?? s.replace(/_/g, ' ').toLowerCase().replace(/^\w/, (c) => c.toUpperCase());
}

export function statusTone(s: string | null | undefined): Tone {
  return (s && STATUS[s]?.[1]) || 'gray';
}
