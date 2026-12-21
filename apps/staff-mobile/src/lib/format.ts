import type { Phone } from './types';

export type Tone = 'gray' | 'green' | 'amber' | 'red' | 'blue' | 'violet';

/** Role names as in the web portal. */
const LABEL: Record<string, [string, Tone]> = {
  SUPER_ADMIN: ['Super admin', 'red'],
  ADMIN: ['Admin', 'violet'],
  REVIEWER: ['Verifier', 'blue'],
  FINANCE: ['Finance', 'blue'],
  SUPPORT: ['Support agent', 'blue'],
  CATALOGUE_EDITOR: ['Catalogue editor', 'blue'],
  UNIVERSITY_REP: ['University rep', 'gray'],
  EMPLOYEE: ['Employee', 'gray'],
  // applications
  PAYMENT_PENDING: ['Payment pending', 'amber'],
  SUBMITTED: ['New', 'amber'],
  UNDER_REVIEW: ['Being checked', 'blue'],
  FORWARDED_TO_UNIVERSITY: ['With the university', 'violet'],
  UNIVERSITY_APPROVED: ['University approved', 'green'],
  AGREEMENTS_PENDING: ['Waits for signatures', 'amber'],
  AWARDED: ['Awarded', 'green'],
  REJECTED: ['Not approved', 'red'],
  UNIVERSITY_REJECTED: ['University said no', 'red'],
  WITHDRAWN: ['Withdrawn', 'gray'],
  EXPIRED: ['Expired', 'gray'],
  // students and their years
  PENDING_SIGNATURE: ['Waits for signatures', 'amber'],
  RENEWAL_DUE: ['Renewal due', 'amber'],
  SUSPENDED: ['Suspended', 'red'],
  COMPLETED: ['Completed', 'violet'],
  REVOKED: ['Taken back', 'red'],
  UPCOMING: ['Later', 'gray'],
  DUE: ['Due soon', 'amber'],
  OVERDUE: ['Overdue', 'red'],
  RENEWED: ['Renewed', 'green'],
  CANCELLED: ['Cancelled', 'gray'],
  // agreements
  SENT: ['Not opened yet', 'amber'],
  VIEWED: ['Opened, not signed', 'blue'],
  SIGNED: ['Signed', 'green'],
  DECLINED: ['Declined', 'red'],
  VOIDED: ['Cancelled', 'gray'],
  // fees and confirmations
  PENDING: ['Pending', 'amber'],
  PAID: ['Paid', 'green'],
  WAIVED: ['Waived', 'gray'],
  NOT_REQUIRED: ['No fee', 'gray'],
  REFUND_REQUESTED: ['Refund requested', 'violet'],
  REFUNDED: ['Refunded', 'violet'],
  CONFIRMED: ['Confirmed', 'green'],
  DISPUTED: ['Disputed', 'red'],
  VERIFIED: ['Verified', 'green'],
  ACTIVE: ['Active', 'green'],
  DISABLED: ['Disabled', 'red'],
};
export const statusLabel = (s: string | null | undefined) => (s ? (LABEL[s]?.[0] ?? s.replace(/_/g, ' ').toLowerCase().replace(/^\w/, (c) => c.toUpperCase())) : '—');
export const statusTone = (s: string | null | undefined): Tone => (s && LABEL[s]?.[1]) || 'gray';

export function ago(d: string): string {
  const min = Math.floor((Date.now() - new Date(d).getTime()) / 60_000);
  if (min < 2) return 'just now';
  if (min < 60) return `${min} minutes ago`;
  const h = Math.floor(min / 60);
  if (h < 24) return h === 1 ? '1 hour ago' : `${h} hours ago`;
  const days = Math.floor(h / 24);
  return days === 1 ? 'yesterday' : `${days} days ago`;
}

export const phoneLine = (p: Phone) => `${{ ANDROID: 'Android', IOS: 'iPhone' }[p.platform] ?? 'Browser'}${p.osVersion ? ` ${p.osVersion}` : ''} · used ${ago(p.lastSeenAt)}`;
