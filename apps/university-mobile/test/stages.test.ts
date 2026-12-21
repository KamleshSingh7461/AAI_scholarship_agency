import assert from 'node:assert/strict';
import { test } from 'node:test';
import { APPLICATION_TABS, CONFIRMING, mayDecide, nextStep, REQUEST, REQUEST_TABS, shortRupees, STAGE, stageKey, tabCount, tabQuery } from '../src/lib/stages.ts';

const waiting = { status: 'FORWARDED_TO_UNIVERSITY', approvalRecordedAt: null };
const approved = { ...waiting, approvalRecordedAt: '2026-12-22T10:00:00Z' };

test('an application approved here no longer waits for the university', () => {
  assert.equal(mayDecide(waiting), true);
  assert.equal(mayDecide(approved), false);
  assert.equal(mayDecide({ status: 'AWARDED', approvalRecordedAt: null }), false);
  assert.equal(stageKey(approved), CONFIRMING);
  assert.deepEqual(tabQuery('FORWARDED_TO_UNIVERSITY'), { status: 'FORWARDED_TO_UNIVERSITY', approval: 'none' });
  assert.deepEqual(tabQuery(CONFIRMING), { approval: 'waiting' });
});

test('the numbers on the tabs add up', () => {
  const counts = { FORWARDED_TO_UNIVERSITY: 5, AWARDED: 2 };
  assert.equal(tabCount('FORWARDED_TO_UNIVERSITY', counts, 2), 3);
  assert.equal(tabCount(CONFIRMING, counts, 2), 2);
  assert.equal(tabCount('ALL', counts, 2), 7);
  assert.equal(tabCount('EXPIRED', counts, 2), 0);
});

test('every tab has a name, and somebody who may not decide is told who does', () => {
  for (const t of APPLICATION_TABS) assert.ok(STAGE[t]?.label, t);
  for (const t of REQUEST_TABS) assert.ok(REQUEST[t]?.label, t);
  assert.match(nextStep(waiting, true), /approve or reject/);
  assert.match(nextStep(waiting, false), /colleague/);
});

test('large amounts are short', () => {
  assert.equal(shortRupees(5_000_00), '₹5,000');
  assert.equal(shortRupees(12_50_000_00), '₹12.5 lakh');
  assert.equal(shortRupees(99_99_000_00), '₹1 crore');
  assert.equal(shortRupees(3_20_00_000_00), '₹3.2 crore');
});
