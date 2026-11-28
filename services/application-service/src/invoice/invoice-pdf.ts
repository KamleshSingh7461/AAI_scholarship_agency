import { PDFDocument, StandardFonts, rgb, type PDFFont, type PDFPage } from 'pdf-lib';
import { COMPANY_LOGO_PNG_BASE64 } from './brand-logo';
import { inr, inrInWords } from './gst';

export interface InvoiceParty {
  legalName?: string;
  name?: string;
  address?: string | null;
  gstin?: string | null;
  pan?: string | null;
  cin?: string | null;
  stateName: string;
  stateCode: string;
  phone?: string | null;
  email?: string | null;
}

export interface InvoicePdfInput {
  invoiceNo: string;
  invoiceDate: string;
  supplier: InvoiceParty;
  recipient: InvoiceParty;
  placeOfSupply: string;
  placeOfSupplyCode: string;
  sac: string;
  description: string;
  taxableInr: number;
  supplyType: 'INTRA' | 'INTER';
  cgstBps: number;
  sgstBps: number;
  igstBps: number;
  cgstInr: number;
  sgstInr: number;
  igstInr: number;
  totalInr: number;
  paidOn?: string | null;
  paymentRef?: string | null;
  signatory: { name: string; title: string };
}

const A4 = { w: 595.28, h: 841.89 };
const M = 40;
const INK = rgb(0.08, 0.08, 0.1);
const GREY = rgb(0.4, 0.4, 0.44);
const LINE = rgb(0.75, 0.75, 0.78);
const SHADE = rgb(0.94, 0.94, 0.95);

/** pdf-lib standard fonts are WinAnsi only. */
const w = (s: string) =>
  s
    .replace(/₹/g, 'Rs. ')
    .replace(/[‘’]/g, "'")
    .replace(/[“”]/g, '"')
    .replace(/[–—]/g, '-')
    .replace(/[•·]/g, '-')
    .replace(/[^\x20-\x7E\xA0-\xFF]/g, '');

const pct = (bps: number) => `${(bps / 100).toFixed(2).replace(/\.?0+$/, '')}%`;

function wrap(text: string, font: PDFFont, size: number, width: number): string[] {
  const out: string[] = [];
  for (const para of w(text).split('\n')) {
    let line = '';
    for (const word of para.split(/\s+/).filter(Boolean)) {
      const t = line ? `${line} ${word}` : word;
      if (font.widthOfTextAtSize(t, size) > width && line) {
        out.push(line);
        line = word;
      } else line = t;
    }
    out.push(line);
  }
  return out;
}

/** Renders a GST tax invoice (Rule 46, CGST Rules 2017) on one A4 page. */
export async function renderInvoicePdf(inv: InvoicePdfInput): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  doc.setTitle(`Tax Invoice ${inv.invoiceNo}`);
  doc.setAuthor(w(inv.supplier.legalName ?? ''));
  doc.setProducer(w(inv.supplier.legalName ?? ''));
  doc.setCreationDate(new Date());
  const regular = await doc.embedFont(StandardFonts.Helvetica);
  const bold = await doc.embedFont(StandardFonts.HelveticaBold);
  const italic = await doc.embedFont(StandardFonts.HelveticaOblique);
  const page: PDFPage = doc.addPage([A4.w, A4.h]);

  const text = (s: string, x: number, y: number, o: { font?: PDFFont; size?: number; color?: ReturnType<typeof rgb>; right?: boolean; center?: boolean } = {}) => {
    const font = o.font ?? regular;
    const size = o.size ?? 9;
    const t = w(s);
    const tw = font.widthOfTextAtSize(t, size);
    const xx = o.right ? x - tw : o.center ? x - tw / 2 : x;
    page.drawText(t, { x: xx, y, size, font, color: o.color ?? INK });
  };
  const para = (s: string, x: number, y: number, width: number, o: { font?: PDFFont; size?: number; color?: ReturnType<typeof rgb>; lh?: number } = {}) => {
    const size = o.size ?? 9;
    const lh = o.lh ?? size * 1.35;
    const lines = wrap(s, o.font ?? regular, size, width);
    lines.forEach((l, i) => text(l, x, y - i * lh, o));
    return y - lines.length * lh;
  };
  const hline = (y: number, x1 = M, x2 = A4.w - M, t = 0.6, c = LINE) => page.drawLine({ start: { x: x1, y }, end: { x: x2, y }, thickness: t, color: c });
  const box = (x: number, yTop: number, width: number, height: number, fill?: ReturnType<typeof rgb>) =>
    page.drawRectangle({ x, y: yTop - height, width, height, borderColor: LINE, borderWidth: 0.6, ...(fill ? { color: fill } : {}) });

  // ---- Header: logo left, title right
  let y = A4.h - M;
  const logo = await doc.embedPng(Buffer.from(COMPANY_LOGO_PNG_BASE64, 'base64'));
  const lw = 170;
  const lh = (logo.height / logo.width) * lw;
  page.drawImage(logo, { x: M, y: y - lh, width: lw, height: lh });
  text('TAX INVOICE', A4.w - M, y - 16, { font: bold, size: 18, right: true });
  text('Original for Recipient', A4.w - M, y - 30, { font: italic, size: 8.5, color: GREY, right: true });
  y -= Math.max(lh, 36) + 12;
  hline(y, M, A4.w - M, 1.2, INK);
  y -= 14;

  // ---- Supplier (left) and invoice details (right)
  const colW = (A4.w - 2 * M - 16) / 2;
  const rightX = M + colW + 16;
  const s = inv.supplier;
  text('SUPPLIER', M, y, { font: bold, size: 8, color: GREY });
  let ly = y - 13;
  ly = para(s.legalName ?? '', M, ly, colW, { font: bold, size: 10 });
  if (s.address) ly = para(s.address, M, ly, colW, { size: 8.5 });
  const sLines = [
    s.gstin && `GSTIN: ${s.gstin}`,
    s.pan && `PAN: ${s.pan}`,
    s.cin && `CIN: ${s.cin}`,
    `State: ${s.stateName} (Code ${s.stateCode})`,
    s.email && `Email: ${s.email}`,
  ].filter(Boolean) as string[];
  for (const l of sLines) {
    text(l, M, ly, { size: 8.5 });
    ly -= 11.5;
  }

  const meta: [string, string][] = [
    ['Invoice No.', inv.invoiceNo],
    ['Invoice Date', inv.invoiceDate],
    ['Place of Supply', `${inv.placeOfSupply} (${inv.placeOfSupplyCode})`],
    ['Reverse Charge', 'No'],
    ...(inv.paidOn ? ([['Payment Received', inv.paidOn]] as [string, string][]) : []),
    ...(inv.paymentRef ? ([['Payment Ref.', inv.paymentRef]] as [string, string][]) : []),
  ];
  text('INVOICE DETAILS', rightX, y, { font: bold, size: 8, color: GREY });
  let ry = y - 13;
  for (const [k, v] of meta) {
    text(k, rightX, ry, { size: 8.5, color: GREY });
    ry = para(v, rightX + 92, ry, colW - 92, { font: k === 'Invoice No.' ? bold : regular, size: 8.5, lh: 11.5 });
  }
  y = Math.min(ly, ry) - 8;
  hline(y);
  y -= 14;

  // ---- Recipient
  const r = inv.recipient;
  text('BILL TO (RECIPIENT)', M, y, { font: bold, size: 8, color: GREY });
  y -= 13;
  y = para(r.name ?? '', M, y, A4.w - 2 * M, { font: bold, size: 10 });
  if (r.address) y = para(r.address, M, y, A4.w - 2 * M, { size: 8.5 });
  const rLines = [
    `State: ${r.stateName} (Code ${r.stateCode})`,
    [r.phone && `Mobile: ${r.phone}`, r.email && `Email: ${r.email}`].filter(Boolean).join('    '),
    `GSTIN: ${r.gstin || 'Unregistered'}`,
  ].filter(Boolean);
  for (const l of rLines) {
    text(l, M, y, { size: 8.5 });
    y -= 11.5;
  }
  y -= 8;

  // ---- Line-item table
  const intra = inv.supplyType === 'INTRA';
  const cols = intra
    ? [
        { h: '#', w: 20 },
        { h: 'Description of Service', w: 191 },
        { h: 'SAC', w: 44 },
        { h: 'Taxable Value', w: 70, r: true },
        { h: `CGST ${pct(inv.cgstBps)}`, w: 60, r: true },
        { h: `SGST ${pct(inv.sgstBps)}`, w: 60, r: true },
        { h: 'Total', w: 70.28, r: true },
      ]
    : [
        { h: '#', w: 20 },
        { h: 'Description of Service', w: 241 },
        { h: 'SAC', w: 44 },
        { h: 'Taxable Value', w: 75, r: true },
        { h: `IGST ${pct(inv.igstBps)}`, w: 65, r: true },
        { h: 'Total', w: 70.28, r: true },
      ];
  const headH = 20;
  box(M, y, A4.w - 2 * M, headH, SHADE);
  let cx = M;
  for (const c of cols) {
    text(c.h, c.r ? cx + c.w - 5 : cx + 5, y - 13, { font: bold, size: 8, right: !!c.r });
    cx += c.w;
  }
  y -= headH;
  const descW = cols[1].w - 10;
  const descLines = wrap(inv.description, regular, 8.5, descW);
  const rowH = Math.max(22, descLines.length * 11.5 + 10);
  box(M, y, A4.w - 2 * M, rowH);
  const values = intra
    ? ['1', '', inv.sac, inr(inv.taxableInr), inr(inv.cgstInr), inr(inv.sgstInr), inr(inv.totalInr)]
    : ['1', '', inv.sac, inr(inv.taxableInr), inr(inv.igstInr), inr(inv.totalInr)];
  cx = M;
  cols.forEach((c, i) => {
    if (i === 1) descLines.forEach((l, j) => text(l, cx + 5, y - 14 - j * 11.5, { size: 8.5 }));
    else text(values[i], c.r ? cx + c.w - 5 : cx + 5, y - 14, { size: 8.5, right: !!c.r });
    if (i > 0) page.drawLine({ start: { x: cx, y: y + headH }, end: { x: cx, y: y - rowH }, thickness: 0.6, color: LINE });
    cx += c.w;
  });
  y -= rowH + 14;

  // ---- Totals (right) and amount in words (left)
  const tx = A4.w - M - 220;
  const totals: [string, string, boolean?][] = [
    ['Taxable Value', inr(inv.taxableInr)],
    ...(intra
      ? ([
          [`CGST @ ${pct(inv.cgstBps)}`, inr(inv.cgstInr)],
          [`SGST @ ${pct(inv.sgstBps)}`, inr(inv.sgstInr)],
        ] as [string, string][])
      : ([[`IGST @ ${pct(inv.igstBps)}`, inr(inv.igstInr)]] as [string, string][])),
    ['Total Tax', inr(inv.cgstInr + inv.sgstInr + inv.igstInr)],
  ];
  let ty = y;
  for (const [k, v] of totals) {
    text(k, tx, ty, { size: 9, color: GREY });
    text(v, A4.w - M - 5, ty, { size: 9, right: true });
    ty -= 14;
  }
  box(tx - 6, ty + 10, A4.w - M - tx + 6, 22, SHADE);
  text('Invoice Total (INR)', tx, ty - 5, { font: bold, size: 10 });
  text(inr(inv.totalInr), A4.w - M - 5, ty - 5, { font: bold, size: 10, right: true });
  ty -= 26;

  text('AMOUNT IN WORDS', M, y, { font: bold, size: 8, color: GREY });
  para(inrInWords(inv.totalInr), M, y - 13, tx - M - 24, { font: bold, size: 9 });
  y = Math.min(ty, y - 40) - 12;
  hline(y);
  y -= 16;

  // ---- Declaration and signature
  text('DECLARATION', M, y, { font: bold, size: 8, color: GREY });
  let dy = para(
    'We declare that this invoice shows the actual value of the services described and that all particulars are true and correct. Tax is not payable on reverse charge basis.',
    M,
    y - 13,
    colW + 20,
    { size: 8.5 },
  );
  dy = para(`Supply of services. SAC ${inv.sac}.`, M, dy - 4, colW + 20, { size: 8.5, color: GREY });

  const sx = rightX + 30;
  text(`For ${s.legalName ?? ''}`, A4.w - M, y, { font: bold, size: 9, right: true });
  text('Issued electronically', A4.w - M, y - 40, { font: italic, size: 8.5, color: GREY, right: true });
  hline(y - 46, sx, A4.w - M, 0.6, INK);
  text(inv.signatory.name, A4.w - M, y - 58, { size: 9, right: true });
  text(`${inv.signatory.title}, Authorised Signatory`, A4.w - M, y - 70, { size: 8.5, color: GREY, right: true });

  // ---- Footer
  hline(52, M, A4.w - M, 0.4, GREY);
  text('This is a computer-generated invoice.', A4.w / 2, 38, { size: 7.5, color: GREY, center: true });
  text([s.legalName, s.cin && `CIN ${s.cin}`, s.email].filter(Boolean).join('  |  '), A4.w / 2, 27, { size: 7.5, color: GREY, center: true });
  void dy;

  return doc.save();
}
