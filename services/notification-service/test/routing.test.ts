// Unit tests for WhatsApp enquiry routing (round robin and the staff emails). Run: npm test -w @aci/notification-service
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { enquiryEmailText, enquirySubject, keepAssignee, mailDomain, parseEmails, pickNext, threadMessageId, type RotationMember } from '../src/routing.ts';

const m = (userId: string, name: string, last: string | null, extra: Partial<RotationMember> = {}): RotationMember => ({
  userId,
  name,
  inRotation: true,
  available: true,
  email: `${name.toLowerCase()}@example.com`,
  lastAssignedAt: last ? new Date(last) : null,
  ...extra,
});

describe('pickNext (round robin)', () => {
  it('gives the enquiry to whoever was given one least recently, never-assigned first', () => {
    const team = [m('a', 'Asha', '2026-12-10T10:00:00Z'), m('b', 'Bala', null), m('c', 'Chitra', '2026-12-10T09:00:00Z')];
    assert.equal(pickNext(team)?.userId, 'b');
    assert.equal(pickNext(team.filter((x) => x.userId !== 'b'))?.userId, 'c');
  });

  it('rotates evenly: each person once before anyone twice', () => {
    const team = [m('a', 'Asha', null), m('b', 'Bala', null), m('c', 'Chitra', null)];
    const order: string[] = [];
    let t = Date.parse('2026-12-11T04:30:00Z');
    for (let i = 0; i < 9; i++) {
      const next = pickNext(team)!;
      order.push(next.userId);
      next.lastAssignedAt = new Date((t += 60_000));
    }
    assert.deepEqual(order, ['a', 'b', 'c', 'a', 'b', 'c', 'a', 'b', 'c']);
  });

  it('skips people who are away, out of the rotation or have no email', () => {
    const team = [m('a', 'Asha', null, { available: false }), m('b', 'Bala', null, { inRotation: false }), m('c', 'Chitra', null, { email: null }), m('d', 'Dev', '2026-12-11T00:00:00Z')];
    assert.equal(pickNext(team)?.userId, 'd');
    assert.equal(pickNext(team.slice(0, 3)), null);
  });

  it('keeps a chat with its assignee unless they are a rotation member marked away', () => {
    assert.equal(keepAssignee(null), true);
    assert.equal(keepAssignee({ inRotation: false, available: false }), true);
    assert.equal(keepAssignee({ inRotation: true, available: true }), true);
    assert.equal(keepAssignee({ inRotation: true, available: false }), false);
  });
});

describe('enquiry emails', () => {
  it('uses one subject per enquiry with only the last digits of the number', () => {
    assert.equal(enquirySubject(1042, 'Aarav Sharma', '+919876541749'), '[WA-1042] WhatsApp enquiry: Aarav Sharma (…1749)');
    assert.equal(enquirySubject(7, null, '+919876541749'), '[WA-7] WhatsApp enquiry: …1749');
  });

  it('builds Message-IDs on our own domain', () => {
    assert.equal(mailDomain('Alumni Connect India <no-reply@alumniindia.com>'), 'alumniindia.com');
    assert.equal(mailDomain('nonsense'), 'alumniindia.com');
    assert.match(threadMessageId('abc', 'alumniindia.com', new Date(0)), /^<wa-abc-0@alumniindia\.com>$/);
  });

  it('cleans copy addresses and reports bad ones', () => {
    assert.deepEqual(parseEmails('Ops@Example.com, ops@example.com; bad-address\nlead@example.in'), { emails: ['ops@example.com', 'lead@example.in'], invalid: ['bad-address'] });
    assert.deepEqual(parseEmails(['a@b.co', '']), { emails: ['a@b.co'], invalid: [] });
  });

  const base = { refNo: 1042, name: 'Aarav', phone: '+919876541749', assigneeName: 'Bala', link: 'https://admin.example/inbox?c=1' };
  const msgs = [
    { at: new Date('2026-12-11T05:00:00Z'), body: 'Hi, I play football', direction: 'IN' },
    { at: new Date('2026-12-11T05:00:05Z'), body: 'Welcome…', direction: 'OUT', auto: true },
  ];

  it('new enquiry: who, why, the messages, the link, and that email replies do not reach WhatsApp', () => {
    const t = enquiryEmailText({ ...base, kind: 'new', reason: 'asked for the team', outsideHours: true, messages: msgs });
    assert.match(t, /Aarav \(\+919876541749\) wants to talk to the team/);
    assert.match(t, /assigned to Bala/);
    assert.match(t, /Why: asked for the team\./);
    assert.match(t, /outside support hours/);
    assert.match(t, /10:30 AM · Aarav:\nHi, I play football/);
    assert.match(t, /Auto-reply:\nWelcome/);
    assert.match(t, /https:\/\/admin\.example\/inbox\?c=1/);
    assert.match(t, /not sent to the person on WhatsApp/);
  });

  it('nobody available: says it is unassigned', () => {
    assert.match(enquiryEmailText({ ...base, kind: 'unassigned', assigneeName: null, messages: [] }), /nobody in the enquiry rotation is available/);
  });

  it('moved: tells the previous assignee, without the messages or link', () => {
    const t = enquiryEmailText({ ...base, kind: 'moved', byName: 'Asha', messages: msgs });
    assert.match(t, /now with Bala \(changed by Asha\)/);
    assert.doesNotMatch(t, /football/);
    assert.doesNotMatch(t, /Open the chat/);
  });

  it('long messages are shortened and only the latest are listed', () => {
    const many = Array.from({ length: 15 }, (_, i) => ({ at: new Date(Date.UTC(2026, 11, 11, 5, i)), body: i === 14 ? 'x'.repeat(900) : `m${i}`, direction: 'IN' }));
    const t = enquiryEmailText({ ...base, kind: 'followup', messages: many });
    assert.match(t, /New messages \(last 12 of 15\)/);
    assert.doesNotMatch(t, /\bm2\b/);
    assert.match(t, /x{700}…/);
  });
});
