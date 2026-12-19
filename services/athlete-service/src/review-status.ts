/** Where staff are with checking a submitted profile, worked out from its documents (nothing extra is stored). */
export const REVIEW_STATES = ['NOT_CHECKED', 'IN_PROGRESS', 'SEND_BACK', 'READY'] as const;
export type ReviewState = (typeof REVIEW_STATES)[number];

interface Doc {
  type: string;
  verificationStatus: string;
}

/**
 * NOT_CHECKED: no document decided yet · IN_PROGRESS: some decided · SEND_BACK: a document is rejected, and the athlete
 * can only upload it again after "Request changes" · READY: every mandatory document verified, none rejected.
 */
export function reviewState(docs: Doc[], required: string[]): ReviewState {
  if (docs.some((d) => d.verificationStatus === 'REJECTED')) return 'SEND_BACK';
  const verified = new Set(docs.filter((d) => d.verificationStatus === 'VERIFIED').map((d) => d.type));
  if (required.every((t) => verified.has(t))) return 'READY';
  return verified.size ? 'IN_PROGRESS' : 'NOT_CHECKED';
}

export function countStates(states: ReviewState[]): Record<ReviewState, number> {
  const n = { NOT_CHECKED: 0, IN_PROGRESS: 0, SEND_BACK: 0, READY: 0 };
  for (const s of states) n[s]++;
  return n;
}
