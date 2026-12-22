'use client';
import { useState } from 'react';
import { date, money, openDocument } from '@aci/web-shared';
import { useApi } from '@aci/web-shared/hooks';
import { Button, Card, Input, Table, Td, Th } from '@aci/web-shared/ui';

interface InvoiceRow {
  id: string;
  invoiceNo: string;
  invoiceDate: string;
  /** ADMIN_FEE | MEMBERSHIP */
  kind?: string;
  recipientName: string;
  placeOfSupply: string;
  supplyType: 'INTRA' | 'INTER';
  sac: string;
  taxableInr: number;
  cgstInr: number;
  sgstInr: number;
  igstInr: number;
  totalInr: number;
  status: string;
  documentId: string | null;
}

const rupees = (paise: number) => (paise / 100).toFixed(2);
const KIND: Record<string, string> = { ADMIN_FEE: 'Admin fee', MEMBERSHIP: 'Membership' };

function downloadCsv(rows: InvoiceRow[], from: string, to: string) {
  const head = ['Invoice No', 'Invoice Date', 'Recipient', 'Recipient GSTIN', 'Place of Supply', 'Supply Type', 'SAC', 'Taxable Value', 'CGST', 'SGST', 'IGST', 'Invoice Value', 'Status', 'Service'];
  const esc = (v: string) => (/[",\n]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v);
  const lines = rows.map((r) =>
    [
      r.invoiceNo,
      new Date(r.invoiceDate).toLocaleDateString('en-GB', { timeZone: 'Asia/Kolkata' }),
      r.recipientName,
      'Unregistered',
      r.placeOfSupply,
      r.supplyType === 'INTRA' ? 'Intra-state (B2C)' : 'Inter-state (B2C)',
      r.sac,
      rupees(r.taxableInr),
      rupees(r.cgstInr),
      rupees(r.sgstInr),
      rupees(r.igstInr),
      rupees(r.totalInr),
      r.status,
      KIND[r.kind ?? 'ADMIN_FEE'] ?? r.kind ?? '',
    ]
      .map((v) => esc(String(v)))
      .join(','),
  );
  const blob = new Blob([[head.join(','), ...lines].join('\n')], { type: 'text/csv' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `gst-invoices${from ? `-${from}` : ''}${to ? `-to-${to}` : ''}.csv`;
  a.click();
  URL.revokeObjectURL(a.href);
}

/** GST tax invoices issued for the admin fee: the register for GSTR-1, with CSV export. */
export function TaxInvoiceRegister({ universityId }: { universityId?: string }) {
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const { data, error } = useApi<InvoiceRow[]>('/awards/tax-invoices', { from: from || undefined, to: to || undefined, universityId: universityId || undefined });
  if (error) return null; // not ADMIN / FINANCE
  const rows = data ?? [];
  const sum = (k: keyof InvoiceRow) => rows.reduce((s, r) => s + (r[k] as number), 0);
  return (
    <Card
      title="GST tax invoices"
      subtitle="Every admin fee received gets a numbered tax invoice (CGST + SGST within Maharashtra, IGST elsewhere). Export the register for GSTR-1."
      padded={false}
    >
      <div className="flex flex-wrap items-end gap-3 px-5 pt-4">
        <label className="text-xs text-slate-500">
          From
          <Input type="date" value={from} onChange={(e) => setFrom(e.target.value)} className="mt-1" />
        </label>
        <label className="text-xs text-slate-500">
          To
          <Input type="date" value={to} onChange={(e) => setTo(e.target.value)} className="mt-1" />
        </label>
        <Button size="sm" variant="secondary" disabled={!rows.length} onClick={() => downloadCsv(rows, from, to)}>
          Download CSV
        </Button>
      </div>
      {rows.length === 0 ? (
        <p className="p-5 text-sm text-slate-500">{data ? 'No invoices in this period.' : 'Loading…'}</p>
      ) : (
        <div className="mt-4 overflow-x-auto">
          <Table>
            <thead>
              <tr>
                <Th>Invoice</Th>
                <Th>Date</Th>
                <Th>Recipient</Th>
                <Th>Place of supply</Th>
                <Th className="text-right">Taxable</Th>
                <Th className="text-right">CGST</Th>
                <Th className="text-right">SGST</Th>
                <Th className="text-right">IGST</Th>
                <Th className="text-right">Total</Th>
                <Th />
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.id}>
                  <Td className="font-semibold">{r.invoiceNo}</Td>
                  <Td>{date(r.invoiceDate)}</Td>
                  <Td>
                    {r.recipientName}
                    <span className="block text-xs text-slate-500">{KIND[r.kind ?? 'ADMIN_FEE'] ?? r.kind}</span>
                  </Td>
                  <Td>{r.placeOfSupply}</Td>
                  <Td className="text-right tabular-nums">{money(r.taxableInr, 'INR')}</Td>
                  <Td className="text-right tabular-nums">{money(r.cgstInr, 'INR')}</Td>
                  <Td className="text-right tabular-nums">{money(r.sgstInr, 'INR')}</Td>
                  <Td className="text-right tabular-nums">{money(r.igstInr, 'INR')}</Td>
                  <Td className="text-right font-semibold tabular-nums">{money(r.totalInr, 'INR')}</Td>
                  <Td className="text-right">
                    {r.documentId ? (
                      <button className="text-sm font-semibold text-brand-700 hover:underline" onClick={() => openDocument(r.documentId!)}>
                        PDF
                      </button>
                    ) : (
                      <span className="text-xs text-slate-400">Generating…</span>
                    )}
                  </Td>
                </tr>
              ))}
              <tr className="bg-slate-50 font-semibold">
                <Td colSpan={4}>Total ({rows.length})</Td>
                <Td className="text-right tabular-nums">{money(sum('taxableInr'), 'INR')}</Td>
                <Td className="text-right tabular-nums">{money(sum('cgstInr'), 'INR')}</Td>
                <Td className="text-right tabular-nums">{money(sum('sgstInr'), 'INR')}</Td>
                <Td className="text-right tabular-nums">{money(sum('igstInr'), 'INR')}</Td>
                <Td className="text-right tabular-nums">{money(sum('totalInr'), 'INR')}</Td>
                <Td />
              </tr>
            </tbody>
          </Table>
        </div>
      )}
    </Card>
  );
}
