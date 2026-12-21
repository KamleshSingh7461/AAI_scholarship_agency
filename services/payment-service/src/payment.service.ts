import { BadRequestException, ConflictException, Inject, Injectable, Logger, NotFoundException } from '@nestjs/common';
import { Events, type PaymentEvent, type StaffPushRequestedEvent } from '@aci/contracts';
import { APP_CONFIG, assertSecondPerson, AuditService, OutboxService, refNo, type AuthUser } from '@aci/nest-common';
import type { PaymentConfig } from './config';
import { PrismaService } from './prisma.service';
import { PAYMENT_GATEWAY, type GatewayRefund, type PaymentGateway, type WebhookResult } from './gateways/gateway';
import type { PaymentOrder, Prisma, Refund } from './generated/prisma';

export interface CreateOrderInput {
  purpose: 'APPLICATION_FEE' | 'RENEWAL_FEE' | 'AGENCY_FEE' | 'MEMBERSHIP';
  referenceType: string;
  referenceId: string;
  userId: string;
  amount: number;
  taxAmount: number;
  description: string;
  customer: { name: string; phone: string; email?: string | null };
}

@Injectable()
export class PaymentService {
  private readonly logger = new Logger(PaymentService.name);

  constructor(
    @Inject(APP_CONFIG) private readonly config: PaymentConfig,
    @Inject(PAYMENT_GATEWAY) readonly gateway: PaymentGateway,
    private readonly prisma: PrismaService,
    private readonly outbox: OutboxService,
    private readonly audit: AuditService,
  ) {}

  urls(order: PaymentOrder) {
    const api = this.config.apiPublicUrl;
    return {
      returnUrl: `${this.config.studentWebUrl}/payments/return?orderId=${order.id}`,
      notifyUrl: `${api}/api/v1/payments/webhooks/${this.gateway.name.toLowerCase()}`,
      callbackUrl: `${api}/api/v1/payments/payu/callback`,
    };
  }

  view(o: PaymentOrder) {
    return {
      id: o.id,
      orderNo: o.orderNo,
      purpose: o.purpose,
      referenceType: o.referenceType,
      referenceId: o.referenceId,
      userId: o.userId,
      amount: o.amount,
      taxAmount: o.taxAmount,
      currency: o.currency,
      description: o.description,
      provider: o.provider,
      providerPaymentId: o.providerPaymentId,
      status: o.status,
      expiresAt: o.expiresAt,
      paidAt: o.paidAt,
      failureReason: o.failureReason,
      refundedAmount: o.refundedAmount,
      refundDue: o.refundDue,
      duplicateOfId: o.duplicateOfId,
      createdAt: o.createdAt,
    };
  }

  /**
   * Idempotent: an unpaid, unexpired order for the same reference and amount is reused,
   * so double-clicking "Pay" never creates two gateway orders.
   */
  async createOrder(input: CreateOrderInput) {
    if (!Number.isInteger(input.amount) || input.amount < 100) {
      throw new BadRequestException({ message: 'Amount must be at least ₹1', code: 'INVALID_AMOUNT' });
    }
    const paid = await this.prisma.paymentOrder.findFirst({
      where: { referenceType: input.referenceType, referenceId: input.referenceId, purpose: input.purpose, status: 'PAID' },
    });
    if (paid) throw new ConflictException({ message: 'This has already been paid', code: 'ALREADY_PAID', orderId: paid.id });

    const reusable = await this.prisma.paymentOrder.findFirst({
      where: {
        referenceType: input.referenceType,
        referenceId: input.referenceId,
        purpose: input.purpose,
        status: { in: ['CREATED', 'PENDING', 'FAILED'] },
        provider: this.gateway.name,
        amount: BigInt(input.amount),
        expiresAt: { gt: new Date(Date.now() + 5 * 60_000) },
        providerOrderId: { not: null },
      },
      orderBy: { createdAt: 'desc' },
    });
    if (reusable) {
      // The athlete may have added their name since: the receipt uses the latest details.
      await this.prisma.paymentOrder.update({ where: { id: reusable.id }, data: { customer: input.customer as any } });
      return { orderId: reusable.id, orderNo: reusable.orderNo, provider: reusable.provider, status: reusable.status, checkout: reusable.checkout };
    }

    const order = await this.prisma.paymentOrder.create({
      data: {
        orderNo: refNo('PAY'),
        purpose: input.purpose,
        referenceType: input.referenceType,
        referenceId: input.referenceId,
        userId: input.userId,
        amount: BigInt(input.amount),
        taxAmount: BigInt(input.taxAmount),
        currency: 'INR',
        description: input.description.slice(0, 250),
        customer: input.customer as any,
        provider: this.gateway.name,
        expiresAt: new Date(Date.now() + this.config.env.PAYMENT_ORDER_EXPIRY_MINUTES * 60_000),
      },
    });
    try {
      const created = await this.gateway.createOrder(order, this.urls(order));
      const updated = await this.prisma.paymentOrder.update({
        where: { id: order.id },
        data: { providerOrderId: created.providerOrderId, checkout: created.checkout as any, status: 'PENDING' },
      });
      return { orderId: updated.id, orderNo: updated.orderNo, provider: updated.provider, status: updated.status, checkout: created.checkout };
    } catch (err) {
      await this.prisma.paymentOrder.update({ where: { id: order.id }, data: { status: 'FAILED', failureReason: (err as Error).message.slice(0, 500) } });
      this.logger.error(`Gateway order creation failed: ${(err as Error).message}`);
      throw new ConflictException({ message: 'The payment gateway is unavailable. Please try again in a moment.', code: 'GATEWAY_UNAVAILABLE' });
    }
  }

  private event(o: PaymentOrder, reason?: string): PaymentEvent {
    return {
      orderId: o.id,
      orderNo: o.orderNo,
      purpose: o.purpose as PaymentEvent['purpose'],
      referenceType: o.referenceType,
      referenceId: o.referenceId,
      userId: o.userId,
      amount: Number(o.amount),
      taxAmount: Number(o.taxAmount),
      currency: 'INR',
      provider: o.provider as PaymentEvent['provider'],
      providerPaymentId: o.providerPaymentId ?? undefined,
      occurredAt: (o.paidAt ?? new Date()).toISOString(),
      reason,
    };
  }

  /**
   * Single path to PAID. The conditional update guarantees one payment.succeeded event per order.
   * A second payment for something already paid (two checkout windows, a late UPI approval) is kept as PAID
   * but flagged "refund due" and announced to nobody, so nothing is granted twice and finance can refund it.
   */
  async markPaid(orderId: string, providerPaymentId?: string, reportedAmount?: number): Promise<PaymentOrder> {
    return this.prisma.$transaction(async (tx) => {
      const o = await tx.paymentOrder.findUniqueOrThrow({ where: { id: orderId } });
      // One payment at a time per reference, so two simultaneous payments cannot both count as the first.
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`${o.purpose}:${o.referenceType}:${o.referenceId}`}))`;
      if (o.status === 'PAID' || o.status === 'REFUNDED' || o.status === 'PARTIALLY_REFUNDED') return o;
      if (reportedAmount !== undefined && reportedAmount !== Number(o.amount)) {
        this.logger.error(`Amount mismatch on ${o.orderNo}: gateway ${reportedAmount}, expected ${o.amount}`);
        await tx.paymentOrder.update({ where: { id: o.id }, data: { failureReason: `Amount mismatch: gateway reported ${reportedAmount}` } });
        throw new ConflictException({ message: 'Payment amount mismatch; flagged for manual review', code: 'AMOUNT_MISMATCH' });
      }
      const res = await tx.paymentOrder.updateMany({
        where: { id: o.id, status: { in: ['CREATED', 'PENDING', 'FAILED', 'EXPIRED'] } },
        data: { status: 'PAID', paidAt: new Date(), providerPaymentId: providerPaymentId ?? o.providerPaymentId, failureReason: null },
      });
      let updated = await tx.paymentOrder.findUniqueOrThrow({ where: { id: o.id } });
      if (res.count === 1) {
        const first = await tx.paymentOrder.findFirst({
          where: { id: { not: o.id }, purpose: o.purpose, referenceType: o.referenceType, referenceId: o.referenceId, status: { in: ['PAID', 'PARTIALLY_REFUNDED'] }, duplicateOfId: null },
          orderBy: { paidAt: 'asc' },
        });
        if (first) {
          updated = await tx.paymentOrder.update({
            where: { id: o.id },
            data: { duplicateOfId: first.id, refundDue: `Paid twice: ${first.orderNo} already paid for this. Refund this payment.` },
          });
          this.logger.warn(`Duplicate payment ${o.orderNo} (already paid by ${first.orderNo}) flagged for refund`);
          await this.audit.log(undefined, { action: 'payment.duplicate', entityType: 'PaymentOrder', entityId: o.id, after: { duplicateOf: first.orderNo } }, tx);
        } else {
          await this.outbox.add<PaymentEvent>(tx, Events.PaymentSucceeded, this.event(updated));
        }
      }
      return updated;
    });
  }

  async markFailed(orderId: string, reason?: string): Promise<PaymentOrder> {
    return this.prisma.$transaction(async (tx) => {
      const res = await tx.paymentOrder.updateMany({
        where: { id: orderId, status: { in: ['CREATED', 'PENDING'] } },
        data: { status: 'FAILED', failureReason: reason?.slice(0, 500) ?? 'Payment failed' },
      });
      const o = await tx.paymentOrder.findUniqueOrThrow({ where: { id: orderId } });
      if (res.count === 1) await this.outbox.add<PaymentEvent>(tx, Events.PaymentFailed, this.event(o, reason));
      return o;
    });
  }

  /** Another service could not use this payment (e.g. the membership attempt was no longer open): flag it for a refund. */
  async flagRefundDue(orderId: string, reason: string) {
    const o = await this.prisma.paymentOrder.findUniqueOrThrow({ where: { id: orderId } });
    if (o.refundDue) return o;
    this.logger.warn(`Payment ${o.orderNo} flagged for refund: ${reason}`);
    return this.prisma.paymentOrder.update({ where: { id: orderId }, data: { refundDue: reason.slice(0, 300) } });
  }

  async getForUser(id: string, u: AuthUser, staff: boolean) {
    const o = await this.prisma.paymentOrder.findUnique({ where: { id } });
    if (!o || (!staff && o.userId !== u.id)) throw new NotFoundException({ message: 'Payment not found', code: 'NOT_FOUND' });
    return o;
  }

  /** Browser came back from checkout: verify with the gateway, never trust the redirect itself. */
  async verifyReturn(order: PaymentOrder, payload: Record<string, string>) {
    if (order.status === 'PAID') return order;
    const r = await this.gateway.verifyClientReturn(order, payload);
    await this.prisma.paymentOrder.update({ where: { id: order.id }, data: { lastCheckedAt: new Date() } });
    if (r.status === 'PAID') return this.markPaid(order.id, r.providerPaymentId);
    if (r.status === 'FAILED') return this.markFailed(order.id, r.failureReason);
    return this.prisma.paymentOrder.findUniqueOrThrow({ where: { id: order.id } });
  }

  async handleWebhook(headers: Record<string, string | string[] | undefined>, raw: Buffer) {
    let parsed: WebhookResult | null;
    try {
      parsed = await this.gateway.parseWebhook(headers, raw);
    } catch (err) {
      await this.prisma.paymentWebhookEvent
        .create({ data: { provider: this.gateway.name, eventId: `invalid:${Date.now()}:${Math.random()}`, signatureValid: false, payload: { raw: raw.toString('utf8').slice(0, 5000) }, error: (err as Error).message } })
        .catch(() => undefined);
      this.logger.warn(`Rejected webhook: ${(err as Error).message}`);
      throw new BadRequestException({ message: 'Invalid signature' });
    }
    if (!parsed) return { ok: true };

    // Webhooks are retried by gateways; de-duplicate on the provider's event id.
    const existing = await this.prisma.paymentWebhookEvent.findUnique({ where: { provider_eventId: { provider: this.gateway.name, eventId: parsed.eventId } } });
    if (existing?.processedAt) return { ok: true, duplicate: true };
    const log =
      existing ??
      (await this.prisma.paymentWebhookEvent.create({
        data: { provider: this.gateway.name, eventId: parsed.eventId, eventType: parsed.eventType, signatureValid: true, payload: JSON.parse(safeText(raw)) },
      }));

    const order = await this.prisma.paymentOrder.findFirst({
      where: {
        provider: this.gateway.name,
        OR: [...(parsed.providerOrderId ? [{ providerOrderId: parsed.providerOrderId }] : []), ...(parsed.orderNo ? [{ orderNo: parsed.orderNo }] : [])],
      },
    });
    try {
      if (order) {
        if (parsed.status === 'PAID') await this.markPaid(order.id, parsed.providerPaymentId, parsed.amount);
        else if (parsed.status === 'FAILED') await this.markFailed(order.id, parsed.failureReason);
        else if (parsed.status === 'REFUNDED' && parsed.refund) await this.syncRefund(order.id, parsed.refund, { source: 'webhook' });
      }
      await this.prisma.paymentWebhookEvent.update({ where: { id: log.id }, data: { processedAt: new Date(), orderId: order?.id } });
    } catch (err) {
      await this.prisma.paymentWebhookEvent.update({ where: { id: log.id }, data: { error: (err as Error).message.slice(0, 500), orderId: order?.id } });
      throw err;
    }
    return { ok: true };
  }

  /**
   * Refund from the staff portal. Small ones go to the gateway at once; when this payment's refunds would pass the limit,
   * it waits for a second person. The limit counts all refunds on the payment, so splitting one does not get around it.
   */
  async refund(orderId: string, reason: string, actor: AuthUser | null, amount?: number, soloReason?: string): Promise<{ order: PaymentOrder; waiting: boolean }> {
    const { row, order, waiting } = await this.prisma.$transaction(async (tx) => {
      // One at a time per payment, so two people cannot start the same refund together.
      await tx.$queryRaw`SELECT id FROM payment_orders WHERE id = ${orderId}::uuid FOR UPDATE`;
      const o = await tx.paymentOrder.findUniqueOrThrow({ where: { id: orderId }, include: { refunds: true } });
      if (!['PAID', 'PARTIALLY_REFUNDED'].includes(o.status)) throw new ConflictException({ message: 'Only paid orders can be refunded', code: 'NOT_PAID' });
      const remaining = this.refundable(o, o.refunds);
      const amt = amount ?? remaining;
      if (amt <= 0 || amt > remaining) {
        throw new BadRequestException({ message: remaining > 0 ? `Refundable amount is ${remaining / 100}` : 'The whole amount is refunded, or a refund for it is already waiting', code: 'INVALID_AMOUNT' });
      }
      const byStaff = o.refunds.filter((r) => r.requestedById && !['FAILED', 'REFUSED'].includes(r.status)).reduce((s, r) => s + Number(r.amount), 0);
      const large = !!actor && (o.currency !== 'INR' || byStaff + amt > this.config.env.REFUND_APPROVAL_ABOVE_INR * 100);
      // Only a super admin gets past this, and only with a reason
      const alone = large && soloReason?.trim() ? assertSecondPerson(actor!, [actor!.id], soloReason) : null;
      const waits = large && !alone;
      const refund = await tx.refund.create({
        data: { orderId, refundNo: refNo('RF'), amount: BigInt(amt), reason, requestedById: actor?.id, status: waits ? 'WAITING' : 'PENDING', ...(alone ? { decidedById: actor!.id, decidedAt: new Date(), decisionNote: alone } : {}) },
      });
      const after = { amount: amt, reason, refundNo: refund.refundNo };
      if (waits) {
        await this.audit.log(actor!, { action: 'payment.refund_asked', entityType: 'PaymentOrder', entityId: orderId, after }, tx);
        await this.outbox.add<StaffPushRequestedEvent>(tx, Events.StaffPushRequested, { kind: 'APPROVAL_WAITING', userIds: [], may: 'payments.refund', except: [actor!.id] });
      } else if (alone) await this.audit.log(actor!, { action: 'payment.refund_approved', entityType: 'PaymentOrder', entityId: orderId, after: { ...after, approvedAlone: alone } }, tx);
      return { row: refund, order: o, waiting: waits };
    });
    return waiting ? { order, waiting } : { order: await this.sendRefund(order, row, actor), waiting };
  }

  /** What can still be refunded: without what is refunded, what waits for approval, and what was just sent to the gateway. */
  private refundable(o: PaymentOrder, refunds: Refund[]) {
    const justSent = new Date(Date.now() - 60 * 60_000);
    const held = refunds.filter((r) => r.status === 'WAITING' || (r.status === 'PENDING' && !r.providerRefundId && r.createdAt > justSent)).reduce((s, r) => s + Number(r.amount), 0);
    return Number(o.amount) - Number(o.refundedAmount) - held;
  }

  /** Asks the gateway, then records it through the same path as refunds made at the gateway. */
  private async sendRefund(o: PaymentOrder, refund: Refund, actor: AuthUser | null): Promise<PaymentOrder> {
    const amt = Number(refund.amount);
    let r: Awaited<ReturnType<PaymentGateway['refund']>>;
    try {
      r = await this.gateway.refund(o, amt, refund.refundNo);
    } catch (err) {
      await this.prisma.refund.update({ where: { id: refund.id }, data: { status: 'FAILED', error: (err as Error).message.slice(0, 500) } });
      throw new ConflictException({ message: `Refund failed: ${(err as Error).message}`, code: 'REFUND_FAILED' });
    }
    return this.syncRefund(o.id, { providerRefundId: r.providerRefundId, amount: amt, status: r.status ?? 'PROCESSED', receipt: refund.refundNo }, { localRefundId: refund.id, reason: refund.reason, actor, source: 'portal' });
  }

  /** Second person: sends a waiting refund to the gateway. */
  async approveRefund(refundId: string, actor: AuthUser, soloReason?: string): Promise<PaymentOrder> {
    const row = await this.waitingRefund(refundId);
    const alone = assertSecondPerson(actor, [row.requestedById], soloReason);
    const { order } = row;
    if (!['PAID', 'PARTIALLY_REFUNDED'].includes(order.status) || Number(row.amount) > Number(order.amount) - Number(order.refundedAmount)) {
      throw new ConflictException({ message: 'Money was refunded since this was asked, so this refund is too much now. Refuse it and start a new one.', code: 'INVALID_AMOUNT' });
    }
    await this.decide(row, 'PENDING', actor, 'payment.refund_approved', alone);
    return this.sendRefund(order, row, actor);
  }

  /** Refused by a second person, or taken back by the person who asked. */
  async refuseRefund(refundId: string, actor: AuthUser, note: string): Promise<PaymentOrder> {
    const row = await this.waitingRefund(refundId);
    await this.decide(row, 'REFUSED', actor, 'payment.refund_refused', note);
    return row.order;
  }

  private async waitingRefund(id: string) {
    const row = await this.prisma.refund.findUnique({ where: { id }, include: { order: true } });
    if (!row) throw new NotFoundException({ message: 'Refund not found', code: 'NOT_FOUND' });
    if (row.status !== 'WAITING') throw new ConflictException({ message: 'Somebody has already decided this refund', code: 'NOTHING_WAITING' });
    return row;
  }

  private async decide(row: Refund, status: 'PENDING' | 'REFUSED', actor: AuthUser, action: string, note: string | null) {
    await this.prisma.$transaction(async (tx) => {
      const { count } = await tx.refund.updateMany({ where: { id: row.id, status: 'WAITING' }, data: { status, decidedById: actor.id, decidedAt: new Date(), decisionNote: note } });
      if (count !== 1) throw new ConflictException({ message: 'Somebody has already decided this refund', code: 'NOTHING_WAITING' });
      const approved = status === 'PENDING';
      await this.audit.log(actor, { action, entityType: 'PaymentOrder', entityId: row.orderId, after: { amount: Number(row.amount), refundNo: row.refundNo, ...(note ? { [approved ? 'approvedAlone' : 'note']: note } : {}) } }, tx);
      if (row.requestedById && row.requestedById !== actor.id) {
        await this.outbox.add<StaffPushRequestedEvent>(tx, Events.StaffPushRequested, { kind: approved ? 'APPROVED' : 'RETURNED', userIds: [row.requestedById] });
      }
    });
  }

  waitingRefunds() {
    return this.prisma.refund.findMany({ where: { status: 'WAITING' }, include: { order: true }, orderBy: { createdAt: 'asc' }, take: 100 });
  }

  /**
   * The one place a refund changes an order, wherever it was started: our staff portal, a gateway webhook,
   * or the reconciliation job finding a refund made in the gateway's own dashboard.
   * Idempotent per gateway refund id. The order's refunded amount is recomputed from the refunds the gateway
   * accepted (pending or processed), and payment.refunded is announced once for each increase, so the
   * membership, ledger and rewards follow whatever the gateway says.
   */
  async syncRefund(
    orderId: string,
    g: GatewayRefund,
    opts: { source: 'portal' | 'webhook' | 'reconcile'; localRefundId?: string; reason?: string; actor?: AuthUser | null },
  ): Promise<PaymentOrder> {
    return this.prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM payment_orders WHERE id = ${orderId}::uuid FOR UPDATE`;
      const o = await tx.paymentOrder.findUniqueOrThrow({ where: { id: orderId } });
      const existing =
        (await tx.refund.findFirst({ where: { orderId, providerRefundId: g.providerRefundId } })) ??
        (opts.localRefundId ? await tx.refund.findUnique({ where: { id: opts.localRefundId } }) : null) ??
        // Started from our portal: we sent our refundNo as the gateway receipt.
        (g.receipt ? await tx.refund.findFirst({ where: { orderId, refundNo: g.receipt } }) : null);
      // Never step back from processed to pending (webhooks can arrive out of order).
      const status = existing?.status === 'PROCESSED' && g.status === 'PENDING' ? 'PROCESSED' : g.status;
      if (existing && existing.providerRefundId === g.providerRefundId && existing.status === status && Number(existing.amount) === g.amount) return o;

      const row = existing
        ? await tx.refund.update({
            where: { id: existing.id },
            data: {
              providerRefundId: g.providerRefundId,
              amount: BigInt(g.amount),
              status,
              processedAt: status === 'PROCESSED' ? (existing.processedAt ?? new Date()) : existing.processedAt,
              error: status === 'FAILED' ? 'The gateway reports this refund as failed' : null,
            },
          })
        : await tx.refund.create({
            data: {
              orderId,
              refundNo: refNo('RF'),
              amount: BigInt(g.amount),
              reason: opts.reason ?? `Refunded in the ${o.provider} dashboard`,
              providerRefundId: g.providerRefundId,
              status,
              processedAt: status === 'PROCESSED' ? new Date() : null,
              ...(g.createdAt ? { createdAt: g.createdAt } : {}),
            },
          });
      if (!existing) this.logger.warn(`Refund ${g.providerRefundId} on ${o.orderNo} was made outside the staff portal (${opts.source}): recorded as ${row.refundNo}`);

      // Only orders we hold as paid carry refunds in their totals.
      if (!['PAID', 'PARTIALLY_REFUNDED', 'REFUNDED'].includes(o.status)) return o;
      const agg = await tx.refund.aggregate({ where: { orderId, providerRefundId: { not: null }, status: { not: 'FAILED' } }, _sum: { amount: true } });
      const refunded = Math.min(Number(agg._sum.amount ?? 0), Number(o.amount));
      const before = Number(o.refundedAmount);
      if (refunded === before) return o;
      const updated = await tx.paymentOrder.update({
        where: { id: orderId },
        data: {
          refundedAmount: BigInt(refunded),
          status: refunded <= 0 ? 'PAID' : refunded >= Number(o.amount) ? 'REFUNDED' : 'PARTIALLY_REFUNDED',
          ...(refunded < before ? { refundDue: `Refund ${row.refundNo} failed at the gateway, so the money was not returned. Refund again, or restore what the refund took back.` } : {}),
        },
      });
      if (refunded > before) {
        // A duplicate payment was never announced, so its refund is not either (nothing to take back).
        if (!o.duplicateOfId) {
          await this.outbox.add<PaymentEvent>(tx, Events.PaymentRefunded, { ...this.event(updated, row.reason), amount: refunded - before, occurredAt: (g.createdAt ?? new Date()).toISOString() });
        }
        await this.audit.log(opts.actor ?? undefined, { action: 'payment.refund', entityType: 'PaymentOrder', entityId: orderId, after: { amount: refunded - before, reason: row.reason, refundNo: row.refundNo, providerRefundId: g.providerRefundId, source: opts.source } }, tx);
      } else {
        this.logger.error(`Refund ${row.refundNo} (${g.providerRefundId}) on ${o.orderNo} failed at the gateway after it was counted: flagged as refund due`);
        await this.audit.log(undefined, { action: 'payment.refund_failed', entityType: 'PaymentOrder', entityId: orderId, after: { refundNo: row.refundNo, providerRefundId: g.providerRefundId, amount: before - refunded } }, tx);
      }
      return updated;
    });
  }

  /**
   * Reconciliation for refunds: asks the gateway for the refunds on recently paid orders, so a refund made in the
   * gateway's dashboard (or a missed webhook) shows up here within minutes. Each order is checked at most every 30 minutes.
   */
  async reconcileRefunds(): Promise<{ checked: number; changed: number }> {
    if (!this.gateway.listRefunds) return { checked: 0, changed: 0 };
    const now = Date.now();
    const due = await this.prisma.paymentOrder.findMany({
      where: {
        provider: this.gateway.name,
        status: { in: ['PAID', 'PARTIALLY_REFUNDED', 'REFUNDED'] },
        providerPaymentId: { not: null },
        paidAt: { gt: new Date(now - 180 * 86_400_000) },
        OR: [{ lastCheckedAt: null }, { lastCheckedAt: { lt: new Date(now - 30 * 60_000) } }],
      },
      orderBy: { paidAt: 'desc' },
      take: 50,
    });
    let changed = 0;
    for (const o of due) {
      try {
        const refunds = await this.gateway.listRefunds(o);
        for (const g of refunds) {
          const after = await this.syncRefund(o.id, g, { source: 'reconcile' });
          if (after.refundedAmount !== o.refundedAmount || after.status !== o.status) changed++;
        }
        await this.prisma.paymentOrder.update({ where: { id: o.id }, data: { lastCheckedAt: new Date() } });
      } catch (err) {
        this.logger.warn(`Refund reconcile ${o.orderNo} failed: ${(err as Error).message}`);
      }
    }
    if (changed) this.logger.warn(`Refund reconcile: ${changed} order(s) updated from the gateway`);
    return { checked: due.length, changed };
  }

  /** Reconciliation: catches payments whose webhook never arrived and expires stale orders. */
  async reconcile(): Promise<{ checked: number; paid: number; expired: number }> {
    const stale = await this.prisma.paymentOrder.findMany({
      where: {
        status: { in: ['PENDING', 'CREATED'] },
        createdAt: { lt: new Date(Date.now() - 3 * 60_000) },
        OR: [{ lastCheckedAt: null }, { lastCheckedAt: { lt: new Date(Date.now() - 10 * 60_000) } }],
      },
      take: 100,
    });
    let paid = 0;
    let expired = 0;
    for (const o of stale) {
      try {
        const r = o.providerOrderId ? await this.gateway.fetchStatus(o) : { status: 'PENDING' as const };
        await this.prisma.paymentOrder.update({ where: { id: o.id }, data: { lastCheckedAt: new Date() } });
        if (r.status === 'PAID') {
          await this.markPaid(o.id, (r as { providerPaymentId?: string }).providerPaymentId);
          paid++;
        } else if (o.expiresAt < new Date()) {
          await this.prisma.paymentOrder.updateMany({ where: { id: o.id, status: { in: ['PENDING', 'CREATED'] } }, data: { status: 'EXPIRED' } });
          expired++;
        }
      } catch (err) {
        this.logger.warn(`Reconcile ${o.orderNo} failed: ${(err as Error).message}`);
      }
    }
    return { checked: stale.length, paid, expired };
  }

  /** Money as the gateway holds it: gross collected, refunded (pending or processed), net, and the GST in the net. */
  async summary(where: Prisma.PaymentOrderWhereInput = {}) {
    const [rows, paid] = await Promise.all([
      this.prisma.paymentOrder.groupBy({ by: ['status', 'provider'], where, _count: { _all: true }, _sum: { amount: true } }),
      this.prisma.paymentOrder.findMany({ where: { ...where, status: { in: ['PAID', 'REFUNDED', 'PARTIALLY_REFUNDED'] } }, select: { amount: true, taxAmount: true, refundedAmount: true } }),
    ]);
    let collected = 0;
    let refunded = 0;
    let tax = 0;
    for (const o of paid) {
      const amount = Number(o.amount);
      const back = Math.min(Number(o.refundedAmount), amount);
      collected += amount;
      refunded += back;
      // GST is owed only on what was kept: refunded share of the tax goes back too.
      tax += amount > 0 ? Math.round((Number(o.taxAmount) * (amount - back)) / amount) : 0;
    }
    return {
      collectedInr: collected,
      refundedInr: refunded,
      netInr: collected - refunded,
      taxInr: tax,
      paidCount: paid.length,
      byStatus: rows.map((r) => ({ status: r.status, provider: r.provider, count: r._count._all, amount: Number(r._sum.amount ?? 0) })),
      activeProvider: this.gateway.name,
    };
  }
}

function safeText(raw: Buffer): string {
  const s = raw.toString('utf8');
  try {
    JSON.parse(s);
    return s;
  } catch {
    return JSON.stringify(Object.fromEntries(new URLSearchParams(s)));
  }
}
