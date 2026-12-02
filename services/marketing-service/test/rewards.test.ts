// Unit tests for membership, ACI Coins and employee-points rules. Run: npm test -w @aci/marketing-service
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  addMonths,
  coinsForReferral,
  DEFAULT_SETTINGS,
  nextReferralReward,
  normalizeSettings,
  parentBonus,
  planSpend,
  priceWithGst,
  referralCoinsTotal,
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
