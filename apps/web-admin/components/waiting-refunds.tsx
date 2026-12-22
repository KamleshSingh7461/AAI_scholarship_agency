'use client';
import Link from 'next/link';
import { useState } from 'react';
import { can } from '@aci/contracts';
import { apiPost, dateTime, money } from '@aci/web-shared';
import { useAuth } from '@aci/web-shared/auth';
import { useApi } from '@aci/web-shared/hooks';
import { Button, Card, Field, Modal, Textarea, useToast } from '@aci/web-shared/ui';
import { reasonOk, SoloReason, useSecondPerson } from './second-person';

interface Waiting {
  id: string;
  refundNo: string;
  amount: number;
  reason: string;
  createdAt: string;
  requestedById: string | null;
  requestedBy: string | null;
  orderId: string;
  orderNo: string;
  currency: string;
  customer: string | null;
}

/** Larger refunds that wait for a second person: all of them, or those of one payment. Shows nothing when there are none. */
export function WaitingRefunds({ orderId, filtered, onDone }: { orderId?: string; /** The page shows one university, this list still all of them */ filtered?: boolean; onDone: () => void }) {
  const { user } = useAuth();
  const { data, mutate } = useApi<Waiting[]>(can(user, 'payments.refund') ? '/payments/refunds/waiting' : null);
  const rows = (data ?? []).filter((r) => !orderId || r.orderId === orderId);
  if (!rows.length) return null;
  return (
    <Card title="Refunds waiting for approval" subtitle={`${filtered ? 'From all universities. ' : ''}Somebody other than the person who asked has to approve them. No money has moved yet.`} padded={false} className="mb-6">
      <ul className="divide-y divide-slate-100">
        {rows.map((r) => (
          <Item
            key={r.id}
            r={r}
            onDone={() => {
              void mutate();
              onDone();
            }}
          />
        ))}
      </ul>
    </Card>
  );
}

function Item({ r, onDone }: { r: Waiting; onDone: () => void }) {
  const toast = useToast();
  const { blocked, needsReason } = useSecondPerson([r.requestedById]);
  const own = blocked || needsReason;
  const [dialog, setDialog] = useState<'approve' | 'refuse' | null>(null);
  const [solo, setSolo] = useState('');
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const post = async (action: 'approve' | 'refuse', body: object, done: string) => {
    setBusy(true);
    try {
      await apiPost(`/payments/refunds/${r.id}/${action}`, body);
      toast.success(done);
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setBusy(false);
      setDialog(null);
      onDone();
    }
  };
  return (
    <li className="flex flex-wrap items-center gap-3 px-5 py-3">
      <div className="min-w-0 flex-1 text-sm">
        <p className="font-semibold text-slate-900">
          {money(r.amount, r.currency as 'INR')} to {r.customer ?? '—'} · <Link href={`/payments/${r.orderId}`} className="text-brand-700 hover:underline">{r.orderNo}</Link>
        </p>
        <p className="text-xs text-slate-500">{r.reason} · asked by {own ? 'you' : (r.requestedBy ?? 'a colleague')}, {dateTime(r.createdAt)}</p>
      </div>
      <Button size="sm" variant="ghost" onClick={() => setDialog('refuse')}>{own ? 'Take it back' : 'Refuse'}</Button>
      <Button size="sm" variant="success" disabled={blocked} onClick={() => setDialog('approve')}>Approve</Button>

      <Modal
        open={dialog === 'approve'}
        onClose={() => setDialog(null)}
        title={`Refund ${money(r.amount, r.currency as 'INR')}`}
        footer={
          <>
            <Button variant="secondary" onClick={() => setDialog(null)}>Cancel</Button>
            <Button variant="danger" loading={busy} disabled={!reasonOk(needsReason, solo)} onClick={() => post('approve', needsReason ? { soloReason: solo.trim() } : {}, 'Refund sent to the gateway')}>Approve and refund</Button>
          </>
        }
      >
        <div className="space-y-4">
          <p className="text-sm text-slate-700">The money goes back to {r.customer ?? 'the person who paid'} now. This cannot be undone.</p>
          {needsReason && <SoloReason value={solo} onChange={setSolo} />}
        </div>
      </Modal>
      <Modal
        open={dialog === 'refuse'}
        onClose={() => setDialog(null)}
        title={own ? 'Take the refund back' : 'Refuse the refund'}
        footer={
          <>
            <Button variant="secondary" onClick={() => setDialog(null)}>Cancel</Button>
            <Button loading={busy} disabled={note.trim().length < 3} onClick={() => post('refuse', { note: note.trim() }, own ? 'Taken back' : 'Refused')}>Confirm</Button>
          </>
        }
      >
        <Field label="Why?"><Textarea value={note} onChange={(e) => setNote(e.target.value)} maxLength={500} /></Field>
      </Modal>
    </li>
  );
}
