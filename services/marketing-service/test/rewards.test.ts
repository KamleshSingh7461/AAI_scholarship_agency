// Unit tests for membership, ACI Coins and employee-points rules. Run: npm test -w @aci/marketing-service
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  addMonths,
  boostCredits,
  coinsForReferral,
  DEFAULT_SETTINGS,
  nextReferralReward,
  normalizeSettings,
  parentBonus,
  planSpend,
  priceWithGst,
  referralCoinsTotal,
  unlockedPerks,
} from '../src/rewards.ts';

const ref = DEFAULT_SETTINGS.athleteReferral;

describe('athlete referral coins', () => {
  it('matches the reward table', () => {
    const table: [number, number][] = [
      [0, 0],
      [1, 0],
      [2, 0],
      [3, 1000],
      [4, 1000],
      [5, 1500],
      [6, 1700],
      [7, 1900],
      [8, 2100],
      [10, 2500],
    ];
    for (const [n, total] of table) assert.equal(referralCoinsTotal(n, ref), total, `${n} referrals`);
  });
  it('pays per milestone', () => {
    assert.deepEqual([1, 2, 3, 4, 5, 6, 7].map((n) => coinsForReferral(n, ref)), [0, 0, 1000, 0, 500, 200, 200]);
  });
  it('tells the next reward', () => {
    assert.deepEqual(nextReferralReward(0, ref), { at: 3, coins: 1000 });
    assert.deepEqual(nextReferralReward(3, ref), { at: 5, coins: 500 });
    assert.deepEqual(nextReferralReward(5, ref), { at: 6, coins: 200 });
  });
  it('gives the referrer 25% of a referred athlete’s referral coins, rounded down', () => {
    assert.equal(parentBonus(1000, 25), 250);
    assert.equal(parentBonus(500, 25), 125);
    assert.equal(parentBonus(200, 25), 50);
    assert.equal(parentBonus(199, 25), 49);
  });
});

describe('settings', () => {
  it('fills defaults and clamps', () => {
    const s = normalizeSettings({ membership: { priceInr: -5, couponPrefix: 'fg sn!' }, limits: { nonMemberUniversities: null }, athleteReferral: { tiers: [{ at: 5, coins: 500 }, { at: 3, coins: 1000 }, { at: 3, coins: 9 }] } });
    assert.equal(s.membership.priceInr, 1);
    assert.equal(s.membership.couponPrefix, 'FGSN');
    assert.equal(s.limits.nonMemberUniversities, null);
    assert.equal(s.limits.nonMemberOpenApplications, 3);
    assert.deepEqual(s.athleteReferral.tiers, [{ at: 3, coins: 1000 }, { at: 5, coins: 500 }]);
    assert.deepEqual(normalizeSettings(undefined), DEFAULT_SETTINGS);
  });
});

describe('membership price', () => {
  it('splits GST out of an inclusive price', () => {
    assert.deepEqual(priceWithGst(995, 1800), { amountMinor: 99500, taxMinor: 15178 });
    assert.deepEqual(priceWithGst(995, 0), { amountMinor: 99500, taxMinor: 0 });
  });
  it('adds a year, clamping month ends', () => {
    assert.equal(addMonths(new Date('2026-12-03T10:00:00Z'), 12).toISOString(), '2027-12-03T10:00:00.000Z');
    assert.equal(addMonths(new Date('2027-01-31T00:00:00Z'), 1).toISOString(), '2027-02-28T00:00:00.000Z');
  });
});

describe('spending coins', () => {
  const d = (s: string) => new Date(s);
  const lots = [
    { id: 'never', remaining: 100, expiresAt: null, createdAt: d('2026-01-01') },
    { id: 'late', remaining: 50, expiresAt: d('2026-06-01'), createdAt: d('2026-03-01') },
    { id: 'soon', remaining: 30, expiresAt: d('2026-04-01'), createdAt: d('2026-01-01') },
  ];
  it('uses the soonest-expiring coins first', () => {
    assert.deepEqual(planSpend(lots, 60), { take: [{ id: 'soon', amount: 30 }, { id: 'late', amount: 30 }], short: 0 });
  });
  it('reports a shortfall', () => {
    assert.equal(planSpend(lots, 500).short, 320);
  });
});

describe('member referral boosts', () => {
  const total = (signups: number, members: number) => boostCredits(signups, members, ref).reduce((a, b) => a + b.coins, 0);
  it('pays nothing extra until 3 referrals are members', () => {
    assert.equal(total(6, 2), 0);
  });
  it('3 members: the 1,000 step becomes 3,000 (+2,000)', () => {
    assert.deepEqual(boostCredits(4, 3, ref).map((b) => [b.key, b.coins]), [['3', 2000]]);
  });
  it('5 members: the 500 step becomes 2,500 (+2,000 more)', () => {
    assert.equal(total(5, 5), 4000);
  });
  it('10 members: every referral after the 5th pays 2,000 instead of 200', () => {
    // 10 sign-ups, all members: +2,000 (3) +2,000 (5) + 5 x 1,800 (6..10)
    assert.equal(total(10, 10), 2000 + 2000 + 5 * 1800);
    assert.equal(boostCredits(12, 10, ref).filter((b) => Number(b.key) > 5).length, 7);
  });
  it('base coins plus boosts match the advertised amounts', () => {
    assert.equal(referralCoinsTotal(3, ref) + total(3, 3), 3000);
    assert.equal(referralCoinsTotal(5, ref) + total(5, 5), 3000 + 2500);
  });
  it('unlocks the perks at 3, 5 and 10 members', () => {
    assert.deepEqual(unlockedPerks(2, ref), []);
    assert.deepEqual(unlockedPerks(5, ref), [
      { milestone: 3, kind: 'MASTERCLASS' },
      { milestone: 5, kind: 'MASTERCLASS' },
    ]);
    assert.deepEqual(unlockedPerks(10, ref).map((p) => p.kind), ['MASTERCLASS', 'MASTERCLASS', 'GOODIE_BAG', 'ELITE_BADGE']);
  });
  it('settings without boosts get the defaults; bad rules are dropped', () => {
    assert.equal(normalizeSettings({ athleteReferral: { tiers: ref.tiers } }).athleteReferral.memberBoosts.length, 3);
    const n = normalizeSettings({ athleteReferral: { memberBoosts: [{ members: 3, step: 4, multiplier: 3, perks: ['MASTERCLASS', 'CAR'] }, { members: 2, step: 3, multiplier: 2, perks: ['CAR'] }] } });
    assert.deepEqual(n.athleteReferral.memberBoosts, [{ members: 2, step: 3, multiplier: 2, perks: [] }]);
  });
});
