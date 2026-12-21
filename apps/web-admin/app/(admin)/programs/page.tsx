'use client';
import Link from 'next/link';
import { money } from '@aci/web-shared';
import { can } from '@aci/contracts';
import { useAuth } from '@aci/web-shared/auth';
import { useApi } from '@aci/web-shared/hooks';
import { Button, Card, EmptyState, Input, PageHeader, PageLoader, Pagination, StatusBadge, Table, Tabs, Td, Th } from '@aci/web-shared/ui';
import { Money } from '@/components/money';
import type { Paged, Program } from '@/lib/types';
import { useUrlState } from '@/lib/url-state';

export default function ProgramsPage() {
  const { user } = useAuth();
  const [status, setStatus] = useUrlState('status', '');
  const [q, setQ] = useUrlState('q', '');
  const [page, setPage] = useUrlState('page', 1);
  const rep = user?.role === 'UNIVERSITY_REP';
  const { data } = useApi<Paged<Program>>('/programs', { status, q, page, pageSize: 25 });
  return (
    <div>
      <PageHeader
        title={rep ? 'Scholarships' : 'Scholarship programs'}
        breadcrumb={rep ? 'Home / Scholarships' : 'Home / Programs'}
        subtitle={rep ? 'What you offer athletes: value, courses and seats. Alumni Connect India checks each one before it is published.' : 'What each scholarship is worth, who funds each part, how many seats, and the application fee.'}
        actions={can(user, 'catalogue.edit', 'catalogue.propose') && <Link href="/programs/new"><Button>{rep ? 'New scholarship' : 'New program'}</Button></Link>}
      />
      <Card padded={false}>
        <div className="flex flex-wrap items-center gap-3 border-b border-slate-100 p-4">
          <label className="relative w-full max-w-sm">
            <Input placeholder="Search name or code" value={q} onChange={(e) => (setQ(e.target.value), setPage(1))} />
          </label>
          <Tabs tabs={['', 'DRAFT', 'PUBLISHED', 'CLOSED', 'ARCHIVED'].map((s) => ({ value: s, label: s ? s.charAt(0) + s.slice(1).toLowerCase() : 'All' }))} value={status} onChange={(v) => (setStatus(v), setPage(1))} />
        </div>
        {!data ? (
          <PageLoader />
        ) : data.items.length === 0 ? (
          <div className="p-6"><EmptyState title={rep ? 'No scholarships' : 'No programs'} /></div>
        ) : (
          <>
            <Table>
              <thead>
                <tr>
                  <Th>{rep ? 'Scholarship' : 'Program'}</Th>
                  {rep ? <Th>Courses</Th> : <Th>University</Th>}
                  <Th>Year</Th>
                  <Th className="text-right">Value (total)</Th>
                  {!rep && <Th className="text-right">Fee</Th>}
                  <Th className="text-right">Seats left</Th>
                  <Th>Status</Th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {data.items.map((p) => (
                  <tr key={p.id} className="hover:bg-slate-50">
                    <Td>
                      <Link href={`/programs/${p.id}`} className="font-semibold text-slate-900 hover:text-brand-700">{p.name}</Link>
                      <span className="block font-mono text-xs text-slate-400">{p.code} · {p.durationYears}-Year</span>
                    </Td>
                    <Td>{rep ? p.courses.join(', ') || 'All' : p.university?.name}</Td>
                    <Td>{p.academicYear}</Td>
                    <Td className="text-right"><Money minor={p.value.totalValue} currency={p.value.currency} rate4={p.value.usdInrRate4} /></Td>
                    {!rep && <Td className="text-right">{p.fee.totalInr ? money(p.fee.totalInr, 'INR') : 'Free'}<span className="block text-xs text-slate-400">{p.feeType.toLowerCase()}</span></Td>}
                    <Td className="text-right">{p.seatsLeft} / {p.seatsTotal}</Td>
                    <Td><StatusBadge status={p.status} />{p.submittedAt && <span className="mt-1 block text-xs font-semibold text-amber-700">{rep ? 'Being checked' : 'To approve'}</span>}</Td>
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
