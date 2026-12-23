// Unit tests for retrying held-back messages, daily caps and auto-pause. Run: npm test -w @aci/notification-service (no network).
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { batchTime, daysNeeded, inRetryRound, inSendingHours, isEcosystemHold, isHardStop, isOptOutError, isPermanentCampaignError, isRefusal, parseDailyLimit, pauseReason, planRetry, retryDue, retryTimes, spread, tally } from '../src/delivery-guard.ts';

const H131049 = '131049 This message was not delivered to maintain healthy ecosystem engagement.';
// 2026-12-08 12:00 IST = 06:30 UTC
const noonIst = new Date('2026-12-08T06:30:00Z');

describe('Meta errors', () => {
  it('recognises 131049 from the webhook and from the send call', () => {
    assert.equal(isEcosystemHold(H131049), true);
    assert.equal(isEcosystemHold('Meta WhatsApp 400: {"error":{"code":131049,"message":"x"}}'), true);
    assert.equal(isEcosystemHold('131026 Message undeliverable'), false);
    assert.equal(isEcosystemHold(null), false);
  });
  it('counts spam / limit errors as refusals but not undeliverable numbers', () => {
    assert.equal(isRefusal(H131049), true);
    assert.equal(isRefusal('131048 Spam rate limit hit'), true);
    assert.equal(isRefusal('131026 Message undeliverable'), false);
    assert.equal(isRefusal('131050 User stopped marketing'), false);
    assert.equal(isHardStop('131048 Spam rate limit hit'), true);
    assert.equal(isHardStop('368 Temporarily blocked for policy violations'), true);
    assert.equal(isHardStop(H131049), false);
    assert.equal(isOptOutError('[meta-whatsapp] HTTP 400: {"error":{"code":131050}}'), true);
    assert.equal(isOptOutError(H131049), false);
    assert.equal(isPermanentCampaignError('[meta-whatsapp] HTTP 429: {"error":{"code":131048}}'), true);
    assert.equal(isPermanentCampaignError('[meta-whatsapp] HTTP 400: {"error":{"code":368}}'), true);
    assert.equal(isPermanentCampaignError('[meta-whatsapp] HTTP 429: {"error":{"code":131056}}'), false);
    assert.equal(isPermanentCampaignError('[meta-whatsapp] HTTP 500: temporary'), false);
  });
});

describe('auto-pause', () => {
  it('waits for enough results', () => {
    assert.equal(pauseReason({ results: 199, refused: 199, hardStops: 0 }), null);
  });
  it('keeps going at the share Meta normally holds back', () => {
    assert.equal(pauseReason({ results: 1000, refused: 390, hardStops: 0 }), null);
  });
  it('pauses when 60% or more are refused', () => {
    assert.equal(pauseReason({ results: 200, refused: 119, hardStops: 0 }), null);
    assert.match(pauseReason({ results: 200, refused: 120, hardStops: 0 }) ?? '', /refused 120 of 200/);
  });
  it('stops at once on a spam rate limit', () => {
    assert.match(pauseReason({ results: 3, refused: 1, hardStops: 1 }) ?? '', /spam rate limit/);
  });
  it('tallies grouped rows', () => {
    const s = tally([
      { status: 'SENT', delivery: 'delivered', reason: null, n: 60n },
      { status: 'SENT', delivery: 'failed', reason: H131049, n: 30n },
      { status: 'SENT', delivery: 'failed', reason: '131026 Message undeliverable', n: 5 },
      { status: 'FAILED', delivery: null, reason: '{"code":131048}', n: 1 },
    ]);
    assert.deepEqual(s, { results: 96, refused: 31, hardStops: 1 });
  });
});

describe('people per day', () => {
  it('reads a number, and empty or 0 as no limit', () => {
    assert.equal(parseDailyLimit(250), 250);
    assert.equal(parseDailyLimit('250'), 250);
    for (const none of [null, undefined, '', 0]) assert.equal(parseDailyLimit(none), null);
  });
  it('rejects anything outside 10 to 100,000', () => {
    for (const bad of [9, -5, 100_001, 'abc', NaN]) assert.equal(parseDailyLimit(bad), undefined);
  });
});

describe('daily cap', () => {
  it('sends everything now without a cap', () => {
    const t = spread(3, null, noonIst);
    assert.deepEqual(t, [noonIst, noonIst, noonIst]);
    assert.equal(daysNeeded(3000, null), 1);
  });
  it('spreads 3,000 people at 1,000 a day over three days, 24 hours apart', () => {
    const t = spread(3000, 1000, noonIst);
    assert.equal(t[0].getTime(), noonIst.getTime());
    assert.equal(t[999].getTime(), noonIst.getTime());
    assert.equal(t[1000].toISOString(), '2026-12-09T06:30:00.000Z');
    assert.equal(t[2999].toISOString(), '2026-12-10T06:30:00.000Z');
    assert.equal(daysNeeded(3000, 1000), 3);
    assert.equal(daysNeeded(3001, 1000), 4);
  });
  it('moves a later batch into sending hours (10:00-20:00 IST)', () => {
    const lateIst = new Date('2026-12-08T15:00:00Z'); // 20:30 IST
    assert.equal(batchTime(lateIst, 1).toISOString(), '2026-12-10T04:30:00.000Z'); // 10:00 IST on the 10th
    const early = new Date('2026-12-08T01:00:00Z'); // 06:30 IST
    assert.equal(inSendingHours(early).toISOString(), '2026-12-08T04:30:00.000Z');
    assert.equal(inSendingHours(noonIst), noonIst);
  });
});

describe('retrying held-back messages', () => {
  const failedAt = new Date('2026-12-01T06:30:00Z');
  it('retries 131049 after 24 hours, at most five times', () => {
    assert.equal(retryDue({ error: H131049, retryCount: 0, failedAt, now: new Date('2026-12-02T06:29:00Z') }), false);
    assert.equal(retryDue({ error: H131049, retryCount: 0, failedAt, now: new Date('2026-12-02T06:30:00Z') }), true);
    assert.equal(retryDue({ error: H131049, retryCount: 4, failedAt, now: new Date('2026-12-05T06:30:00Z') }), true);
    assert.equal(retryDue({ error: H131049, retryCount: 5, failedAt, now: new Date('2026-12-09T06:30:00Z') }), false);
  });
  it('runs in two rounds a day, from 10:00 and 16:00 India time', () => {
    const at = (h: number) => new Date(Date.UTC(2026, 11, 8, h) - 330 * 60_000);
    assert.deepEqual(Array.from({ length: 24 }, (_, h) => h).filter((h) => inRetryRound(at(h))), [10, 11, 16, 17]);
  });
  it('does not retry other failures', () => {
    assert.equal(retryDue({ error: '131026 Message undeliverable', retryCount: 0, failedAt, now: new Date('2026-12-08T06:30:00Z') }), false);
  });
});

describe('retrying failed messages by hand', () => {
  const h = 3_600_000;
  const row = (id: string, error: string | null, hoursAgo: number) => ({ id, recipient: `+91${id}`, error, failedAt: new Date(noonIst.getTime() - hoursAgo * h) });
  const rows = [row('held-new', H131049, 2), row('held-old', H131049, 30), row('temp', '131053 Media upload error', 1), row('bad', '131026 Message undeliverable', 50), row('test', '130472 User in experiment', 50), row('stop', '131050 Stopped', 50), row('out', H131049, 50)];
  it('leaves out opt-outs and numbers that cannot get it, and waits 24 hours after a hold', () => {
    const p = planRetry(rows, new Set(['+91out']), noonIst);
    assert.deepEqual(p.retry.map((r) => r.id), ['held-old', 'temp', 'held-new']);
    assert.equal(p.retry[0].at.getTime(), noonIst.getTime());
    assert.equal(p.retry[2].at.getTime(), noonIst.getTime() + 22 * h);
    assert.deepEqual([p.optedOut, p.unreachable], [2, 2]);
  });
  it('waits 24 hours after a hold on any campaign, not only this one', () => {
    const r = { ...row('other', H131049, 60), heldAt: new Date(noonIst.getTime() - 3 * h) };
    assert.equal(planRetry([r], new Set(), noonIst).retry[0].at.getTime(), noonIst.getTime() + 21 * h);
  });
  it('one chosen message goes even to an undeliverable number, never to an opt-out', () => {
    assert.equal(planRetry([rows[3]], new Set(), noonIst, true).retry.length, 1);
    assert.equal(planRetry([rows[3]], new Set(['+91bad']), noonIst, true).retry.length, 0);
  });
  it('keeps to the daily limit and sending hours', () => {
    const p = planRetry(rows, new Set(['+91out']), noonIst);
    const t = retryTimes(p, 1, noonIst);
    assert.deepEqual(t.map((x) => (x.getTime() - noonIst.getTime()) / h), [0, 24, 48]);
    const night = new Date('2026-12-08T17:30:00Z'); // 23:00 IST
    assert.equal(retryTimes(planRetry([rows[2]], new Set(), night), null, night)[0].toISOString(), '2026-12-09T04:30:00.000Z');
  });
});
