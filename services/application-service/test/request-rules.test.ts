import assert from 'node:assert/strict';
import test from 'node:test';
import { askCount, canAskNow, reminderDue, sendingHours, universitiesText } from '../src/request-rules.ts';

const now = new Date('2026-12-20T06:00:00Z');
const ago = (h: number) => new Date(now.getTime() - h * 3_600_000);
const row = (docsAskCount: number, asked: number | null, requested = 500) => ({ docsAskCount, docsAskedAt: asked === null ? null : ago(asked), requestedAt: ago(requested) });

test('second message after 2 days, third after 4 more, then never', () => {
  assert.equal(reminderDue([row(1, 47)], now), false);
  assert.equal(reminderDue([row(1, 48)], now), true);
  assert.equal(reminderDue([row(2, 95)], now), false);
  assert.equal(reminderDue([row(2, 96)], now), true);
  assert.equal(reminderDue([row(3, 5000)], now), false);
});
test('never asked: waits a day after applying', () => {
  assert.equal(reminderDue([row(0, null, 23)], now), false);
  assert.equal(reminderDue([row(0, null, 24)], now), true);
  assert.equal(reminderDue([], now), false);
});
test('one athlete, several universities: counted together', () => {
  assert.equal(reminderDue([row(0, null), row(1, 2)], now), false);
  assert.equal(reminderDue([row(0, null), row(3, 400)], now), false);
  assert.equal(askCount([row(0, null), row(2, 2)]), 2);
  assert.equal(canAskNow([row(0, null), row(1, 2)], now), false);
  assert.equal(canAskNow([row(1, 20)], now), true);
});
test('wording and hours', () => {
  assert.equal(universitiesText(['A']), 'A');
  assert.equal(universitiesText(['A', 'B']), 'A and 1 other');
  assert.equal(universitiesText(['A', 'B', 'C']), 'A and 2 others');
  assert.equal(sendingHours(new Date('2026-12-20T04:29:00Z')), false); // 09:59
  assert.equal(sendingHours(new Date('2026-12-20T04:30:00Z')), true); // 10:00
  assert.equal(sendingHours(new Date('2026-12-20T14:30:00Z')), false); // 20:00
});
