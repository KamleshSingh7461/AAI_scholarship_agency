'use client';
import Link from 'next/link';
import { Suspense, useState } from 'react';
import { apiPatch, date, type ApiError } from '@aci/web-shared';
import { useApi } from '@aci/web-shared/hooks';
import { Button, Card, EmptyState, ErrorState, Input, PageHeader, PageLoader, Pagination, Table, Tabs, Td, Th, useToast } from '@aci/web-shared/ui';
import type { Paged } from '@/lib/types';
import { useUrlState } from '@/lib/url-state';

interface UniversityRequest {
  id: string;
  athleteProfileId: string;
  athleteCode: string;
  athleteName: string;
  athletePhone: string;
  sport: string | null;
  universityName: string;
  memberUntil: string | null;
  status: 'NEW' | 'IN_REVIEW' | 'CLOSED' | 'WITHDRAWN';
  staffNote: string | null;
  requestedAt: string;
}

const STATUSES = ['NEW', 'IN_REVIEW', 'CLOSED', 'WITHDRAWN', ''];
const LABEL: Record<string, string> = { '': 'All', NEW: 'New', IN_REVIEW: 'Being checked', CLOSED: 'Closed', WITHDRAWN: 'Withdrawn' };

/** Athletes who pressed "Apply here" on a university without an open scholarship. Members are listed first. */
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
        subtitle="Athletes who applied to a university that has no scholarship listed. Check the profile, speak to the university, then contact the athlete."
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
  const member = !!r.memberUntil && new Date(r.memberUntil) > new Date();
  const save = async (body: { status?: string; staffNote?: string }) => {
    setBusy(true);
    try {
      await apiPatch(`/applications/university-requests/${r.id}`, body);
      toast.success('Saved');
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
        <div className="flex flex-wrap items-center gap-2">
          {r.status === 'NEW' && (
            <Button size="sm" disabled={busy} onClick={() => save({ status: 'IN_REVIEW' })}>
              Start checking
            </Button>
          )}
          {(r.status === 'NEW' || r.status === 'IN_REVIEW') && (
            <Button size="sm" variant="secondary" disabled={busy} onClick={() => save({ status: 'CLOSED' })}>
              Close
            </Button>
          )}
          {r.status === 'CLOSED' && (
            <Button size="sm" variant="secondary" disabled={busy} onClick={() => save({ status: 'IN_REVIEW' })}>
              Reopen
            </Button>
          )}
          {r.status === 'WITHDRAWN' && <span className="text-sm text-slate-500">Withdrawn by athlete</span>}
        </div>
      </Td>
    </tr>
  );
}
