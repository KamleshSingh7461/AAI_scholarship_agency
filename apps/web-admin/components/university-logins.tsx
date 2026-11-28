'use client';
import { useState } from 'react';
import { apiPatch, apiPost, dateTime } from '@aci/web-shared';
import { useApi } from '@aci/web-shared/hooks';
import { Button, Card, EmptyState, Field, Input, Modal, StatusBadge, Table, Td, Th, useToast } from '@aci/web-shared/ui';
import type { Paged } from '@/lib/types';

interface Login {
  id: string;
  phone: string;
  email: string | null;
  fullName: string | null;
  status: string;
  lastLoginAt: string | null;
}

const UNIVERSITY_PORTAL = process.env.NEXT_PUBLIC_UNIVERSITY_PORTAL_URL ?? '';

/** Mobile numbers that can sign in to the university portal for one university (role UNIVERSITY_REP). */
export function UniversityLogins({ universityId, universityName, canManage }: { universityId: string; universityName: string; canManage: boolean }) {
  const toast = useToast();
  const { data, mutate } = useApi<Paged<Login>>('/auth/users', { role: 'UNIVERSITY_REP', universityId, pageSize: 50 });
  const [open, setOpen] = useState(false);
  const [f, setF] = useState({ phone: '', fullName: '', email: '' });
  const [busy, setBusy] = useState(false);

  const add = async () => {
    setBusy(true);
    try {
      await apiPost('/auth/users', { phone: f.phone, fullName: f.fullName, email: f.email || undefined, role: 'UNIVERSITY_REP', universityId });
      toast.success(`${f.fullName} can now sign in to the university portal with ${f.phone}`);
      setOpen(false);
      setF({ phone: '', fullName: '', email: '' });
      void mutate();
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const toggle = async (l: Login) => {
    try {
      await apiPatch(`/auth/users/${l.id}`, { status: l.status === 'ACTIVE' ? 'DISABLED' : 'ACTIVE' });
      toast.success(l.status === 'ACTIVE' ? 'Login disabled' : 'Login re-enabled');
      void mutate();
    } catch (e) {
      toast.error((e as Error).message);
    }
  };

  return (
    <Card
      title="University portal logins"
      subtitle={`People at ${universityName} who sign in with their mobile number and a one-time code${UNIVERSITY_PORTAL ? ` at ${UNIVERSITY_PORTAL.replace(/^https?:\/\//, '')}` : ''}. They only ever see this university.`}
      actions={canManage && <Button size="sm" onClick={() => setOpen(true)}>Add login</Button>}
      padded={false}
    >
      {!data ? null : data.items.length === 0 ? (
        <div className="p-6"><EmptyState title="No logins yet">Add the mobile number of the university's coordinator so they can sign in.</EmptyState></div>
      ) : (
        <Table>
          <thead>
            <tr>
              <Th>Name</Th>
              <Th>Mobile</Th>
              <Th>Email</Th>
              <Th>Last sign-in</Th>
              <Th>Status</Th>
              {canManage && <Th />}
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {data.items.map((l) => (
              <tr key={l.id}>
                <Td className="font-medium">{l.fullName ?? '—'}</Td>
                <Td>{l.phone}</Td>
                <Td>{l.email ?? '—'}</Td>
                <Td>{l.lastLoginAt ? dateTime(l.lastLoginAt) : 'Never'}</Td>
                <Td><StatusBadge status={l.status} /></Td>
                {canManage && (
                  <Td className="text-right">
                    <Button size="sm" variant="ghost" onClick={() => toggle(l)}>{l.status === 'ACTIVE' ? 'Disable' : 'Enable'}</Button>
                  </Td>
                )}
              </tr>
            ))}
          </tbody>
        </Table>
      )}
      <Modal
        open={open}
        onClose={() => setOpen(false)}
        title="Add university portal login"
        footer={
          <>
            <Button variant="secondary" onClick={() => setOpen(false)}>Cancel</Button>
            <Button loading={busy} disabled={f.fullName.trim().length < 2 || f.phone.replace(/\D/g, '').length < 10} onClick={add}>Add login</Button>
          </>
        }
      >
        <div className="space-y-4">
          <Field label="Full name" required><Input value={f.fullName} onChange={(e) => setF({ ...f, fullName: e.target.value })} placeholder="Sports coordinator" /></Field>
          <Field label="Mobile number" required hint="They sign in with this number and a code sent by WhatsApp/SMS."><Input value={f.phone} onChange={(e) => setF({ ...f, phone: e.target.value })} placeholder="+91 98XXXXXXXX" inputMode="tel" /></Field>
          <Field label="Email (optional)"><Input type="email" value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} /></Field>
        </div>
      </Modal>
    </Card>
  );
}
