// Pure rules for membership, ACI Coins and employee points (no I/O, unit-tested in test/rewards.test.ts).
import { randomInt } from 'node:crypto';

export interface ReferralTier {
  /** The n-th successful referral that earns this… */
  at: number;
  /** …number of coins. */
  coins: number;
}

/** Prizes for referring athletes who become members. */
export type PerkKind = 'MASTERCLASS' | 'GOODIE_BAG' | 'ELITE_BADGE';
export const PERK_KINDS: PerkKind[] = ['MASTERCLASS', 'GOODIE_BAG', 'ELITE_BADGE'];

/**
 * When `members` of an athlete's counted referrals have bought the membership, one referral step pays
 * `multiplier` times its coins (the extra is credited on top), and the perks unlock.
 */
export interface MemberBoost {
  /** Referred athletes who are members (paid, not refunded, profile complete). */
  members: number;
  /** The tier it multiplies (its `at`), or 0 = every referral after the last tier. */
  step: number;
  multiplier: number;
  perks: PerkKind[];
}

export interface ProgramSettings {
  membership: {
    /** Athletes can buy it (the page and the buy button are hidden when off). */
    enabled: boolean;
    /** Price in rupees, GST included. */
    priceInr: number;
    /** GST rate inside the price, in basis points (1800 = 18%). */
    gstBps: number;
    durationMonths: number;
    /** ACI Coins credited once per athlete, when they are a member and their profile is complete. */
    welcomeCoins: number;
    /** Start of the FGSN Learn coupon code issued with each membership, e.g. FGSN → FGSN-7K2QX9. */
    couponPrefix: string;
  };
  /** What athletes without a membership can do. null = no limit. */
  limits: {
    nonMemberUniversities: number | null;
    nonMemberOpenApplications: number | null;
  };
  athleteReferral: {
    enabled: boolean;
    /** Coins at fixed referral counts (e.g. 3rd → 1000, 5th → 500)… */
    tiers: ReferralTier[];
    /** …then this many coins for every referral after the last tier. */
    afterLastTier: number;
    /** % of a referred athlete's own referral coins that go to the athlete who referred them (one level). */
    parentBonusPct: number;
    /** Bigger rewards when the athletes they referred buy the membership. */
    memberBoosts: MemberBoost[];
  };
  employeePoints: {
    /** Per referred athlete who buys a membership (once per athlete). */
    membership: number;
    /** Per referred athlete who pays the admin fee (once per athlete). */
    adminFee: number;
  };
  coins: {
    /** Coins expire this many days after they are credited. 0 = never. */
    expiryDays: number;
  };
}

export const DEFAULT_SETTINGS: ProgramSettings = {
  membership: { enabled: true, priceInr: 995, gstBps: 1800, durationMonths: 12, welcomeCoins: 1000, couponPrefix: 'FGSN' },
  limits: { nonMemberUniversities: 2, nonMemberOpenApplications: 3 },
  athleteReferral: {
    enabled: true,
    tiers: [
      { at: 3, coins: 1000 },
      { at: 5, coins: 500 },
    ],
    afterLastTier: 200,
    parentBonusPct: 25,
    memberBoosts: [
      { members: 3, step: 3, multiplier: 3, perks: ['MASTERCLASS'] },
      { members: 5, step: 5, multiplier: 5, perks: ['MASTERCLASS'] },
      { members: 10, step: 0, multiplier: 10, perks: ['GOODIE_BAG', 'ELITE_BADGE'] },
    ],
  },
  employeePoints: { membership: 100, adminFee: 500 },
  coins: { expiryDays: 90 },
};

const int = (v: unknown, min: number, max: number, fallback: number) => {
  const n = Number(v);
  return Number.isFinite(n) ? Math.min(max, Math.max(min, Math.round(n))) : fallback;
};
const limit = (v: unknown, fallback: number | null) => (v === null || v === '' ? null : v === undefined ? fallback : int(v, 0, 1000, fallback ?? 0));

/** Fills gaps with defaults and clamps every number, so stored settings can never break the rules. */
export function normalizeSettings(raw: unknown): ProgramSettings {
  const r = (raw && typeof raw === 'object' ? raw : {}) as Partial<Record<keyof ProgramSettings, any>>;
  const d = DEFAULT_SETTINGS;
  const m = r.membership ?? {};
  const l = r.limits ?? {};
  const a = r.athleteReferral ?? {};
  const e = r.employeePoints ?? {};
  const c = r.coins ?? {};
  const tiers: ReferralTier[] = (Array.isArray(a.tiers) ? a.tiers : d.athleteReferral.tiers)
    .map((t: any) => ({ at: int(t?.at, 1, 1000, 0), coins: int(t?.coins, 0, 1_000_000, 0) }))
    .filter((t: ReferralTier) => t.at > 0)
    .sort((x: ReferralTier, y: ReferralTier) => x.at - y.at)
    .filter((t: ReferralTier, i: number, all: ReferralTier[]) => i === 0 || all[i - 1].at !== t.at);
  return {
    membership: {
      enabled: typeof m.enabled === 'boolean' ? m.enabled : d.membership.enabled,
      priceInr: int(m.priceInr, 1, 1_000_000, d.membership.priceInr),
      gstBps: int(m.gstBps, 0, 5000, d.membership.gstBps),
      durationMonths: int(m.durationMonths, 1, 60, d.membership.durationMonths),
      welcomeCoins: int(m.welcomeCoins, 0, 1_000_000, d.membership.welcomeCoins),
      couponPrefix: (typeof m.couponPrefix === 'string' ? m.couponPrefix : d.membership.couponPrefix).toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 10) || 'FGSN',
    },
    limits: {
      nonMemberUniversities: limit(l.nonMemberUniversities, d.limits.nonMemberUniversities),
      nonMemberOpenApplications: limit(l.nonMemberOpenApplications, d.limits.nonMemberOpenApplications),
    },
    athleteReferral: {
      enabled: typeof a.enabled === 'boolean' ? a.enabled : d.athleteReferral.enabled,
      tiers,
      afterLastTier: int(a.afterLastTier, 0, 1_000_000, d.athleteReferral.afterLastTier),
      parentBonusPct: int(a.parentBonusPct, 0, 100, d.athleteReferral.parentBonusPct),
      memberBoosts: (Array.isArray(a.memberBoosts) ? a.memberBoosts : d.athleteReferral.memberBoosts)
        .map((b: any) => ({
          members: int(b?.members, 1, 1000, 0),
          step: int(b?.step, 0, 1000, -1),
          multiplier: int(b?.multiplier, 1, 100, 1),
          perks: (Array.isArray(b?.perks) ? b.perks : []).filter((k: unknown, i: number, all: unknown[]) => PERK_KINDS.includes(k as PerkKind) && all.indexOf(k) === i) as PerkKind[],
        }))
        // A step must be a tier (or 0 = after the last tier), and each step is boosted by one rule only.
        .filter((b: MemberBoost) => b.members > 0 && (b.step === 0 || tiers.some((t) => t.at === b.step)))
        .sort((x: MemberBoost, y: MemberBoost) => x.members - y.members)
        .filter((b: MemberBoost, i: number, all: MemberBoost[]) => all.findIndex((o) => o.step === b.step) === i),
    },
    employeePoints: {
      membership: int(e.membership, 0, 1_000_000, d.employeePoints.membership),
      adminFee: int(e.adminFee, 0, 1_000_000, d.employeePoints.adminFee),
    },
    coins: { expiryDays: int(c.expiryDays, 0, 3650, d.coins.expiryDays) },
  };
}

/** Coins earned by the n-th successful referral (1-based). */
export function coinsForReferral(n: number, s: ProgramSettings['athleteReferral']): number {
  if (n < 1) return 0;
  const tier = s.tiers.find((t) => t.at === n);
  if (tier) return tier.coins;
  const last = s.tiers.length ? s.tiers[s.tiers.length - 1].at : 0;
  return n > last ? s.afterLastTier : 0;
}

/** Total coins for n successful referrals. */
export function referralCoinsTotal(n: number, s: ProgramSettings['athleteReferral']): number {
  let total = 0;
  for (let k = 1; k <= n; k++) total += coinsForReferral(k, s);
  return total;
}

/** The next referral count that earns coins, and how many. */
export function nextReferralReward(n: number, s: ProgramSettings['athleteReferral']): { at: number; coins: number } | null {
  for (let k = n + 1; k <= n + 1000; k++) {
    const c = coinsForReferral(k, s);
    if (c > 0) return { at: k, coins: c };
  }
  return null;
}

/**
 * Extra coins owed for member referrals, by referral step: `signups` counted referrals, `members` of them members.
 * Keys are the referral number the extra belongs to (unique across rules).
 */
export function boostCredits(signups: number, members: number, s: ProgramSettings['athleteReferral']): { key: string; coins: number; multiplier: number; members: number }[] {
  const out: { key: string; coins: number; multiplier: number; members: number }[] = [];
  const last = s.tiers.length ? s.tiers[s.tiers.length - 1].at : 0;
  for (const b of s.memberBoosts) {
    if (members < b.members || b.multiplier <= 1) continue;
    if (b.step > 0) {
      const tier = s.tiers.find((t) => t.at === b.step);
      if (tier && tier.coins > 0 && signups >= b.step) out.push({ key: String(b.step), coins: tier.coins * (b.multiplier - 1), multiplier: b.multiplier, members: b.members });
    } else if (s.afterLastTier > 0) {
      for (let k = last + 1; k <= signups; k++) out.push({ key: String(k), coins: s.afterLastTier * (b.multiplier - 1), multiplier: b.multiplier, members: b.members });
    }
  }
  return out;
}

/** Perks unlocked with `members` member referrals: one of each kind per rule reached. */
export function unlockedPerks(members: number, s: ProgramSettings['athleteReferral']): { milestone: number; kind: PerkKind }[] {
  return s.memberBoosts.filter((b) => members >= b.members).flatMap((b) => b.perks.map((kind) => ({ milestone: b.members, kind })));
}

/** The referrer's share of a referred athlete's own referral coins (rounded down). */
export function parentBonus(coins: number, pct: number): number {
  return Math.floor((coins * pct) / 100);
}

/** Price incl. GST → amount and the GST inside it, in paise. */
export function priceWithGst(priceInr: number, gstBps: number): { amountMinor: number; taxMinor: number } {
  const amountMinor = Math.round(priceInr * 100);
  const taxMinor = Math.round((amountMinor * gstBps) / (10_000 + gstBps));
  return { amountMinor, taxMinor };
}

/** Adds whole months, keeping the day where the month allows it (31 Jan + 1 month = 28/29 Feb). */
export function addMonths(d: Date, months: number): Date {
  const out = new Date(d);
  const day = out.getUTCDate();
  out.setUTCDate(1);
  out.setUTCMonth(out.getUTCMonth() + months);
  const last = new Date(Date.UTC(out.getUTCFullYear(), out.getUTCMonth() + 1, 0)).getUTCDate();
  out.setUTCDate(Math.min(day, last));
  return out;
}

const ALPHABET = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ'; // no 0/O, 1/I

/** Random code part without look-alike characters. */
export function randomCode(len: number, rand?: () => number): string {
  let s = '';
  // Coupon and referral codes are redeemed by partners, so they must not be guessable: crypto randomness by default.
  for (let i = 0; i < len; i++) s += ALPHABET[rand ? Math.floor(rand() * ALPHABET.length) : randomInt(ALPHABET.length)];
  return s;
}

/** Spends `amount` coins from credits, soonest-expiring first (never-expiring last). Returns what to take from each. */
export function planSpend(lots: { id: string; remaining: number; expiresAt: Date | null; createdAt: Date }[], amount: number) {
  const order = [...lots]
    .filter((l) => l.remaining > 0)
    .sort((a, b) => (a.expiresAt?.getTime() ?? Infinity) - (b.expiresAt?.getTime() ?? Infinity) || a.createdAt.getTime() - b.createdAt.getTime());
  const take: { id: string; amount: number }[] = [];
  let left = amount;
  for (const l of order) {
    if (left <= 0) break;
    const t = Math.min(l.remaining, left);
    take.push({ id: l.id, amount: t });
    left -= t;
  }
  return { take, short: Math.max(0, left) };
}
