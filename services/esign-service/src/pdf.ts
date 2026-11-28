import { PDFDocument, PDFFont, PDFPage, rgb, StandardFonts } from 'pdf-lib';

const A4 = { w: 595.28, h: 841.89 };
const M = 56;

/** Standard PDF fonts only support WinAnsi; map common Unicode to safe equivalents. */
export function winAnsi(s: string): string {
  return s
    .replace(/₹/g, 'Rs. ')
    .replace(/[‘’]/g, "'")
    .replace(/[“”]/g, '"')
    .replace(/[–—]/g, '-')
    .replace(/…/g, '...')
    .replace(/[•·]/g, '-')
    .replace(/ /g, ' ')
    .replace(/[^\x09\x0a\x0d\x20-\x7e\xa0-\xff]/g, '');
}

export function renderText(template: string, fields: Record<string, string | number>): string {
  return template.replace(/\{\{\s*(\w+)\s*\}\}/g, (_, k) => (fields[k] === undefined ? '' : String(fields[k])));
}

/** Where each signature/date line was drawn, so the in-app signer can stamp exactly there. */
export interface SignatureAnchor {
  anchor: 1 | 2 | 3;
  pageIndex: number;
  sigX: number;
  dateX: number;
  lineY: number;
  /** Baseline for the stamped date (defaults to the signature line). */
  dateY?: number;
}

const INK = rgb(0.08, 0.08, 0.1);
const GREY = rgb(0.4, 0.4, 0.44);

class Writer {
  page!: PDFPage;
  pageIndex = -1;
  y = 0;
  constructor(
    readonly doc: PDFDocument,
    readonly fonts: { regular: PDFFont; bold: PDFFont; italic: PDFFont },
  ) {
    this.newPage();
  }
  newPage() {
    this.page = this.doc.addPage([A4.w, A4.h]);
    this.pageIndex++;
    this.y = A4.h - M;
  }
  ensure(h: number) {
    if (this.y - h < M + 24) this.newPage();
  }
  wrap(text: string, font: PDFFont, size: number, width: number): string[] {
    const words = winAnsi(text).split(/\s+/).filter(Boolean);
    const lines: string[] = [];
    let line = '';
    for (const word of words) {
      const test = line ? `${line} ${word}` : word;
      if (font.widthOfTextAtSize(test, size) > width && line) {
        lines.push(line);
        line = word;
      } else line = test;
    }
    if (line) lines.push(line);
    return lines;
  }
  /** Paragraph with an optional hanging label (e.g. "1.1" or "(a)") and optional centring. */
  para(text: string, opts: { font?: PDFFont; size?: number; indent?: number; label?: string; labelWidth?: number; gap?: number; center?: boolean; color?: ReturnType<typeof rgb> } = {}) {
    const font = opts.font ?? this.fonts.regular;
    const size = opts.size ?? 10.75;
    const indent = opts.indent ?? 0;
    const labelW = opts.label ? (opts.labelWidth ?? 26) : 0;
    const lh = size * 1.42;
    const width = A4.w - 2 * M - indent - labelW;
    const lines = this.wrap(text, font, size, width);
    lines.forEach((l, i) => {
      this.ensure(lh);
      const x = opts.center ? (A4.w - font.widthOfTextAtSize(l, size)) / 2 : M + indent + labelW;
      if (i === 0 && opts.label) this.page.drawText(winAnsi(opts.label), { x: M + indent, y: this.y - size, size, font, color: opts.color ?? INK });
      this.page.drawText(l, { x, y: this.y - size, size, font, color: opts.color ?? INK });
      this.y -= lh;
    });
    this.y -= opts.gap ?? 6;
  }
  rule(thickness = 0.6, gapAfter = 10) {
    this.page.drawLine({ start: { x: M, y: this.y }, end: { x: A4.w - M, y: this.y }, thickness, color: INK });
    this.y -= gapAfter;
  }
}

export interface SignatureBlock {
  signerName: string;
  guardianName?: string | null;
  companyName: string;
  /** DocuSign: a company signatory signs on anchor 3. */
  companySignatory?: string | null;
  /** In-app: the company executes the agreement on issue (name printed, no live signature). */
  companyIssued?: { signatory: string; designation?: string; date: string } | null;
}

export interface DocumentMeta {
  /** e.g. "Award No. AWD-2026-XXXX" — printed in every page footer */
  reference: string;
  /** Lines under the company name in the letterhead (address, CIN/GSTIN) */
  letterhead: string[];
  /** Company logo (PNG, base64) drawn at the top of the first page in place of the typed company name */
  logoPngBase64?: string;
}

/**
 * Renders the agreement as a formal document: letterhead, centred title, numbered clauses, execution page with
 * signature blocks, and "Page X of Y" footers. Invisible anchor strings (/sig1/, /date1/ ...) mark where DocuSign
 * places its tabs; the returned anchors let the in-app signer stamp at the same spot.
 */
export async function renderAgreementPdf(
  title: string,
  body: string,
  meta: DocumentMeta,
  sig: SignatureBlock,
): Promise<{ bytes: Uint8Array; anchors: SignatureAnchor[] }> {
  const doc = await PDFDocument.create();
  doc.setTitle(winAnsi(title));
  doc.setAuthor(winAnsi(sig.companyName));
  doc.setProducer(winAnsi(sig.companyName));
  doc.setCreationDate(new Date());
  const fonts = {
    regular: await doc.embedFont(StandardFonts.TimesRoman),
    bold: await doc.embedFont(StandardFonts.TimesRomanBold),
    italic: await doc.embedFont(StandardFonts.TimesRomanItalic),
  };
  const w = new Writer(doc, fonts);

  // ---- Letterhead
  if (meta.logoPngBase64) {
    const logo = await doc.embedPng(Buffer.from(meta.logoPngBase64, 'base64'));
    const lw = 210;
    const lh = (logo.height / logo.width) * lw;
    w.page.drawImage(logo, { x: (A4.w - lw) / 2, y: w.y - lh, width: lw, height: lh });
    w.y -= lh + 8;
  } else {
    w.para(sig.companyName.toUpperCase(), { font: fonts.bold, size: 13, center: true, gap: 2 });
  }
  for (const l of meta.letterhead) w.para(l, { size: 8.5, center: true, gap: 0, color: GREY });
  w.y -= 8;
  w.rule(1.1, 2);
  w.rule(0.4, 22);

  // ---- Body
  for (const block of body.split(/\n\s*\n/)) {
    for (const raw of block.split('\n')) {
      const line = raw.trim();
      if (!line) continue;
      let m: RegExpMatchArray | null;
      if (line.startsWith('# ')) {
        w.para(line.slice(2).toUpperCase(), { font: fonts.bold, size: 15, center: true, gap: 4 });
      } else if (line.startsWith('### ')) {
        w.para(line.slice(4), { font: fonts.italic, size: 10, center: true, gap: 14, color: GREY });
      } else if (line.startsWith('## ')) {
        w.ensure(40);
        w.y -= 6;
        w.para(line.slice(3).toUpperCase(), { font: fonts.bold, size: 10.75, gap: 4 });
      } else if (/^(BETWEEN|AND)$/.test(line)) {
        w.para(line, { font: fonts.bold, size: 10.75, center: true, gap: 6 });
      } else if ((m = line.match(/^(\d+\.\d+)\s+(.*)$/))) {
        w.para(m[2], { label: m[1], labelWidth: 28 });
      } else if ((m = line.match(/^(\([a-zA-Z]{1,4}\))\s+(.*)$/))) {
        w.para(m[2], { label: m[1], labelWidth: 26, indent: /^\([A-Z]\)$/.test(m[1]) ? 0 : 28 });
      } else if (line.startsWith('- ')) {
        w.para(line.slice(2), { label: '-', labelWidth: 14, indent: 28, gap: 2 });
      } else if (line.startsWith('IN WITNESS WHEREOF')) {
        w.y -= 6;
        w.para(line, { font: fonts.bold });
      } else {
        w.para(line);
      }
    }
    w.y -= 3;
  }

  // ---- Execution: company on the left, athlete (and guardian) on the right
  const anchors: SignatureAnchor[] = [];
  const colW = (A4.w - 2 * M - 40) / 2;
  const white = rgb(1, 1, 1);
  const blockHeight = 118;
  w.ensure(blockHeight * (sig.guardianName ? 2 : 1) + 30);
  w.y -= 14;
  const top = w.y;

  const drawBlock = (x: number, yTop: number, heading: string[], name: string, anchor: 1 | 2 | 3 | null, issued?: { signatory: string; designation?: string; date: string } | null) => {
    let y = yTop;
    for (const h of heading) {
      w.page.drawText(winAnsi(h), { x, y: y - 10.5, size: 10.5, font: fonts.bold, color: INK });
      y -= 14;
    }
    const lineY = y - 40;
    if (anchor) {
      w.page.drawText(`/sig${anchor}/`, { x, y: lineY + 12, size: 8, font: fonts.regular, color: white });
      w.page.drawText(`/date${anchor}/`, { x: x + 34, y: lineY - 36, size: 8, font: fonts.regular, color: white });
    }
    if (issued) {
      w.page.drawText(winAnsi('Executed electronically on issue'), { x, y: lineY + 6, size: 9.5, font: fonts.italic, color: GREY });
    }
    w.page.drawLine({ start: { x, y: lineY }, end: { x: x + colW, y: lineY }, thickness: 0.6, color: INK });
    w.page.drawText(winAnsi(`Name: ${name}`), { x, y: lineY - 14, size: 10, font: fonts.regular, color: INK });
    w.page.drawText(winAnsi(issued ? `Designation: ${issued.designation ?? 'Authorised Signatory'}` : 'Signature'), { x, y: lineY - 27, size: 9, font: fonts.italic, color: GREY });
    w.page.drawText(winAnsi(`Date: ${issued ? issued.date : ''}`), { x, y: lineY - 41, size: 10, font: fonts.regular, color: INK });
    if (!issued) w.page.drawLine({ start: { x: x + 30, y: lineY - 43 }, end: { x: x + colW * 0.7, y: lineY - 43 }, thickness: 0.4, color: GREY });
    if (anchor) anchors.push({ anchor, pageIndex: w.pageIndex, sigX: x + 4, dateX: x + 34, lineY, dateY: lineY - 40 });
    return lineY - 50;
  };

  const leftX = M;
  const rightX = M + colW + 40;
  const companyHeading = ['For and on behalf of', sig.companyName];
  let leftBottom: number;
  if (sig.companySignatory) leftBottom = drawBlock(leftX, top, companyHeading, sig.companySignatory, 3);
  else {
    const issued = sig.companyIssued ?? { signatory: 'Authorised Signatory', date: '' };
    const name = /^authori[sz]ed signatory$/i.test(issued.signatory.trim()) ? '' : issued.signatory;
    leftBottom = drawBlock(leftX, top, companyHeading, name, null, issued);
  }
  let rightBottom = drawBlock(rightX, top, ['The Athlete', ''], sig.signerName, 1);
  if (sig.guardianName) rightBottom = drawBlock(rightX, rightBottom - 10, ['The Guardian (on behalf of the', 'Athlete, a minor)'], sig.guardianName, 2);
  w.y = Math.min(leftBottom, rightBottom) - 10;

  // ---- Footers: reference and "Page X of Y" on every page
  const pages = doc.getPages();
  pages.forEach((p, i) => {
    p.drawLine({ start: { x: M, y: 40 }, end: { x: A4.w - M, y: 40 }, thickness: 0.4, color: GREY });
    p.drawText(winAnsi(`${title}  |  ${meta.reference}`), { x: M, y: 28, size: 8, font: fonts.regular, color: GREY });
    const pg = `Page ${i + 1} of ${pages.length}`;
    p.drawText(pg, { x: A4.w - M - fonts.regular.widthOfTextAtSize(pg, 8), y: 28, size: 8, font: fonts.regular, color: GREY });
  });

  return { bytes: await doc.save(), anchors };
}

export interface AuditInfo {
  envelopeId: string;
  title: string;
  templateVersion: number;
  documentSha256: string;
  signerName: string;
  signerEmail: string;
  signerPhone?: string | null;
  typedSignature: string;
  guardianName?: string | null;
  guardianTypedSignature?: string | null;
  signedAt: Date;
  ip?: string | null;
  userAgent?: string | null;
  events: { event: string; at: Date; ip?: string | null }[];
}

/**
 * In-app (mock) signing: stamps typed signatures and dates on the signature lines and appends a
 * certificate page recording who signed, when, from where, and the hash of the exact document.
 */
export async function stampSignature(unsigned: Uint8Array, anchors: SignatureAnchor[], audit: AuditInfo): Promise<Uint8Array> {
  const doc = await PDFDocument.load(unsigned);
  const italic = await doc.embedFont(StandardFonts.TimesRomanItalic);
  const regular = await doc.embedFont(StandardFonts.Helvetica);
  const bold = await doc.embedFont(StandardFonts.HelveticaBold);
  const date = audit.signedAt.toLocaleDateString('en-IN', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Asia/Kolkata' });
  const blue = rgb(0.05, 0.2, 0.55);

  const stamp = (a: SignatureAnchor | undefined, text: string | null | undefined) => {
    if (!a || !text) return;
    const page = doc.getPage(a.pageIndex);
    page.drawText(winAnsi(text), { x: a.sigX, y: a.lineY + 4, size: 17, font: italic, color: blue });
    page.drawText(date, { x: a.dateX, y: a.dateY ?? a.lineY + 5, size: 10, font: regular, color: blue });
  };
  stamp(anchors.find((a) => a.anchor === 1), audit.typedSignature);
  stamp(anchors.find((a) => a.anchor === 2), audit.guardianTypedSignature);

  const cert = doc.addPage([A4.w, A4.h]);
  let y = A4.h - M;
  const line = (t: string, f = regular, size = 10) => {
    cert.drawText(winAnsi(t), { x: M, y, size, font: f, color: rgb(0.1, 0.1, 0.12) });
    y -= size * 1.7;
  };
  line('Certificate of Electronic Signature', bold, 16);
  y -= 6;
  line(`Document: ${audit.title} (agreement version ${audit.templateVersion})`);
  line(`Envelope ID: ${audit.envelopeId}`);
  line(`SHA-256 of document presented for signature:`, regular, 9);
  line(audit.documentSha256, regular, 8);
  y -= 8;
  line('Signer', bold, 12);
  line(`Name: ${audit.signerName}`);
  line(`Email: ${audit.signerEmail}`);
  if (audit.signerPhone) line(`Mobile (verified by OTP at login): ${audit.signerPhone}`);
  line(`Signature adopted (typed): ${audit.typedSignature}`);
  if (audit.guardianTypedSignature) line(`Parent/guardian ${audit.guardianName ?? ''} signed (typed): ${audit.guardianTypedSignature}`);
  line(`Signed at (UTC): ${audit.signedAt.toISOString()}`);
  if (audit.ip) line(`IP address: ${audit.ip}`);
  if (audit.userAgent) line(`Device: ${audit.userAgent.slice(0, 95)}`, regular, 8.5);
  y -= 8;
  line('Event history', bold, 12);
  for (const e of audit.events.slice(-25)) line(`${e.at.toISOString()}   ${e.event}${e.ip ? `   (${e.ip})` : ''}`, regular, 9);
  return doc.save();
}
