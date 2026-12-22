#!/usr/bin/env node
// The staff app's home screen, against a running local stack: figures for chats, requests and checks, the alert for a
// chat that waits too long, and reminders. Plays Meta's webhook and Expo's push service, like e2e-chats.mjs.
// Usage: npm run e2e:work
import { createHmac, randomUUID } from 'node:crypto';
import { API, Session, staff, waitFor } from './api-client.mjs';
import { PrismaClient } from '../services/notification-service/src/generated/prisma/index.js';
import { check, finish, got, Phone, pushed } from './e2e-kit.mjs';
import { loadRootEnv } from './lib.mjs';

const env = { ...loadRootEnv(), ...process.env };
const INBOX = '/notifications/whatsapp/inbox';
const REMINDERS = '/notifications/reminders';
const asking = `9197${String(Date.now()).slice(-8)}`;
const waiting = `9196${String(Date.now()).slice(-8)}`;
const db = new PrismaClient({ datasourceUrl: env.NOTIFICATION_DATABASE_URL });
const write = async (text, from = asking) => {
  const message = { id: `wamid.${randomUUID()}`, from, timestamp: String(Math.floor(Date.now() / 1000)), type: 'text', text: { body: text } };
  const raw = JSON.stringify({ object: 'whatsapp_business_account', entry: [{ changes: [{ field: 'messages', value: { contacts: [{ wa_id: from, profile: { name: 'Work Test' } }], messages: [message] } }] }] });
  const res = await fetch(`${API}/api/v1/notifications/whatsapp/webhook`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'x-hub-signature-256': `sha256=${createHmac('sha256', env.META_APP_SECRET ?? '').update(raw).digest('hex')}` },
    body: raw,
  });
  if (!res.ok) throw new Error(`webhook answered ${res.status}`);
};
/** Minutes of today's support hours (10:00 to 18:00 in India, not on Sunday) since `minutesAgo` */
const working = (minutesAgo) => {
  const ist = new Date(Date.now() + 330 * 60_000);
  if (ist.getUTCDay() === 0) return 0;
  const now = ist.getUTCHours() * 60 + ist.getUTCMinutes() + ist.getUTCSeconds() / 60;
  return Math.max(0, Math.floor(Math.min(now, 1080) - Math.max(now - minutesAgo, 600)));
};
const hour = new Date(Date.now() + 330 * 60_000).getUTCHours();
const open = new Date(Date.now() + 330 * 60_000).getUTCDay() !== 0 && hour >= 10 && hour < 18;

const root = new Session('root');
await root.login(env.SEED_SUPER_ADMIN_PHONE, 'staff');
const sessions = {};
for (const [n, role] of [[51, 'SUPPORT'], [52, 'SUPPORT'], [53, 'REVIEWER'], [54, 'ADMIN'], [55, 'CATALOGUE_EDITOR']]) sessions[n] = await staff(root, n, [role]);
const [a, b, reviewer, admin, editor] = ['Support A', 'Support B', 'Verifier', 'Admin', 'Editor'].map((n) => new Phone(n));
const phones = [a, b, reviewer, admin, editor];
for (const [i, p] of phones.entries()) await p.signIn(`+9199999010${51 + i}`);
const kpis = async (p) => (await p.call('GET', `${INBOX}/kpis`)).j;

console.log('1. Chat figures');
const before = [await kpis(a), await kpis(b)];
check(before[0].days.length === 7 && before[0].targetMinutes === 60, 'seven days and the goal');
await write('I want to talk to your team');
const row = async () => {
  const l = (await a.call('GET', `${INBOX}?q=${asking}`)).j;
  return [...l.unread, ...l.items][0];
};
const chat = await waitFor('the chat', row);
check((await kpis(a)).waiting === before[0].waiting + 1, 'the new chat waits');
const timeline = async () => (await a.call('GET', `${INBOX}/${chat.id}/timeline`)).j.items.filter((i) => i.type === 'message').sort((x, y) => (x.receivedAt < y.receivedAt ? 1 : -1))[0].id;
const sent = await a.call('POST', `${INBOX}/${chat.id}/reply`, { body: 'Hello, how can we help?', seenId: await timeline() });
check(sent.s < 300, `answered: ${sent.s} ${sent.j.message ?? ''}`);
const after = [await kpis(a), await kpis(b)];
check(after[0].waiting === before[0].waiting, 'and waits no longer');
check(after[0].mine.answeredToday === before[0].mine.answeredToday + 1, 'counted for the one who answered');
check(after[1].mine.answeredToday === before[1].mine.answeredToday, 'not for the colleague');
check(after[1].team.answered === before[1].team.answered + 1 && after[0].days[6].answered === before[0].days[6].answered + 1, 'and for the team, today');
check(typeof after[0].mine.medianMinutes === 'number' && after[0].mine.inTarget > 0, `reply time: ${after[0].mine.medianMinutes} minutes`);
check(!('people' in after[0]), 'support does not see figures of single colleagues');
const people = (await kpis(admin)).people;
check(people?.some((p) => p.answered > 0 && p.name && !/^\+?\d+$/.test(p.name)), 'an admin does, with names');
check((await reviewer.call('GET', `${INBOX}/kpis`)).s === 403, 'a verifier has no chat figures');

console.log('2. A chat that waits too long');
const late = (await kpis(a)).late;
await write('I want to talk to your team', waiting);
await waitFor('the second chat with the team', () => db.waConversation.findFirst({ where: { phone: { endsWith: waiting }, botMode: 'HUMAN' } }));
const ago = new Date(Date.now() - 90 * 60_000);
await db.waConversation.updateMany({ where: { phone: { endsWith: waiting } }, data: { clearedAt: null } });
await db.waMessage.updateMany({ where: { direction: 'IN', conversation: { phone: { endsWith: waiting } } }, data: { receivedAt: ago } });
const expected = working(90) >= 60;
check((await kpis(a)).late === late + (expected ? 1 : 0), `late counts support hours only (${working(90)} minutes)`);

console.log('3. Requests and checks');
const r = await reviewer.call('GET', '/applications/university-requests/kpis');
check(r.s === 200 && ['NEW', 'IN_REVIEW', 'SENT', 'INTERESTED'].every((k) => Number.isInteger(r.j.status[k])) && r.j.sentWeek.mine <= r.j.sentWeek.team, 'requests by stage');
const listed = await reviewer.call('GET', '/applications/university-requests?status=NEW&pageSize=1');
check(listed.j.total === r.j.status.NEW, 'the same number as the list');
check((await reviewer.call('GET', '/athletes/kpis')).j.code === 'PHONE_NOT_APPROVED', 'checks only on an approved phone');
const k = await sessions[53].get('/api/v1/athletes/kpis');
check(k.waiting >= k.late.count && k.decidedWeek.mine <= k.decidedWeek.team, 'checks, in the portal');
check((await a.call('GET', '/athletes/kpis')).s === 403 && (await a.call('GET', '/applications/university-requests/kpis')).s === 403, 'not for support');

console.log('4. Reminders');
const inMs = (ms) => new Date(Date.now() + ms).toISOString();
const add = (p, body) => p.call('POST', REMINDERS, body);
const [soon, tomorrow] = [await add(a, { note: ' Call back ', dueAt: inMs(2000), about: 'CHAT', aboutId: chat.id, label: 'Work Test' }), await add(a, { note: 'Send the list', dueAt: inMs(86_400_000) })];
check(soon.s === 201 && soon.j.note === 'Call back' && soon.j.aboutId === chat.id && tomorrow.j.about === null, 'two are saved, one about the chat');
const bad = [{ note: '  ', dueAt: inMs(9e6) }, { note: 'x', dueAt: inMs(-9e6) }, { note: 'x', dueAt: inMs(4e10) }, { note: 'x', dueAt: 'soon' }, { note: 'x', dueAt: inMs(9e6), about: 'CHAT' }, { note: 'x', dueAt: inMs(9e6), about: 'PAYMENT', aboutId: chat.id }];
check((await Promise.all(bad.map((x) => add(a, x)))).every((x) => x.s === 400), 'empty, past, far away or half-filled ones are refused');
const mine = async (p) => (await p.call('GET', REMINDERS)).j;
check((await mine(b)).open.every((x) => x.id !== soon.j.id), 'a colleague does not see them');
check((await b.call('PATCH', `${REMINDERS}/${soon.j.id}`, { done: true })).s === 404 && (await b.call('DELETE', `${REMINDERS}/${soon.j.id}`)).s === 404, 'or change them');
check((await add(editor, { note: 'x', dueAt: inMs(9e6) })).s === 201, 'every role can set one');
await waitFor('the reminder on the phone', () => got(a.push, 'Reminder'), { timeoutMs: 45_000 });
const reminders = () => pushed.filter((m) => m.title === 'Reminder' && phones.some((p) => p.push === m.to));
check(reminders().length === 1 && reminders()[0].to === a.push && reminders()[0].data?.path === '/reminders', 'one message, only to the person, and it opens the reminders');
check(pushed.every((m) => !/Call back|Work Test|\d{4}/.test(m.title + m.body)), 'without a name or what it is about');
check((await a.call('PATCH', `${REMINDERS}/${soon.j.id}`, { done: true })).j.doneAt, 'finished');
const list = await mine(a);
check(list.open.some((x) => x.id === tomorrow.j.id) && !list.open.some((x) => x.id === soon.j.id) && list.done[0].id === soon.j.id, 'moved to the finished ones');
check((await a.call('PATCH', `${REMINDERS}/${tomorrow.j.id}`, { dueAt: inMs(1000) })).s === 200, 'moved to another time');
await waitFor('the second reminder', () => reminders().length === 2, { timeoutMs: 45_000 });

if (expected && open) await waitFor('the alert for the late chat', () => pushed.some((m) => m.title === 'A chat waits over 1 hour'), { timeoutMs: 45_000 });
else console.log('  (outside support hours, or the day has just started: no alert for the late chat is expected)');
check(pushed.filter((m) => m.title === 'A chat waits over 1 hour' && m.to === a.push).length === (expected && open ? 1 : 0), 'the person who has the late chat is told once');

for (const p of phones) for (const x of (await mine(p)).open) await p.call('DELETE', `${REMINDERS}/${x.id}`);
check((await mine(a)).open.length === 0, 'deleted');
for (const c of await db.waConversation.findMany({ where: { OR: [asking, waiting].map((n) => ({ phone: { endsWith: n } })) } })) await a.call('POST', `${INBOX}/${c.id}/status`, { status: 'RESOLVED' });
await db.$disconnect();
finish();
