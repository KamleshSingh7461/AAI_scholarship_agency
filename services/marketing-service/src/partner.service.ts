import { ConflictException, Inject, Injectable, Logger, ServiceUnavailableException } from '@nestjs/common';
import { Cron } from '@nestjs/schedule';
import { randomBytes, randomUUID } from 'node:crypto';
import { normalizePhone } from '@aci/contracts';
import { APP_CONFIG, InternalHttpClient, RedisService } from '@aci/nest-common';
import type { MarketingConfig } from './config';
import type { AthletePerk, Membership, Prisma } from './generated/prisma';
import { backoffMs, memberRef, sign } from './partner-sign';
import { PrismaService } from './prisma.service';

type Tx = Prisma.TransactionClient;
type Db = Tx | PrismaService;

export interface Partner {
  id: 'FGSN';
  name: string;
  keyId: string;
  secret: string;
  ips: string[];
  webhookUrl: string | null;
  memberCouponReusable: boolean;
}

/** Why a coupon cannot be used now. */
export type CouponReason = 'NOT_FOUND' | 'NOT_STARTED' | 'EXPIRED' | 'REFUNDED' | 'NOT_ACTIVE' | 'REVOKED' | 'ALREADY_REDEEMED' | 'PHONE_MISMATCH';

type Hit = { type: 'MEMBERSHIP'; m: Membership } | { type: 'MASTERCLASS'; perk: AthletePerk };

const WEBHOOK_MAX_ATTEMPTS = 15;

/** Member status as FGSN sees it. */
function membershipStatus(m: Membership, now: Date): 'ACTIVE' | 'UPCOMING' | 'EXPIRED' | 'REFUNDED' | 'CANCELLED' {
  if (m.status === 'REFUNDED') return 'REFUNDED';
  if (m.status === 'CANCELLED' || m.status === 'PENDING') return 'CANCELLED';
  if (m.status === 'EXPIRED' || (m.endsAt && m.endsAt <= now)) return 'EXPIRED';
  if (m.startsAt && m.startsAt > now) return 'UPCOMING';
  return 'ACTIVE';
}

const perkStatus = (p: AthletePerk) => (p.status === 'UNLOCKED' ? 'AVAILABLE' : p.status === 'DELIVERED' ? 'REDEEMED' : 'REVOKED');

/** Keyset cursor over (updatedAt, id). */
const encodeCursor = (at: Date, id: string) => Buffer.from(`${at.toISOString()}|${id}`).toString('base64url');
function decodeCursor(c?: string): { at: Date; id: string } | null {
  if (!c) return null;
  const [at, id] = Buffer.from(c, 'base64url').toString().split('|');
  const d = new Date(at);
  return id && !Number.isNaN(d.getTime()) ? { at: d, id } : null;
}

/**
 * FGSN Learn partner API: member and masterclass coupons checked and redeemed by FGSN's server, feeds of members and
 * masterclass coupons, and signed webhooks when either changes. Only an opaque member reference, the coupon and the
 * dates leave us; a phone number FGSN sends is only compared, never returned.
 */
@Injectable()
export class PartnerService {
  private readonly logger = new Logger(PartnerService.name);
  private sending = false;

  constructor(
    @Inject(APP_CONFIG) private readonly config: MarketingConfig,
    private readonly prisma: PrismaService,
    private readonly http: InternalHttpClient,
    private readonly redis: RedisService,
  ) {}

  /** FGSN, when its key id and secret are configured. */
  fgsn(): Partner | null {
    const e = this.config.env;
    if (!e.PARTNER_FGSN_KEY_ID || !e.PARTNER_FGSN_SECRET) return null;
    return {
      id: 'FGSN',
      name: 'FGSN Learn',
      keyId: e.PARTNER_FGSN_KEY_ID,
      secret: e.PARTNER_FGSN_SECRET,
      ips: e.PARTNER_FGSN_IPS.split(',')
        .map((s) => s.trim())
        .filter(Boolean),
      webhookUrl: e.PARTNER_FGSN_WEBHOOK_URL ?? null,
      memberCouponReusable: e.PARTNER_FGSN_MEMBER_COUPON_REUSABLE,
    };
  }

  // ---------------------------------------------------------------- coupons

  private async find(db: Db, code: string): Promise<Hit | null> {
    const m = await db.membership.findUnique({ where: { couponCode: code } });
    if (m) return { type: 'MEMBERSHIP', m };
    const perk = await db.athletePerk.findUnique({ where: { couponCode: code } });
    return perk && perk.kind === 'MASTERCLASS' ? { type: 'MASTERCLASS', perk } : null;
  }

  private userOf = (h: Hit) => (h.type === 'MEMBERSHIP' ? h.m.userId : h.perk.userId);

  /** Does the phone FGSN has for its customer belong to this member? null when no phone was sent. */
  private async phoneMatches(userId: string, phone?: string): Promise<boolean | null> {
    if (!phone) return null;
    const want = normalizePhone(phone);
    if (!want) return false;
    const rows = await this.http
      .post<{ userId: string; phone: string | null }[]>('athlete', '/internal/athletes/lookup', { userIds: [userId] })
      .catch(() => {
        throw new ServiceUnavailableException({ message: 'Could not check the phone number just now, please retry', code: 'TRY_AGAIN' });
      });
    const have = rows[0]?.phone ? normalizePhone(rows[0].phone) : null;
    return !!have && have === want;
  }

  /** Whether the coupon can be used now, and why not. */
  private async state(db: Db, p: Partner, h: Hit, now: Date): Promise<{ reason: CouponReason | null; redeemed: number }> {
    const redeemed = await db.partnerRedemption.count({ where: { partner: p.id, couponCode: h.type === 'MEMBERSHIP' ? h.m.couponCode! : h.perk.couponCode!, cancelledAt: null } });
    if (h.type === 'MASTERCLASS') {
      if (h.perk.status === 'REVOKED') return { reason: 'REVOKED', redeemed };
      if (h.perk.status !== 'UNLOCKED' || redeemed) return { reason: 'ALREADY_REDEEMED', redeemed };
      return { reason: null, redeemed };
    }
    const s = membershipStatus(h.m, now);
    if (s === 'UPCOMING') return { reason: 'NOT_STARTED', redeemed };
    if (s === 'EXPIRED') return { reason: 'EXPIRED', redeemed };
    if (s === 'REFUNDED') return { reason: 'REFUNDED', redeemed };
    if (s !== 'ACTIVE') return { reason: 'NOT_ACTIVE', redeemed };
    if (!p.memberCouponReusable && redeemed) return { reason: 'ALREADY_REDEEMED', redeemed };
    return { reason: null, redeemed };
  }

  private view(p: Partner, h: Hit, now: Date) {
    return h.type === 'MEMBERSHIP'
      ? {
          type: 'MEMBERSHIP' as const,
          memberRef: memberRef(p.id, h.m.userId),
          status: membershipStatus(h.m, now),
          validFrom: h.m.startsAt,
          validUntil: h.m.endsAt,
          reusable: p.memberCouponReusable,
        }
      : {
          type: 'MASTERCLASS' as const,
          memberRef: memberRef(p.id, h.perk.userId),
          status: perkStatus(h.perk),
          validFrom: h.perk.unlockedAt,
          validUntil: null,
          reusable: false,
        };
  }

  async check(p: Partner, rawCode: string, phone?: string) {
    const code = rawCode.trim().toUpperCase();
    const now = new Date();
    const h = await this.find(this.prisma, code);
    if (!h) return { code, valid: false, reason: 'NOT_FOUND' as CouponReason };
    const [{ reason, redeemed }, phoneMatches] = await Promise.all([this.state(this.prisma, p, h, now), this.phoneMatches(this.userOf(h), phone)]);
    const why = reason ?? (phoneMatches === false ? 'PHONE_MISMATCH' : null);
    return { code, valid: !why, reason: why, ...this.view(p, h, now), redemptions: redeemed, phoneMatches };
  }

  /** Uses the coupon for one FGSN order. Retrying with the same orderRef returns the same redemption. */
  async redeem(p: Partner, dto: { code: string; orderRef: string; phone?: string; note?: string }) {
    const code = dto.code.trim().toUpperCase();
    const orderRef = dto.orderRef.trim();
    const pre = await this.find(this.prisma, code);
    // Checked before the transaction: it calls another service.
    const phoneMatches = pre ? await this.phoneMatches(this.userOf(pre), dto.phone) : null;
    return this.prisma.$transaction(async (tx) => {
      // One redemption at a time per coupon.
      await tx.$queryRaw`SELECT pg_advisory_xact_lock(hashtext(${`partner-coupon:${code}`}))::text AS locked`;
      const now = new Date();
      const prior = await tx.partnerRedemption.findUnique({ where: { partner_orderRef: { partner: p.id, orderRef } } });
      if (prior) {
        if (prior.couponCode === code && !prior.cancelledAt) return { ...this.redemptionView(p, prior), replayed: true };
        throw new ConflictException({ message: 'This orderRef was already used for another coupon or was cancelled', code: 'ORDER_REF_USED' });
      }
      const h = await this.find(tx, code);
      if (!h) throw new ConflictException({ message: 'Unknown coupon', code: 'NOT_FOUND' });
      const { reason } = await this.state(tx, p, h, now);
      if (reason) throw new ConflictException({ message: `Coupon cannot be used: ${reason}`, code: reason });
      if (phoneMatches === false) throw new ConflictException({ message: 'The phone number does not match this member', code: 'PHONE_MISMATCH' });
      const r = await tx.partnerRedemption.create({
        data: {
          partner: p.id,
          couponCode: code,
          couponType: h.type,
          membershipId: h.type === 'MEMBERSHIP' ? h.m.id : null,
          perkId: h.type === 'MASTERCLASS' ? h.perk.id : null,
          userId: this.userOf(h),
          orderRef,
          note: dto.note?.slice(0, 500) ?? null,
        },
      });
      if (h.type === 'MASTERCLASS') {
        await tx.athletePerk.update({ where: { id: h.perk.id }, data: { status: 'DELIVERED', deliveredAt: now, deliveredByName: p.name, note: `${p.name} order ${orderRef}` } });
      }
      return { ...this.redemptionView(p, r), replayed: false };
    });
  }

  /** FGSN cancelled or refunded its order: the redemption is undone and a masterclass coupon is usable again. */
  async cancel(p: Partner, orderRef: string) {
    return this.prisma.$transaction(async (tx) => {
      const r = await tx.partnerRedemption.findUnique({ where: { partner_orderRef: { partner: p.id, orderRef: orderRef.trim() } } });
      if (!r) throw new ConflictException({ message: 'No redemption with this orderRef', code: 'NOT_FOUND' });
      if (r.cancelledAt) return { ...this.redemptionView(p, r), replayed: true };
      const now = new Date();
      const done = await tx.partnerRedemption.update({ where: { id: r.id }, data: { cancelledAt: now } });
      if (r.perkId) {
        await tx.athletePerk.updateMany({
          where: { id: r.perkId, status: 'DELIVERED', deliveredByName: p.name },
          data: { status: 'UNLOCKED', deliveredAt: null, deliveredByName: null, note: `${p.name} order ${r.orderRef} cancelled` },
        });
        await this.enqueuePerk(tx, r.perkId);
      }
      return { ...this.redemptionView(p, done), replayed: false };
    });
  }

  private redemptionView(p: Partner, r: { id: string; couponCode: string; couponType: string; orderRef: string; userId: string; redeemedAt: Date; cancelledAt: Date | null }) {
    return { redemptionId: r.id, code: r.couponCode, type: r.couponType, orderRef: r.orderRef, memberRef: memberRef(p.id, r.userId), redeemedAt: r.redeemedAt, cancelledAt: r.cancelledAt };
  }

  // ---------------------------------------------------------------- feeds (oldest change first, keyset paging)

  async members(p: Partner, q: { updatedSince?: string; cursor?: string; limit: number }) {
    const c = decodeCursor(q.cursor);
    const since = q.updatedSince ? new Date(q.updatedSince) : null;
    const rows = await this.prisma.membership.findMany({
      where: {
        couponCode: { not: null },
        status: { not: 'PENDING' },
        ...(c ? { OR: [{ updatedAt: { gt: c.at } }, { updatedAt: c.at, id: { gt: c.id } }] } : since ? { updatedAt: { gt: since } } : {}),
      },
      orderBy: [{ updatedAt: 'asc' }, { id: 'asc' }],
      take: q.limit,
    });
    const now = new Date();
    const last = rows[rows.length - 1];
    return {
      items: rows.map((m) => ({ memberRef: memberRef(p.id, m.userId), couponCode: m.couponCode, status: membershipStatus(m, now), validFrom: m.startsAt, validUntil: m.endsAt, updatedAt: m.updatedAt })),
      nextCursor: rows.length === q.limit && last ? encodeCursor(last.updatedAt, last.id) : null,
    };
  }

  async masterclassCoupons(p: Partner, q: { updatedSince?: string; cursor?: string; limit: number }) {
    const c = decodeCursor(q.cursor);
    const since = q.updatedSince ? new Date(q.updatedSince) : null;
    const rows = await this.prisma.athletePerk.findMany({
      where: {
        kind: 'MASTERCLASS',
        couponCode: { not: null },
        ...(c ? { OR: [{ updatedAt: { gt: c.at } }, { updatedAt: c.at, id: { gt: c.id } }] } : since ? { updatedAt: { gt: since } } : {}),
      },
      orderBy: [{ updatedAt: 'asc' }, { id: 'asc' }],
      take: q.limit,
    });
    const last = rows[rows.length - 1];
    return {
      items: rows.map((x) => ({ memberRef: memberRef(p.id, x.userId), couponCode: x.couponCode, status: perkStatus(x), unlockedAt: x.unlockedAt, updatedAt: x.updatedAt })),
      nextCursor: rows.length === q.limit && last ? encodeCursor(last.updatedAt, last.id) : null,
    };
  }

  // ---------------------------------------------------------------- webhooks

  private async enqueue(tx: Tx, event: string, data: Record<string, unknown>) {
    const p = this.fgsn();
    if (!p?.webhookUrl) return;
    const id = randomUUID();
    await tx.partnerWebhook.create({ data: { id, partner: p.id, event, payload: { id, type: event, createdAt: new Date().toISOString(), data } as Prisma.InputJsonValue } });
  }

  /** A membership was paid, refunded or ran out (called inside the same transaction). */
  async enqueueMembership(tx: Tx, membershipId: string) {
    const p = this.fgsn();
    if (!p?.webhookUrl) return;
    const m = await tx.membership.findUnique({ where: { id: membershipId } });
    if (!m?.couponCode) return;
    await this.enqueue(tx, 'membership.updated', {
      memberRef: memberRef(p.id, m.userId),
      couponCode: m.couponCode,
      status: membershipStatus(m, new Date()),
      validFrom: m.startsAt,
      validUntil: m.endsAt,
    });
  }

  /** A masterclass coupon was unlocked, revoked, or became usable again. */
  async enqueuePerk(tx: Tx, perkId: string) {
    const p = this.fgsn();
    if (!p?.webhookUrl) return;
    const x = await tx.athletePerk.findUnique({ where: { id: perkId } });
    if (!x?.couponCode || x.kind !== 'MASTERCLASS') return;
    await this.enqueue(tx, 'masterclass_coupon.updated', { memberRef: memberRef(p.id, x.userId), couponCode: x.couponCode, status: perkStatus(x), unlockedAt: x.unlockedAt });
  }

  /** Sends due webhooks, oldest first (every 30 seconds, one replica at a time). */
  @Cron('*/30 * * * * *')
  async deliver() {
    const p = this.fgsn();
    if (!p?.webhookUrl || this.sending) return;
    this.sending = true;
    try {
      await this.redis.withLock('partner-webhooks', 120_000, async () => {
        const due = await this.prisma.partnerWebhook.findMany({ where: { partner: p.id, status: 'PENDING', nextAttemptAt: { lte: new Date() } }, orderBy: { createdAt: 'asc' }, take: 25 });
        for (const w of due) await this.send(p, w);
      });
    } catch (e) {
      this.logger.warn(`Partner webhooks: ${(e as Error).message}`);
    } finally {
      this.sending = false;
    }
  }

  private async send(p: Partner, w: { id: string; event: string; payload: Prisma.JsonValue; attempts: number }) {
    const url = new URL(p.webhookUrl!);
    const body = JSON.stringify(w.payload);
    const ts = String(Math.floor(Date.now() / 1000));
    const nonce = randomBytes(16).toString('hex');
    let error: string | null = null;
    try {
      const res = await fetch(url, {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          'user-agent': 'ACI-Partner-Webhooks/1',
          'x-aci-key-id': p.keyId,
          'x-aci-timestamp': ts,
          'x-aci-nonce': nonce,
          'x-aci-signature': sign(p.secret, ts, nonce, 'POST', url.pathname + url.search, body),
          'x-aci-event-id': w.id,
          'x-aci-event-type': w.event,
        },
        body,
        redirect: 'error',
        signal: AbortSignal.timeout(10_000),
      });
      if (!res.ok) error = `HTTP ${res.status}`;
    } catch (e) {
      error = (e as Error).message;
    }
    const attempts = w.attempts + 1;
    if (!error) {
      await this.prisma.partnerWebhook.update({ where: { id: w.id }, data: { status: 'SENT', attempts, sentAt: new Date(), lastError: null } });
      return;
    }
    const gaveUp = attempts >= WEBHOOK_MAX_ATTEMPTS;
    if (gaveUp) this.logger.warn(`Partner webhook ${w.id} (${w.event}) failed ${attempts} times: ${error}`);
    await this.prisma.partnerWebhook.update({
      where: { id: w.id },
      data: { status: gaveUp ? 'FAILED' : 'PENDING', attempts, lastError: error.slice(0, 500), nextAttemptAt: new Date(Date.now() + backoffMs(attempts)) },
    });
  }
}
