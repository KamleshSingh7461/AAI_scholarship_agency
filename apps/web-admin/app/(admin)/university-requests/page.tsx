'use client';
import Link from 'next/link';
import { Suspense, useState } from 'react';
import type { UniversityRequestStatus } from '@aci/contracts';
import { apiPatch, apiPost, date, getAccessToken, type ApiError } from '@aci/web-shared';
import { useApi } from '@aci/web-shared/hooks';
import { Badge, Button, Card, EmptyState, ErrorState, Field, Input, Modal, PageHeader, PageLoader, Pagination, Select, Table, Tabs, Td, Th, useToast } from '@aci/web-shared/ui';
import { ConvertModal } from '@/components/convert-request';
import { ReviewBadge, type ReviewState } from '@/components/document-review';
import type { Paged, University } from '@/lib/types';
import { UniversityFilter, useUniversityFilter } from '@/components/university-filter';
import { useUrlState } from '@/lib/url-state';

export interface UniversityRequest {
  id: string;
  athleteProfileId: string;
  athleteCode: string;
  athleteName: string;
  athletePhone: string;
  sport: string | null;
  universityId: string;
  universityName: string;
  applicationId: string | null;
  memberUntil: string | null;
  status: UniversityRequestStatus;
  staffNote: string | null;
  requestedAt: string;
  sentAt: string | null;
  sentTo: string | null;
  sentVia: string | null;
  /** The university's own answer from its portal */
  universityNote?: string | null;
  answeredAt?: string | null;
  docsAskedAt: string | null;
  docsAskCount: number;
  /** Null when the profile could not be read just now */
  profile: { status: string; review: ReviewState; documents: number; verified: number; missing: string[]; missingText: string } | null;
}

const STATUSES = ['NEW', 'IN_REVIEW', 'SENT', 'INTERESTED', 'CONVERTED', 'NOT_SELECTED', 'WITHDRAWN', ''];
const LABEL: Record<string, string> = { '': 'All', NEW: 'New', IN_REVIEW: 'Being checked', SENT: 'Sent to university', INTERESTED: 'Interested', CONVERTED: 'Application created', NOT_SELECTED: 'Not selected', WITHDRAWN: 'Withdrawn' };
const VIA: Record<string, string> = { PORTAL: 'University portal (they get a message to sign in)', EMAIL: 'Email', WHATSAPP: 'WhatsApp', PHONE: 'Phone call', IN_PERSON: 'In person' };
const OPEN = ['NEW', 'IN_REVIEW', 'SENT', 'INTERESTED'];

/** Athletes who applied to a university without an open scholarship. Members are listed first. */
export default function UniversityRequestsPage() {
  return (
    <Suspense fallback={<PageLoader />}>
      <Inner />
    </Suspense>
  );
}

function Inner() {
  const [status, setStatus] = useUrlState('status', 'NEW', STATUSES);
  const [q, setQ] = useUrlState('q', '');
  const [page, setPage] = useUrlState('page', 1);
  const [university, setUniversity] = useUniversityFilter();
  const { data, error, mutate } = useApi<Paged<UniversityRequest>>('/applications/university-requests', { status, q, universityId: university, page, pageSize: 25 });
  const counts = data?.statusCounts ?? {};

  return (
    <div>
      <PageHeader
        title="University requests"
        breadcrumb="Home / University requests"
        subtitle="Athletes who applied to a university that has no scholarship listed. Get the documents, verify the profile, send the athlete to the university, then record the answer. The athlete is told on WhatsApp at each step."
      />
      <Card padded={false}>
        <div className="space-y-3 border-b border-slate-100 p-4">
          <div className="flex flex-wrap gap-3">
            <label className="relative block w-full max-w-md">
              <span className="sr-only">Search</span>
              <Input placeholder="Search name, athlete ID, phone" value={q} onChange={(e) => (setQ(e.target.value), setPage(1))} />
            </label>
            <UniversityFilter value={university} onChange={(v) => (setUniversity(v), setPage(1))} />
          </div>
          <Tabs
            tabs={STATUSES.map((s) => ({ value: s, label: LABEL[s], count: s ? (counts[s] ?? 0) : Object.values(counts).reduce((a, b) => a + b, 0) }))}
            value={status}
            onChange={(v) => (setStatus(v), setPage(1))}
          />
        </div>
        {error ? (
          <div className="p-6">
            <ErrorState error={error} retry={() => mutate()} />
          </div>
        ) : !data ? (
          <PageLoader />
        ) : data.items.length === 0 ? (
          <div className="p-6">
            <EmptyState title="Nothing here" />
          </div>
        ) : (
          <>
            <Table>
              <thead>
                <tr>
                  <Th>Athlete</Th>
                  <Th>University</Th>
                  <Th>Profile and documents</Th>
                  <Th>Note</Th>
                  <Th>Next step</Th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {data.items.map((r) => (
                  <RequestRow key={r.id} r={r} onSaved={() => mutate()} />
                ))}
              </tbody>
            </Table>
            <Pagination page={data.page} totalPages={data.totalPages} total={data.total} onPage={setPage} />
          </>
        )}
      </Card>
    </div>
  );
}

function RequestRow({ r, onSaved }: { r: UniversityRequest; onSaved: () => void }) {
  const toast = useToast();
  const [note, setNote] = useState(r.staffNote ?? '');
  const [busy, setBusy] = useState(false);
  const [ask, setAsk] = useState<'SENT' | 'INTERESTED' | 'NOT_SELECTED' | 'CONVERT' | null>(null);
  const member = !!r.memberUntil && new Date(r.memberUntil) > new Date();
  const p = r.profile;
  const toSend = r.status === 'NEW' || r.status === 'IN_REVIEW';
  const verified = !p || p.status === 'VERIFIED';
  const act = async (run: () => Promise<unknown>, done: string) => {
    setBusy(true);
    try {
      await run();
      toast.success(done);
      onSaved();
    } catch (e) {
      toast.error((e as ApiError).message);
    } finally {
      setBusy(false);
    }
  };
  const save = async (body: { status?: string; staffNote?: string; sentTo?: string; sentVia?: string }) => {
    setBusy(true);
    try {
      await apiPatch(`/applications/university-requests/${r.id}`, body);
      toast.success('Saved');
      setAsk(null);
      onSaved();
    } catch (e) {
      toast.error((e as ApiError).message);
    } finally {
      setBusy(false);
    }
  };
  return (
    <tr>
      <Td>
        <Link href={`/athletes/${r.athleteProfileId}`} className="font-semibold text-brand-700 hover:underline">
          {r.athleteName}
        </Link>
        {member && <span className="ml-2 rounded bg-brand-600 px-1.5 py-0.5 text-[11px] font-bold text-white">Member</span>}
        <p className="text-xs text-slate-500">
          {r.athleteCode} · {r.athletePhone}
        </p>
        {r.sport && <p className="text-xs text-slate-500">{r.sport}</p>}
      </Td>
      <Td>
        <Link href={`/universities/${r.universityId}`} className="hover:underline">{r.universityName}</Link>
        <p className="text-xs text-slate-500">Applied {date(r.requestedAt)}</p>
        {r.sentAt && (
          <p className="text-xs text-slate-500">
            Sent {date(r.sentAt)} to {r.sentTo}{r.sentVia ? ` (${VIA[r.sentVia] ?? r.sentVia})` : ''}{r.answeredAt ? `. The university answered in its portal ${date(r.answeredAt)}${r.universityNote ? `: ${r.universityNote}` : ''}` : ''}
          </p>
        )}
      </Td>
      <Td>
        <ProfileState r={r} />
        {!!p?.missing.length && OPEN.includes(r.status) && (
          <Button size="sm" variant="secondary" className="mt-2" disabled={busy} onClick={() => act(() => apiPost(`/applications/university-requests/${r.id}/ask-documents`), 'Asked on WhatsApp')}>
            Ask for documents
          </Button>
        )}
      </Td>
      <Td>
        <Input
          className="min-w-40"
          aria-label={`Note about ${r.athleteName}`}
          placeholder="Staff only"
          maxLength={2000}
          value={note}
          onChange={(e) => setNote(e.target.value)}
          onBlur={() => note.trim() !== (r.staffNote ?? '') && save({ staffNote: note })}
        />
      </Td>
      <Td>
        <div className="flex flex-col items-stretch gap-2 whitespace-nowrap">
          {r.status === 'NEW' && (
            <Button size="sm" variant="secondary" disabled={busy} onClick={() => save({ status: 'IN_REVIEW' })}>
              Start checking
            </Button>
          )}
          {toSend && !verified && (
            <p className="max-w-44 whitespace-normal text-xs text-slate-500">You can send this athlete to the university once the profile is verified.</p>
          )}
          {(toSend || r.status === 'SENT') && verified && (
            <Button size="sm" variant="secondary" disabled={busy} onClick={() => act(() => downloadSummary(r), 'Summary downloaded')}>
              Download summary
            </Button>
          )}
          {toSend && verified && (
            <Button size="sm" disabled={busy} onClick={() => setAsk('SENT')}>
              Sent to university
            </Button>
          )}
          {r.status === 'SENT' && (
            <Button size="sm" disabled={busy} onClick={() => setAsk('INTERESTED')}>
              University interested
            </Button>
          )}
          {r.status === 'INTERESTED' && (
            <Button size="sm" disabled={busy} onClick={() => setAsk('CONVERT')}>
              Create application
            </Button>
          )}
          {OPEN.includes(r.status) && (
            <Button size="sm" variant="secondary" disabled={busy} onClick={() => setAsk('NOT_SELECTED')}>
              Not selected
            </Button>
          )}
          {r.status === 'NOT_SELECTED' && (
            <Button size="sm" variant="secondary" disabled={busy} onClick={() => save({ status: 'IN_REVIEW' })}>
              Reopen
            </Button>
          )}
          {r.status === 'CONVERTED' && r.applicationId && (
            <Link href={`/applications/${r.applicationId}`} className="text-sm font-semibold text-brand-700 hover:underline">
              Open application →
            </Link>
          )}
          {r.status === 'WITHDRAWN' && <span className="text-sm text-slate-500">Withdrawn by athlete</span>}
        </div>
        {ask === 'CONVERT' ? (
          <ConvertModal r={r} onClose={() => setAsk(null)} onDone={onSaved} />
        ) : ask === 'SENT' ? (
          <SentModal r={r} busy={busy} onClose={() => setAsk(null)} onSave={(sentTo, sentVia) => save({ status: 'SENT', sentTo, sentVia })} />
        ) : (
          <Modal
            open={!!ask}
            onClose={() => setAsk(null)}
            size="sm"
            title={ask === 'INTERESTED' ? 'The university is interested?' : 'Mark as not selected?'}
            footer={
              <>
                <Button variant="secondary" onClick={() => setAsk(null)}>Cancel</Button>
                <Button loading={busy} onClick={() => ask && save({ status: ask })}>{ask === 'INTERESTED' ? 'Yes, tell the athlete' : 'Yes, not selected'}</Button>
              </>
            }
          >
            <p className="text-sm text-slate-700">
              {r.athleteName} gets a WhatsApp message now:{' '}
              {ask === 'INTERESTED' ? `${r.universityName} is interested, and we ask for ID documents and a reference if they are missing.` : `the application to ${r.universityName} was not selected.`}
            </p>
          </Modal>
        )}
      </Td>
    </tr>
  );
}

const PROFILE: Record<string, { label: string; tone: 'gray' | 'amber' | 'red' | 'green' }> = {
  DRAFT: { label: 'Not submitted', tone: 'gray' },
  CHANGES_REQUESTED: { label: 'Changes requested', tone: 'amber' },
  VERIFIED: { label: 'Verified', tone: 'green' },
  REJECTED: { label: 'Profile rejected', tone: 'red' },
};

function ProfileState({ r }: { r: UniversityRequest }) {
  const p = r.profile;
  if (!p) return <span className="text-sm text-slate-500">Open the profile to see it</span>;
  const known = PROFILE[p.status];
  return (
    <div className="max-w-64 space-y-1">
      {known ? <Badge tone={known.tone} dot>{known.label}</Badge> : <ReviewBadge state={p.review} />}
      {p.missing.length > 0 && <p className="text-xs text-slate-600">Missing: {p.missingText}</p>}
      {p.status === 'SUBMITTED' && (
        <p className="text-xs text-slate-600">
          {p.verified} of {p.documents} documents verified.{' '}
          <Link href={`/athletes/${r.athleteProfileId}`} className="font-semibold text-brand-700 hover:underline">Check them</Link>
        </p>
      )}
      {r.docsAskedAt && p.missing.length > 0 && (
        <p className="text-xs text-slate-500">
          Asked {r.docsAskCount === 1 ? 'once' : `${r.docsAskCount} times`}, last on {date(r.docsAskedAt)}
        </p>
      )}
    </div>
  );
}

/** The one-page PDF for the university (needs the staff login, so it cannot be a plain link). */
async function downloadSummary(r: UniversityRequest) {
  const res = await fetch(`/api/v1/applications/university-requests/${r.id}/summary`, {
    headers: { authorization: `Bearer ${getAccessToken() ?? ''}`, 'x-aci-client': 'web' },
    credentials: 'same-origin',
  });
  if (!res.ok) throw new Error((await res.json().catch(() => null))?.message ?? 'Could not make the summary');
  const url = URL.createObjectURL(await res.blob());
  const a = document.createElement('a');
  a.href = url;
  a.download = `${r.athleteCode}-summary.pdf`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

/** Records that staff have sent the athlete to the university, and to whom. */
function SentModal({ r, busy, onClose, onSave }: { r: UniversityRequest; busy: boolean; onClose: () => void; onSave: (sentTo: string, sentVia: string) => void }) {
  const { data: u } = useApi<University>(`/universities/${r.universityId}`);
  const contact = u ? [u.contactName, u.contactEmail, u.contactPhone].filter(Boolean).join(', ') : '';
  const [typed, setTyped] = useState<string | null>(null);
  const [via, setVia] = useState('EMAIL');
  const to = typed ?? contact;
  return (
    <Modal
      open
      onClose={onClose}
      title={`Sent to ${r.universityName}`}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>Cancel</Button>
          <Button loading={busy} disabled={!to.trim() && via !== 'PORTAL'} onClick={() => onSave(to, via)}>Save and tell the athlete</Button>
        </>
      }
    >
      <div className="space-y-4">
        <p className="text-sm text-slate-700">
          {via === 'PORTAL'
            ? 'The university sees the summary in its portal, answers there, and its people get an email.'
            : 'Send the summary to the university yourself first. It also appears in the portal of the university.'}{' '}
          {r.athleteName} gets a WhatsApp message that the application was sent.
        </p>
        <Field
          label="Who received it"
          hint={u && !contact ? <>No contact is saved for this university. You can add one on <Link href={`/universities/${r.universityId}`} className="font-semibold text-brand-700 hover:underline">its page</Link>.</> : undefined}
        >
          <Input aria-label="Who received it" value={to} maxLength={200} placeholder="Name, email or phone" onChange={(e) => setTyped(e.target.value)} />
        </Field>
        <Field label="How">
          <Select aria-label="How it was sent" value={via} onChange={(e) => setVia(e.target.value)}>
            {Object.entries(VIA).map(([v, l]) => <option key={v} value={v}>{l}</option>)}
          </Select>
        </Field>
      </div>
    </Modal>
  );
}
