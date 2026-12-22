import assert from 'node:assert/strict';
import { test } from 'node:test';
import { addTag, filterCount, filterQuery, mediaKind, NO_FILTER } from '../src/lib/chats.ts';
import { alertsFor } from '../src/lib/kpis.ts';
import { waitsForAthlete, applicationStep, dueText, mayRemindAward, mayRemindEnvelope, stageOf, withCount } from '../src/lib/scholarships.ts';

const step = (status: string, more = {}) => applicationStep({ status, approvalRecordedAt: null, rejectionReason: null, ...more });

test('a verifier gets only the steps the server allows', () => {
  assert.deepEqual(step('SUBMITTED').can, ['review', 'reject']);
  assert.deepEqual(step('UNDER_REVIEW').can, ['forward', 'reject']);
  for (const s of ['PAYMENT_PENDING', 'FORWARDED_TO_UNIVERSITY', 'AGREEMENTS_PENDING', 'AWARDED', 'REJECTED', 'WITHDRAWN']) assert.deepEqual(step(s).can, []);
  assert.match(step('FORWARDED_TO_UNIVERSITY', { approvalRecordedAt: 'x' }).next, /second person/);
  assert.match(step('REJECTED', { rejectionReason: 'No seat' }).next, /No seat/);
  assert.equal(stageOf('SUBMITTED'), 0);
  assert.equal(stageOf('AWARDED'), 5);
  assert.equal(stageOf('WITHDRAWN'), null);
});

test('reminders only while something is open, and due dates in words', () => {
  assert.equal(mayRemindAward('ACTIVE'), false);
  assert.equal(mayRemindAward('SUSPENDED'), true);
  assert.equal(mayRemindEnvelope('SIGNED'), false);
  assert.equal(mayRemindEnvelope('VIEWED'), true);
  assert.deepEqual([dueText(0), dueText(1), dueText(-3)], ['due today', 'due in 1 day', '3 days late']);
  assert.deepEqual([withCount('New', 0), withCount('New', 4)], ['New', 'New (4)']);
});

test('late applications and renewals are alerts', () => {
  const applications = { status: {}, oldestNewAt: null, late: { days: 2, count: 1 }, noAnswer: { days: 7, count: 2 }, decidedWeek: { team: 0, mine: 0 }, renewals: { due: 5, overdue: 3 } };
  const list = alertsFor({ applications, approvals: 0, phones: 0, remindersDue: 0 });
  assert.deepEqual(list.map((a) => a.path), ['/applications', '/applications', '/renewals']);
  assert.equal(list[0].title, '1 application waits over 2 days');
  assert.equal(list[2].title, '3 renewals are overdue');
});

test('chat filters, tags and attachments', () => {
  assert.equal(filterCount(NO_FILTER), 0);
  const f = { status: 'WAITING' as const, unread: true, tag: 'docs', person: null };
  assert.equal(filterCount(f), 3);
  assert.deepEqual(filterQuery(f), { status: 'WAITING', unread: 'true', tag: 'docs' });
  assert.deepEqual(addTag(['docs'], ' Fees '), ['docs', 'fees']);
  assert.deepEqual(addTag(['docs'], 'DOCS'), ['docs']);
  const kind = (k: string, mediaMime: string | null, mediaId: string | null = 'm') => mediaKind({ kind: k, mediaMime, mediaId });
  assert.equal(kind('document', 'application/pdf'), 'pages');
  assert.equal(kind('document', 'image/png'), 'picture');
  assert.equal(kind('audio', 'audio/ogg; codecs=opus'), 'voice');
  assert.equal(kind('video', 'video/mp4'), 'other');
  assert.equal(kind('image', null, null), null);
});

test('an application from "Apply here" waits for the athlete before it can go to the university', () => {
  const asked = { confirmAskedAt: '2026-12-22T10:00:00Z', agencyConsentAt: null };
  assert.equal(waitsForAthlete({ status: 'UNDER_REVIEW', ...asked }), true);
  assert.deepEqual(step('UNDER_REVIEW', asked).can, ['reject']);
  assert.deepEqual(step('UNDER_REVIEW', { ...asked, agencyConsentAt: '2026-12-22T11:00:00Z' }).can, ['forward', 'reject']);
  assert.equal(waitsForAthlete({ status: 'FORWARDED_TO_UNIVERSITY', ...asked }), false);
});
