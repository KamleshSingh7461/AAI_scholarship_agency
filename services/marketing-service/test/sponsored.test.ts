// Unit tests for the sponsored card rules. Run: npm test -w @aci/marketing-service
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { istDay, matchesSport, placementState } from '../src/sponsored.ts';

describe('placementState', () => {
  const p = { active: true, startsAt: new Date('2027-01-01T00:00:00Z'), endsAt: new Date('2027-02-01T00:00:00Z') };
  it('is scheduled before the start, live inside the dates, ended after', () => {
    assert.equal(placementState(p, new Date('2026-12-31T23:59:00Z')), 'SCHEDULED');
    assert.equal(placementState(p, new Date('2027-01-15T00:00:00Z')), 'LIVE');
    assert.equal(placementState(p, new Date('2027-02-01T00:00:00Z')), 'ENDED');
  });
  it('a paused one shows as paused until it ends', () => {
    assert.equal(placementState({ ...p, active: false }, new Date('2027-01-15T00:00:00Z')), 'PAUSED');
    assert.equal(placementState({ ...p, active: false }, new Date('2027-03-01T00:00:00Z')), 'ENDED');
  });
});

describe('matchesSport', () => {
  it('no sports = everyone, also visitors with no sport', () => {
    assert.equal(matchesSport([], undefined), true);
    assert.equal(matchesSport([], 'Cricket'), true);
  });
  it('targeted cards only reach athletes of those sports', () => {
    assert.equal(matchesSport(['Cricket', 'Football'], 'cricket'), true);
    assert.equal(matchesSport(['Cricket'], 'Athletics'), false);
    assert.equal(matchesSport(['Cricket'], undefined), false);
  });
});

describe('istDay', () => {
  it('counts by the Indian calendar day', () => {
    // 20:00 UTC on 1 Jan is 01:30 IST on 2 Jan.
    assert.equal(istDay(new Date('2027-01-01T20:00:00Z')).toISOString().slice(0, 10), '2027-01-02');
    assert.equal(istDay(new Date('2027-01-01T10:00:00Z')).toISOString().slice(0, 10), '2027-01-01');
  });
});
