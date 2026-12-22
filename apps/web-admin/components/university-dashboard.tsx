'use client';
import Link from 'next/link';
import { can } from '@aci/contracts';
import { relative, statusLabel } from '@aci/web-shared';
import { useAuth } from '@aci/web-shared/auth';
import { useApi } from '@aci/web-shared/hooks';
import { Button, Card, EmptyState, ErrorState, PageHeader, PageLoader, Stat, Table, Td, Th } from '@aci/web-shared/ui';
import { MoneyPair } from '@/components/money';
import type { Paged, Program } from '@/lib/types';

interface Dashboard {
  totals: { students: number; scholarshipValueInr: number; scholarshipValueUsd: number };
  pipeline: Record<string, number>;
  awaitingApproval?: number;
  statusCounts: Record<string, number>;
  recentActivity: { applicationNo: string; athleteName: string; to: string; at: string }[];
}

/** The first page for a university: what waits for it, its students, and the seats it still has to give. */
export function UniversityDashboard() {
  const { user } = useAuth();
  const { data, error, mutate } = useApi<Dashboard>('/awards/dashboard', { period: 'year' });
  const { data: programs } = useApi<Paged<Program>>('/programs', { pageSize: 100 });
  const { data: requests } = useApi<Paged<unknown>>(can(user, 'requests.answer') ? '/applications/received-requests' : null, { status: 'SENT', pageSize: 1 });

  if (error) return <ErrorState error={error} retry={() => mutate()} />;
  if (!data) return <PageLoader />;
  const firstName = (user?.fullName ?? '').split(' ')[0];
  const listed = programs?.items.filter((p) => p.status === 'PUBLISHED') ?? [];
  const sum = (k: 'seatsTotal' | 'seatsAwarded' | 'seatsReserved' | 'seatsLeft') => listed.reduce((n, p) => n + p[k], 0);
  const create = can(user, 'catalogue.propose') && <Link href="/programs/new"><Button>New scholarship</Button></Link>;
  const queue = [
    { label: 'Waiting for your decision', hint: 'Approve or reject these athletes', count: (data.pipeline.FORWARDED_TO_UNIVERSITY ?? 0) - (data.awaitingApproval ?? 0), href: '/applications?status=FORWARDED_TO_UNIVERSITY' },
    ...(can(user, 'requests.answer') ? [{ label: 'Athlete requests', hint: 'Athletes who asked for your university', count: requests?.total ?? 0, href: '/athlete-requests' }] : []),
    { label: 'Athlete is signing', hint: 'Approved by you, not signed yet', count: data.pipeline.AGREEMENTS_PENDING ?? 0, href: '/applications?status=AGREEMENTS_PENDING' },
    { label: 'Renewals due', hint: 'Students who have to register for the next year', count: data.statusCounts.RENEWALS_DUE ?? 0, href: '/renewals' },
  ];

  return (
    <div className="space-y-8">
      <PageHeader
        title="What needs you today"
        breadcrumb={<span className="eyebrow">{firstName ? `Good to see you, ${firstName}` : 'Dashboard'}</span>}
        actions={create}
      />
      <section aria-labelledby="queue-title">
        <h2 id="queue-title" className="eyebrow mb-3 text-brand-600">Needs attention</h2>
        <ul className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
          {queue.map((q, i) => {
            const primary = i === 0 && q.count > 0;
            return (
              <li key={q.label}>
                <Link
                  href={q.href}
                  className={`flex h-full flex-col rounded-[8px] p-4 transition-colors ${primary ? 'bg-ink text-paper hover:bg-brand-600' : 'bg-chalk shadow-[0_0_0_1px_rgb(18_17_16/0.08)] hover:shadow-[0_0_0_1.5px_var(--color-ink)]'}`}
                >
                  <span className={`display text-5xl leading-none ${q.count === 0 ? 'text-slate-300' : ''}`}>{q.count}</span>
                  <span className="mt-3 font-semibold leading-snug">{q.label}</span>
                  <span className={`mt-0.5 text-xs ${primary ? 'text-paper/65' : 'text-slate-500'}`}>{q.hint}</span>
                </Link>
              </li>
            );
          })}
        </ul>
      </section>

      <section aria-label="Totals" className="grid grid-cols-1 gap-4 sm:grid-cols-3 xl:grid-cols-3">
        <Stat label="Students" value={data.totals.students.toLocaleString('en-IN')} sub={`${(data.statusCounts.ACTIVE ?? 0) + (data.statusCounts.RENEWAL_DUE ?? 0)} with an active scholarship`} />
        <Stat label="Value given" value={<MoneyPair value={{ inr: data.totals.scholarshipValueInr, usd: data.totals.scholarshipValueUsd }} compact />} sub="Signed scholarships, all years" />
        <Stat label="Seats still open" value={sum('seatsLeft')} sub={`of ${sum('seatsTotal')} in published scholarships`} />
      </section>

      <div className="grid grid-cols-1 items-start gap-6 xl:grid-cols-[minmax(0,1fr)_380px]">
        {programs && !listed.length ? (
          <EmptyState title="No scholarship is published yet" action={create}>Choose half or full fee, type the tuition fee and the number of seats. We check it and put it on the website.</EmptyState>
        ) : (
          <Card title="On the website now" padded={false}>
            <Table>
              <thead>
                <tr>
                  <Th>Scholarship</Th>
                  <Th className="text-right">Given</Th>
                  <Th className="text-right">Reserved</Th>
                  <Th className="text-right">Left</Th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {listed.map((p) => (
                  <tr key={p.id}>
                    <Td><Link href={`/programs/${p.id}`} className="font-semibold text-slate-900 hover:text-brand-700">{p.name}</Link><span className="block text-xs text-slate-500">{p.academicYear}</span></Td>
                    <Td className="text-right">{p.seatsAwarded}</Td>
                    <Td className="text-right">{p.seatsReserved}</Td>
                    <Td className="text-right font-semibold">{p.seatsLeft}</Td>
                  </tr>
                ))}
              </tbody>
            </Table>
          </Card>
        )}
        <Card title="Recent activity" padded={false}>
          <ul className="divide-y divide-dashed divide-ink/15">
            {data.recentActivity.length === 0 && <li className="p-5 text-sm text-slate-500">Nothing yet.</li>}
            {data.recentActivity.slice(0, 5).map((a, i) => (
              <li key={i} className="px-5 py-3">
                <p className="eyebrow text-[0.6rem] text-slate-500">{a.applicationNo} · {relative(a.at)}</p>
                <p className="mt-1 text-sm text-slate-800"><span className="font-semibold">{a.athleteName}</span>: {statusLabel(a.to).toLowerCase()}</p>
              </li>
            ))}
          </ul>
        </Card>
      </div>
    </div>
  );
}
