'use client';
import { useState } from 'react';
import { apiPost, dateTime } from '@aci/web-shared';
import { useApi } from '@aci/web-shared/hooks';
import { Alert, Button, Card, Field, Input, Modal, PageHeader, PageLoader, StatusBadge, Table, Td, Th, useToast } from '@aci/web-shared/ui';
import { DutyPicker, dutiesText } from '@/components/duties';

interface Colleague {
  id: string;
  phone: string;
  fullName: string | null;
  email: string | null;
  status: string;
  universityAccess: string[];
  lastLoginAt: string | null;
  you: boolean;
}
type Open = null | { kind: 'add' } | { kind: 'access' | 'remove'; who: Colleague };
const EMPTY = { fullName: '', phone: '', email: '' };

/** The head of a university decides who else signs in, and what each one may do. */
export default function TeamPage() {
  const toast = useToast();
  const { data, error, mutate } = useApi<{ items: Colleague[]; max: number }>('/auth/university-team');
  const [open, setOpen] = useState<Open>(null);
  const [f, setF] = useState(EMPTY);
  const [duties, setDuties] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);

  if (error) return <Alert tone="error">{(error as Error).message}</Alert>;
  if (!data) return <PageLoader />;
  const active = data.items.filter((x) => x.status === 'ACTIVE').length;

  const run = async (path: string, body: object, done: string) => {
    setBusy(true);
    try {
      await apiPost(`/auth/university-team${path}`, body);
      toast.success(done);
      setOpen(null);
      setF(EMPTY);
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setBusy(false);
      void mutate();
    }
  };
  const start = (o: Open, d: string[] = []) => {
    setDuties(d);
    setOpen(o);
  };

  return (
    <div>
      <PageHeader
        title="Team"
        breadcrumb="Home / Team"
        subtitle="Colleagues who sign in to this portal. Everybody uses their own mobile number, and sees only your university."
        actions={<Button disabled={active >= data.max} onClick={() => start({ kind: 'add' })}>Add colleague</Button>}
      />
      <Card title={`${active} of ${data.max} logins in use`} padded={false}>
        <Table>
          <thead>
            <tr>
              <Th>Name</Th>
              <Th>Mobile</Th>
              <Th>May do</Th>
              <Th>Last sign-in</Th>
              <Th>Status</Th>
              <Th />
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {data.items.map((x) => (
              <tr key={x.id}>
                <Td className="font-semibold">{x.fullName ?? '—'}{x.you && <span className="ml-1 font-normal text-slate-500">(you)</span>}</Td>
                <Td className="whitespace-nowrap">{x.phone}</Td>
                <Td>{dutiesText(x.universityAccess)}</Td>
                <Td className="whitespace-nowrap">{x.lastLoginAt ? dateTime(x.lastLoginAt) : 'Never'}</Td>
                <Td><StatusBadge status={x.status} /></Td>
                <Td className="whitespace-nowrap text-right">
                  {!x.you && x.status === 'ACTIVE' && !x.universityAccess.includes('HEAD') && (
                    <>
                      <Button size="sm" variant="ghost" onClick={() => start({ kind: 'access', who: x }, x.universityAccess)}>Change access</Button>
                      <Button size="sm" variant="ghost" onClick={() => start({ kind: 'remove', who: x })}>Remove</Button>
                    </>
                  )}
                </Td>
              </tr>
            ))}
          </tbody>
        </Table>
      </Card>
      <p className="mt-3 text-xs text-slate-500">To change a head login, or to give a removed colleague access again, ask Alumni Connect India.</p>

      <Modal
        open={open?.kind === 'add'}
        onClose={() => setOpen(null)}
        title="Add colleague"
        footer={
          <>
            <Button variant="secondary" onClick={() => setOpen(null)}>Cancel</Button>
            <Button
              loading={busy}
              disabled={f.fullName.trim().length < 2 || f.phone.replace(/\D/g, '').length < 10}
              onClick={() => run('', { fullName: f.fullName.trim(), phone: f.phone, email: f.email.trim() || undefined, universityAccess: duties }, `${f.fullName.trim()} can now sign in with ${f.phone}`)}
            >
              Add colleague
            </Button>
          </>
        }
      >
        <div className="space-y-4">
          <Field label="Full name" required><Input value={f.fullName} onChange={(e) => setF({ ...f, fullName: e.target.value })} /></Field>
          <Field label="Mobile number" required hint="They sign in with this number and a code sent to it."><Input value={f.phone} onChange={(e) => setF({ ...f, phone: e.target.value })} placeholder="+91 98XXXXXXXX" inputMode="tel" /></Field>
          <Field label="Email (optional)" hint="Used for messages and sign-in once they confirm it in the portal."><Input type="email" value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} /></Field>
          <DutyPicker value={duties} onChange={setDuties} />
        </div>
      </Modal>
      <Modal
        open={open?.kind === 'access'}
        onClose={() => setOpen(null)}
        title={open?.kind === 'access' ? `Access of ${open.who.fullName ?? open.who.phone}` : ''}
        footer={
          <>
            <Button variant="secondary" onClick={() => setOpen(null)}>Cancel</Button>
            <Button loading={busy} onClick={() => open?.kind === 'access' && run(`/${open.who.id}/access`, { universityAccess: duties }, 'Access changed. They have to sign in again.')}>Save</Button>
          </>
        }
      >
        <DutyPicker value={duties} onChange={setDuties} />
      </Modal>
      <Modal
        open={open?.kind === 'remove'}
        onClose={() => setOpen(null)}
        title={open?.kind === 'remove' ? `Remove ${open.who.fullName ?? open.who.phone}?` : ''}
        footer={
          <>
            <Button variant="secondary" onClick={() => setOpen(null)}>Cancel</Button>
            <Button variant="danger" loading={busy} onClick={() => open?.kind === 'remove' && run(`/${open.who.id}/remove`, {}, 'Login removed')}>Remove</Button>
          </>
        }
      >
        <p className="text-sm text-slate-700">They are signed out at once and can no longer sign in. What they did stays on record.</p>
      </Modal>
    </div>
  );
}
