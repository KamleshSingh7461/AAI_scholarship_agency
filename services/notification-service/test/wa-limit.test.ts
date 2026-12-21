// Unit tests for Meta's messaging limit. Run: npm test -w @aci/notification-service (no network).
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { broadcastRoom, parseTier, reserveFor } from '../src/wa-limit.ts';

describe('messaging limit', () => {
  it('reads every tier Meta reports', () => {
    assert.deepEqual(['TIER_50', 'TIER_250', 'TIER_1K', 'TIER_2K', 'TIER_10K', 'TIER_100K', 'TIER_UNLIMITED'].map(parseTier), [50, 250, 1000, 2000, 10_000, 100_000, Infinity]);
    for (const unknown of [null, undefined, '', 'TIER_NOT_SET', 'TIER_0', 'X']) assert.equal(parseTier(unknown), null);
  });
  it('keeps part of the limit for login codes and updates', () => {
    assert.deepEqual([250, 2000, 10_000, 100_000, Infinity].map(reserveFor), [25, 100, 500, 1000, 0]);
  });
  it('gives broadcasts what is left, and more once Meta raises the limit', () => {
    assert.equal(broadcastRoom(2000, 850), 1050);
    assert.equal(broadcastRoom(2000, 1900), 0);
    assert.equal(broadcastRoom(2000, 2100), 0);
    assert.equal(broadcastRoom(10_000, 1900), 7600);
  });
  it('does not hold broadcasts when the limit is unknown or unlimited', () => {
    assert.equal(broadcastRoom(null, 5000), Infinity);
    assert.equal(broadcastRoom(Infinity, 5000), Infinity);
  });
});
