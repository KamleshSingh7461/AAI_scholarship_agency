'use client';
import Link from 'next/link';
import { date, statusLabel } from '@aci/web-shared';
import { can } from '@aci/contracts';
import { useAuth } from '@aci/web-shared/auth';
import { useApi } from '@aci/web-shared/hooks';
import { Avatar, Badge, Card, EmptyState, Input, PageHeader, PageLoader, Pagination, Stat, StatusBadge, Table, Tabs, Td, Th } from '@aci/web-shared/ui';
import { DocumentMarks, LastChecked, MarksLegend, REVIEW_LABEL, ReviewBadge, type ProfileReview, type ReviewState } from '@/components/document-review';
import type { Paged } from '@/lib/types';
import { UniversityFilter, useUniversityFilter } from '@/components/university-filter';
import { useUrlState } from '@/lib/url-state';

interface AthleteRow {
  profileId: string;
  userId: string;
  athleteCode: string;
  status: string;
  fullName: string | null;
  age: number | null;
  isMinor: boolean;
  aadhaarVerified: boolean;
  gender: string | null;
  phone: string;
  city: string | null;
  state: string | null;
  primarySport: string | null;
  submittedAt: string | null;
  /** For our own staff only, not for university logins */
  review?: ProfileReview;
}

const REVIEW_FILTERS = ['', 'NOT_CHECKED', 'IN_PROGRESS', 'SEND_BACK', 'READY'] as const;

export default function AthletesPage() {
  const { user } = useAuth();
  const [status, setStatus] = useUrlState('status', user?.role === 'UNIVERSITY_REP' ? 'VERIFIED' : 'SUBMITTED');
  const [q, setQ] = useUrlState('q', '');
  const [page, setPage] = useUrlState('page', 1);
  const [university, setUniversity] = useUniversityFilter();
  const [review, setReview] = useUrlState<string>('review', '', REVIEW_FILTERS);
  const { data } = useApi<Paged<AthleteRow>>('/athletes', { status, q, universityId: university, page, pageSize: 25, review: status === 'SUBMITTED' ? review : '' });
  const { data: stats } = useApi<{ byStatus: Record<string, number>; review?: Record<ReviewState, number>; bySport: { sport: string; count: number }[] }>('/athletes/stats', { universityId: university });

  return (
    <div>
      <PageHeader title="Athlete profiles" breadcrumb="Home / Athletes" subtitle={can(user, 'athletes.verify') ? 'Verify documents and approve profiles. Only verified athletes can be forwarded to universities.' : undefined} />
      <div className="mb-6 grid grid-cols-1 gap-4 sm:grid-cols-4">
        {['SUBMITTED', 'VERIFIED', 'CHANGES_REQUESTED', 'DRAFT'].map((s) => (
          <Stat key={s} label={statusLabel(s)} value={stats?.byStatus[s] ?? 0} />
        ))}
      </div>
      <Card padded={false}>
        <div className="space-y-3 border-b border-slate-100 p-4">
          <div className="flex flex-wrap gap-3">
            <label className="relative block w-full max-w-md">
              <Input placeholder="Name, athlete ID, phone, email" value={q} onChange={(e) => (setQ(e.target.value), setPage(1))} />
            </label>
            <UniversityFilter value={university} onChange={(v) => (setUniversity(v), setPage(1))} />
          </div>
          {university && <p className="text-xs text-slate-500">Athletes who applied to this university, asked for it or have its scholarship.</p>}
          <Tabs
            tabs={['SUBMITTED', 'VERIFIED', 'CHANGES_REQUESTED', 'REJECTED', 'DRAFT'].map((s) => ({ value: s, label: statusLabel(s), count: stats?.byStatus[s] ?? 0 }))}
            value={status}
            onChange={(v) => (setStatus(v), setPage(1))}
          />
          {stats?.review && status === 'SUBMITTED' && (
            <div className="flex flex-wrap gap-2" role="group" aria-label="Document check">
              {REVIEW_FILTERS.map((r) => (
                <button
                  key={r}
                  type="button"
                  aria-pressed={review === r}
                  onClick={() => (setReview(r), setPage(1))}
                  className={`rounded-full border px-3 py-1 text-xs font-semibold ${review === r ? 'border-ink bg-ink text-paper' : 'border-slate-300 text-slate-700 hover:border-ink'}`}
                >
                  {r ? `${REVIEW_LABEL[r]} · ${stats.review![r]}` : 'All'}
                </button>
              ))}
            </div>
          )}
          {stats?.review && <MarksLegend />}
        </div>
        {!data ? (
          <PageLoader />
        ) : data.items.length === 0 ? (
          <div className="p-6"><EmptyState title="No athletes here" /></div>
        ) : (
          <>
            <Table>
              <thead>
                <tr>
                  <Th>Athlete</Th>
                  <Th>Status</Th>
                  <Th>Sport, age, place</Th>
                  <Th>Submitted</Th>
                  {stats?.review && <Th>Documents</Th>}
                  {stats?.review && <Th>Last checked</Th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {data.items.map((a) => (
                  <tr key={a.profileId} className="hover:bg-slate-50">
                    <Td>
                      <Link href={`/athletes/${a.profileId}`} className="flex items-center gap-3">
                        <Avatar name={a.fullName} size={32} />
                        <span>
                          <span className="block font-semibold text-slate-900 hover:text-brand-700">{a.fullName ?? '—'}</span>
                          <span className="block whitespace-nowrap text-xs text-slate-500">{a.athleteCode} · {a.phone}</span>
                        </span>
                      </Link>
                    </Td>
                    <Td><span className="flex flex-wrap gap-1">{a.review && a.status === 'SUBMITTED' ? <ReviewBadge state={a.review.state} /> : <StatusBadge status={a.status} />}{a.aadhaarVerified && <Badge tone="green" dot>Aadhaar</Badge>}</span></Td>
                    <Td>
                      <span className="block">{[a.primarySport, a.age].filter(Boolean).join(', ') || '—'}{a.isMinor && <span className="ml-1 text-xs text-amber-600">minor</span>}</span>
                      <span className="block text-xs text-slate-500">{[a.city, a.state].filter(Boolean).join(', ')}</span>
                    </Td>
                    <Td className="whitespace-nowrap">{date(a.submittedAt)}</Td>
                    {stats?.review && <Td>{a.review && <DocumentMarks documents={a.review.documents} />}</Td>}
                    {stats?.review && <Td>{a.review && <LastChecked last={a.review.last} />}</Td>}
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
