import { BadRequestException, ConflictException, ForbiddenException, Injectable, Logger } from '@nestjs/common';
import { Cron } from '@nestjs/schedule';
import { Events, type MembershipChangedEvent, type PaymentEvent } from '@aci/contracts';
import { InternalHttpClient, OutboxService, type AuthUser } from '@aci/nest-common';
import { Prisma } from './generated/prisma';
import { PrismaService } from './prisma.service';
import { addMonths, priceWithGst, randomCode } from './rewards';
import { PartnerService } from './partner.service';
import { COIN, RewardsService } from './rewards.service';

type Tx = Prisma.TransactionClient;

/** A membership can be renewed this close to its end (the new year starts when the current one ends). */
const RENEW_WINDOW_DAYS = 30;

export interface MembershipView {
  member: boolean;
  /** The year in force now (or the latest one). */
  current: { id: string; membershipNo: string; status: string; startsAt: Date | null; endsAt: Date | null; couponCode: string | null; invoiceNo: string | null; invoiceDocumentId: string | null } | null;
  /** A paid year that starts after the current one. */
  upcoming: { id: string; startsAt: Date | null; endsAt: Date | null } | null;
  canBuy: boolean;
  /** Why buying is not possible now. */
  buyBlockedReason: string | null;
  price: { amountInr: number; gstInr: number; gstPercent: number; durationMonths: number };
  /** Every paid year with its GST tax invoice (newest first; the invoice appears a minute or so after payment). */
  invoices: { membershipId: string; membershipNo: string; paidAt: Date | null; amountInr: number; status: string; invoiceNo: string | null; invoiceDocumentId: string | null }[];
}

@Injectable()
export class MembershipService {
  private readonly logger = new Logger(MembershipService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly rewards: RewardsService,
    private readonly outbox: OutboxService,
    private readonly http: InternalHttpClient,
    private readonly partners: PartnerService,
  ) {}

  /** Membership in force at `at` (ACTIVE, started, not ended). */
  activeAt(db: Tx | PrismaService, userId: string, at = new Date()) {
    return db.membership.findFirst({ where: { userId, status: 'ACTIVE', startsAt: { lte: at }, endsAt: { gt: at } }, orderBy: { endsAt: 'desc' } });
  }

  async view(userId: string): Promise<MembershipView> {
    const s = await this.rewards.settings();
    const now = new Date();
    const [active, latest, upcoming, paid] = await Promise.all([
      this.activeAt(this.prisma, userId, now),
      this.prisma.membership.findFirst({ where: { userId, status: { in: ['ACTIVE', 'EXPIRED', 'REFUNDED'] } }, orderBy: { createdAt: 'desc' } }),
      this.prisma.membership.findFirst({ where: { userId, status: 'ACTIVE', startsAt: { gt: now } }, orderBy: { startsAt: 'asc' } }),
      this.prisma.membership.findMany({ where: { userId, paidAt: { not: null } }, orderBy: { paidAt: 'desc' }, take: 20 }),
    ]);
    const cur = active ?? latest;
    const { amountMinor, taxMinor } = priceWithGst(s.membership.priceInr, s.membership.gstBps);
    let blocked: string | null = null;
    if (!s.membership.enabled) blocked = 'Membership is not available right now.';
    else if (upcoming) blocked = 'Your next year is already paid for.';
    else if (active?.endsAt && active.endsAt.getTime() - now.getTime() > RENEW_WINDOW_DAYS * 86_400_000) {
      blocked = `You are a member until ${active.endsAt.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'Asia/Kolkata' })}. You can renew in the last ${RENEW_WINDOW_DAYS} days.`;
    }
    return {
      member: !!active,
      current: cur ? { id: cur.id, membershipNo: cur.membershipNo, status: active ? 'ACTIVE' : cur.status, startsAt: cur.startsAt, endsAt: cur.endsAt, couponCode: cur.couponCode, invoiceNo: cur.invoiceNo, invoiceDocumentId: cur.invoiceDocumentId } : null,
      upcoming: upcoming ? { id: upcoming.id, startsAt: upcoming.startsAt, endsAt: upcoming.endsAt } : null,
      canBuy: !blocked,
      buyBlockedReason: blocked,
      price: { amountInr: amountMinor / 100, gstInr: taxMinor / 100, gstPercent: s.membership.gstBps / 100, durationMonths: s.membership.durationMonths },
      invoices: paid.map((m) => ({
        membershipId: m.id,
        membershipNo: m.membershipNo,
        paidAt: m.paidAt,
        amountInr: Number(m.amountMinor) / 100,
        status: m.status,
        invoiceNo: m.invoiceNo,
        invoiceDocumentId: m.invoiceDocumentId,
      })),
    };
  }

  /** Creates (or reuses) a pending membership and its payment order; returns the gateway checkout. */
  async checkout(user: AuthUser, name?: { firstName?: string; lastName?: string }) {
    const v = await this.view(user.id);
    if (!v.canBuy) throw new ConflictException({ message: v.buyBlockedReason ?? 'Membership cannot be bought now', code: 'MEMBERSHIP_NOT_AVAILABLE' });
    const s = await this.rewards.settings();
    const { amountMinor, taxMinor } = priceWithGst(s.membership.priceInr, s.membership.gstBps);
    // The receipt and GST invoice carry the athlete's name: ask for it first when the profile has none.
    const first = name?.firstName?.replace(/\s+/g, ' ').trim() ?? '';
    const last = name?.lastName?.replace(/\s+/g, ' ').trim() ?? '';
    if (first || last) {
      if (!first || !last) throw new BadRequestException({ message: 'Please enter your first and last name', code: 'INVALID_NAME' });
      await this.http.post('athlete', `/internal/athletes/by-user/${user.id}/name`, { firstName: first, lastName: last });
    }
    const customer = await this.customer(user);
    if (!customer.name) {
      throw new ConflictException({ message: 'Please enter your full name first. It goes on your receipt and GST invoice.', code: 'NAME_REQUIRED' });
    }

    let m = await this.prisma.membership.findFirst({
      where: { userId: user.id, status: 'PENDING', amountMinor: BigInt(amountMinor), createdAt: { gt: new Date(Date.now() - 86_400_000) } },
      orderBy: { createdAt: 'desc' },
    });
    if (!m) {
      const [{ n }] = await this.prisma.$queryRaw<{ n: bigint }[]>`SELECT nextval('membership_no_seq') AS n`;
      const year = new Date().toLocaleString('en-IN', { year: 'numeric', timeZone: 'Asia/Kolkata' });
      m = await this.prisma.membership.create({
        data: { membershipNo: `MEM-${year}-${String(n).padStart(6, '0')}`, userId: user.id, amountMinor: BigInt(amountMinor), taxMinor: BigInt(taxMinor) },
      });
    }
    const order = await this.http.post<{ orderId: string } & Record<string, unknown>>(
      'payment',
      '/internal/orders',
      {
        purpose: 'MEMBERSHIP',
        referenceType: 'MEMBERSHIP',
        referenceId: m.id,
        userId: user.id,
        amount: amountMinor,
        taxAmount: taxMinor,
        description: `Athlete membership ${m.membershipNo} — ${s.membership.durationMonths} months`,
        customer,
      },
      { retry: true },
    );
    await this.prisma.membership.update({ where: { id: m.id }, data: { paymentOrderId: order.orderId } });
    return { membershipId: m.id, membershipNo: m.membershipNo, ...order };
  }

  private async customer(user: AuthUser) {
    const u = await this.http.get<{ phone: string; email?: string | null; fullName?: string | null; role: string }>('auth', `/internal/users/${user.id}`);
    if (u.role !== 'ATHLETE') throw new ForbiddenException({ message: 'Only athletes can buy a membership', code: 'FORBIDDEN' });
    const a = await this.http.get<{ email?: string | null; fullName?: string | null }>('athlete', `/internal/athletes/by-user/${user.id}`).catch(() => null);
    return { name: a?.fullName?.trim() || u.fullName?.trim() || '', phone: u.phone, email: a?.email ?? u.email ?? undefined };
  }

  /** payment.succeeded for a membership: starts the year (after any year already running) and issues the FGSN coupon. */
  async onPaid(tx: Tx, e: PaymentEvent) {
    const m = await tx.membership.findUnique({ where: { id: e.referenceId } });
    if (!m) return;
    if (m.status !== 'PENDING') {
      // The same payment again (event replay): nothing to do.
      if (m.paymentOrderId === e.orderId && m.paidAt) return;
      // Money arrived for an attempt that is closed (another attempt was paid first, or it was refunded):
      // grant nothing, and flag the payment so finance refunds it.
      await this.http.post('payment', `/internal/orders/${e.orderId}/refund-due`, {
        reason: `Membership attempt ${m.membershipNo} was ${m.status.toLowerCase()} when this payment arrived. Refund this payment.`,
      });
      return;
    }
    const s = await this.rewards.settings(tx);
    const paidAt = new Date(e.occurredAt);
    const running = await tx.membership.findFirst({ where: { userId: m.userId, status: 'ACTIVE', endsAt: { gt: paidAt } }, orderBy: { endsAt: 'desc' } });
    const startsAt = running?.endsAt ?? paidAt;
    const endsAt = addMonths(startsAt, s.membership.durationMonths);
    const couponCode = await this.newCoupon(tx, s.membership.couponPrefix);
    const paymentRef = [e.providerPaymentId && `${e.provider} ${e.providerPaymentId}`, `Order ${e.orderNo}`].filter(Boolean).join(', ');
    await tx.membership.update({ where: { id: m.id }, data: { status: 'ACTIVE', paidAt, startsAt, endsAt, couponCode, paymentOrderId: e.orderId, paymentRef } });
    // Other unpaid attempts are no longer needed.
    await tx.membership.updateMany({ where: { userId: m.userId, status: 'PENDING', id: { not: m.id } }, data: { status: 'CANCELLED' } });
    await this.announce(tx, m.userId, m.id);
    await this.rewards.settleAthlete(tx, m.userId);
    await this.rewards.settleEmployeePoints(tx, m.userId);
  }

  /** payment.refunded for a membership: ends it, takes back the welcome coins still unspent and the employee points. */
  async onRefunded(tx: Tx, e: PaymentEvent) {
    const m = await tx.membership.findUnique({ where: { id: e.referenceId } });
    // Only a payment that started this membership ends it (refunding a stray payment changes nothing).
    if (!m || m.status === 'REFUNDED' || !m.paidAt || m.paymentOrderId !== e.orderId) return;
    const now = new Date(e.occurredAt);
    await tx.membership.update({ where: { id: m.id }, data: { status: 'REFUNDED', refundedAt: now, endsAt: m.startsAt && m.startsAt > now ? m.startsAt : now } });
    const stillPaid = await tx.membership.count({ where: { userId: m.userId, status: { in: ['ACTIVE', 'EXPIRED'] } } });
    if (!stillPaid) {
      for (const w of (await this.rewards.welcomeCredits(tx, m.userId)).filter((x) => !x.reversed)) {
        const dedupeKey = `reverse:${w.dedupeKey}`;
        const taken = await this.rewards.debit(tx, { userId: m.userId, kind: COIN.REVERSAL, amount: w.amount, dedupeKey, refType: 'MEMBERSHIP', refId: m.id, note: 'Membership refunded', partial: true });
        // Nothing left to take (used or expired): still record the reversal, so buying again earns the welcome again.
        if (!taken) {
          await tx.coinEntry.create({ data: { userId: m.userId, kind: COIN.REVERSAL, amount: 0, dedupeKey, refType: 'MEMBERSHIP', refId: m.id, note: 'Membership refunded (welcome coins already used or expired)' } });
        }
      }
      await tx.employeePoints.updateMany({ where: { kind: 'MEMBERSHIP', athleteUserId: m.userId, reversedAt: null }, data: { reversedAt: now, reverseReason: 'Membership refunded' } });
    }
    await this.announce(tx, m.userId, m.id);
    // The athlete who referred them may drop below a member-referral milestone (boost coins and perks).
    await this.rewards.settleAthlete(tx, m.userId);
  }

  private async newCoupon(tx: Tx, prefix: string) {
    for (let i = 0; i < 10; i++) {
      const code = `${prefix}-${randomCode(8)}`;
      if (!(await tx.membership.findUnique({ where: { couponCode: code } }))) return code;
    }
    throw new Error('Could not pick a unique coupon code');
  }

  /** Tells other services (application priority and limits) and FGSN (signed webhook) where the athlete stands now. */
  private async announce(tx: Tx, userId: string, membershipId: string) {
    const now = new Date();
    const latest = await tx.membership.findFirst({ where: { userId, status: 'ACTIVE', endsAt: { gt: now } }, orderBy: { endsAt: 'desc' } });
    const active = !!(await this.activeAt(tx, userId, now));
    const data: MembershipChangedEvent = { userId, membershipId, active, endsAt: active && latest?.endsAt ? latest.endsAt.toISOString() : null };
    await this.outbox.add(tx, Events.MembershipChanged, data);
    await this.partners.enqueueMembership(tx, membershipId);
  }

  /**
   * GST tax invoices for paid memberships (every 30 seconds). application-service numbers and renders them in the
   * company's single invoice series, then emails and WhatsApps the PDF; the call is idempotent per membership.
   */
  @Cron('*/30 * * * * *')
  async issueInvoices() {
    if (this.invoicing) return;
    this.invoicing = true;
    try {
      const due = await this.prisma.membership.findMany({
        where: { paidAt: { not: null }, invoiceDocumentId: null, status: { in: ['ACTIVE', 'EXPIRED', 'REFUNDED'] }, taxMinor: { gt: 0 } },
        orderBy: { paidAt: 'asc' },
        take: 20,
      });
      for (const m of due) {
        try {
          const months = m.startsAt && m.endsAt ? Math.round((m.endsAt.getTime() - m.startsAt.getTime()) / (30.44 * 86_400_000)) : null;
          const r = await this.http.post<{ invoiceNo: string; documentId: string | null }>('application', '/internal/tax-invoices/membership', {
            membershipId: m.id,
            membershipNo: m.membershipNo,
            userId: m.userId,
            amountMinor: Number(m.amountMinor),
            taxMinor: Number(m.taxMinor),
            paidAt: m.paidAt!.toISOString(),
            paymentRef: m.paymentRef,
            months,
            periodStart: m.startsAt?.toISOString() ?? null,
            periodEnd: m.status === 'REFUNDED' ? null : (m.endsAt?.toISOString() ?? null),
          });
          await this.prisma.membership.update({ where: { id: m.id }, data: { invoiceNo: r.invoiceNo, invoiceDocumentId: r.documentId } });
        } catch (err) {
          this.logger.warn(`Tax invoice for ${m.membershipNo} not issued yet: ${(err as Error).message}`);
        }
      }
    } finally {
      this.invoicing = false;
    }
  }
  private invoicing = false;

  /** Years that ran out become EXPIRED (every 10 minutes). */
  @Cron('0 */10 * * * *')
  async expireEnded() {
    const ended = await this.prisma.membership.findMany({ where: { status: 'ACTIVE', endsAt: { lte: new Date() } }, take: 200 });
    for (const m of ended) {
      await this.prisma
        .$transaction(async (tx) => {
          const n = await tx.membership.updateMany({ where: { id: m.id, status: 'ACTIVE' }, data: { status: 'EXPIRED' } });
          if (n.count) await this.announce(tx, m.userId, m.id);
        })
        .catch((err) => this.logger.warn(`membership expiry ${m.id} failed: ${(err as Error).message}`));
    }
  }
}
