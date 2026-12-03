import { BadRequestException, Injectable, Logger, OnApplicationBootstrap } from '@nestjs/common';
import { Cron } from '@nestjs/schedule';
import { AuditService, InternalHttpClient, type AuthUser } from '@aci/nest-common';
import { Prisma } from './generated/prisma';
import { PartnerService } from './partner.service';
import { PrismaService } from './prisma.service';
import { boostCredits, coinsForReferral, normalizeSettings, parentBonus, planSpend, randomCode, unlockedPerks, type ProgramSettings } from './rewards';

type Tx = Prisma.TransactionClient;
type Db = Tx | PrismaService;

const SETTINGS_KEY = 'program';

/** Coin entry kinds. */
export const COIN = {
  WELCOME: 'MEMBERSHIP_WELCOME',
  REFERRAL: 'REFERRAL',
  BONUS: 'REFERRAL_BONUS',
  /** Extra coins when the athletes they referred buy the membership (3x, 5x, 10x a referral step). */
  BOOST: 'REFERRAL_BOOST',
  ADMIN_CREDIT: 'ADMIN_CREDIT',
  ADMIN_DEBIT: 'ADMIN_DEBIT',
  EXPIRED: 'EXPIRED',
  REDEEMED: 'REDEEMED',
  REVERSAL: 'REVERSAL',
} as const;

/** Memberships that were paid for (and not refunded) count as "bought". */
export const PAID_MEMBERSHIP = ['ACTIVE', 'EXPIRED'];

/**
 * ACI Coins (athletes) and employee points (staff), kept strictly apart.
 *
 * Rewards are never "fired" once: `settleAthlete` / `settleEmployeePoints` work out everything a person is owed
 * from the current facts and insert what is missing. Each reward has a unique key, so running them again (on every
 * related event, or by an admin) can never pay twice. Every reward waits for the profile it depends on to be complete.
 */
@Injectable()
export class RewardsService implements OnApplicationBootstrap {
  private readonly logger = new Logger(RewardsService.name);
  private cache: { at: number; value: ProgramSettings } | null = null;

  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly http: InternalHttpClient,
    private readonly partners: PartnerService,
  ) {}

  // ---------------------------------------------------------------- settings

  async settings(db: Db = this.prisma): Promise<ProgramSettings> {
    if (db === this.prisma && this.cache && Date.now() - this.cache.at < 30_000) return this.cache.value;
    const row = await db.programSetting.findUnique({ where: { key: SETTINGS_KEY } });
    const value = normalizeSettings(row?.value);
    if (db === this.prisma) this.cache = { at: Date.now(), value };
    return value;
  }

  async saveSettings(input: unknown, user: AuthUser, ip?: string) {
    const before = await this.settings();
    const value = normalizeSettings(input);
    await this.prisma.$transaction(async (tx) => {
      await tx.programSetting.upsert({
        where: { key: SETTINGS_KEY },
        update: { value: value as any, updatedById: user.id, updatedByName: user.name ?? null },
        create: { key: SETTINGS_KEY, value: value as any, updatedById: user.id, updatedByName: user.name ?? null },
      });
      await this.audit.log(user, { action: 'rewards.settings.update', entityType: 'ProgramSetting', entityId: SETTINGS_KEY, before, after: value, ip }, tx);
    });
    this.cache = null;
    return value;
  }

  // ---------------------------------------------------------------- profile completion (the gate for every reward)

  async markCompleted(tx: Tx, userId: string, at: Date) {
    await tx.profileCompletion.upsert({ where: { userId }, update: {}, create: { userId, completedAt: at } });
  }

  private async completedAt(db: Db, userId: string): Promise<Date | null> {
    return (await db.profileCompletion.findUnique({ where: { userId } }))?.completedAt ?? null;
  }

  /** Profiles submitted before this service recorded completions are copied from athlete-service once at start-up. */
  async onApplicationBootstrap() {
    setTimeout(() => void this.syncCompletions().catch((err) => this.logger.warn(`profile completion sync skipped: ${(err as Error).message}`)), 15_000);
  }

  async syncCompletions() {
    const rows = await this.http.get<{ userId: string; submittedAt: string }[]>('athlete', '/internal/athletes/completions');
    if (!rows.length) return 0;
    const res = await this.prisma.profileCompletion.createMany({ data: rows.map((r) => ({ userId: r.userId, completedAt: new Date(r.submittedAt) })), skipDuplicates: true });
    if (res.count) this.logger.log(`Recorded ${res.count} earlier profile completions`);
    return res.count;
  }

  // ---------------------------------------------------------------- coin ledger

  /** Adds a credit once (by dedupeKey). Returns true when it was new. */
  async credit(
    tx: Tx,
    e: { userId: string; kind: string; amount: number; dedupeKey: string; refType?: string; refId?: string; note?: string; by?: AuthUser | null; expiryDays?: number },
  ): Promise<boolean> {
    if (e.amount <= 0) return false;
    const days = e.expiryDays ?? (await this.settings(tx)).coins.expiryDays;
    const now = new Date();
    const res = await tx.coinEntry.createMany({
      data: [
        {
          userId: e.userId,
          kind: e.kind,
          amount: e.amount,
          remaining: e.amount,
          expiresAt: days > 0 ? new Date(now.getTime() + days * 86_400_000) : null,
          dedupeKey: e.dedupeKey,
          refType: e.refType ?? null,
          refId: e.refId ?? null,
          note: e.note ?? null,
          createdById: e.by?.id ?? null,
          createdByName: e.by?.name ?? null,
        },
      ],
      skipDuplicates: true,
    });
    return res.count === 1;
  }

  /**
   * Takes coins away (admin debit, redemption, reversal), from the soonest-expiring credits first.
   * With `partial`, takes what is there (reversals); otherwise refuses when the balance is short.
   */
  async debit(
    tx: Tx,
    e: { userId: string; kind: string; amount: number; dedupeKey: string; refType?: string; refId?: string; note?: string; by?: AuthUser | null; partial?: boolean },
  ): Promise<number> {
    if (e.amount <= 0) return 0;
    if (await tx.coinEntry.findUnique({ where: { dedupeKey: e.dedupeKey } })) return 0;
    const lots: { id: string; remaining: number; expiresAt: Date | null; createdAt: Date }[] = await tx.$queryRaw`
      SELECT id, remaining, expires_at AS "expiresAt", created_at AS "createdAt" FROM coin_entries
      WHERE user_id = ${e.userId}::uuid AND remaining > 0 AND (expires_at IS NULL OR expires_at > now())
      FOR UPDATE`;
    const plan = planSpend(lots, e.amount);
    if (plan.short && !e.partial) {
      throw new BadRequestException({ message: `Only ${(e.amount - plan.short).toLocaleString('en-IN')} coins available`, code: 'NOT_ENOUGH_COINS' });
    }
    const taken = e.amount - plan.short;
    if (!taken) return 0;
    for (const t of plan.take) await tx.coinEntry.update({ where: { id: t.id }, data: { remaining: { decrement: t.amount } } });
    await tx.coinEntry.create({
      data: {
        userId: e.userId,
        kind: e.kind,
        amount: -taken,
        dedupeKey: e.dedupeKey,
        refType: e.refType ?? null,
        refId: e.refId ?? null,
        note: e.note ?? null,
        createdById: e.by?.id ?? null,
        createdByName: e.by?.name ?? null,
      },
    });
    return taken;
  }

  /** Spendable coins (unspent, unexpired). */
  async balance(userId: string, db: Db = this.prisma) {
    const now = new Date();
    const [spendable, soon] = await Promise.all([
      db.coinEntry.aggregate({ where: { userId, remaining: { gt: 0 }, OR: [{ expiresAt: null }, { expiresAt: { gt: now } }] }, _sum: { remaining: true } }),
      db.coinEntry.findFirst({
        where: { userId, remaining: { gt: 0 }, expiresAt: { gt: now } },
        orderBy: { expiresAt: 'asc' },
        select: { expiresAt: true },
      }),
    ]);
    const nextExpiry = soon?.expiresAt
      ? {
          at: soon.expiresAt,
          coins:
            (await db.coinEntry.aggregate({ where: { userId, remaining: { gt: 0 }, expiresAt: soon.expiresAt }, _sum: { remaining: true } }))._sum.remaining ?? 0,
        }
      : null;
    return { balance: spendable._sum.remaining ?? 0, nextExpiry };
  }

  /** Writes off coins past their expiry date (hourly). */
  @Cron('0 7 * * * *')
  async expireDue() {
    const due = await this.prisma.coinEntry.findMany({ where: { remaining: { gt: 0 }, expiresAt: { lte: new Date() } }, select: { id: true }, take: 500 });
    for (const lot of due) {
      await this.prisma
        .$transaction(async (tx) => {
          const [l] = await tx.$queryRaw<{ id: string; user_id: string; remaining: number }[]>`
            SELECT id, user_id, remaining FROM coin_entries WHERE id = ${lot.id}::uuid AND remaining > 0 FOR UPDATE`;
          if (!l) return;
          await tx.coinEntry.update({ where: { id: l.id }, data: { remaining: 0 } });
          await tx.coinEntry.create({ data: { userId: l.user_id, kind: COIN.EXPIRED, amount: -l.remaining, dedupeKey: `expire:${l.id}`, refType: 'COIN_ENTRY', refId: l.id } });
        })
        .catch((err) => this.logger.warn(`coin expiry ${lot.id} failed: ${(err as Error).message}`));
    }
  }

  // ---------------------------------------------------------------- who referred whom

  /** The athlete code an athlete owns, if any. */
  athleteCode(db: Db, userId: string) {
    return db.referralCode.findFirst({ where: { ownerType: 'ATHLETE', ownerUserId: userId } });
  }

  /** Who referred this athlete: the code (employee or athlete) and its owner. */
  async referrerOf(db: Db, userId: string) {
    const r = await db.referral.findUnique({ where: { userId }, include: { code: true } });
    return r?.code ? { referral: r, code: r.code } : null;
  }

  /** Athletes this athlete referred who count: not held/rejected and profile complete, oldest completion first. */
  async qualifiedReferrals(db: Db, codeId: string) {
    const rows: { userId: string; completedAt: Date }[] = await db.$queryRaw`
      SELECT r.user_id AS "userId", p.completed_at AS "completedAt"
      FROM referrals r JOIN profile_completions p ON p.user_id = r.user_id
      WHERE r.code_id = ${codeId}::uuid AND r.review = 'OK'
      ORDER BY p.completed_at, r.user_id`;
    return rows;
  }

  // ---------------------------------------------------------------- settle

  /**
   * Everything this athlete is owed in ACI Coins, inserted if missing:
   *   - membership welcome (once per athlete, again after a refunded membership is bought anew),
   *   - referral milestones for athletes they referred,
   *   - the bonus share of the referral coins earned by athletes they referred.
   * Nothing is paid while their own profile is incomplete. Also settles their referrer's bonus.
   */
  /**
   * The athlete's membership welcome credits (welcome:<user>, then welcome:<user>#2, ...) and whether each was taken
   * back by a refund (a reverse:<key> entry, written even when the coins were already used or expired).
   */
  async welcomeCredits(tx: Tx, userId: string): Promise<{ dedupeKey: string; amount: number; reversed: boolean }[]> {
    const base = `welcome:${userId}`;
    const rows = await tx.coinEntry.findMany({
      where: { userId, OR: [{ dedupeKey: base }, { dedupeKey: { startsWith: `${base}#` } }, { dedupeKey: `reverse:${base}` }, { dedupeKey: { startsWith: `reverse:${base}#` } }] },
      select: { dedupeKey: true, amount: true },
    });
    const reversed = new Set(rows.filter((r) => r.dedupeKey.startsWith('reverse:')).map((r) => r.dedupeKey.slice('reverse:'.length)));
    return rows.filter((r) => !r.dedupeKey.startsWith('reverse:')).map((r) => ({ dedupeKey: r.dedupeKey, amount: r.amount, reversed: reversed.has(r.dedupeKey) }));
  }

  async settleAthlete(tx: Tx, userId: string, depth = 0): Promise<void> {
    const s = await this.settings(tx);
    if (await this.completedAt(tx, userId)) {
      // Membership welcome.
      const paid = await tx.membership.findFirst({ where: { userId, status: { in: PAID_MEMBERSHIP } }, orderBy: { paidAt: 'desc' } });
      if (paid && s.membership.welcomeCoins > 0) {
        const welcomes = await this.welcomeCredits(tx, userId);
        // Owed when they have none, or every earlier one was taken back by a refund (bought again after a refund).
        if (welcomes.every((w) => w.reversed)) {
          const dedupeKey = welcomes.length ? `welcome:${userId}#${welcomes.length + 1}` : `welcome:${userId}`;
          await this.credit(tx, { userId, kind: COIN.WELCOME, amount: s.membership.welcomeCoins, dedupeKey, refType: 'MEMBERSHIP', refId: paid.id, note: 'Membership welcome reward' });
        }
      }

      // Their own referral milestones.
      const code = await this.athleteCode(tx, userId);
      if (code && s.athleteReferral.enabled) {
        const done = await this.qualifiedReferrals(tx, code.id);
        for (let k = 1; k <= done.length; k++) {
          const coins = coinsForReferral(k, s.athleteReferral);
          if (coins > 0) {
            await this.credit(tx, {
              userId,
              kind: COIN.REFERRAL,
              amount: coins,
              dedupeKey: `ref:${userId}:${k}`,
              refType: 'ATHLETE',
              refId: done[k - 1].userId,
              note: `${k} athletes referred`,
            });
          }
        }

        // Member referrals: multiplied steps and perks (masterclass coupon, goodie bag, Elite badge).
        const members = await this.memberReferrals(tx, done.map((d) => d.userId));
        await this.settleBoosts(tx, userId, done.length, members, s);
        await this.settlePerks(tx, userId, members, s);

        // Bonus: a share of what the athletes they referred earn from their own referrals.
        if (s.athleteReferral.parentBonusPct > 0) {
          const children = await tx.referral.findMany({ where: { codeId: code.id, review: 'OK' }, select: { userId: true } });
          if (children.length) {
            const earned = await tx.coinEntry.findMany({ where: { userId: { in: children.map((c) => c.userId) }, kind: COIN.REFERRAL }, select: { userId: true, amount: true, dedupeKey: true } });
            for (const e of earned) {
              const bonus = parentBonus(e.amount, s.athleteReferral.parentBonusPct);
              const n = e.dedupeKey.split(':')[2];
              await this.credit(tx, {
                userId,
                kind: COIN.BONUS,
                amount: bonus,
                dedupeKey: `bonus:${e.userId}:${n}`,
                refType: 'ATHLETE',
                refId: e.userId,
                note: `${s.athleteReferral.parentBonusPct}% of coins earned by an athlete you referred`,
              });
            }
          }
        }
      }
    }

    // Up the chain: C completes → B (who referred C) may reach a milestone → A (who referred B) gets the bonus share.
    // Two levels is all the rules need (the bonus is one level deep).
    if (depth < 2) {
      const ref = await this.referrerOf(tx, userId);
      if (ref?.code.ownerType === 'ATHLETE' && ref.code.ownerUserId && ref.code.ownerUserId !== userId) await this.settleAthlete(tx, ref.code.ownerUserId, depth + 1);
      if (depth === 0 && ref?.code.ownerType === 'EMPLOYEE') await this.settleEmployeePoints(tx, userId);
    }
  }

  /** How many of these (counted) referred athletes bought the membership and kept it (not refunded). */
  async memberReferrals(db: Db, userIds: string[]): Promise<number> {
    if (!userIds.length) return 0;
    const rows = await db.membership.findMany({ where: { userId: { in: userIds }, status: { in: PAID_MEMBERSHIP } }, distinct: ['userId'], select: { userId: true } });
    return rows.length;
  }

  /**
   * Extra coins for member referrals. Credits are keyed boost:<user>:<step>#<n>; when the athlete no longer qualifies
   * (a referred member was refunded or held) the unspent coins are taken back, and paid again under the next <n> if
   * they qualify again later.
   */
  private async settleBoosts(tx: Tx, userId: string, signups: number, members: number, s: ProgramSettings) {
    const prefix = `boost:${userId}:`;
    const owed = new Map(boostCredits(signups, members, s.athleteReferral).map((o) => [o.key, o]));
    const rows = await tx.coinEntry.findMany({
      where: { userId, OR: [{ dedupeKey: { startsWith: prefix } }, { dedupeKey: { startsWith: `reverse:${prefix}` } }] },
      select: { dedupeKey: true, amount: true },
    });
    const reversed = new Set(rows.filter((r) => r.dedupeKey.startsWith('reverse:')).map((r) => r.dedupeKey.slice('reverse:'.length)));
    const credits = rows.filter((r) => r.dedupeKey.startsWith(prefix));
    const keyOf = (dedupeKey: string) => dedupeKey.slice(prefix.length).split('#')[0];
    for (const [key, o] of owed) {
      const mine = credits.filter((c) => keyOf(c.dedupeKey) === key);
      if (mine.some((c) => !reversed.has(c.dedupeKey))) continue;
      await this.credit(tx, {
        userId,
        kind: COIN.BOOST,
        amount: o.coins,
        dedupeKey: `${prefix}${key}#${mine.length + 1}`,
        refType: 'REFERRAL_STEP',
        refId: key,
        note: `${o.multiplier}x reward for referral ${key}: ${o.members} athletes you referred became members`,
      });
    }
    for (const c of credits) {
      if (reversed.has(c.dedupeKey) || owed.has(keyOf(c.dedupeKey))) continue;
      await this.debit(tx, {
        userId,
        kind: COIN.REVERSAL,
        amount: c.amount,
        dedupeKey: `reverse:${c.dedupeKey}`,
        refType: 'REFERRAL_STEP',
        refId: keyOf(c.dedupeKey),
        note: 'Member referral reward taken back: a referred member was refunded or is on hold',
        partial: true,
      });
    }
  }

  /** Unlocks (or, before delivery, revokes) the member-referral perks. The Elite badge is "delivered" at once. */
  private async settlePerks(tx: Tx, userId: string, members: number, s: ProgramSettings) {
    const want = unlockedPerks(members, s.athleteReferral);
    const have = await tx.athletePerk.findMany({ where: { userId } });
    const now = new Date();
    // Masterclass coupons that changed go to FGSN as signed webhooks.
    const changed: string[] = [];
    for (const w of want) {
      const ex = have.find((h) => h.milestone === w.milestone && h.kind === w.kind);
      const badge = w.kind === 'ELITE_BADGE';
      if (!ex) {
        const couponCode = w.kind === 'MASTERCLASS' ? await this.newPerkCoupon(tx, `${s.membership.couponPrefix}MC`) : null;
        await tx.athletePerk.createMany({
          data: [{ userId, kind: w.kind, milestone: w.milestone, couponCode, status: badge ? 'DELIVERED' : 'UNLOCKED', deliveredAt: badge ? now : null }],
          skipDuplicates: true,
        });
        if (couponCode) {
          const made = await tx.athletePerk.findUnique({ where: { couponCode } });
          if (made) changed.push(made.id);
        }
      } else if (ex.status === 'REVOKED') {
        await tx.athletePerk.update({ where: { id: ex.id }, data: { status: badge ? 'DELIVERED' : 'UNLOCKED', revokedAt: null, unlockedAt: now, deliveredAt: badge ? now : null } });
        changed.push(ex.id);
      }
    }
    for (const h of have) {
      if (h.status === 'REVOKED' || want.some((w) => w.milestone === h.milestone && w.kind === h.kind)) continue;
      // A used coupon or a sent goodie bag stays; the badge reflects where they stand now.
      if (h.status === 'UNLOCKED' || h.kind === 'ELITE_BADGE') {
        await tx.athletePerk.update({ where: { id: h.id }, data: { status: 'REVOKED', revokedAt: now } });
        changed.push(h.id);
      }
    }
    for (const id of changed) await this.partners.enqueuePerk(tx, id);
  }

  private async newPerkCoupon(tx: Tx, prefix: string) {
    for (let i = 0; i < 10; i++) {
      const code = `${prefix}-${randomCode(8)}`;
      if (!(await tx.athletePerk.findUnique({ where: { couponCode: code } }))) return code;
    }
    throw new Error('Could not pick a unique masterclass coupon');
  }

  /** Points owed to the employee who referred this athlete (membership bought, admin fee paid), once each. */
  async settleEmployeePoints(tx: Tx, athleteUserId: string): Promise<void> {
    const ref = await this.referrerOf(tx, athleteUserId);
    if (!ref || ref.code.ownerType !== 'EMPLOYEE' || ref.referral.review !== 'OK') return;
    const completed = await this.completedAt(tx, athleteUserId);
    if (!completed) return;
    const s = await this.settings(tx);
    const later = (d: Date) => (d > completed ? d : completed);

    const m = await tx.membership.findFirst({ where: { userId: athleteUserId, status: { in: PAID_MEMBERSHIP } }, orderBy: { paidAt: 'asc' } });
    if (m?.paidAt && s.employeePoints.membership > 0) {
      const prev = await tx.employeePoints.findUnique({ where: { kind_athleteUserId: { kind: 'MEMBERSHIP', athleteUserId } } });
      if (!prev) {
        await tx.employeePoints.createMany({
          data: [{ codeId: ref.code.id, athleteUserId, kind: 'MEMBERSHIP', points: s.employeePoints.membership, sourceId: m.id, earnedAt: later(m.paidAt) }],
          skipDuplicates: true,
        });
      } else if (prev.reversedAt && prev.sourceId !== m.id) {
        // Refunded earlier and bought again: the employee earns the points again, in the month of the new purchase.
        await tx.employeePoints.update({
          where: { id: prev.id },
          data: { codeId: ref.code.id, points: s.employeePoints.membership, sourceId: m.id, earnedAt: later(m.paidAt), reversedAt: null, reverseReason: null },
        });
      }
    }
    const fee = await tx.conversion.findFirst({ where: { userId: athleteUserId, type: 'ADMIN_FEE_PAID' }, orderBy: { occurredAt: 'asc' } });
    if (fee && s.employeePoints.adminFee > 0) {
      await tx.employeePoints.createMany({
        data: [{ codeId: ref.code.id, athleteUserId, kind: 'ADMIN_FEE', points: s.employeePoints.adminFee, sourceId: fee.referenceId, earnedAt: later(fee.occurredAt) }],
        skipDuplicates: true,
      });
    }
  }

  /** Runs both settles for an athlete in their own transaction (admin "recheck", after reviews). */
  settleNow(userId: string) {
    return this.prisma.$transaction(async (tx) => {
      await this.settleAthlete(tx, userId);
      await this.settleEmployeePoints(tx, userId);
    });
  }
}
