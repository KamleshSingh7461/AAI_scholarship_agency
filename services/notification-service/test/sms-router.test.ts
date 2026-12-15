import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createRequire } from 'node:module';
const { CountrySmsRouter } = createRequire(import.meta.url)('../dist/providers/sms-router.js');

const fake = (name: string, sent: string[]) => ({
  name,
  sendOtp: async (to: string) => (sent.push(`${name}:${to}`), { provider: name }),
  send: async (to: string) => (sent.push(`${name}:${to}`), { provider: name }),
});

test('Indian numbers use the Indian route, others the international one', async () => {
  const sent: string[] = [];
  const r = new CountrySmsRouter(fake('in', sent), fake('intl', sent));
  await r.sendOtp('+919876543210', '123456', 5);
  await r.sendOtp('+447911123456', '123456', 5);
  await r.send('+19175550100', 'hi');
  assert.deepEqual(sent, ['in:+919876543210', 'intl:+447911123456', 'intl:+19175550100']);
});

test('without an international provider a foreign number is never given to the Indian route', async () => {
  const sent: string[] = [];
  const r = new CountrySmsRouter(fake('in', sent), null);
  await assert.rejects(() => r.sendOtp('+19876543210', '123456', 5), (e: any) => e.retryable === false && /not set up/.test(e.message));
  await assert.rejects(() => r.send('+19876543210', 'hi'));
  assert.deepEqual(sent, []);
});
