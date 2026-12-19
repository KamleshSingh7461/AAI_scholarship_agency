'use client';
import { date, dateTime, DOC_LABEL } from '@aci/web-shared';
import { useApi } from '@aci/web-shared/hooks';
import { Badge, Card } from '@aci/web-shared/ui';

export type ReviewState = 'NOT_CHECKED' | 'IN_PROGRESS' | 'SEND_BACK' | 'READY';

export interface ReviewDocument {
  type: string;
  required: boolean;
  status: string;
  by: string | null;
  at: string | null;
  openedBy: string | null;
  openedAt: string | null;
}
export interface ProfileReview {
  state: ReviewState;
  documents: ReviewDocument[];
  last: { action: 'VERIFIED' | 'REJECTED' | 'OPENED' | 'PROFILE_OPENED'; by: string | null; at: string } | null;
}

/** Same words as the staff's own document verification sheet. */
export const REVIEW_LABEL: Record<ReviewState, string> = {
  NOT_CHECKED: 'Not checked yet',
  IN_PROGRESS: 'In progress',
  SEND_BACK: 'Rejected: send back',
  READY: 'Ready to approve',
};
const REVIEW_TONE = { NOT_CHECKED: 'gray', IN_PROGRESS: 'amber', SEND_BACK: 'red', READY: 'green' } as const;

export const ReviewBadge = ({ state }: { state: ReviewState }) => (
  <Badge tone={REVIEW_TONE[state]} dot>
    {REVIEW_LABEL[state]}
  </Badge>
);

/** Short names, so every document fits in a list row. */
const SHORT: Record<string, string> = {
  PROFILE_PHOTO: 'Photo',
  GOVT_ID: 'ID',
  DOB_PROOF: 'DOB',
  ADDRESS_PROOF: 'Address',
  SPORTS_ID: 'Sports ID',
  PERFORMANCE_CERTIFICATE: 'Certificates',
  COACH_RECOMMENDATION: 'Coach letter',
  MEDICAL_FITNESS: 'Fitness',
  INJURY_RECORDS: 'Injury records',
  PLAYER_CONTRACT: 'Contract',
  MARKSHEET_10: '10th',
  MARKSHEET_12: '12th',
  GRADUATION_CERTIFICATE: 'Graduation',
  STUDENT_ID_CARD: 'Student ID',
  MEDICAL_CLEARANCE: 'Medical',
  COACH_CERTIFICATION: 'Coach cert.',
  GUARDIAN_ID: 'Parent ID',
};

type Mark = 'VERIFIED' | 'REJECTED' | 'OPENED' | 'WAITING';
const MARK: Record<Mark, { icon: string; label: string; className: string }> = {
  VERIFIED: { icon: '✓', label: 'Verified', className: 'border-green-600/40 bg-green-50 text-green-800' },
  REJECTED: { icon: '✕', label: 'Rejected', className: 'border-red-600/40 bg-red-50 text-red-700' },
  OPENED: { icon: '◐', label: 'Opened, not decided', className: 'border-amber-600/40 bg-amber-50 text-amber-800' },
  WAITING: { icon: '○', label: 'Uploaded, not opened', className: 'border-slate-300 bg-white text-slate-600' },
};
const markOf = (d: ReviewDocument): Mark => (d.status === 'VERIFIED' || d.status === 'REJECTED' ? d.status : d.openedAt ? 'OPENED' : 'WAITING');

function describe(d: ReviewDocument): string {
  const lines = [`${DOC_LABEL[d.type] ?? d.type}: ${MARK[markOf(d)].label.toLowerCase()}`];
  if (d.at) lines.push(`${d.status === 'VERIFIED' ? 'Verified' : 'Rejected'}${d.by ? ` by ${d.by}` : ''}, ${dateTime(d.at)}`);
  if (d.openedAt) lines.push(`Last opened${d.openedBy ? ` by ${d.openedBy}` : ''}, ${dateTime(d.openedAt)}`);
  return lines.join('\n');
}

export function DocumentMarks({ documents }: { documents: ReviewDocument[] }) {
  if (!documents.length) return <span className="text-slate-500">None uploaded</span>;
  const verified = documents.filter((d) => d.status === 'VERIFIED').length;
  return (
    <div className="min-w-52 max-w-md">
      <p className="mb-1 text-xs font-semibold text-slate-700">
        {verified} of {documents.length} verified
      </p>
      <ul className="flex flex-wrap gap-1">
        {documents.map((d) => {
          const m = MARK[markOf(d)];
          return (
            <li key={d.type} title={describe(d)} className={`inline-flex items-center gap-1 whitespace-nowrap rounded border px-1.5 py-0.5 text-xs ${m.className}`}>
              <span aria-hidden>{m.icon}</span>
              {SHORT[d.type] ?? DOC_LABEL[d.type] ?? d.type}
              <span className="sr-only">, {m.label}</span>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

export function MarksLegend() {
  return (
    <ul className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-slate-600" aria-label="What the document marks mean">
      {(Object.keys(MARK) as Mark[]).map((k) => (
        <li key={k} className="inline-flex items-center gap-1.5">
          <span aria-hidden className={`inline-flex size-5 items-center justify-center rounded border ${MARK[k].className}`}>{MARK[k].icon}</span>
          {MARK[k].label}
        </li>
      ))}
    </ul>
  );
}

export function LastChecked({ last }: { last: ProfileReview['last'] }) {
  if (!last) return <span className="text-slate-500">—</span>;
  return (
    <>
      <span className="block font-medium text-slate-900">{last.by ?? 'Staff'}</span>
      <span className="block text-xs text-slate-500">
        {{ VERIFIED: 'Verified', REJECTED: 'Rejected', OPENED: 'Opened a document', PROFILE_OPENED: 'Opened the profile' }[last.action]}
        <span className="block whitespace-nowrap">{date(last.at, { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' })}</span>
      </span>
    </>
  );
}

interface ActivityItem {
  at: string;
  by: string | null;
  action: string;
  documentType: string | null;
  remarks: string | null;
}
const ACTION: Record<string, string> = {
  SUBMITTED: 'Athlete submitted the profile',
  OPENED: 'Last opened',
  PROFILE_OPENED: 'Last opened the profile',
  DOCUMENT_VERIFIED: 'Verified',
  DOCUMENT_REJECTED: 'Rejected',
  DOCUMENT_PENDING: 'Set back to waiting:',
  PROFILE_VERIFIED: 'Approved the profile',
  PROFILE_CHANGES_REQUESTED: 'Sent the profile back for changes',
  PROFILE_REJECTED: 'Rejected the profile',
};

export const useActivity = (profileId: string, enabled: boolean) => useApi<{ items: ActivityItem[] }>(enabled ? `/athletes/${profileId}/activity` : null);

/** Who did what on this profile, newest first. */
export function ActivityCard({ items }: { items: ActivityItem[] | undefined }) {
  if (!items) return null;
  return (
    <Card title="Activity" subtitle="Who opened, verified or rejected each document, newest first." padded={false}>
      <ul className="max-h-96 divide-y divide-slate-100 overflow-y-auto">
        {items.map((a, i) => (
          <li key={i} className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-0.5 px-5 py-2.5 text-sm">
            <span className="min-w-0 text-slate-700">
              {a.action !== 'SUBMITTED' && <strong className="font-semibold text-slate-900">{a.by ?? 'Staff'}</strong>} {a.action === 'SUBMITTED' ? ACTION.SUBMITTED : (ACTION[a.action] ?? a.action).replace(/^./, (c) => c.toLowerCase())}
              {a.documentType && ` ${DOC_LABEL[a.documentType] ?? a.documentType}`}
              {a.remarks && <span className="block text-xs text-slate-500">{a.remarks}</span>}
            </span>
            <span className="whitespace-nowrap text-xs text-slate-500">{dateTime(a.at)}</span>
          </li>
        ))}
        {items.length === 0 && <li className="px-5 py-4 text-sm text-slate-500">Nothing yet.</li>}
      </ul>
    </Card>
  );
}
