'use client';
import { useEffect, useState } from 'react';
import { apiPost, money } from '@aci/web-shared';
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
  const [amount, setAmount] = useState('');
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    setAmount('');
    setReason('');
  }, [order?.id]);
  const submit = async () => {
    if (!order) return;
    setBusy(true);
    try {
      await apiPost(`/payments/${order.id}/refund`, { reason, amount: amount ? Math.round(Number(amount) * 100) : undefined });
      toast.success('Refund sent to the gateway');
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
          <Button variant="danger" disabled={reason.trim().length < 3 || busy} onClick={submit}>Refund via gateway</Button>
        </>
      }
    >
      {order && (
        <div className="space-y-4">
          <Field label="Amount (₹)" hint={`Leave empty to refund the full remaining ${money(order.amount - order.refundedAmount, 'INR')}`}>
            <Input type="number" value={amount} onChange={(e) => setAmount(e.target.value)} />
          </Field>
          <Field label="Reason"><Textarea value={reason} onChange={(e) => setReason(e.target.value)} /></Field>
        </div>
      )}
    </Modal>
  );
}
