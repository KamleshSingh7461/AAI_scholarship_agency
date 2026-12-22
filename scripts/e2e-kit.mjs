// Shared by the staff app test scripts: counting checks, a stand-in for Expo's push service, and a phone with the app.
import { randomBytes, randomUUID } from 'node:crypto';
import http from 'node:http';
import { API, sleep } from './api-client.mjs';

let passed = 0;
const failures = [];
export const check = (cond, msg) => (cond ? passed++ : failures.push(msg));
export const finish = (crash) => {
  if (crash) failures.push(`stopped early: ${crash.message}`);
  for (const f of failures) console.log(`  ✖ ${f}`);
  console.log(failures.length ? `\n\x1b[31m${failures.length} failed\x1b[0m, ${passed} passed` : `\n\x1b[32mAll ${passed} checks passed.\x1b[0m`);
  process.exit(failures.length ? 1 : 0);
};
process.on('uncaughtException', finish);

// ---- stand-in for Expo
export const pushed = [];
export const gone = new Set();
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
export const got = (token, title) => pushed.some((m) => m.to === token && m.title === title);

// ---- one phone with the staff app
export class Phone {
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
    return { s: res.status, j: text && /json/.test(res.headers.get('content-type') ?? '') ? JSON.parse(text) : {} };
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
