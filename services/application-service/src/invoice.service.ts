import { Inject, Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { SchedulerRegistry } from '@nestjs/schedule';
import { CronJob } from 'cron';
import { createHash } from 'node:crypto';
import { APP_CONFIG, RedisService } from '@aci/nest-common';
import type { ApplicationConfig } from './config';
import { PrismaService } from './prisma.service';
import { Clients, type AthleteSummary } from './clients';
import type { Award, TaxInvoice } from './generated/prisma';
import { financialYear, GST_STATES, invoiceNumber, placeOfSupply, splitTax } from './invoice/gst';
import { renderInvoicePdf } from './invoice/invoice-pdf';

const n = (v: bigint | number | null | undefined) => Number(v ?? 0);
const istDate = (d: Date) => d.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric', timeZone: 'Asia/Kolkata' });

/** A paid athlete membership, as marketing-service reports it (amounts in paise; GST is included in amountMinor). */
export interface MembershipSale {
  membershipId: string;
  membershipNo: string;
  userId: string;
  amountMinor: number;
  taxMinor: number;
  paidAt: string;
  paymentRef?: string | null;
  months?: number | null;
  periodStart?: string | null;
  periodEnd?: string | null;
}

type Recipient = { name: string; address: string | null; state: string | null; phone: string | null; email: string | null; gstin: string | null };

/**
 * GST tax invoices for the admin fee and for athlete memberships, in one consecutive series per financial year.
 * One invoice per award (admin fee, issued once the fee is PAID online or recorded offline; never for a waiver) and
 * one per paid membership year. The number is allocated in the same transaction that records the invoice, so a failed
 * issue never burns a number. A sweep every minute issues any that are missing (e.g. the PDF store was briefly down),
 * so callers can fire and forget.
 */
@Injectable()
export class InvoiceService implements OnModuleInit {
  private readonly logger = new Logger(InvoiceService.name);

  constructor(
    @Inject(APP_CONFIG) private readonly config: ApplicationConfig,
    private readonly prisma: PrismaService,
    private readonly clients: Clients,
    private readonly redis: RedisService,
    private readonly scheduler: SchedulerRegistry,
  ) {}

  onModuleInit(): void {
    const job = new CronJob('0 * * * * *', () => void this.sweep(), null, false, 'UTC');
    this.scheduler.addCronJob('tax-invoice-sweep', job as any);
    job.start();
  }

  /** Issues invoices for paid admin fees that do not have one yet, and finishes membership invoice PDFs. */
  async sweep(): Promise<number> {
    const r = await this.redis.withLock('tax-invoice-sweep', 5 * 60_000, async () => {
      const due = await this.prisma.award.findMany({
        // Fees charged without GST (before GST was enabled) never get an automatic invoice: see issueForAward.
        where: { agencyFeeStatus: 'PAID', agencyFeeTotalInr: { gt: 0 }, agencyFeeTaxInr: { gt: 0 }, agencyFeeInvoiceDocumentId: null },
        select: { id: true },
        take: 50,
      });
      let issued = 0;
      for (const a of due) {
        try {
          if (await this.issueForAward(a.id)) issued++;
        } catch (err) {
          this.logger.warn(`Tax invoice for award ${a.id} not issued yet: ${(err as Error).message}`);
        }
      }
      // Membership invoices are numbered when marketing-service reports the sale; finish any PDF that failed then.
      const unfinished = await this.prisma.taxInvoice.findMany({ where: { kind: 'MEMBERSHIP', documentId: null, status: 'ISSUED' }, take: 50 });
      for (const inv of unfinished) {
        try {
          await this.finish(inv);
          issued++;
        } catch (err) {
          this.logger.warn(`Tax invoice ${inv.invoiceNo} PDF not stored yet: ${(err as Error).message}`);
        }
      }
      return issued;
    });
    return r ?? 0;
  }

  private supplier() {
    const e = this.config.env;
    const code = (e.COMPANY_GSTIN?.trim().slice(0, 2) || e.COMPANY_STATE_CODE).padStart(2, '0');
    return {
      legalName: e.COMPANY_LEGAL_NAME,
      address: e.COMPANY_ADDRESS?.trim() || null,
      gstin: e.COMPANY_GSTIN?.trim() || null,
      pan: e.COMPANY_PAN?.trim() || null,
      cin: e.COMPANY_CIN?.trim() || null,
      email: e.COMPANY_EMAIL?.trim() || null,
      stateCode: code,
      stateName: GST_STATES[code] ?? code,
    };
  }

  private recipient(a: Pick<Award, 'athleteName' | 'whatsappNumber' | 'athleteEmail'> | null, p: AthleteSummary | null): Recipient {
    const address = [p?.addressLine, p?.city, [p?.state, p?.zipCode].filter(Boolean).join(' - '), p?.country === 'India' ? null : p?.country].map((x) => x?.trim()).filter(Boolean).join(', ');
    return {
      name: a?.athleteName ?? p?.fullName ?? 'Athlete',
      address: address || null,
      state: p?.state ?? null,
      phone: p?.phone ?? a?.whatsappNumber ?? null,
      email: p?.email ?? a?.athleteEmail ?? null,
      gstin: null,
    };
  }

  /** Allocates the next number and records the invoice in one transaction. */
  private async record(data: {
    kind: 'ADMIN_FEE' | 'MEMBERSHIP';
    awardId?: string;
    applicationId?: string;
    membershipId?: string;
    athleteUserId: string;
    recipient: Recipient;
    description: string;
    sac: string;
    taxable: number;
    tax: number;
    paymentRef: string | null;
    paidAt: Date | null;
    after?: (tx: any, inv: TaxInvoice) => Promise<unknown>;
  }): Promise<TaxInvoice> {
    const env = this.config.env;
    const supplier = this.supplier();
    const r = data.recipient;
    const pos = placeOfSupply(supplier.stateCode, r.state);
    const rateBps = data.taxable > 0 ? Math.round((data.tax * 10000) / data.taxable / 50) * 50 : 0;
    const split = splitTax(data.tax, rateBps, pos.intra);
    const invoiceDate = new Date();
    const fy = financialYear(invoiceDate);
    return this.prisma.$transaction(async (tx) => {
      const c = await tx.invoiceCounter.upsert({ where: { financialYear: fy }, create: { financialYear: fy, lastSeq: 1 }, update: { lastSeq: { increment: 1 } } });
      const created = await tx.taxInvoice.create({
        data: {
          invoiceNo: invoiceNumber(env.INVOICE_PREFIX, fy, c.lastSeq),
          financialYear: fy,
          seq: c.lastSeq,
          invoiceDate,
          kind: data.kind,
          awardId: data.awardId ?? null,
          applicationId: data.applicationId ?? null,
          membershipId: data.membershipId ?? null,
          athleteUserId: data.athleteUserId,
          supplier,
          recipient: { name: r.name, address: r.address, phone: r.phone, email: r.email, gstin: r.gstin, stateName: pos.name, stateCode: pos.code },
          placeOfSupply: pos.name,
          placeOfSupplyCode: pos.code,
          sac: data.sac,
          description: data.description,
          taxableInr: BigInt(data.taxable),
          supplyType: pos.intra ? 'INTRA' : 'INTER',
          ...split,
          cgstInr: BigInt(split.cgstInr),
          sgstInr: BigInt(split.sgstInr),
          igstInr: BigInt(split.igstInr),
          totalInr: BigInt(data.taxable + data.tax),
          paymentRef: data.paymentRef,
          paidAt: data.paidAt,
        },
      });
      if (data.after) await data.after(tx, created);
      return created;
    });
  }

  /** Idempotent: returns the existing invoice, creates the record (numbered) if missing, then renders and stores the PDF. */
  async issueForAward(awardId: string): Promise<TaxInvoice | null> {
    const a = await this.prisma.award.findUnique({ where: { id: awardId } });
    if (!a || a.agencyFeeStatus !== 'PAID' || n(a.agencyFeeTotalInr) <= 0) return null;
    // A registered supplier cannot issue a 0% tax invoice for this service. A fee collected without GST (charged before
    // AGENCY_FEE_TAX_BPS was set) needs a manual decision with the accountant, so it is skipped here.
    if (n(a.agencyFeeTaxInr) <= 0 && !(await this.prisma.taxInvoice.findUnique({ where: { awardId } }))) {
      this.logger.warn(`No tax invoice for ${a.awardNo}: the admin fee was collected without GST`);
      return null;
    }
    const env = this.config.env;
    if (!env.COMPANY_GSTIN?.trim()) throw new Error('COMPANY_GSTIN is not configured');

    let inv = await this.prisma.taxInvoice.findUnique({ where: { awardId } });
    if (!inv) {
      const profile = await this.clients.athleteByUser(a.athleteUserId).catch(() => null);
      const description =
        `Athlete representation services for scholarship ${a.awardNo}: ${a.programName}, ${a.universityName}. ` +
        `Admin fee at ${(a.agencyFeeBps / 100).toFixed(2).replace(/\.?0+$/, '')}% of the total scholarship value.`;
      try {
        inv = await this.record({
          kind: 'ADMIN_FEE',
          awardId: a.id,
          applicationId: a.applicationId,
          athleteUserId: a.athleteUserId,
          recipient: this.recipient(a, profile),
          description,
          sac: env.GST_SAC_CODE,
          taxable: n(a.agencyFeeBaseInr),
          tax: n(a.agencyFeeTaxInr),
          paymentRef: a.agencyFeePaymentRef ?? a.agencyFeeNote ?? null,
          paidAt: a.agencyFeePaidAt,
          after: (tx, created) => tx.award.update({ where: { id: a.id }, data: { agencyFeeInvoiceId: created.id, agencyFeeInvoiceNo: created.invoiceNo } }),
        });
        this.logger.log(`Tax invoice ${inv.invoiceNo} recorded for ${a.awardNo}`);
      } catch (err) {
        // Another worker issued it first (unique awardId): use theirs.
        inv = await this.prisma.taxInvoice.findUnique({ where: { awardId } });
        if (!inv) throw err;
      }
    }
    return inv.documentId ? inv : this.finish(inv);
  }

  /**
   * Idempotent: the GST tax invoice for a paid membership (one per membership id). The price includes GST, so the
   * taxable value is the amount less the GST in it. Returns the invoice, with its PDF when that could be stored now
   * (otherwise the sweep finishes it).
   */
  async issueForMembership(sale: MembershipSale): Promise<TaxInvoice> {
    let inv = await this.prisma.taxInvoice.findUnique({ where: { membershipId: sale.membershipId } });
    if (!inv) {
      const env = this.config.env;
      if (!env.COMPANY_GSTIN?.trim()) throw new Error('COMPANY_GSTIN is not configured');
      if (!(sale.amountMinor > 0) || !(sale.taxMinor > 0) || sale.taxMinor >= sale.amountMinor) throw new Error('Membership amount or GST is missing');
      const profile = await this.clients.athleteByUser(sale.userId).catch(() => null);
      const months = sale.months && sale.months > 0 ? sale.months : 12;
      const period = sale.periodStart && sale.periodEnd ? ` (${istDate(new Date(sale.periodStart))} to ${istDate(new Date(sale.periodEnd))})` : '';
      try {
        inv = await this.record({
          kind: 'MEMBERSHIP',
          membershipId: sale.membershipId,
          athleteUserId: sale.userId,
          recipient: this.recipient(null, profile),
          description:
            `Athlete membership ${sale.membershipNo} for ${months} months${period}: ` +
            'university and scholarship visibility, priority support and member benefits.',
          sac: env.MEMBERSHIP_SAC_CODE?.trim() || env.GST_SAC_CODE,
          taxable: sale.amountMinor - sale.taxMinor,
          tax: sale.taxMinor,
          paymentRef: sale.paymentRef ?? null,
          paidAt: new Date(sale.paidAt),
        });
        this.logger.log(`Tax invoice ${inv.invoiceNo} recorded for membership ${sale.membershipNo}`);
      } catch (err) {
        inv = await this.prisma.taxInvoice.findUnique({ where: { membershipId: sale.membershipId } });
        if (!inv) throw err;
      }
    }
    if (inv.documentId) return inv;
    const pending = inv;
    return this.finish(pending).catch((err) => {
      this.logger.warn(`Tax invoice ${pending.invoiceNo} PDF deferred: ${(err as Error).message}`);
      return pending;
    });
  }

  /** Renders the PDF, stores it with the athlete's documents and sends it (once: only the first stored PDF is sent). */
  private async finish(inv: TaxInvoice): Promise<TaxInvoice> {
    const { doc, sha256, fileName } = await this.renderAndStore(inv);
    const { updated, won } = await this.prisma.$transaction(async (tx) => {
      const w = await tx.taxInvoice.updateMany({ where: { id: inv.id, documentId: null }, data: { documentId: doc.id, sha256 } });
      const u = await tx.taxInvoice.findUniqueOrThrow({ where: { id: inv.id } });
      if (w.count && u.awardId) await tx.award.update({ where: { id: u.awardId }, data: { agencyFeeInvoiceDocumentId: doc.id } });
      return { updated: u, won: w.count > 0 };
    });
    if (!won) return updated;
    this.logger.log(`Tax invoice ${updated.invoiceNo} PDF stored (${doc.id})`);
    await this.sendToAthlete(updated, fileName).catch((err) => this.logger.warn(`Tax invoice ${updated.invoiceNo} not sent: ${(err as Error).message}`));
    return updated;
  }

  /**
   * Corrects the recipient (name, address, phone, email) of an issued invoice from the athlete's current profile,
   * e.g. when they paid before adding their name, and re-renders the PDF under the same number, date and amounts.
   * Refused when the place of supply would change (the tax split would differ: that needs a credit note).
   * Nothing is sent to the athlete. Returns the new PDF and the one it replaces.
   */
  async refreshRecipient(invoiceId: string): Promise<{ invoiceNo: string; documentId: string; previousDocumentId: string | null; recipientName: string }> {
    const inv = await this.prisma.taxInvoice.findUniqueOrThrow({ where: { id: invoiceId } });
    const profile = await this.clients.athleteByUser(inv.athleteUserId);
    const a = inv.awardId ? await this.prisma.award.findUnique({ where: { id: inv.awardId } }) : null;
    const r = this.recipient(a, profile);
    const supplierCode = (inv.supplier as { stateCode?: string }).stateCode ?? this.supplier().stateCode;
    const pos = placeOfSupply(supplierCode, r.state);
    if (pos.code !== inv.placeOfSupplyCode) {
      throw new Error(`Place of supply would change from ${inv.placeOfSupplyCode} to ${pos.code}: issue a credit note and a new invoice instead`);
    }
    const recipient = { name: r.name, address: r.address, phone: r.phone, email: r.email, gstin: r.gstin, stateName: pos.name, stateCode: pos.code };
    const corrected = await this.prisma.taxInvoice.update({ where: { id: inv.id }, data: { recipient } });
    const { doc, sha256 } = await this.renderAndStore(corrected);
    await this.prisma.$transaction(async (tx) => {
      await tx.taxInvoice.update({ where: { id: inv.id }, data: { documentId: doc.id, sha256 } });
      if (inv.awardId) await tx.award.update({ where: { id: inv.awardId }, data: { agencyFeeInvoiceDocumentId: doc.id } });
    });
    this.logger.log(`Tax invoice ${inv.invoiceNo} recipient corrected to "${r.name}" (PDF ${inv.documentId ?? '-'} -> ${doc.id})`);
    return { invoiceNo: inv.invoiceNo, documentId: doc.id, previousDocumentId: inv.documentId, recipientName: r.name };
  }

  private async renderAndStore(inv: TaxInvoice) {
    const bytes = await renderInvoicePdf({
      invoiceNo: inv.invoiceNo,
      invoiceDate: istDate(inv.invoiceDate),
      supplier: inv.supplier as any,
      recipient: inv.recipient as any,
      placeOfSupply: inv.placeOfSupply,
      placeOfSupplyCode: inv.placeOfSupplyCode,
      sac: inv.sac,
      description: inv.description,
      taxableInr: n(inv.taxableInr),
      supplyType: inv.supplyType as 'INTRA' | 'INTER',
      cgstBps: inv.cgstBps,
      sgstBps: inv.sgstBps,
      igstBps: inv.igstBps,
      cgstInr: n(inv.cgstInr),
      sgstInr: n(inv.sgstInr),
      igstInr: n(inv.igstInr),
      totalInr: n(inv.totalInr),
      paidOn: inv.paidAt ? istDate(inv.paidAt) : null,
      paymentRef: inv.paymentRef,
      signatory: this.signatory(),
    });
    const sha256 = createHash('sha256').update(bytes).digest('hex');
    const fileName = `Tax Invoice ${inv.invoiceNo.replace(/\//g, '-')}.pdf`;
    const doc = await this.clients.storeDocument({
      category: 'RECEIPT',
      subType: 'TAX_INVOICE',
      ownerUserId: inv.athleteUserId,
      fileName,
      mimeType: 'application/pdf',
      contentBase64: Buffer.from(bytes).toString('base64'),
      sourceService: 'application',
    });
    return { doc, sha256, fileName };
  }

  /** Emails the invoice PDF to the athlete and sends a WhatsApp note (once, when the PDF is first stored). */
  private async sendToAthlete(inv: TaxInvoice, fileName: string) {
    const a = inv.awardId ? await this.prisma.award.findUnique({ where: { id: inv.awardId } }) : null;
    const rupees = (p: bigint) => (Number(p) / 100).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
    const membership = inv.kind === 'MEMBERSHIP';
    await this.clients.notify({
      templateKey: membership ? 'membership_invoice' : 'tax_invoice',
      channels: ['EMAIL', 'WHATSAPP'],
      userId: inv.athleteUserId,
      data: {
        invoiceNo: inv.invoiceNo,
        invoiceDate: istDate(inv.invoiceDate),
        ...(membership
          ? { membershipNo: /MEM-\d{4}-\d+/.exec(inv.description)?.[0] ?? '' }
          : { awardNo: a?.awardNo ?? '', universityName: a?.universityName ?? '' }),
        taxable: rupees(inv.taxableInr),
        tax: rupees(inv.cgstInr + inv.sgstInr + inv.igstInr),
        total: rupees(inv.totalInr),
        companyName: this.config.env.COMPANY_LEGAL_NAME,
      },
      attachments: inv.documentId ? [{ documentId: inv.documentId, fileName }] : [],
    });
  }

  private signatory() {
    const e = this.config.env;
    const raw = e.COMPANY_SIGNATORY_NAME?.trim() ?? '';
    const generic = !raw || /^authori[sz]ed signatory$/i.test(raw);
    return { name: generic ? 'Authorised Signatory' : raw, title: e.COMPANY_SIGNATORY_TITLE?.trim() || 'Authorised Signatory' };
  }

  /** Invoice register for GST returns (GSTR-1), newest first. */
  async register(q: { from?: string; to?: string; universityId?: string }) {
    const awards = q.universityId ? await this.prisma.award.findMany({ where: { universityId: q.universityId }, select: { id: true } }) : null;
    const where = {
      ...(awards ? { awardId: { in: awards.map((a) => a.id) } } : {}),
      ...(q.from || q.to ? { invoiceDate: { ...(q.from ? { gte: new Date(q.from) } : {}), ...(q.to ? { lt: new Date(new Date(q.to).getTime() + 86400_000) } : {}) } } : {}),
    };
    const items = await this.prisma.taxInvoice.findMany({ where, orderBy: [{ financialYear: 'desc' }, { seq: 'desc' }], take: 1000 });
    return items.map((i) => ({
      id: i.id,
      invoiceNo: i.invoiceNo,
      invoiceDate: i.invoiceDate,
      kind: i.kind,
      awardId: i.awardId,
      applicationId: i.applicationId,
      membershipId: i.membershipId,
      recipientName: (i.recipient as { name?: string }).name ?? '',
      placeOfSupply: `${i.placeOfSupply} (${i.placeOfSupplyCode})`,
      supplyType: i.supplyType,
      sac: i.sac,
      taxableInr: n(i.taxableInr),
      cgstInr: n(i.cgstInr),
      sgstInr: n(i.sgstInr),
      igstInr: n(i.igstInr),
      totalInr: n(i.totalInr),
      status: i.status,
      documentId: i.documentId,
    }));
  }
}
