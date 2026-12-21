'use client';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { apiPost } from '@aci/web-shared';
import { can } from '@aci/contracts';
import { useAuth } from '@aci/web-shared/auth';
import { useApi } from '@aci/web-shared/hooks';
import { Button, Card, EmptyState, Field, Input, Modal, PageHeader, PageLoader, StatusBadge, Table, Td, Textarea, Th, useToast } from '@aci/web-shared/ui';
import type { Paged, University } from '@/lib/types';
import { useUrlState } from '@/lib/url-state';

export default function UniversitiesPage() {
  const router = useRouter();
  const toast = useToast();
  const { user } = useAuth();
  const [q, setQ] = useUrlState('q', '');
  const [open, setOpen] = useState(false);
  const [f, setF] = useState({ name: '', shortName: '', city: '', state: '', website: '', contactName: '', contactEmail: '', contactPhone: '', description: '' });
  const [login, setLogin] = useState({ fullName: '', phone: '' });
  const [busy, setBusy] = useState(false);
  const wantsLogin = login.phone.replace(/\D/g, '').length > 0;
  const { data } = useApi<Paged<University>>('/universities', { q, pageSize: 100 });
  const isAdmin = can(user, 'catalogue.edit');

  const create = async () => {
    setBusy(true);
    try {
      const body = Object.fromEntries(Object.entries(f).filter(([, v]) => v));
      const u = await apiPost<University>('/universities', body);
      if (wantsLogin) {
        try {
          await apiPost('/auth/users', { phone: login.phone, fullName: login.fullName || f.contactName || `${f.name} coordinator`, role: 'UNIVERSITY_REP', universityId: u.id });
          toast.success(`University created. ${login.phone} can now sign in to the university portal.`);
        } catch (e) {
          toast.error(`University created, but the portal login could not be added: ${(e as Error).message}. Add it from the "Portal logins" tab.`);
        }
      } else {
        toast.success('University created as a draft. Complete it, then send it for approval.');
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
        <div className="border-b border-slate-100 p-4">
          <label className="relative block max-w-md">
            <Input placeholder="Search" value={q} onChange={(e) => setQ(e.target.value)} />
          </label>
        </div>
        {!data ? (
          <PageLoader />
        ) : data.items.length === 0 ? (
          <div className="p-6"><EmptyState title="No universities yet" /></div>
        ) : (
          <Table>
            <thead>
              <tr>
                <Th>University</Th>
                <Th>Location</Th>
                <Th>Contact</Th>
                <Th className="text-right">Programs</Th>
                <Th className="text-right">Agreements</Th>
                <Th>Status</Th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {data.items.map((u) => (
                <tr key={u.id} className="hover:bg-slate-50">
                  <Td>
                    <Link href={`/universities/${u.id}`} className="font-semibold text-slate-900 hover:text-brand-700">{u.name}</Link>
                  </Td>
                  <Td>{[u.city, u.state].filter(Boolean).join(', ')}</Td>
                  <Td className="text-xs">{[u.contactName, u.contactEmail].filter(Boolean).join(' · ')}</Td>
                  <Td className="text-right">{u._count?.programs ?? 0}</Td>
                  <Td className="text-right">{u._count?.agreements ?? 0}</Td>
                  <Td><StatusBadge status={u.status} />{u.submittedAt && <span className="mt-1 block text-xs font-semibold text-amber-700">To approve</span>}</Td>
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
            <Button loading={busy} disabled={f.name.length < 2 || (wantsLogin && login.phone.replace(/\D/g, '').length < 10)} onClick={create}>Create</Button>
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
          {can(user, 'staff.manage') && <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 sm:col-span-2">
            <p className="text-sm font-semibold text-slate-900">University portal login</p>
            <p className="mt-1 text-xs text-slate-500">The university signs in to its own dashboard with this mobile number and a one-time code. You can add more later.</p>
            <div className="mt-3 grid grid-cols-1 gap-4 sm:grid-cols-2">
              <Field label="Login mobile number"><Input value={login.phone} onChange={(e) => setLogin({ ...login, phone: e.target.value })} placeholder="+91 98XXXXXXXX" inputMode="tel" /></Field>
              <Field label="Name of the person"><Input value={login.fullName} onChange={(e) => setLogin({ ...login, fullName: e.target.value })} placeholder="Sports coordinator" /></Field>
            </div>
          </div>}
        </div>
      </Modal>
    </div>
  );
}
