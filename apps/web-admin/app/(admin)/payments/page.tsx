'use client';
import { useState } from 'react';
import { apiPost, dateTime, money } from '@aci/web-shared';
import { useAuth } from '@aci/web-shared/auth';
import { useApi } from '@aci/web-shared/hooks';
import { Button, Card, Field, Input, Modal, PageHeader, PageLoader, Pagination, Stat, StatusBadge, Table, Tabs, Td, Textarea, Th, useToast } from '@aci/web-shared/ui';
import type { Paged } from '@/lib/types';
import { useUrlState } from '@/lib/url-state';

interface Order {
  id: string;
  orderNo: string;
  description: string;
  amount: number;
  taxAmount: number;
  refundedAmount: number;
  status: string;
  provider: string;
  providerPaymentId: string | null;
  customer: { name: string; phone: string };
  createdAt: string;
  paidAt: string | null;
  failureReason: string | null;
  refundDue: string | null;
}

export default function PaymentsPage() {
  const toast = useToast();
  const { user } = useAuth();
  const [status, setStatus] = useUrlState('status', 'PAID');
  const [q, setQ] = useUrlState('q', '');
  const [page, setPage] = useUrlState('page', 1);
  const [refund, setRefund] = useState<{ order: Order; reason: string; amount: string } | null>(null);
  const { data, mutate } = useApi<Paged<Order>>('/payments', status === 'REFUND_DUE' ? { refundDue: '1', q, page, pageSize: 25 } : { status, q, page, pageSize: 25 });
  const { data: due } = useApi<Paged<Order>>('/payments', { refundDue: '1', pageSize: 1 });
  const canSummary = ['SUPER_ADMIN', 'ADMIN', 'FINANCE'].includes(user?.role ?? '');
  const { data: summary } = useApi<{ collectedInr: number; refundedInr: number; netInr: number; taxInr: number; activeProvider: string }>(canSummary ? '/payments/summary' : null);

  const doRefund = async () => {
    if (!refund) return;
    try {
      await apiPost(`/payments/${refund.order.id}/refund`, { reason: refund.reason, amount: refund.amount ? Math.round(Number(refund.amount) * 100) : undefined });
      toast.success('Refund processed');
      setRefund(null);
      void mutate();
    } catch (e) {
      toast.error((e as Error).message);
    }
  };

  return (
    <div>
      <PageHeader
        title="Payments"
        breadcrumb="Home / Payments"
        subtitle={`Payments collected through the payment gateway${summary ? ` (${summary.activeProvider})` : ''}. Refunds made in the gateway's own dashboard show here within a few minutes.`}
      />
      {summary && (
        <div className="mb-6 grid grid-cols-1 gap-4 sm:grid-cols-4">
          <Stat label="Collected" value={money(summary.collectedInr, 'INR')} />
          <Stat label="Refunded" value={money(summary.refundedInr, 'INR')} />
          <Stat label="Net received" value={money(summary.netInr, 'INR')} tone="green" />
          <Stat label="GST in net" value={money(summary.taxInr, 'INR')} />
        </div>
      )}
      {!!due?.total && status !== 'REFUND_DUE' && (
        <button
          type="button"
          onClick={() => (setStatus('REFUND_DUE'), setPage(1))}
          className="mb-4 block w-full rounded-md border border-amber-300 bg-amber-50 px-4 py-3 text-left text-sm text-amber-900 hover:bg-amber-100"
        >
          <strong>{due.total} payment{due.total === 1 ? '' : 's'} to refund</strong> — paid twice, or for something that was already closed. Nothing was given for {due.total === 1 ? 'it' : 'them'}. Open the list
        </button>
      )}
      <Card padded={false}>
        <div className="space-y-3 border-b border-slate-100 p-4">
          <label className="relative block max-w-md">
            <Input placeholder="Receipt no, transaction id, description" value={q} onChange={(e) => (setQ(e.target.value), setPage(1))} />
          </label>
          <Tabs tabs={['PAID', 'REFUND_DUE', 'PENDING', 'FAILED', 'REFUNDED', 'EXPIRED', ''].map((s) => ({ value: s, label: s === 'REFUND_DUE' ? `Refund due${due?.total ? ` (${due.total})` : ''}` : s || 'All' }))} value={status} onChange={(v) => (setStatus(v), setPage(1))} />
        </div>
        {!data ? (
          <PageLoader />
        ) : (
          <>
            <Table>
              <thead>
                <tr>
                  <Th>Receipt</Th>
                  <Th>Payer</Th>
                  <Th>Description</Th>
                  <Th>Gateway</Th>
                  <Th>Date</Th>
                  <Th className="text-right">Amount</Th>
                  <Th>Status</Th>
                  <Th />
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {data.items.map((o) => (
                  <tr key={o.id}>
                    <Td className="font-mono text-xs">{o.orderNo}</Td>
                    <Td>
                      <p className="font-medium text-slate-900">{o.customer?.name}</p>
                      <p className="text-xs text-slate-500">{o.customer?.phone}</p>
                    </Td>
                    <Td className="max-w-xs truncate text-xs">{o.description}</Td>
                    <Td className="text-xs">
                      {o.provider}
                      {o.providerPaymentId && <span className="block font-mono text-slate-400">{o.providerPaymentId}</span>}
                    </Td>
                    <Td className="whitespace-nowrap text-xs">{dateTime(o.paidAt ?? o.createdAt)}</Td>
                    <Td className="text-right font-semibold">
                      {money(o.amount, 'INR')}
                      {o.refundedAmount > 0 && <span className="block text-xs text-violet-600">−{money(o.refundedAmount, 'INR')}</span>}
                    </Td>
                    <Td>
                      <StatusBadge status={o.status} />
                      {o.failureReason && <span className="block text-[11px] text-red-600">{o.failureReason}</span>}
                      {o.refundDue && ['PAID', 'PARTIALLY_REFUNDED'].includes(o.status) && <span className="block text-[11px] font-semibold text-amber-700">{o.refundDue}</span>}
                    </Td>
                    <Td>
                      {canSummary && ['PAID', 'PARTIALLY_REFUNDED'].includes(o.status) && (
                        <Button size="sm" variant="ghost" onClick={() => setRefund({ order: o, reason: '', amount: '' })}>Refund</Button>
                      )}
                    </Td>
                  </tr>
                ))}
              </tbody>
            </Table>
            <Pagination page={data.page} totalPages={data.totalPages} total={data.total} onPage={setPage} />
          </>
        )}
      </Card>
      <Modal
        open={!!refund}
        onClose={() => setRefund(null)}
        title={`Refund ${refund?.order.orderNo}`}
        footer={
          <>
            <Button variant="secondary" onClick={() => setRefund(null)}>Cancel</Button>
            <Button variant="danger" disabled={(refund?.reason.length ?? 0) < 3} onClick={doRefund}>Refund via gateway</Button>
          </>
        }
      >
        {refund && (
          <div className="space-y-4">
            <Field label="Amount (₹)" hint={`Leave empty to refund the full remaining ${money(refund.order.amount - refund.order.refundedAmount, 'INR')}`}>
              <Input type="number" value={refund.amount} onChange={(e) => setRefund({ ...refund, amount: e.target.value })} />
            </Field>
            <Field label="Reason"><Textarea value={refund.reason} onChange={(e) => setRefund({ ...refund, reason: e.target.value })} /></Field>
          </div>
        )}
      </Modal>
    </div>
  );
}
