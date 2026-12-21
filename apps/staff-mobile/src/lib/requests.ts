import type { UniversityRequestStatus } from '@aci/contracts';
import type { ReviewState } from './athletes';
import type { Tone } from './format';
import type { Page } from './types';

/** Athletes who applied to a university that has no scholarship listed, as answered by /applications/university-requests. */
export const REQUESTS = '/applications/university-requests';

export interface UniversityRequest {
  id: string;
  athleteProfileId: string;
  athleteUserId: string;
  athleteCode: string;
  athleteName: string;
  athletePhone: string;
  sport: string | null;
  universityId: string;
  /** Set once it became a scholarship application */
  applicationId: string | null;
  universityName: string;
  memberUntil: string | null;
  status: UniversityRequestStatus;
  staffNote: string | null;
  requestedAt: string;
  sentAt: string | null;
  sentTo: string | null;
  sentVia: string | null;
  docsAskedAt: string | null;
  docsAskCount: number;
  /** Null when the profile could not be read just now */
  profile: { status: string; review: ReviewState; documents: number; verified: number; missing: string[] } | null;
}
export type RequestList = Page<UniversityRequest> & { statusCounts: Partial<Record<UniversityRequestStatus, number>> };

/** Same words as in the web portal. */
export const REQUEST_STATUS: Record<UniversityRequestStatus, { label: string; tone: Tone }> = {
  NEW: { label: 'New', tone: 'amber' },
  IN_REVIEW: { label: 'Being checked', tone: 'blue' },
  SENT: { label: 'Sent to university', tone: 'violet' },
  INTERESTED: { label: 'Interested', tone: 'green' },
  CONVERTED: { label: 'Application created', tone: 'green' },
  NOT_SELECTED: { label: 'Not selected', tone: 'gray' },
  WITHDRAWN: { label: 'Withdrawn', tone: 'gray' },
};
export const SENT_VIA = [
  { value: 'EMAIL', label: 'Email' },
  { value: 'WHATSAPP', label: 'WhatsApp' },
  { value: 'PHONE', label: 'Phone call' },
  { value: 'IN_PERSON', label: 'In person' },
];
export const isMember = (r: Pick<UniversityRequest, 'memberUntil'>, now = Date.now()) => !!r.memberUntil && new Date(r.memberUntil).getTime() > now;

export type Step = 'START' | 'SENT' | 'INTERESTED' | 'CONVERT' | 'REOPEN' | 'NOT_SELECTED';

/** What can be recorded next, the main step first. `blocked`: sending waits for a verified profile. The server checks the same again. */
export function nextSteps(r: Pick<UniversityRequest, 'status' | 'profile'>): { steps: Step[]; blocked: boolean } {
  const verified = !r.profile || r.profile.status === 'VERIFIED';
  switch (r.status) {
    case 'NEW':
      return { steps: verified ? ['SENT', 'START', 'NOT_SELECTED'] : ['START', 'NOT_SELECTED'], blocked: !verified };
    case 'IN_REVIEW':
      return { steps: verified ? ['SENT', 'NOT_SELECTED'] : ['NOT_SELECTED'], blocked: !verified };
    case 'SENT':
      return { steps: ['INTERESTED', 'NOT_SELECTED'], blocked: false };
    case 'INTERESTED':
      return { steps: ['CONVERT', 'NOT_SELECTED'], blocked: false };
    case 'NOT_SELECTED':
      return { steps: ['REOPEN'], blocked: false };
    default:
      return { steps: [], blocked: false };
  }
}
