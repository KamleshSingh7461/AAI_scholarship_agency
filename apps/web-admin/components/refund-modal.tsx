'use client';
import { useEffect, useState } from 'react';
import { hasRole } from '@aci/contracts';
import { apiPost, money } from '@aci/web-shared';
import { useAuth } from '@aci/web-shared/auth';
import { Button, Field, Input, Modal, Textarea, useToast } from '@aci/web-shared/ui';

export interface RefundableOrder {
  id: string;
  orderNo: string;
  amount: number;
  refundedAmount: number;
}

/** Refund through the gateway: full remaining amount by default, or part of it. */
export function RefundModal({ order, onClose, onDone }: { order: RefundableOrder | null; onClose: () => void; onDone: () => void }) {
  const toast = useToast();
  const { user } = useAuth();
  const [amount, setAmount] = useState('');
  const [reason, setReason] = useState('');
  const [solo, setSolo] = useState('');
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    setAmount('');
    setReason('');
    setSolo('');
  }, [order?.id]);
  const submit = async () => {
    if (!order) return;
    setBusy(true);
    try {
      const r = await apiPost<{ waiting: boolean }>(`/payments/${order.id}/refund`, { reason, amount: amount ? Math.round(Number(amount) * 100) : undefined, soloReason: solo.trim() || undefined });
      toast.success(r.waiting ? 'A second person has to approve this refund. They were told.' : 'Refund sent to the gateway');
      onDone();
      onClose();
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setBusy(false);
    }
  };
  return (
    <Modal
      open={!!order}
      onClose={onClose}
      title={`Refund ${order?.orderNo ?? ''}`}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>Cancel</Button>
          <Button variant="danger" disabled={reason.trim().length < 3 || (!!solo.trim() && solo.trim().length < 10) || busy} onClick={submit}>Refund via gateway</Button>
        </>
      }
    >
      {order && (
        <div className="space-y-4">
          <Field label="Amount (₹)" hint={`Leave empty to refund the full remaining ${money(order.amount - order.refundedAmount, 'INR')}`}>
            <Input type="number" value={amount} onChange={(e) => setAmount(e.target.value)} />
          </Field>
          <Field label="Reason"><Textarea value={reason} onChange={(e) => setReason(e.target.value)} /></Field>
          <p className="text-sm text-slate-600">Above ₹5,000 on one payment, a second person has to approve before any money moves.</p>
          {hasRole(user, 'SUPER_ADMIN') && (
            <Field label="Refund without a second person? Write why" hint="Super admin only, for refunds above ₹5,000. At least 10 characters. It is kept in the activity log.">
              <Textarea value={solo} onChange={(e) => setSolo(e.target.value)} maxLength={1000} />
            </Field>
          )}
        </div>
      )}
    </Modal>
  );
}
