#!/usr/bin/env node
// What needs a second person, against a running local stack with the mock payment gateway: the messages on staff phones when
// a university or scholarship waits, refunds above the limit, the activity log, and renewing a session after a lost answer.
// Plays Expo's push service on port 4998, like e2e-phones.mjs, so run them one after the other.
// Usage: npm run e2e:approvals
import { randomUUID } from 'node:crypto';
import { Session, staff, waitFor } from './api-client.mjs';
import { check, finish, got, Phone, pushed } from './e2e-kit.mjs';
import { loadRootEnv } from './lib.mjs';

const env = { ...loadRootEnv(), ...process.env };
const run = String(Date.now()).slice(-7);
const root = new Session('root');
await root.login(env.SEED_SUPER_ADMIN_PHONE, 'staff');
const [editor, admin, finance] = [await staff(root, 51, ['CATALOGUE_EDITOR']), await staff(root, 52, ['ADMIN']), await staff(root, 53, ['FINANCE'])];
const [ePhone, aPhone, fPhone] = [new Phone('Editor phone'), new Phone('Admin phone'), new Phone('Finance phone')];
await Promise.all([ePhone.signIn('+919999901051'), aPhone.signIn('+919999901052'), fPhone.signIn('+919999901053')]);
const count = (phone, title) => pushed.filter((m) => m.to === phone.push && m.title === title).length;
const comes = (phone, title, n = 1) => waitFor(`${title} on ${phone.name}`, () => count(phone, title) >= n, { timeoutMs: 15_000 });
const code = (r) => r.j?.code ?? r.s;

console.log('1. A university waits for a second person');
const uni = (await ePhone.call('POST', '/universities', { name: `Approval Test ${run}`, city: 'Pune' })).j;
check((await ePhone.call('GET', `/universities?waiting=true&q=${run}`)).j.total === 0, 'a draft is not in the waiting list');
await ePhone.call('POST', `/universities/${uni.id}/submit`);
await comes(aPhone, 'Approval waiting');
check(!got(ePhone.push, 'Approval waiting') && !got(fPhone.push, 'Approval waiting'), 'only people who may publish are told');
const waits = (await aPhone.call('GET', `/universities?waiting=true&q=${run}`)).j;
check(waits.total === 1 && waits.items[0].id === uni.id, 'it is in the waiting list');
check(code(await ePhone.call('POST', `/universities/${uni.id}/publish`, { version: waits.items[0].updatedAt })) === 'FORBIDDEN', 'the editor cannot publish it from the phone');
await aPhone.call('POST', `/universities/${uni.id}/return`, { note: 'Add the website' });
await comes(ePhone, 'Sent back to you');
await ePhone.call('PATCH', `/universities/${uni.id}`, { website: 'https://example.com' });
await ePhone.call('POST', `/universities/${uni.id}/submit`);
const now = (await aPhone.call('GET', `/universities/${uni.id}`)).j;
check(now.returnNote === null && now.website === 'https://example.com', 'corrected and sent again');
check((await aPhone.call('POST', `/universities/${uni.id}/publish`, { version: now.updatedAt })).j.status === 'ACTIVE', 'the admin publishes it');
await comes(ePhone, 'Approved');
await ePhone.call('PATCH', `/universities/${uni.id}`, { tagline: 'A new line' });
await comes(aPhone, 'Approval waiting', 3);
await ePhone.call('PATCH', `/universities/${uni.id}`, { tagline: 'A better line' });

console.log('2. Refunds');
const order = async (amount) => {
  const res = await fetch(`${env.PAYMENT_SERVICE_URL}/internal/orders`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'x-internal-token': env.INTERNAL_API_TOKEN },
    body: JSON.stringify({ purpose: 'MEMBERSHIP', referenceType: 'E2eTest', referenceId: randomUUID(), userId: editor.user.id, amount, taxAmount: 0, description: 'Refund test', customer: { name: 'Test Person', phone: '+919999901051' } }),
  });
  const o = await res.json();
  const id = o.orderId ?? o.id;
  await fetch(`${env.API_PUBLIC_URL}/api/v1/payments/mock/${id}/complete`, { method: 'POST', redirect: 'manual', headers: { 'content-type': 'application/x-www-form-urlencoded' }, body: 'outcome=success' });
  return id;
};
const [small, big, solo] = [await order(900_000), await order(900_000), await order(900_000)];
const details = (id) => admin.get(`/api/v1/payments/${id}/details`);
const refund = (who, id, body) => who.call('POST', `/payments/${id}/refund`, { reason: 'Test refund', ...body });
const first = await refund(fPhone, small, { amount: 400_000 });
check(first.j.waiting === false && first.j.refundedAmount === 400_000, `₹4,000 goes through at once: ${JSON.stringify(first.j)}`);
check((await refund(fPhone, small, { amount: 200_000 })).j.waiting === true, 'another ₹2,000 on the same payment waits: splitting does not help');
const asked = await refund(fPhone, big, {});
check(asked.j.waiting === true && asked.j.refundedAmount === 0 && asked.j.status === 'PAID', '₹9,000 waits and nothing is refunded');
await comes(aPhone, 'Approval waiting', 5);
check(!got(fPhone.push, 'Approval waiting'), 'the person who asked is not told');
check(code(await refund(aPhone, big, {})) === 'INVALID_AMOUNT', 'the same money cannot be refunded twice while one waits');
check(code(await ePhone.call('GET', '/payments/refunds/waiting')) === 'FORBIDDEN', 'an editor does not see refunds');
const list = (await aPhone.call('GET', '/payments/refunds/waiting')).j;
const row = list.find((r) => r.orderId === big);
check(row?.amount === 900_000 && row.requestedBy === 'Test FINANCE' && row.reason === 'Test refund', 'it is in the list with who asked and why');
const act = (who, id, action, body = {}) => who.call('POST', `/payments/refunds/${id}/${action}`, body);
check(code(await act(fPhone, row.id, 'approve')) === 'SECOND_PERSON_REQUIRED', 'finance cannot approve their own refund');
check(code(await act(fPhone, row.id, 'approve', { soloReason: 'Nobody else is here today' })) === 'SECOND_PERSON_REQUIRED', 'not even with a reason');
const twice = await Promise.all([act(aPhone, row.id, 'approve'), act(aPhone, row.id, 'approve')]);
check(twice.filter((r) => r.s === 200).length === 1 && twice.some((r) => code(r) === 'NOTHING_WAITING'), `two approvals at once send it once: ${twice.map(code)}`);
const paid = await details(big);
check(paid.status === 'REFUNDED' && paid.refundedAmount === 900_000 && paid.refunds.length === 1, 'and the money is refunded once');
await comes(fPhone, 'Approved');
const second = list.find((r) => r.orderId === small);
check((await act(aPhone, second.id, 'refuse', { note: 'Not needed' })).s === 200, 'refused');
await comes(fPhone, 'Sent back to you');
check((await details(small)).refundedAmount === 400_000, 'a refused refund moves no money');
check(code(await act(aPhone, second.id, 'approve')) === 'NOTHING_WAITING', 'and cannot be approved later');
check(code(await refund(fPhone, solo, { soloReason: 'Nobody else is here today' })) === 'SECOND_PERSON_REQUIRED', 'finance cannot skip the second person');
const alone = await root.req('POST', `/api/v1/payments/${solo}/refund`, { reason: 'Test refund', soloReason: 'Nobody else is here today' });
check(alone.waiting === false && alone.status === 'REFUNDED', 'a super admin can, with a reason');

console.log('3. Activity log');
const log = async (q) => (await admin.get(`/api/v1/auth/audit?${q}`)).items;
const about = await log(`entityId=${solo}`);
check(about.some((a) => a.action === 'payment.refund_approved' && a.details.approvedAlone === 'Nobody else is here today' && a.actorName), 'approving alone is in the log with the reason');
const mine = await admin.get(`/api/v1/auth/audit?actorId=${editor.user.id}&take=5`);
check(mine.items.length === 5 && mine.items.every((a) => a.actorId === editor.user.id) && mine.next && !mine.missing.length, `one person's activity: ${mine.items.length}, missing ${mine.missing}`);
const older = await log(`actorId=${editor.user.id}&take=5&before=${encodeURIComponent(mine.next)}`);
check(older.length > 0 && !older.some((a) => mine.items.some((b) => b.id === a.id)), 'older entries come after');
check((await log('actions=university.')).every((a) => a.action.startsWith('university.')), 'one kind of activity');
check(!JSON.stringify(await log('take=100')).match(/\+91\d{10}/), 'no phone numbers in the details');

console.log('4. Sessions');
const old = fPhone.refresh;
await fPhone.renew();
const lost = fPhone.refresh;
fPhone.refresh = old; // as if the answer never arrived
check((await fPhone.renew()).s === 200, 'after a lost answer the old token works once more');
const good = fPhone.refresh;
fPhone.refresh = lost;
await fPhone.renew(); // the token of the lost answer is also younger than a minute, so it continues too
check(fPhone.refresh !== lost, 'the lost one continues the same session');
check((await fPhone.call('GET', '/auth/me')).s === 200, 'and the person stays signed in');
void good;
finish();
