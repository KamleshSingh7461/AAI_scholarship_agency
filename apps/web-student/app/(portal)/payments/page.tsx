'use client';
import Link from 'next/link';
import { dateTime, money, openDocument } from '@aci/web-shared';
import { useApi } from '@aci/web-shared/hooks';
import { EmptyState, PageHeader, PageLoader, StatusBadge } from '@aci/web-shared/ui';
import type { Application } from '@/lib/types';

interface Order {
  id: string;
  orderNo: string;
  purpose: string;
  referenceType: string;
  referenceId: string;
  description: string;
  amount: number;
  status: string;
  provider: string;
  createdAt: string;
  paidAt: string | null;
}

export default function PaymentsPage() {
  const { data } = useApi<{ items: Order[] }>('/payments/mine', { pageSize: 50 });
  const { data: apps } = useApi<{ items: Application[] }>('/applications/mine', { pageSize: 50 });
  const { data: mem } = useApi<{ invoices: { membershipId: string; invoiceNo: string | null; invoiceDocumentId: string | null }[] }>('/marketing/membership');
  if (!data) return <PageLoader />;
  // Admin fee payments (referenceType AWARD) have a GST tax invoice on the award.
  const invoiceByAward = new Map(
    (apps?.items ?? []).filter((a) => a.award?.agencyFeeInvoiceDocumentId).map((a) => [a.award!.id, { no: a.award!.agencyFeeInvoiceNo!, doc: a.award!.agencyFeeInvoiceDocumentId! }]),
  );
  // Membership payments (referenceType MEMBERSHIP) have their own GST tax invoice.
  for (const i of mem?.invoices ?? []) if (i.invoiceDocumentId) invoiceByAward.set(i.membershipId, { no: i.invoiceNo ?? '', doc: i.invoiceDocumentId });
  return (
    <div>
      <PageHeader title="Payments" subtitle="Your payments, receipts and GST tax invoices." />
      {data.items.length === 0 ? (
        <EmptyState title="No payments yet">Payments you make appear here with a receipt and, for the admin fee and membership, a GST tax invoice.</EmptyState>
      ) : (
        <ul className="-mt-4">
          {data.items.map((o) => {
            const hasReceipt = ['PAID', 'REFUNDED', 'PARTIALLY_REFUNDED'].includes(o.status);
            const invoice = o.referenceType === 'AWARD' || o.referenceType === 'MEMBERSHIP' ? invoiceByAward.get(o.referenceId) : undefined;
            return (
              <li key={o.id} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-6 gap-y-2 border-b border-ink/15 py-5 md:grid-cols-[11rem_minmax(0,1fr)_8rem_auto_6rem]">
                <span className="eyebrow text-[0.66rem] text-slate-500">
                  {o.orderNo}
                  <span className="mt-1 block text-slate-400">{dateTime(o.paidAt ?? o.createdAt)}</span>
                </span>
                <span className="col-span-2 min-w-0 font-semibold md:col-span-1">{o.description}</span>
                <span className="display text-3xl tabular-nums md:text-right">{money(o.amount, 'INR')}</span>
                <span className="justify-self-end md:justify-self-auto">
                  <StatusBadge status={o.status} />
                </span>
                <span className="col-span-2 flex flex-col gap-1 md:col-span-1 md:items-end">
                  {invoice && (
                    <button onClick={() => openDocument(invoice.doc)} className="eyebrow link-grow text-left text-[0.66rem] text-brand-700 md:text-right">
                      Tax invoice →
                    </button>
                  )}
                  {hasReceipt && (
                    <Link href={`/payments/${o.id}/receipt`} className="eyebrow link-grow text-[0.66rem] text-ink">
                      Receipt →
                    </Link>
                  )}
                </span>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
