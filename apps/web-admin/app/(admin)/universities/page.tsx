'use client';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { apiPost } from '@aci/web-shared';
import { useAuth } from '@aci/web-shared/auth';
import { useApi } from '@aci/web-shared/hooks';
import { Button, Card, EmptyState, Field, Input, Modal, PageHeader, PageLoader, Select, StatusBadge, Table, Td, Textarea, Th, useToast } from '@aci/web-shared/ui';
import { PocBadge, usePocSummary } from '@/components/university-pocs';
import type { Paged, University } from '@/lib/types';
import { useUrlState } from '@/lib/url-state';

const CHANNEL: Record<string, string> = { WHATSAPP: 'WhatsApp', EMAIL: 'email' };

export default function UniversitiesPage() {
  const router = useRouter();
  const toast = useToast();
  const { user } = useAuth();
  const [q, setQ] = useUrlState('q', '');
  const [open, setOpen] = useState(false);
  const [f, setF] = useState({ name: '', shortName: '', city: '', state: '', website: '', contactName: '', contactEmail: '', contactPhone: '', description: '' });
  const [login, setLogin] = useState({ fullName: '', phone: '', email: '' });
  const [busy, setBusy] = useState(false);
  const [runBy, setRunBy] = useUrlState<'' | 'ACI' | 'POC'>('runBy', '', ['', 'ACI', 'POC']);
  const wantsLogin = !!login.phone.trim() || !!login.email.trim();
  const loginValid = (!login.phone.trim() || login.phone.replace(/\D/g, '').length >= 10) && (!login.email.trim() || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(login.email.trim()));
  const { data } = useApi<Paged<University>>('/universities', { q, pageSize: 100 });
  const isAdmin = ['SUPER_ADMIN', 'ADMIN'].includes(user?.role ?? '');
  const { byUniversity: pocs } = usePocSummary(isAdmin);
  const rows = (data?.items ?? []).filter((u) => !runBy || !pocs || (runBy === 'POC') === !!pocs.get(u.id)?.active);

  const create = async () => {
    setBusy(true);
    try {
      const body = Object.fromEntries(Object.entries(f).filter(([, v]) => v));
      const u = await apiPost<University>('/universities', body);
      if (wantsLogin) {
        try {
          const r = await apiPost<{ sentVia: string[] }>(`/auth/universities/${u.id}/pocs`, {
            fullName: login.fullName.trim() || f.contactName || `${f.name} coordinator`,
            phone: login.phone.trim() || undefined,
            email: login.email.trim() || undefined,
          });
          const via = r.sentVia.map((c) => CHANNEL[c] ?? c).join(' and ');
          toast.success(`University created. Its point of contact can now sign in to the university portal${via ? `; login details sent by ${via}` : ''}.`);
        } catch (e) {
          toast.error(`University created, but the point of contact could not be added: ${(e as Error).message}. Add them from the "Point of contact" tab.`);
        }
      } else {
        toast.success('University created. ACI manages it until you add a point of contact.');
      }
      router.push(`/universities/${u.id}`);
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div>
      <PageHeader
        title="Partner universities"
        breadcrumb="Home / Universities"
        subtitle="Universities, their MoUs, the scholarship rights they transfer each year, and the programs built on them."
        actions={isAdmin && <Button onClick={() => setOpen(true)}>Add university</Button>}
      />
      <Card padded={false}>
        <div className="flex flex-wrap gap-3 border-b border-slate-100 p-4">
          <label className="relative block w-full max-w-md">
            <Input placeholder="Search" value={q} onChange={(e) => setQ(e.target.value)} />
          </label>
          {isAdmin && (
            <div className="w-full sm:w-64">
              <Select value={runBy} onChange={(e) => setRunBy(e.target.value as typeof runBy)} aria-label="Who runs the account">
                <option value="">All universities</option>
                <option value="ACI">Managed by ACI (no POC)</option>
                <option value="POC">With an active POC</option>
              </Select>
            </div>
          )}
        </div>
        {!data ? (
          <PageLoader />
        ) : rows.length === 0 ? (
          <div className="p-6"><EmptyState title={data.items.length ? 'No universities match' : 'No universities yet'} /></div>
        ) : (
          <Table>
            <thead>
              <tr>
                <Th>University</Th>
                <Th>Location</Th>
                <Th>Contact</Th>
                {isAdmin && <Th>Account run by</Th>}
                <Th className="text-right">Programs</Th>
                <Th className="text-right">Agreements</Th>
                <Th>Status</Th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {rows.map((u) => (
                <tr key={u.id} className="hover:bg-slate-50">
                  <Td>
                    <Link href={`/universities/${u.id}`} className="font-semibold text-slate-900 hover:text-brand-700">{u.name}</Link>
                  </Td>
                  <Td>{[u.city, u.state].filter(Boolean).join(', ')}</Td>
                  <Td className="text-xs">{[u.contactName, u.contactEmail].filter(Boolean).join(' · ')}</Td>
                  {isAdmin && <Td>{pocs ? <PocBadge summary={pocs.get(u.id)} /> : null}</Td>}
                  <Td className="text-right">{u._count?.programs ?? 0}</Td>
                  <Td className="text-right">{u._count?.agreements ?? 0}</Td>
                  <Td><StatusBadge status={u.status} /></Td>
                </tr>
              ))}
            </tbody>
          </Table>
        )}
      </Card>
      <Modal
        open={open}
        onClose={() => setOpen(false)}
        title="Add university"
        size="lg"
        footer={
          <>
            <Button variant="secondary" onClick={() => setOpen(false)}>Cancel</Button>
            <Button loading={busy} disabled={f.name.length < 2 || (wantsLogin && !loginValid)} onClick={create}>Create</Button>
          </>
        }
      >
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Field label="Name" required className="sm:col-span-2"><Input value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} placeholder="IES University, Bhopal" /></Field>
          <Field label="Short name"><Input value={f.shortName} onChange={(e) => setF({ ...f, shortName: e.target.value })} placeholder="IES" /></Field>
          <Field label="Website"><Input value={f.website} onChange={(e) => setF({ ...f, website: e.target.value })} placeholder="https://" /></Field>
          <Field label="City"><Input value={f.city} onChange={(e) => setF({ ...f, city: e.target.value })} /></Field>
          <Field label="State"><Input value={f.state} onChange={(e) => setF({ ...f, state: e.target.value })} /></Field>
          <Field label="Contact person"><Input value={f.contactName} onChange={(e) => setF({ ...f, contactName: e.target.value })} placeholder="Registrar" /></Field>
          <Field label="Contact email"><Input value={f.contactEmail} onChange={(e) => setF({ ...f, contactEmail: e.target.value })} /></Field>
          <Field label="Contact phone"><Input value={f.contactPhone} onChange={(e) => setF({ ...f, contactPhone: e.target.value })} /></Field>
          <Field label="Description" className="sm:col-span-2"><Textarea value={f.description} onChange={(e) => setF({ ...f, description: e.target.value })} /></Field>
          <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 sm:col-span-2">
            <p className="text-sm font-semibold text-slate-900">Point of contact (optional)</p>
            <p className="mt-1 text-xs text-slate-500">
              Leave empty and ACI manages this university&apos;s account (super admin: “Manage as this university”). Add a person when the university has one: they sign in to the university portal with a one-time code to their mobile or email, and get their login details now. You can add more later.
            </p>
            <div className="mt-3 grid grid-cols-1 gap-4 sm:grid-cols-2">
              <Field label="Name of the person" className="sm:col-span-2"><Input value={login.fullName} onChange={(e) => setLogin({ ...login, fullName: e.target.value })} placeholder="Sports coordinator" /></Field>
              <Field label="Mobile number"><Input value={login.phone} onChange={(e) => setLogin({ ...login, phone: e.target.value })} placeholder="+91 98XXXXXXXX" inputMode="tel" /></Field>
              <Field label="Email"><Input type="email" value={login.email} onChange={(e) => setLogin({ ...login, email: e.target.value })} placeholder="name@university.edu" /></Field>
            </div>
          </div>
        </div>
      </Modal>
    </div>
  );
}
