'use client';
import { useState } from 'react';
import { apiPatch, apiPost, dateTime } from '@aci/web-shared';
import { useApi } from '@aci/web-shared/hooks';
import { Button, Card, EmptyState, Field, Input, Modal, StatusBadge, Table, Td, Th, useToast } from '@aci/web-shared/ui';
import { DutyPicker, dutiesText } from '@/components/duties';
import type { Paged } from '@/lib/types';

interface Login {
  id: string;
  phone: string;
  email: string | null;
  fullName: string | null;
  status: string;
  lastLoginAt: string | null;
  universityAccess?: string[];
}

const UNIVERSITY_PORTAL = process.env.NEXT_PUBLIC_UNIVERSITY_PORTAL_URL ?? '';

/** People who can sign in to the university portal for one university (role UNIVERSITY_REP): by mobile (WhatsApp/SMS code) or email code. */
export function UniversityLogins({ universityId, universityName, canManage }: { universityId: string; universityName: string; canManage: boolean }) {
  const toast = useToast();
  const { data, mutate } = useApi<Paged<Login>>('/auth/users', { role: 'UNIVERSITY_REP', universityId, pageSize: 50 });
  const [open, setOpen] = useState(false);
  const [f, setF] = useState({ phone: '', fullName: '', email: '' });
  const [busy, setBusy] = useState(false);
  const [editing, setEditing] = useState<Login | null>(null);
  const [editEmail, setEditEmail] = useState('');
  const [access, setAccess] = useState<string[]>(['HEAD']);
  const [changing, setChanging] = useState<Login | null>(null);

  const saveAccess = async () => {
    if (!changing) return;
    setBusy(true);
    try {
      await apiPatch(`/auth/users/${changing.id}`, { universityAccess: access });
      toast.success('Access changed. They have to sign in again.');
      setChanging(null);
      void mutate();
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const add = async () => {
    setBusy(true);
    try {
      await apiPost('/auth/users', { phone: f.phone, fullName: f.fullName, email: f.email || undefined, role: 'UNIVERSITY_REP', universityId, universityAccess: access });
      toast.success(`${f.fullName} can now sign in to the university portal with ${f.phone}${f.email ? `, and with ${f.email} once they confirm it there` : ''}`);
      setOpen(false);
      setF({ phone: '', fullName: '', email: '' });
      void mutate();
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const saveEmail = async () => {
    if (!editing) return;
    setBusy(true);
    try {
      await apiPatch(`/auth/users/${editing.id}`, { email: editEmail.trim() });
      toast.success(`${editing.fullName ?? 'They'} can also sign in with ${editEmail.trim()} once they confirm it in the portal`);
      setEditing(null);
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
      subtitle={`People at ${universityName} who sign in with a one-time code sent to their mobile (WhatsApp/SMS) or email${UNIVERSITY_PORTAL ? ` at ${UNIVERSITY_PORTAL.replace(/^https?:\/\//, '')}` : ''}. They only ever see this university.`}
      actions={canManage && <Button size="sm" onClick={() => (setAccess(['HEAD']), setOpen(true))}>Add login</Button>}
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
              <Th>May do</Th>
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
                <Td>{dutiesText(l.universityAccess)}</Td>
                <Td>{l.lastLoginAt ? dateTime(l.lastLoginAt) : 'Never'}</Td>
                <Td><StatusBadge status={l.status} /></Td>
                {canManage && (
                  <Td className="text-right">
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() => {
                        setEditing(l);
                        setEditEmail(l.email ?? '');
                      }}
                    >
                      {l.email ? 'Edit email' : 'Add email'}
                    </Button>
                    <Button size="sm" variant="ghost" onClick={() => (setAccess(l.universityAccess ?? []), setChanging(l))}>Access</Button>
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
          <Field label="Email (optional)" hint="If added, they can also sign in with a code sent to this email."><Input type="email" value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} placeholder="name@university.edu" /></Field>
          <DutyPicker withHead value={access} onChange={setAccess} />
          <p className="text-xs text-slate-500">Give Head to the registrar or director. They add their own staff under Team in the portal.</p>
        </div>
      </Modal>
      <Modal
        open={!!changing}
        onClose={() => setChanging(null)}
        title={`Access of ${changing?.fullName ?? changing?.phone ?? ''}`}
        footer={
          <>
            <Button variant="secondary" onClick={() => setChanging(null)}>Cancel</Button>
            <Button loading={busy} onClick={saveAccess}>Save</Button>
          </>
        }
      >
        <DutyPicker withHead value={access} onChange={setAccess} />
      </Modal>
      <Modal
        open={!!editing}
        onClose={() => setEditing(null)}
        title={editing?.email ? 'Change login email' : 'Add login email'}
        footer={
          <>
            <Button variant="secondary" onClick={() => setEditing(null)}>Cancel</Button>
            <Button loading={busy} disabled={!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(editEmail.trim())} onClick={saveEmail}>Save</Button>
          </>
        }
      >
        <Field label="Email" hint={`${editing?.fullName ?? 'This person'} can sign in with a code sent here, as well as with their mobile number ${editing?.phone ?? ''}.`}>
          <Input type="email" value={editEmail} onChange={(e) => setEditEmail(e.target.value)} placeholder="name@university.edu" autoFocus />
        </Field>
      </Modal>
    </Card>
  );
}
