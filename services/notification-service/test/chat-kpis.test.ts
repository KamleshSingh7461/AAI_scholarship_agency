import assert from 'node:assert/strict';
import { test } from 'node:test';
import { SUPPORT } from '../src/bot-menu.ts';
import * as kpis from '../src/chat-kpis.ts';
import type { ChatStep } from '../src/chat-kpis.ts';

const { figures, istDay, median } = kpis;
const workingMinutes = (a: Date, b: Date) => kpis.workingMinutes(a, b, SUPPORT);
const answers = (s: ChatStep[]) => kpis.answers(s, SUPPORT);

// 2026-12-21 is a Monday; support is open 10:00 to 18:00 India time, closed on Sunday
const ist = (s: string) => new Date(`2026-12-${s}:00+05:30`);
const step = (kind: ChatStep['kind'], at: string, by?: string): ChatStep => ({ kind, at: ist(at), by });

test('only support hours count as waiting', () => {
  assert.equal(workingMinutes(ist('21T11:00'), ist('21T11:45')), 45);
  assert.equal(workingMinutes(ist('21T22:00'), ist('22T10:20')), 20);
  assert.equal(workingMinutes(ist('21T17:50'), ist('22T10:10')), 20);
  assert.equal(workingMinutes(ist('19T17:30'), ist('21T10:30')), 60); // over a Sunday
  assert.equal(workingMinutes(ist('20T09:00'), ist('20T20:00')), 0);
  assert.equal(workingMinutes(ist('21T12:00'), ist('21T11:00')), 0);
});

test('the wait starts with the first unanswered message', () => {
  const a = answers([step('IN', '21T11:00'), step('IN', '21T11:20'), step('STAFF', '21T11:30', 'a'), step('STAFF', '21T11:40', 'a'), step('IN', '21T12:00'), step('STAFF', '21T14:00', 'b')]);
  assert.deepEqual(a.map((x) => [x.by, x.minutes]), [['a', 30], ['b', 120]]);
});

test('time with the auto-reply does not count, only from the hand-over', () => {
  const a = answers([step('IN', '21T10:00'), step('BOT', '21T10:00'), step('IN', '21T12:00'), step('HANDOVER', '21T12:00'), step('BOT', '21T12:01'), step('STAFF', '21T12:15', 'a')]);
  assert.deepEqual(a.map((x) => x.minutes), [15]);
  assert.deepEqual(answers([step('IN', '21T10:00'), step('BOT', '21T10:01'), step('STAFF', '21T12:00', 'a')]), []);
});

test('a chat closed without an answer is not an answer', () => {
  assert.deepEqual(answers([step('IN', '21T10:00'), step('CLOSED', '21T10:30'), step('STAFF', '21T16:00', 'a')]), []);
});

test('figures', () => {
  assert.equal(median([]), null);
  assert.equal(median([9, 1, 5]), 5);
  assert.equal(median([10, 20]), 15);
  const f = figures([10, 60, 61, 200].map((minutes) => ({ at: ist('21T12:00'), by: 'a', minutes })));
  assert.deepEqual(f, { answered: 4, medianMinutes: 61, inTarget: 50 });
  assert.deepEqual(figures([]), { answered: 0, medianMinutes: null, inTarget: null });
});

test('days change at midnight in India', () => {
  assert.equal(istDay(new Date('2026-12-21T18:29:00Z')), '2026-12-21');
  assert.equal(istDay(new Date('2026-12-21T18:30:00Z')), '2026-12-22');
});
