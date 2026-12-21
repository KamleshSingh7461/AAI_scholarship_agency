#!/usr/bin/env node
// WhatsApp chats answered by several people, against a running local stack. Plays Meta's webhook, so the notification
// service needs META_APP_SECRET, and Expo's push service on port 4998 (see e2e-kit.mjs).
// Usage: npm run e2e:chats
import { createHmac, randomUUID } from 'node:crypto';
import { API, Session, sleep, staff, TINY_PDF, TINY_PNG, waitFor } from './api-client.mjs';
import { check, finish, got, Phone, pushed } from './e2e-kit.mjs';
import { loadRootEnv } from './lib.mjs';

const env = { ...loadRootEnv(), ...process.env };
const INBOX = '/api/v1/notifications/whatsapp/inbox';
const from = `9198${String(Date.now()).slice(-8)}`;
const write = async (text) => {
  const message = { id: `wamid.${randomUUID()}`, from, timestamp: String(Math.floor(Date.now() / 1000)), type: 'text', text: { body: text } };
  const raw = JSON.stringify({ object: 'whatsapp_business_account', entry: [{ changes: [{ field: 'messages', value: { contacts: [{ wa_id: from, profile: { name: 'Chat Test' } }], messages: [message] } }] }] });
  const res = await fetch(`${API}/api/v1/notifications/whatsapp/webhook`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'x-hub-signature-256': `sha256=${createHmac('sha256', env.META_APP_SECRET ?? '').update(raw).digest('hex')}` },
    body: raw,
  });
  if (!res.ok) throw new Error(`webhook answered ${res.status}`);
};

const root = new Session('root');
await root.login(env.SEED_SUPER_ADMIN_PHONE, 'staff');
const a = await staff(root, 31, ['SUPPORT']);
const b = await staff(root, 32, ['SUPPORT']);
const phone = new Phone('Support phone');
await phone.signIn('+919999901031');

await write('I want to talk to your team');
const find = async (s) => {
  const l = await s.get(`${INBOX}?q=${from}`);
  return [...l.unread, ...l.items][0];
};
const chat = await waitFor('the chat', () => find(a));
const path = `${INBOX}/${chat.id}`;
const newest = async () => (await a.get(`${path}/timeline`)).items.filter((i) => i.type === 'message').sort((x, y) => (x.receivedAt < y.receivedAt ? 1 : -1))[0].id;
const answer = (s, body, extra = {}) => s.req('POST', `${path}/reply`, { body, ...extra }, { expect: [409] });
await waitFor('push for the waiting chat', () => got(phone.push, 'A chat needs an answer'), { timeoutMs: 10_000 });

console.log('1. Reading is per person');
check(chat.waitingText === 'I want to talk to your team', `the list shows what the person wrote, not our auto-reply: ${chat.waitingText}`);
check(chat.unreadCount === 1, `unread for the first person: ${chat.unreadCount}`);
await a.post(`${path}/seen`, { messageId: await newest() });
check((await find(a)).unreadCount === 0, 'read by the one who opened it');
check((await find(b)).unreadCount === 1, 'still unread for the colleague');
check((await a.get(`${INBOX}?unanswered=true&q=${from}`)).items.length === 1, 'and still waits for an answer');

console.log('2. One person answers');
const seenId = await newest();
const clientId = randomUUID();
const [r1, r2] = await Promise.all([answer(a, 'Hello', { clientId, seenId }), answer(a, 'Hello', { clientId, seenId })]);
check(r1.id && r1.id === r2.id, 'the same message sent twice at once is one message');
check((await answer(a, 'Hello', { clientId, seenId })).id === r1.id, 'and once more later');
check((await a.get(`${path}/timeline`)).items.filter((i) => i.body === 'Hello').length === 1, 'the person got it once');
check((await answer(b, 'Me too', { seenId })).code === 'CHAT_TAKEN', 'a colleague is refused');
await b.post(`${path}/assign`, { assigneeId: b.user.id });
check((await answer(b, 'Me too', { seenId })).code === 'CHAT_CHANGED', 'after taking over, an answer written before reading is refused');
check(!!(await answer(b, 'Now me', { seenId: await newest() })).id, 'after reading it is sent');
check((await find(b)).waitingText === null, 'an answered chat shows the last message again');

console.log('3. A message that came in while typing stays open');
const old = await newest();
await write('One more question');
await answer(b, 'Answer to the first', { seenId: old });
check((await find(b)).unanswered === 1, 'the newer question still waits');

console.log('4. Photos and PDFs');
const file = async (s, bytes, extra = {}) => s.req('POST', `${path}/file`, { contentBase64: Buffer.from(bytes).toString('base64'), fileName: 'fee letter.exe', seenId: await newest(), ...extra }, { expect: [400, 409] });
const fileId = randomUUID();
const pdf = await file(b, TINY_PDF, { clientId: fileId, caption: 'The fees' });
check(pdf.kind === 'document' && pdf.body === 'The fees' && pdf.fileName === 'fee letter.pdf' && pdf.status !== 'failed', `a PDF is sent, named after what it is: ${pdf.fileName} ${pdf.status}`);
check((await file(b, TINY_PDF, { clientId: fileId })).id === pdf.id, 'the same file sent again is one message');
const png = await file(b, TINY_PNG);
check(png.kind === 'image' && png.mediaMime === 'image/png' && !png.fileName, 'a photo is sent');
check((await file(b, new TextEncoder().encode('<html>'))).statusCode === 400, 'anything else is refused');
check((await file(a, TINY_PNG)).code === 'CHAT_TAKEN', 'a colleague cannot send into this chat');
const page = await fetch(`${API}${path}/media/${pdf.id}/pages/1`, { headers: { authorization: `Bearer ${b.token}` } });
check(page.status === 200 && page.headers.get('content-type') === 'image/jpeg' && page.headers.get('x-pages') === '1', `the PDF opens as a picture: ${page.status}`);

console.log('5. Somebody who leaves');
const before = pushed.length;
await root.patch(`/api/v1/auth/users/${b.user.id}`, { status: 'DISABLED' });
await waitFor('the chat back in the queue', async () => !(await find(a)).assigneeId, { timeoutMs: 15_000 });
await sleep(500);
check(pushed.slice(before).some((m) => m.to === phone.push), 'the others are told');
check(pushed.every((m) => !/\d{4}|@|Chat Test/.test(m.title + m.body)), 'no name or number in any message');
finish();
