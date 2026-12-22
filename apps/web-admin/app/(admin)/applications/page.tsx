'use client';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Suspense } from 'react';
import { date, fromMinorUnits, statusLabel } from '@aci/web-shared';
import { useAuth } from '@aci/web-shared/auth';
import { useApi } from '@aci/web-shared/hooks';
import { Alert, Card, EmptyState, Input, PageHeader, PageLoader, Pagination, StatusBadge, Table, Tabs, Td, Th } from '@aci/web-shared/ui';
import { DownloadList } from '@/components/download-list';
import { Money } from '@/components/money';
import type { Application, Paged } from '@/lib/types';
import { useRequestCounts } from '@/lib/new-requests';
import { UniversityFilter, useUniversityFilter } from '@/components/university-filter';
import { useUrlState } from '@/lib/url-state';

/** Not a status: approvals one person recorded and a second has to confirm. */
const TO_CONFIRM = 'TO_CONFIRM';
const PIPELINE = ['', 'PAYMENT_PENDING', 'SUBMITTED', 'UNDER_REVIEW', 'FORWARDED_TO_UNIVERSITY', TO_CONFIRM, 'AGREEMENTS_PENDING', 'AWARDED', 'REJECTED', 'UNIVERSITY_REJECTED', 'WITHDRAWN', 'EXPIRED'];
/** A university sees an application once our team has sent it. The ones it approved wait for our second person, not for the university. */
const UNIVERSITY_PIPELINE = ['FORWARDED_TO_UNIVERSITY', TO_CONFIRM, 'AGREEMENTS_PENDING', 'AWARDED', 'UNIVERSITY_REJECTED', 'EXPIRED', ''];
const UNIVERSITY_STAGE: Record<string, string> = { FORWARDED_TO_UNIVERSITY: 'Waiting for your decision', [TO_CONFIRM]: 'Approved by you, being confirmed', AGREEMENTS_PENDING: 'Athlete is signing', AWARDED: 'Awarded', UNIVERSITY_REJECTED: 'Rejected by you', EXPIRED: 'Not signed in time' };

export default function ApplicationsPage() {
  return (
    <Suspense fallback={<PageLoader />}>
      <ApplicationsInner />
    </Suspense>
  );
}

function ApplicationsInner() {
  const router = useRouter();
  const { user } = useAuth();
  // University reps land on the applications waiting for their decision; everyone else on new submissions.
  const rep = user?.role === 'UNIVERSITY_REP';
  const [status, setStatus] = useUrlState('status', rep ? 'FORWARDED_TO_UNIVERSITY' : 'SUBMITTED', rep ? UNIVERSITY_PIPELINE : PIPELINE);
  const [q, setQ] = useUrlState('q', '');
  const [page, setPage] = useUrlState('page', 1);
  const [university, setUniversity] = useUniversityFilter();
  const query = status === TO_CONFIRM ? { approval: 'waiting' } : { status, ...(rep && status === 'FORWARDED_TO_UNIVERSITY' ? { approval: 'none' } : {}) };
  const { data } = useApi<Paged<Application> & { awaitingApproval?: number }>('/applications', { ...query, q, universityId: university, page, pageSize: 25 });
  const counts = data?.statusCounts ?? {};
  const toConfirm = data?.awaitingApproval ?? 0;
  const countOf = (s: string) => {
    if (s === TO_CONFIRM) return toConfirm;
    if (!s) return Object.values(counts).reduce((a, b) => a + b, 0);
    return (counts[s] ?? 0) - (rep && s === 'FORWARDED_TO_UNIVERSITY' ? toConfirm : 0);
  };
  const { fresh, checking, interested } = useRequestCounts(university);
  const waiting = fresh + checking + interested;
  const pick = (v: string) => {
    setStatus(v);
    setPage(1);
  };

  return (
    <div>
      <PageHeader
        title="Applications"
        breadcrumb="Home / Applications"
        subtitle={rep ? 'Athletes who applied for one of your scholarships. Our team has checked them. Open one to see the profile and decide.' : 'Review athletes, forward to the university and record its decision.'}
        actions={
          rep && (
            <DownloadList<Application>
              path="/applications"
              query={{ ...query, q }}
              name="applications"
              columns={[
                ['Application no.', (a) => a.applicationNo],
                ['Athlete', (a) => a.athleteName],
                ['Athlete ID', (a) => a.athleteCode],
                ['Phone', (a) => a.athletePhone],
                ['Sport', (a) => a.sport],
                ['Scholarship', (a) => a.programName],
                ['Course', (a) => a.preferredCourse],
                ['Academic year', (a) => a.academicYear],
                ['Years', (a) => a.durationYears],
                ['Currency', (a) => a.currency],
                ['Total value', (a) => fromMinorUnits(a.totalValue)],
                ['Submitted', (a) => (a.submittedAt ?? a.createdAt).slice(0, 10)],
                ['Status', (a) => statusLabel(a.status)],
              ]}
            />
          )
        }
      />
      {waiting > 0 && (
        <Alert tone="info" className="mb-4" title={`${waiting} athlete application${waiting === 1 ? '' : 's'} to universities without a listed scholarship`}>
          They are under <Link href={`/university-requests${university ? `?university=${university}` : ''}`} className="font-semibold underline">University requests</Link>, and come here once the university says yes.
        </Alert>
      )}
      <Card padded={false}>
        <div className="space-y-3 border-b border-slate-100 p-4">
          <div className="flex flex-wrap gap-3">
            <label className="relative block w-full max-w-md">
              <Input placeholder="Search name, application no, athlete ID, phone" value={q} onChange={(e) => (setQ(e.target.value), setPage(1))} />
            </label>
            <UniversityFilter value={university} onChange={(v) => (setUniversity(v), setPage(1))} />
          </div>
          <Tabs
            tabs={(rep ? UNIVERSITY_PIPELINE : PIPELINE).map((s) => ({ value: s, label: rep && s ? UNIVERSITY_STAGE[s] : s === TO_CONFIRM ? 'Approval to confirm' : s ? statusLabel(s) : 'All', count: countOf(s) }))}
            value={status}
            onChange={pick}
          />
        </div>
        {!data ? (
          <PageLoader />
        ) : data.items.length === 0 ? (
          <div className="p-6">
            <EmptyState title="No applications in this stage" />
          </div>
        ) : (
          <>
            <Table>
              <thead>
                <tr>
                  <Th>Application</Th>
                  <Th>Athlete</Th>
                  <Th>Sport</Th>
                  <Th>Scholarship</Th>
                  <Th className="text-right">Value</Th>
                  <Th>Submitted</Th>
                  <Th>Status</Th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {data.items.map((a) => (
                  <tr key={a.id} className="cursor-pointer hover:bg-slate-50" onClick={() => router.push(`/applications/${a.id}`)}>
                    <Td>
                      <Link href={`/applications/${a.id}`} onClick={(e) => e.stopPropagation()} className="font-mono text-xs font-semibold text-brand-700 hover:underline">
                        {a.applicationNo}
                      </Link>
                    </Td>
                    <Td>
                      <p className="font-semibold text-slate-900">{a.athleteName}</p>
                      <p className="text-xs text-slate-500">
                        {[a.athleteCode, a.athletePhone].filter(Boolean).join(' · ')}
                        {a.isMinor && ' · minor'}
                      </p>
                    </Td>
                    <Td>{a.sport}</Td>
                    <Td>
                      <p className="text-slate-900">{a.programName}</p>
                      <p className="text-xs text-slate-500">{rep ? a.preferredCourse : a.universityName}</p>
                    </Td>
                    <Td className="text-right"><Money minor={a.totalValue} currency={a.currency} rate4={a.usdInrRate4} /></Td>
                    <Td className="whitespace-nowrap">{date(a.submittedAt ?? a.createdAt)}</Td>
                    <Td>
                      <StatusBadge status={a.status} />
                      {rep && a.approvalReturnedAt && !a.approvalRecordedAt && <span className="mt-1 block text-xs font-semibold text-amber-700">Approval sent back</span>}
                      {rep && a.status === 'FORWARDED_TO_UNIVERSITY' && a.approvalRecordedAt && <span className="mt-1 block text-xs text-slate-500">You approved, being confirmed</span>}
                    </Td>
                  </tr>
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
