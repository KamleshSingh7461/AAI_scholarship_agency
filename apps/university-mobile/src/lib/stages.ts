/** Applications and requests in the words of a university, the same as in the web portal. */
type Tone = 'gray' | 'green' | 'amber' | 'red' | 'blue' | 'violet';

/** Not a status: approved here, and Alumni Connect India still confirms it */
export const CONFIRMING = 'CONFIRMING';
export const APPLICATION_TABS = ['FORWARDED_TO_UNIVERSITY', CONFIRMING, 'AGREEMENTS_PENDING', 'AWARDED', 'UNIVERSITY_REJECTED', 'EXPIRED', 'ALL'];
export const STAGE: Record<string, { label: string; tone: Tone }> = {
  FORWARDED_TO_UNIVERSITY: { label: 'Waiting for your decision', tone: 'amber' },
  [CONFIRMING]: { label: 'Approved, being confirmed', tone: 'blue' },
  UNIVERSITY_APPROVED: { label: 'Approved', tone: 'green' },
  AGREEMENTS_PENDING: { label: 'Athlete is signing', tone: 'blue' },
  AWARDED: { label: 'Awarded', tone: 'green' },
  UNIVERSITY_REJECTED: { label: 'Rejected by you', tone: 'red' },
  EXPIRED: { label: 'Not signed in time', tone: 'gray' },
  ALL: { label: 'All', tone: 'gray' },
};

interface Decided {
  status: string;
  approvalRecordedAt: string | null;
}
export const stageKey = (a: Decided) => (a.status === 'FORWARDED_TO_UNIVERSITY' && a.approvalRecordedAt ? CONFIRMING : a.status);
export const mayDecide = (a: Decided) => stageKey(a) === 'FORWARDED_TO_UNIVERSITY';

/** The query behind each tab. Those approved here no longer wait for the university. */
export const tabQuery = (tab: string) => (tab === 'ALL' ? {} : tab === CONFIRMING ? { approval: 'waiting' } : { status: tab, approval: tab === 'FORWARDED_TO_UNIVERSITY' ? 'none' : undefined });
export function tabCount(tab: string, counts: Record<string, number>, confirming: number): number {
  if (tab === CONFIRMING) return confirming;
  if (tab === 'ALL') return Object.values(counts).reduce((a, b) => a + b, 0);
  return (counts[tab] ?? 0) - (tab === 'FORWARDED_TO_UNIVERSITY' ? confirming : 0);
}

/** What happens next. `decides`: this person may approve and reject. */
export function nextStep(a: Decided, decides: boolean): string {
  switch (stageKey(a)) {
    case 'FORWARDED_TO_UNIVERSITY':
      return decides ? 'Look at the profile and the documents, then approve or reject.' : 'Waiting for a colleague with the Applications duty to decide.';
    case CONFIRMING:
      return 'You approved this athlete. Alumni Connect India checks it, then sends the agreements to sign.';
    case 'UNIVERSITY_APPROVED':
    case 'AGREEMENTS_PENDING':
      return 'One of your seats is reserved. The athlete has to sign the agreements.';
    case 'AWARDED':
      return 'Done. The scholarship is awarded.';
    case 'UNIVERSITY_REJECTED':
      return 'You rejected this athlete.';
    case 'EXPIRED':
      return 'The athlete did not sign in time, so the seat is free again.';
    default:
      return 'This application is closed.';
  }
}

export const REQUEST_TABS = ['SENT', 'INTERESTED', 'NOT_SELECTED', 'CONVERTED', 'ALL'];
export const REQUEST: Record<string, { label: string; tone: Tone }> = {
  SENT: { label: 'Waiting for your answer', tone: 'amber' },
  INTERESTED: { label: 'Interested', tone: 'green' },
  NOT_SELECTED: { label: 'Not selected', tone: 'gray' },
  CONVERTED: { label: 'Now an application', tone: 'blue' },
  ALL: { label: 'All', tone: 'gray' },
};

/** Large amounts in the words used here: ₹12.5 lakh, ₹3.2 crore. `minor`: paise. */
export function shortRupees(minor: number): string {
  const r = minor / 100;
  const n = (x: number) => String(Math.round(x * 10) / 10);
  if (r >= 9_995_000) return `₹${n(r / 10_000_000)} crore`;
  if (r >= 100_000) return `₹${n(r / 100_000)} lakh`;
  return `₹${Math.round(r).toLocaleString('en-IN')}`;
}
