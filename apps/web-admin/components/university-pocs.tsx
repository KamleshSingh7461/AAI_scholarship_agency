'use client';
import { useState } from 'react';
import { apiDelete, apiPatch, apiPost, dateTime } from '@aci/web-shared';
import { useApi } from '@aci/web-shared/hooks';
import { Alert, Badge, Button, Card, Checkbox, Field, Input, Modal, StatusBadge, Table, Td, Th, useToast } from '@aci/web-shared/ui';

export interface Poc {
  id: string;
  phone: string | null;
  email: string | null;
  fullName: string | null;
  status: string;
  lastLoginAt: string | null;
  createdAt: string;
}

export interface PocSummary {
  universityId: string;
  active: number;
  disabled: number;
  lastLoginAt: string | null;
}

const UNIVERSITY_PORTAL = process.env.NEXT_PUBLIC_UNIVERSITY_PORTAL_URL ?? '';
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const CHANNEL: Record<string, string> = { WHATSAPP: 'WhatsApp', EMAIL: 'email' };

/** Who runs a university's account: ACI (no active point of contact) or the university itself. */
export function PocBadge({ summary }: { summary: PocSummary | undefined }) {
  if (!summary?.active) return <Badge tone="amber" dot>Managed by ACI</Badge>;
  return <Badge tone="green" dot>{summary.active === 1 ? 'POC active' : `${summary.active} POCs active`}</Badge>;
}

/** POC counts for every university, keyed by university id (staff with access to logins only). */
export function usePocSummary(enabled: boolean) {
  const { data, mutate } = useApi<PocSummary[]>(enabled ? '/auth/university-pocs/summary' : null);
  return { byUniversity: data ? new Map(data.map((s) => [s.universityId, s])) : undefined, reload: mutate };
}

type Form = { id?: string; fullName: string; phone: string; email: string; sendLogin: boolean };

/**
 * A university's points of contact (POCs): the people who sign in to the university portal and run its account with a
 * one-time code by WhatsApp/SMS or email. With none, ACI runs the account ("Manage as this university").
 */
export function UniversityPocs({ universityId, universityName, canManage, onChange }: { universityId: string; universityName: string; canManage: boolean; onChange?: () => void }) {
  const toast = useToast();
  const base = `/auth/universities/${universityId}/pocs`;
  const { data, mutate } = useApi<Poc[]>(base);
  const [form, setForm] = useState<Form | null>(null);
  const [removing, setRemoving] = useState<Poc | null>(null);
  const [busy, setBusy] = useState(false);

  const changed = () => {
    void mutate();
    onChange?.();
  };
  const sentText = (via: string[]) => (via.length ? ` Login details sent by ${via.map((c) => CHANNEL[c] ?? c).join(' and ')}.` : '');

  const save = async () => {
    if (!form) return;
    setBusy(true);
    try {
      if (form.id) {
        await apiPatch(`${base}/${form.id}`, { fullName: form.fullName.trim(), phone: form.phone.trim(), email: form.email.trim() });
        toast.success('Point of contact updated');
      } else {
        const r = await apiPost<Poc & { sentVia: string[] }>(base, {
          fullName: form.fullName.trim(),
          phone: form.phone.trim() || undefined,
          email: form.email.trim() || undefined,
          sendLogin: form.sendLogin,
        });
        toast.success(`${r.fullName} can now sign in and manage ${universityName}.${sentText(r.sentVia)}`);
      }
      setForm(null);
      changed();
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const toggle = async (p: Poc) => {
    try {
      await apiPatch(`${base}/${p.id}`, { status: p.status === 'ACTIVE' ? 'DISABLED' : 'ACTIVE' });
      toast.success(p.status === 'ACTIVE' ? 'Login disabled; they are signed out' : 'Login enabled again');
      changed();
    } catch (e) {
      toast.error((e as Error).message);
    }
  };

  const resend = async (p: Poc) => {
    try {
      const r = await apiPost<{ sentVia: string[] }>(`${base}/${p.id}/send-login`, {});
      toast.success(r.sentVia.length ? `Login details sent again by ${r.sentVia.map((c) => CHANNEL[c] ?? c).join(' and ')}` : 'Could not send the message; see WhatsApp & messages → delivery logs');
    } catch (e) {
      toast.error((e as Error).message);
    }
  };

  const remove = async () => {
    if (!removing) return;
    setBusy(true);
    try {
      await apiDelete(`${base}/${removing.id}`);
      toast.success(`${removing.fullName ?? 'The login'} removed`);
      setRemoving(null);
      changed();
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const active = data?.filter((p) => p.status === 'ACTIVE').length ?? 0;
  const phoneOk = !form?.phone.trim() || form.phone.replace(/\D/g, '').length >= 10;
  const emailOk = !form?.email.trim() || EMAIL.test(form.email.trim());
  const valid = !!form && form.fullName.trim().length >= 2 && (!!form.phone.trim() || !!form.email.trim()) && phoneOk && emailOk;

  return (
    <Card
      title="Point of contact (POC)"
      subtitle={`People at ${universityName} who sign in to the university portal${UNIVERSITY_PORTAL ? ` (${UNIVERSITY_PORTAL.replace(/^https?:\/\//, '')})` : ''} with a one-time code sent to their mobile (WhatsApp/SMS) or email, and run its account. They only ever see this university. ACI keeps access.`}
      actions={canManage && <Button size="sm" onClick={() => setForm({ fullName: '', phone: '', email: '', sendLogin: true })}>Add point of contact</Button>}
      padded={false}
    >
      {!data ? null : data.length === 0 || active === 0 ? (
        <div className="p-5">
          <Alert tone="warning" title="Managed by ACI">
            {data.length === 0 ? 'This university has no point of contact yet' : 'No point of contact is active'}, so ACI runs its account. Use “Manage as this university” to work in its portal, or add a POC to hand the account over.
          </Alert>
        </div>
      ) : null}
      {data && data.length > 0 && (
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
            {data.map((p) => (
              <tr key={p.id}>
                <Td className="font-medium">{p.fullName ?? '—'}</Td>
                <Td>{p.phone ?? '—'}</Td>
                <Td>{p.email ?? '—'}</Td>
                <Td>{p.lastLoginAt ? dateTime(p.lastLoginAt) : 'Never'}</Td>
                <Td><StatusBadge status={p.status} /></Td>
                {canManage && (
                  <Td className="whitespace-nowrap text-right">
                    <Button size="sm" variant="ghost" onClick={() => setForm({ id: p.id, fullName: p.fullName ?? '', phone: p.phone ?? '', email: p.email ?? '', sendLogin: false })}>Edit</Button>
                    {p.status === 'ACTIVE' && <Button size="sm" variant="ghost" onClick={() => resend(p)}>Send login details</Button>}
                    <Button size="sm" variant="ghost" onClick={() => toggle(p)}>{p.status === 'ACTIVE' ? 'Disable' : 'Enable'}</Button>
                    <Button size="sm" variant="ghost" className="text-red-700" onClick={() => setRemoving(p)}>Remove</Button>
                  </Td>
                )}
              </tr>
            ))}
          </tbody>
        </Table>
      )}

      <Modal
        open={!!form}
        onClose={() => setForm(null)}
        title={form?.id ? 'Edit point of contact' : `Add a point of contact for ${universityName}`}
        footer={
          <>
            <Button variant="secondary" onClick={() => setForm(null)}>Cancel</Button>
            <Button loading={busy} disabled={!valid} onClick={save}>{form?.id ? 'Save' : 'Add point of contact'}</Button>
          </>
        }
      >
        {form && (
          <div className="space-y-4">
            <Field label="Full name" required><Input value={form.fullName} onChange={(e) => setForm({ ...form, fullName: e.target.value })} placeholder="Sports coordinator" autoFocus /></Field>
            <p className="text-sm text-slate-600">They sign in with their mobile, their email, or either. Give at least one.</p>
            <Field label="Mobile number" hint="Sign-in code by WhatsApp/SMS." error={phoneOk ? null : 'Enter a full mobile number'}>
              <Input value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} placeholder="+91 98XXXXXXXX" inputMode="tel" />
            </Field>
            <Field label="Email" hint="Sign-in code by email." error={emailOk ? null : 'Enter a valid email address'}>
              <Input type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} placeholder="name@university.edu" />
            </Field>
            {form.id ? (
              <p className="text-xs text-slate-500">Changing or removing a mobile or email signs them out; they sign in again with what is saved here.</p>
            ) : (
              <Checkbox
                checked={form.sendLogin}
                onChange={(e) => setForm({ ...form, sendLogin: e.target.checked })}
                label="Send them their login details now (WhatsApp to the mobile, email to the email address)"
              />
            )}
          </div>
        )}
      </Modal>

      <Modal
        open={!!removing}
        onClose={() => setRemoving(null)}
        title="Remove this point of contact?"
        footer={
          <>
            <Button variant="secondary" onClick={() => setRemoving(null)}>Cancel</Button>
            <Button variant="danger" loading={busy} onClick={remove}>Remove</Button>
          </>
        }
      >
        <p className="text-sm text-slate-700">
          {removing?.fullName ?? 'This person'} ({[removing?.phone, removing?.email].filter(Boolean).join(' · ')}) will be signed out and can no longer sign in to the {universityName} portal. This cannot be undone, but you can add them again later. To stop access for a while instead, use Disable.
        </p>
      </Modal>
    </Card>
  );
}
