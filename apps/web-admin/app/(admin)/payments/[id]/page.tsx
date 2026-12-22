'use client';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useState, type ReactNode } from 'react';
import { dateTime, money, openDocument, statusLabel } from '@aci/web-shared';
import { can } from '@aci/contracts';
import { useAuth } from '@aci/web-shared/auth';
import { useApi } from '@aci/web-shared/hooks';
import { Alert, Button, Card, PageHeader, PageLoader, Stat, StatusBadge, Table, Td, Th } from '@aci/web-shared/ui';
import { BackLink } from '@/components/back-link';
import { RefundModal } from '@/components/refund-modal';
import { WaitingRefunds } from '@/components/waiting-refunds';

interface PaymentDetails {
  id: string;
  orderNo: string;
  purpose: string;
  referenceType: string;
  referenceId: string;
  description: string;
  amount: number;
  taxAmount: number;
  refundedAmount: number;
  currency: string;
  status: string;
  provider: string;
  providerOrderId: string | null;
  providerPaymentId: string | null;
  createdAt: string;
  paidAt: string | null;
  expiresAt: string;
  updatedAt: string;
  lastCheckedAt: string | null;
  failureReason: string | null;
  refundDue: string | null;
  duplicateOf: { id: string; orderNo: string } | null;
  customer: { name?: string; phone?: string; email?: string } | null;
  athlete: { profileId: string; athleteCode: string | null; fullName: string | null; status: string } | null;
  refunds: {
    id: string;
    refundNo: string;
    amount: number;
    reason: string;
    providerRefundId: string | null;
    status: string;
    error: string | null;
    decisionNote: string | null;
    source: 'PORTAL' | 'GATEWAY' | 'SYSTEM';
    processedAt: string | null;
    createdAt: string;
  }[];
  events: { id: string; type: string | null; at: string; ok: boolean; error: string | null; paymentId: string | null; method: string | null; via: string | null; amount: number | null; refundId: string | null; detail: string | null }[];
}

interface InvoiceRow {
  id: string;
  invoiceNo: string;
  invoiceDate: string;
  membershipId: string | null;
  awardId: string | null;
  recipientName: string;
  totalInr: number;
  status: string;
  documentId: string | null;
}

const PURPOSE: Record<string, string> = { MEMBERSHIP: 'Athlete membership', APPLICATION_FEE: 'Application fee', RENEWAL_FEE: 'Renewal fee', AGENCY_FEE: 'Admin fee' };
const SOURCE: Record<string, string> = { PORTAL: 'Staff portal', GATEWAY: 'Gateway dashboard', SYSTEM: 'System' };
const EVENT: Record<string, string> = {
  'payment.authorized': 'Payment authorised',
  'payment.captured': 'Payment captured',
  'payment.failed': 'Payment attempt failed',
  'order.paid': 'Order paid',
  'refund.created': 'Refund started',
  'refund.processed': 'Refund completed',
  'refund.failed': 'Refund failed',
};

/** Link to the payment (or order) in the gateway's own dashboard, where one exists. */
function gatewayUrl(provider: string, paymentId: string | null, orderId: string | null) {
  if (provider !== 'RAZORPAY') return null;
  if (paymentId) return `https://dashboard.razorpay.com/app/payments/${paymentId}`;
  if (orderId) return `https://dashboard.razorpay.com/app/orders/${orderId}`;
  return null;
}

function Row({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="grid grid-cols-[9rem_1fr] gap-3 py-2 text-sm">
      <dt className="text-slate-500">{label}</dt>
      <dd className="min-w-0 break-words text-slate-900">{children}</dd>
    </div>
  );
}

export default function PaymentDetailsPage() {
  const { id } = useParams<{ id: string }>();
  const { user } = useAuth();
  const canRefund = can(user, 'payments.refund');
  const { data: p, error, mutate } = useApi<PaymentDetails>(`/payments/${id}/details`);
  const { data: invoices } = useApi<InvoiceRow[]>(canRefund ? '/awards/tax-invoices' : null);
  const [refunding, setRefunding] = useState(false);

  if (error) return <Alert tone="error" title="Could not load this payment">{(error as Error).message}</Alert>;
  if (!p) return <PageLoader />;

  const invoice = invoices?.find((i) => i.membershipId === p.referenceId || i.awardId === p.referenceId) ?? null;
  const kept = p.amount - p.refundedAmount;
  const paid = ['PAID', 'PARTIALLY_REFUNDED', 'REFUNDED'].includes(p.status);
  const dash = gatewayUrl(p.provider, p.providerPaymentId, p.providerOrderId);

  return (
    <div className="space-y-6">
      <BackLink to="/payments">← Payments</BackLink>
      <PageHeader
        title={p.orderNo}
        subtitle={p.description}
        actions={canRefund && ['PAID', 'PARTIALLY_REFUNDED'].includes(p.status) ? <Button variant="secondary" onClick={() => setRefunding(true)}>Refund</Button> : undefined}
      />

      {p.refundDue && ['PAID', 'PARTIALLY_REFUNDED'].includes(p.status) && <Alert tone="warning" title="Refund due">{p.refundDue}</Alert>}

      <WaitingRefunds orderId={p.id} onDone={() => void mutate()} />

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-4">
        <Stat label="Amount" value={money(p.amount, 'INR')} sub={`GST ${money(p.taxAmount, 'INR')} included`} />
        <Stat label="Refunded" value={money(p.refundedAmount, 'INR')} />
        <Stat label="Kept" value={money(paid ? kept : 0, 'INR')} tone={paid && kept > 0 ? 'green' : 'default'} />
        <Stat label="Status" value={<StatusBadge status={p.status} />} />
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <Card title="Payment">
          <dl className="divide-y divide-slate-100">
            <Row label="For">{PURPOSE[p.purpose] ?? statusLabel(p.purpose)}</Row>
            <Row label="Created">{dateTime(p.createdAt)}</Row>
            <Row label="Paid">{p.paidAt ? dateTime(p.paidAt) : '—'}</Row>
            {!p.paidAt && <Row label="Checkout expires">{dateTime(p.expiresAt)}</Row>}
            {p.failureReason && <Row label="Failure"><span className="text-red-700">{p.failureReason}</span></Row>}
            {p.duplicateOf && (
              <Row label="Paid twice">
                Already paid by <Link href={`/payments/${p.duplicateOf.id}`} className="font-semibold text-brand-700">{p.duplicateOf.orderNo}</Link>
              </Row>
            )}
            <Row label="Last checked">{p.lastCheckedAt ? `${dateTime(p.lastCheckedAt)} (with the gateway)` : '—'}</Row>
          </dl>
        </Card>

        <Card title="Payer">
          <dl className="divide-y divide-slate-100">
            <Row label="Name">{p.customer?.name || '—'}</Row>
            <Row label="Mobile">{p.customer?.phone || '—'}</Row>
            <Row label="Email">{p.customer?.email || '—'}</Row>
            <Row label="Athlete">
              {p.athlete ? (
                <Link href={`/athletes/${p.athlete.profileId}`} className="font-semibold text-brand-700">
                  {p.athlete.fullName ?? 'Profile'}
                  {p.athlete.athleteCode ? ` · ${p.athlete.athleteCode}` : ''} →
                </Link>
              ) : (
                '—'
              )}
              {p.athlete && <span className="ml-2 text-xs text-slate-500">profile {statusLabel(p.athlete.status).toLowerCase()}</span>}
            </Row>
          </dl>
        </Card>

        <Card title="Gateway">
          <dl className="divide-y divide-slate-100">
            <Row label="Gateway">{p.provider}</Row>
            <Row label="Payment id"><span className="font-mono text-xs">{p.providerPaymentId ?? '—'}</span></Row>
            <Row label="Gateway order"><span className="font-mono text-xs">{p.providerOrderId ?? '—'}</span></Row>
            {dash && (
              <Row label="Dashboard">
                <a href={dash} target="_blank" rel="noreferrer" className="font-semibold text-brand-700">
                  Open in Razorpay ↗
                </a>
              </Row>
            )}
          </dl>
        </Card>

        {canRefund && (
          <Card title="Tax invoice">
            {invoice ? (
              <dl className="divide-y divide-slate-100">
                <Row label="Invoice">{invoice.invoiceNo}</Row>
                <Row label="Date">{dateTime(invoice.invoiceDate)}</Row>
                <Row label="Billed to">{invoice.recipientName || '—'}</Row>
                <Row label="Total">{money(invoice.totalInr, 'INR')}</Row>
                <Row label="PDF">
                  {invoice.documentId ? (
                    <button type="button" className="font-semibold text-brand-700 underline" onClick={() => openDocument(invoice.documentId!)}>
                      Open
                    </button>
                  ) : (
                    'Being prepared'
                  )}
                </Row>
              </dl>
            ) : (
              <p className="text-sm text-slate-500">{invoices ? (paid ? 'No tax invoice for this payment.' : 'Issued once the payment is received.') : 'Loading…'}</p>
            )}
          </Card>
        )}
      </div>

      <Card title="Refunds" padded={false}>
        <Table>
          <thead>
            <tr>
              <Th>Refund</Th>
              <Th>Started from</Th>
              <Th>Reason</Th>
              <Th>Date</Th>
              <Th className="text-right">Amount</Th>
              <Th>Status</Th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {p.refunds.map((r) => (
              <tr key={r.id}>
                <Td>
                  <p className="font-mono text-xs">{r.refundNo}</p>
                  {r.providerRefundId && <p className="font-mono text-[11px] text-slate-400">{r.providerRefundId}</p>}
                </Td>
                <Td className="text-xs">{SOURCE[r.source]}</Td>
                <Td className="max-w-xs text-xs">{r.reason}{r.decisionNote && <span className="block text-slate-500">{r.status === 'REFUSED' ? 'Refused' : 'Approved alone'}: {r.decisionNote}</span>}</Td>
                <Td className="whitespace-nowrap text-xs">{dateTime(r.processedAt ?? r.createdAt)}</Td>
                <Td className="text-right font-semibold">{money(r.amount, 'INR')}</Td>
                <Td>
                  <StatusBadge status={r.status} />
                  {r.error && <span className="block text-[11px] text-red-600">{r.error}</span>}
                </Td>
              </tr>
            ))}
            {p.refunds.length === 0 && (
              <tr>
                <Td colSpan={6} className="text-slate-500">No refunds.</Td>
              </tr>
            )}
          </tbody>
        </Table>
      </Card>

      <Card title="Gateway activity" subtitle="What the payment gateway reported, oldest first." padded={false}>
        <Table>
          <thead>
            <tr>
              <Th>When</Th>
              <Th>Event</Th>
              <Th>Details</Th>
              <Th className="text-right">Amount</Th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {p.events.map((e) => (
              <tr key={e.id}>
                <Td className="whitespace-nowrap text-xs">{dateTime(e.at)}</Td>
                <Td className="text-sm">
                  {EVENT[e.type ?? ''] ?? e.type ?? 'Event'}
                  {!e.ok && <span className="block text-[11px] text-red-600">{e.error ?? 'Not processed'}</span>}
                </Td>
                <Td className="text-xs text-slate-600">
                  {[e.method?.toUpperCase(), e.via, e.detail].filter(Boolean).join(' · ') || '—'}
                  {(e.refundId ?? e.paymentId) && <span className="block font-mono text-[11px] text-slate-400">{e.refundId ?? e.paymentId}</span>}
                </Td>
                <Td className="text-right text-xs">{e.amount != null ? money(e.amount, 'INR') : ''}</Td>
              </tr>
            ))}
            {p.events.length === 0 && (
              <tr>
                <Td colSpan={4} className="text-slate-500">Nothing reported by the gateway yet.</Td>
              </tr>
            )}
          </tbody>
        </Table>
      </Card>

      <RefundModal order={refunding ? p : null} onClose={() => setRefunding(false)} onDone={() => void mutate()} />
    </div>
  );
}
