'use client';
import Link from 'next/link';
import { can } from '@aci/contracts';
import { useAuth } from '@aci/web-shared/auth';
import { useApi } from '@aci/web-shared/hooks';
import { Button, Card, EmptyState, Input, PageHeader, PageLoader, StatusBadge, Table, Td, Th } from '@aci/web-shared/ui';
import type { Paged, University } from '@/lib/types';
import { useUrlState } from '@/lib/url-state';

export default function UniversitiesPage() {
  const { user } = useAuth();
  const [q, setQ] = useUrlState('q', '');
  const { data } = useApi<Paged<University>>('/universities', { q, pageSize: 100 });
  const add = can(user, 'catalogue.edit') && <Link href="/universities/new"><Button>Add university</Button></Link>;

  return (
    <div>
      <PageHeader title="Universities" breadcrumb="Home / Universities" subtitle="Open one to add scholarships, edit its public page or give its people a login." actions={add} />
      <Card padded={false}>
        <div className="border-b border-slate-100 p-4">
          <label className="relative block max-w-md">
            <Input aria-label="Search by name or city" placeholder="Search by name or city" value={q} onChange={(e) => setQ(e.target.value)} />
          </label>
        </div>
        {!data ? (
          <PageLoader />
        ) : data.items.length === 0 ? (
          <div className="p-6"><EmptyState title={q ? `Nothing found for "${q}"` : 'No universities yet'} action={!q && add} /></div>
        ) : (
          <Table>
            <thead>
              <tr>
                <Th>University</Th>
                <Th>Location</Th>
                <Th>Contact</Th>
                <Th className="text-right">Scholarships</Th>
                <Th>Status</Th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {data.items.map((u) => (
                <tr key={u.id} className="hover:bg-slate-50">
                  <Td><Link href={`/universities/${u.id}`} className="font-semibold text-slate-900 hover:text-brand-700">{u.name}</Link></Td>
                  <Td>{[u.city, u.state].filter(Boolean).join(', ') || '—'}</Td>
                  <Td className="text-xs">{[u.contactName, u.contactEmail].filter(Boolean).join(' · ') || '—'}</Td>
                  <Td className="text-right">{u._count?.programs ?? 0}</Td>
                  <Td><StatusBadge status={u.status} label={u.status === 'ACTIVE' ? 'On the website' : undefined} />{u.submittedAt && <span className="mt-1 block text-xs font-semibold text-amber-700">To approve</span>}</Td>
                </tr>
              ))}
            </tbody>
          </Table>
        )}
      </Card>
    </div>
  );
}
