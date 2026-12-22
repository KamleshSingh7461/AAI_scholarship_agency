import assert from 'node:assert/strict';
import { test } from 'node:test';
import { alertsFor, duration, type ChatKpis, type RequestKpis } from '../src/lib/kpis.ts';
import { dayName, groupReminders, quickTimes, timeChoices, type Reminder } from '../src/lib/reminders.ts';
import { pushPath, tabsFor } from '../src/lib/rules.ts';

const none = { approvals: 0, phones: 0, remindersDue: 0 };
const chats = { targetMinutes: 60, waiting: 5, late: 2, closing: 1 } as ChatKpis;
const requests = { late: { days: 2, count: 1 }, noAnswer: { days: 7, count: 0 } } as RequestKpis;

test('the most urgent alert comes first', () => {
  const list = alertsFor({ ...none, chats, requests, approvals: 1, remindersDue: 1 });
  assert.deepEqual(list.map((a) => a.key), ['closing', 'late', 'reminders', 'approvals', 'requests']);
  assert.equal(list[0].title, '1 chat closes in under 2 hours');
  assert.equal(list[1].title, '2 chats wait over 1 h');
});

test('work that only waits its turn is not an alert', () => {
  assert.deepEqual(alertsFor({ ...none, chats: { ...chats, late: 0, closing: 0 } }), []);
  assert.deepEqual(alertsFor(none), []);
});

test('durations', () => {
  assert.deepEqual([null, undefined, 0, 5, 59, 60, 125].map(duration), ['—', '—', 'under 1 min', '5 min', '59 min', '1 h', '2 h 5 min']);
});

test('at most two work tabs, chats first', () => {
  const tabs = (...roles: string[]) => tabsFor({ role: roles[0], roles } as never);
  assert.deepEqual(tabs('SUPPORT'), ['/chats', '/athletes']);
  assert.deepEqual(tabs('ADMIN'), ['/chats', '/requests']);
  assert.deepEqual(tabs('REVIEWER'), ['/requests', '/athletes']);
  assert.deepEqual(tabs('FINANCE'), ['/athletes']);
  assert.deepEqual(tabs('CATALOGUE_EDITOR'), []);
  assert.equal(pushPath('/reminders'), '/reminders');
});

test('reminders are sorted into due, today and later', () => {
  const now = new Date(2026, 11, 21, 12, 0);
  const r = (id: string, at: Date) => ({ id, dueAt: at.toISOString() }) as Reminder;
  const g = groupReminders([r('a', new Date(2026, 11, 20)), r('b', now), r('c', new Date(2026, 11, 21, 23)), r('d', new Date(2026, 11, 22, 0, 1))], now);
  assert.deepEqual([g.due, g.today, g.later].map((x) => x.map((y) => y.id)), [['a', 'b'], ['c'], ['d']]);
  assert.deepEqual([20, 21, 22].map((d) => dayName(new Date(2026, 11, d, 1), now)), ['Yesterday', 'Today', 'Tomorrow']);
});

test('the quick times are always ahead', () => {
  const monday = new Date(2026, 11, 21, 23, 30, 40);
  const q = quickTimes(monday);
  assert.ok(q.every((x) => x.at > monday));
  assert.deepEqual(q.map((x) => [x.label, x.at.getDate(), x.at.getHours()]), [['In 1 hour', 22, 0], ['In 3 hours', 22, 2], ['Tomorrow morning', 22, 10], ['In 3 days', 24, 10], ['Next Monday', 28, 10]]);
  assert.ok(!quickTimes(new Date(2026, 11, 20, 9)).some((x) => x.label === 'Next Monday')); // Sunday: that is tomorrow
  assert.deepEqual([timeChoices[0], timeChoices.at(-1)], [480, 1200]);
});
