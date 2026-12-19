/** What an athlete who has applied still has to add before staff can send them to a university. */
export interface NeedsInput {
  status: string;
  /** completeness().progress.remaining */
  remaining: { key: string; label: string }[];
  documents: { type: string; verificationStatus: string }[];
}

const DOC_NAME: Record<string, string> = { GOVT_ID: 'Government ID', DOB_PROOF: 'Date of birth proof', ADDRESS_PROOF: 'Address proof', PROFILE_PHOTO: 'Your photo' };
const MAX_NAMED = 6;

/**
 * Empty when there is nothing the athlete can do now: a submitted or verified profile is locked, so asking them to upload
 * would only send them to a page they cannot change (staff press "Request changes" first). Documents come first.
 */
export function athleteNeeds(p: NeedsInput): string[] {
  if (p.status !== 'DRAFT' && p.status !== 'CHANGES_REQUESTED') return [];
  const isDoc = (r: { key: string }) => r.key in DOC_NAME;
  const rejected = p.documents.filter((d) => d.verificationStatus === 'REJECTED').map((d) => `${DOC_NAME[d.type] ?? 'A rejected document'} (upload again)`);
  const list = [...new Set([...p.remaining.filter(isDoc).map((r) => r.label), ...rejected, ...p.remaining.filter((r) => !isDoc(r)).map((r) => r.label)])];
  return list.length ? list : ['Press Submit on your profile'];
}

/** One line for a WhatsApp message. */
export function needsText(list: string[]): string {
  if (list.length <= MAX_NAMED) return list.join(', ');
  return `${list.slice(0, MAX_NAMED).join(', ')} and ${list.length - MAX_NAMED} more`;
}
