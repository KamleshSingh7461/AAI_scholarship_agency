'use client';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Suspense, useState } from 'react';
import type { UniversityRequestStatus } from '@aci/contracts';
import { apiPatch, apiPost, date, type ApiError } from '@aci/web-shared';
import { useApi } from '@aci/web-shared/hooks';
import { Button, Card, EmptyState, ErrorState, Field, Input, Modal, PageHeader, PageLoader, Pagination, Select, Table, Tabs, Td, Th, useToast } from '@aci/web-shared/ui';
import type { Paged } from '@/lib/types';
import { useUrlState } from '@/lib/url-state';

interface UniversityRequest {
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
}

const STATUSES = ['NEW', 'IN_REVIEW', 'INTERESTED', 'CONVERTED', 'NOT_SELECTED', 'WITHDRAWN', ''];
const LABEL: Record<string, string> = { '': 'All', NEW: 'New', IN_REVIEW: 'Being checked', INTERESTED: 'Interested', CONVERTED: 'Application created', NOT_SELECTED: 'Not selected', WITHDRAWN: 'Withdrawn' };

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
  const { data, error, mutate } = useApi<Paged<UniversityRequest>>('/applications/university-requests', { status, q, page, pageSize: 25 });
  const counts = data?.statusCounts ?? {};

  return (
    <div>
      <PageHeader
        title="University requests"
        breadcrumb="Home / University requests"
        subtitle="Athletes who applied to a university that has no scholarship listed. Check the profile, speak to the university, then record the outcome. The athlete is told on WhatsApp."
      />
      <Card padded={false}>
        <div className="space-y-3 border-b border-slate-100 p-4">
          <label className="relative block max-w-md">
            <span className="sr-only">Search</span>
            <Input placeholder="Search name, athlete ID, phone, university" value={q} onChange={(e) => (setQ(e.target.value), setPage(1))} />
          </label>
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
                  <Th>Sport</Th>
                  <Th>Applied</Th>
                  <Th>Note</Th>
                  <Th>Status</Th>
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
  const [ask, setAsk] = useState<'INTERESTED' | 'NOT_SELECTED' | 'CONVERT' | null>(null);
  const member = !!r.memberUntil && new Date(r.memberUntil) > new Date();
  const save = async (body: { status?: string; staffNote?: string }) => {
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
      </Td>
      <Td>{r.universityName}</Td>
      <Td>{r.sport ?? '—'}</Td>
      <Td className="whitespace-nowrap">{date(r.requestedAt)}</Td>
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
          {(r.status === 'NEW' || r.status === 'IN_REVIEW') && (
            <Button size="sm" disabled={busy} onClick={() => setAsk('INTERESTED')}>
              University interested
            </Button>
          )}
          {r.status === 'INTERESTED' && (
            <Button size="sm" disabled={busy} onClick={() => setAsk('CONVERT')}>
              Create application
            </Button>
          )}
          {(r.status === 'NEW' || r.status === 'IN_REVIEW' || r.status === 'INTERESTED') && (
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

/** Turns a request into a normal scholarship application in one of the university's published programmes. */
function ConvertModal({ r, onClose, onDone }: { r: UniversityRequest; onClose: () => void; onDone: () => void }) {
  const toast = useToast();
  const router = useRouter();
  const { data: programs, error } = useApi<Paged<{ id: string; name: string; academicYear: string }>>('/programs', { universityId: r.universityId, status: 'PUBLISHED', pageSize: 100 });
  const [programId, setProgramId] = useState('');
  const [busy, setBusy] = useState(false);
  const create = async () => {
    setBusy(true);
    try {
      const res = await apiPost<{ applicationId: string }>(`/applications/university-requests/${r.id}/convert`, { programId });
      toast.success('Application created');
      onDone();
      router.push(`/applications/${res.applicationId}`);
    } catch (e) {
      toast.error((e as ApiError).message);
      setBusy(false);
    }
  };
  const none = programs?.items.length === 0;
  return (
    <Modal
      open
      onClose={onClose}
      title="Create the scholarship application"
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>Cancel</Button>
          <Button loading={busy} disabled={!programId} onClick={create}>Create application</Button>
        </>
      }
    >
      {error ? (
        <ErrorState error={error} />
      ) : none ? (
        <p className="text-sm text-slate-700">
          {r.universityName} has no published scholarship yet. Add and publish one under{' '}
          <Link href="/programs" className="font-semibold text-brand-700 hover:underline">Programs</Link>, then come back.
        </p>
      ) : (
        <Field label={`Scholarship at ${r.universityName}`} hint="It then follows the usual steps. The profile must be verified before it goes to the university.">
          <Select aria-label="Scholarship" value={programId} onChange={(e) => setProgramId(e.target.value)}>
            <option value="">Select</option>
            {programs?.items.map((p) => (
              <option key={p.id} value={p.id}>{p.name} · {p.academicYear}</option>
            ))}
          </Select>
        </Field>
      )}
    </Modal>
  );
}
