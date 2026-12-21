#!/usr/bin/env node
// Staff phones, against a running local stack: sign-in from the app, approval for ID checks, push messages and signing
// a phone out. Plays Expo's push service itself on port 4998, so the notification service needs
// PUSH_PROVIDER=expo and EXPO_PUSH_URL=http://localhost:4998.
// Usage: npm run e2e:phones
import { randomBytes, randomUUID } from 'node:crypto';
import http from 'node:http';
import { API, env, Session, sleep, staff, waitFor } from './api-client.mjs';

let passed = 0;
const failures = [];
const check = (cond, msg) => (cond ? passed++ : failures.push(msg));
const finish = (crash) => {
  if (crash) failures.push(`stopped early: ${crash.message}`);
  for (const f of failures) console.log(`  ✖ ${f}`);
  console.log(failures.length ? `\n\x1b[31m${failures.length} failed\x1b[0m, ${passed} passed` : `\n\x1b[32mAll ${passed} checks passed.\x1b[0m`);
  process.exit(failures.length ? 1 : 0);
};
process.on('uncaughtException', finish);

// ---- stand-in for Expo
const pushed = [];
const gone = new Set();
http
  .createServer(async (req, res) => {
    let raw = '';
    for await (const c of req) raw += c;
    const messages = JSON.parse(raw);
    pushed.push(...messages);
    res.setHeader('content-type', 'application/json');
    res.end(JSON.stringify({ data: messages.map((m) => (gone.has(m.to) ? { status: 'error', details: { error: 'DeviceNotRegistered' } } : { status: 'ok', id: randomUUID() })) }));
  })
  .listen(4998);
const got = (token, title) => pushed.some((m) => m.to === token && m.title === title);

// ---- one phone with the staff app
class Phone {
  constructor(name) {
    this.name = name;
    this.installId = randomBytes(32).toString('hex');
    this.push = `ExponentPushToken[${randomBytes(11).toString('hex')}]`;
  }
  async call(method, path, body, auth = true) {
    const res = await fetch(`${API}/api/v1${path}`, {
      method,
      headers: { 'x-aci-client': 'mobile', 'content-type': 'application/json', ...(auth ? { authorization: `Bearer ${this.access}` } : {}) },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    const text = await res.text();
    return { s: res.status, j: text ? JSON.parse(text) : {} };
  }
  async signIn(phone) {
    let c = await this.call('POST', '/auth/otp/request', { phone, channel: 'WHATSAPP', audience: 'staff' }, false);
    if (c.s === 429) {
      await sleep((c.j.retryAfterSeconds + 1) * 1000);
      c = await this.call('POST', '/auth/otp/request', { phone, channel: 'WHATSAPP', audience: 'staff' }, false);
    }
    const v = await this.call('POST', '/auth/otp/verify', { challengeId: c.j.challengeId, code: c.j.devCode }, false);
    if (!v.j.accessToken) throw new Error(`${this.name} could not sign in: ${JSON.stringify(v.j)}`);
    this.access = v.j.accessToken;
    this.refresh = v.j.refreshToken;
    return this.register();
  }
  async register(extra = {}) {
    const r = await this.call('PUT', '/auth/me/phone', { installId: this.installId, name: this.name, platform: 'ANDROID', osVersion: '16', appVersion: '1.0.0', pushToken: this.push, ...extra });
    if (r.j.phone) this.id = r.j.phone.id;
    return r;
  }
  async renew() {
    const r = await this.call('POST', '/auth/refresh', { refreshToken: this.refresh }, false);
    if (r.s === 200) [this.access, this.refresh] = [r.j.accessToken, r.j.refreshToken];
    return r;
  }
}

const root = new Session('root');
await root.login(env.SEED_SUPER_ADMIN_PHONE, 'staff');
// Own numbers, so this can run next to the other scripts.
const [verifier, support, admin] = [await staff(root, 21, ['REVIEWER']), await staff(root, 22, ['SUPPORT']), await staff(root, 23, ['ADMIN'])];
const [vNo, sNo, aNo] = [21, 22, 23].map((n) => `+91999990${1000 + n}`);

console.log('1. A new phone may not check IDs');
const [vPhone, sPhone, aPhone] = [new Phone('Verifier phone'), new Phone('Support phone'), new Phone('Admin phone')];
const first = await vPhone.signIn(vNo);
await Promise.all([sPhone.signIn(sNo), aPhone.signIn(aNo)]);
check(first.j.phone.idChecks === 'NONE' && first.j.mayCheckIds === true && !first.j.refreshNeeded, 'the phone is listed, not approved');
const someone = randomUUID();
const pending = await vPhone.call('GET', '/documents/admin/stats');
check(pending.s === 403 && pending.j.code === 'PHONE_NOT_APPROVED', `documents are refused: ${pending.s} ${pending.j.code}`);
check((await vPhone.call('POST', `/athletes/${someone}/review`, {})).j.code === 'PHONE_NOT_APPROVED', 'verifying is refused');
const people = await vPhone.call('GET', '/athletes?pageSize=1');
check(people.s === 200 && !('dateOfBirth' in (people.j.items[0] ?? {})) && !('review' in (people.j.items[0] ?? {})), 'only basic athlete details are shown');
check((await verifier.get('/api/v1/documents/admin/stats')) !== undefined, 'the same person can check IDs on the web portal');
check((await sPhone.call('GET', '/documents/admin/stats')).j.code === 'FORBIDDEN', 'a support agent is refused as before');
check((await sPhone.call('GET', '/notifications/whatsapp/inbox/conversations')).s !== 403, 'a support agent needs no approval for chats');
check((await sPhone.call('POST', '/auth/me/phone/id-checks')).j.code === 'FORBIDDEN', 'a support agent cannot ask for ID checks');
check((await verifier.req('PUT', '/api/v1/auth/me/phone', { installId: vPhone.installId, name: 'x', platform: 'WEB', appVersion: '1.0.0' }, { expect: [400] })).code === 'NOT_STAFF_APP', 'a browser cannot register as a phone');

console.log('2. Asking and approving');
check((await vPhone.call('POST', '/auth/me/phone/id-checks')).j.idChecks === 'ASKED', 'the verifier asks');
await waitFor('push to the admin', () => got(aPhone.push, 'Phone waiting for approval'), { timeoutMs: 10_000 });
check(!got(sPhone.push, 'Phone waiting for approval') && !got(vPhone.push, 'Phone waiting for approval'), 'only people who can approve are told');
check((await admin.get('/api/v1/auth/phones'))[0]?.id === vPhone.id || (await admin.get('/api/v1/auth/phones')).some((p) => p.id === vPhone.id && p.idChecks === 'ASKED'), 'the request is on the admin list');
const approve = (who, id, allow = true) => who.req('POST', `/api/v1/auth/phones/${id}/id-checks`, { allow }, { expect: [403, 409] });
check((await vPhone.call('POST', `/auth/phones/${vPhone.id}/id-checks`, { allow: true })).j.code === 'FORBIDDEN', 'a verifier cannot approve their own phone');
check((await aPhone.call('POST', `/auth/phones/${aPhone.id}/id-checks`, { allow: true })).j.code === 'FORBIDDEN', 'an admin cannot approve their own phone');
check((await approve(admin, sPhone.id)).code === 'NOT_A_VERIFIER', 'a support phone cannot be approved');
const was = vPhone.access;
check((await approve(admin, vPhone.id)).idChecks === 'APPROVED', 'an admin approves');
check((await vPhone.call('GET', '/documents/admin/stats')).s === 401, 'the old access token ends at once');
check((await vPhone.renew()).s === 200 && vPhone.access !== was, 'the app gets a new one without signing in again');
check((await vPhone.call('GET', '/documents/admin/stats')).s === 200, 'and now checks IDs');
await waitFor('push to the verifier', () => got(vPhone.push, 'Phone approved'), { timeoutMs: 10_000 });

console.log('3. Another phone, or the same phone after signing out');
const second = new Phone('Second phone');
check((await second.signIn(vNo)).j.phone.idChecks === 'NONE', 'approval is for one phone, not for the person');
check((await second.call('GET', '/documents/admin/stats')).j.code === 'PHONE_NOT_APPROVED', 'the second phone is refused');
const mine = (await vPhone.call('GET', '/auth/me/phones')).j.map((p) => p.id); // may also hold phones of an earlier run
check(mine.includes(vPhone.id) && mine.includes(second.id), 'the person sees both phones');
await vPhone.call('POST', '/auth/logout', { refreshToken: vPhone.refresh }, false);
check((await vPhone.call('GET', '/auth/me')).s === 401, 'signing out ends the access token');
const back = await vPhone.signIn(vNo);
check(back.j.phone.idChecks === 'APPROVED' && back.j.refreshNeeded, 'after a normal sign-out the phone is still approved');
await vPhone.renew();
check((await vPhone.call('GET', '/documents/admin/stats')).s === 200, 'and works after one refresh');
await approve(admin, vPhone.id, false);
await vPhone.renew();
check((await vPhone.call('GET', '/documents/admin/stats')).j.code === 'PHONE_NOT_APPROVED', 'approval can be taken back at once');

console.log('4. Emergency sign-out');
await approve(admin, vPhone.id);
await vPhone.renew();
check((await admin.req('POST', `/api/v1/auth/phones/${aPhone.id}/sign-out`, {}, { expect: [403] })).code === 'FORBIDDEN', 'an admin cannot sign out an admin');
await admin.post(`/api/v1/auth/phones/${vPhone.id}/sign-out`);
check((await vPhone.call('GET', '/auth/me')).s === 401, 'the phone is signed out at once');
check((await vPhone.renew()).s === 401, 'and cannot come back without a code');
check((await second.call('GET', '/auth/me')).s === 200, "the person's other phone stays signed in");
check((await vPhone.signIn(vNo)).j.phone.idChecks === 'NONE', 'it has to be approved again');
await vPhone.call('POST', `/auth/me/phones/${second.id}/sign-out`);
check((await second.renew()).s === 401, 'a person can sign out their own other phone');
check((await vPhone.call('POST', `/auth/me/phones/${sPhone.id}/sign-out`)).s === 404, "but not somebody else's");

console.log('5. Push only reaches the right phones');
await sPhone.call('POST', '/auth/me/phone/test-push');
await waitFor('test push', () => got(sPhone.push, 'Notifications work'), { timeoutMs: 10_000 });
check(pushed.every((m) => !/\d{4}|@/.test(m.title + m.body)), 'no numbers or addresses in any message');
const handed = new Phone('Handed over');
handed.push = sPhone.push;
await handed.signIn(aNo);
const n = pushed.length;
await sPhone.call('POST', '/auth/me/phone/test-push');
await sleep(2500);
check(pushed.length === n, 'after a colleague takes the phone, the first person’s messages stop');
gone.add(handed.push);
await handed.call('POST', '/auth/me/phone/test-push');
await waitFor('push to the removed app', () => pushed.length > n, { timeoutMs: 10_000 });
await sleep(700);
const m = pushed.length;
await handed.call('POST', '/auth/me/phone/test-push');
await sleep(2500);
check(!pushed.slice(m).some((x) => x.to === handed.push), 'an address Expo reports as gone is not used again');

console.log('6. Old app, bad data, disabled person');
check((await sPhone.register({ appVersion: '0.9.0' })).j.updateRequired === true, 'an old app is told to update');
check((await sPhone.register({ pushToken: 'https://example.com' })).s === 400, 'a wrong push address is refused');
check((await sPhone.register()).j.updateRequired === false, 'the current app is not');
const shown = JSON.stringify([(await sPhone.call('GET', '/auth/me/phones')).j, await root.get('/api/v1/auth/phones')]);
check(!shown.includes('PushToken') && !shown.includes('installHash'), 'push addresses and install values are never shown');
await admin.patch(`/api/v1/auth/users/${support.user.id}`, { status: 'DISABLED' });
check((await sPhone.call('GET', '/auth/me')).s === 401 && (await sPhone.renew()).s === 401, 'a disabled person loses the phone at once');
check(!(await admin.get('/api/v1/auth/phones')).some((p) => p.id === sPhone.id), 'and the phone leaves the list');
finish();
