// Unit tests for partner API signing (FGSN). Run: npm test -w @aci/marketing-service
import assert from 'node:assert/strict';
import { createHmac } from 'node:crypto';
import { describe, it } from 'node:test';
import { backoffMs, canonical, ipAllowed, memberRef, sha256Hex, sign, verify } from '../src/partner-sign.ts';

const SECRET = 'test-secret-that-is-at-least-32-chars-long';
const NOW = 1_780_000_000;
const TS = String(NOW);
const PATH = '/api/v1/partner/coupons/check';
const BODY = '{"code":"FGSN-ABCD2345"}';
const N = 'nonce-0123456789abcdef';

describe('partner request signing', () => {
  it('signs timestamp, method, path and body hash as documented', () => {
    const expected = createHmac('sha256', SECRET).update(`${TS}\n${N}\nPOST\n${PATH}\n${sha256Hex(BODY)}`).digest('hex');
    assert.equal(sign(SECRET, TS, N, 'post', PATH, BODY), `v1=${expected}`);
    assert.equal(canonical(TS, N, 'get', '/x?a=1', ''), `${TS}\n${N}\nGET\n/x?a=1\ne3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855`);
  });

  it('accepts a correct signature and refuses any change', () => {
    const signature = sign(SECRET, TS, N, 'POST', PATH, BODY);
    assert.deepEqual(verify(SECRET, { timestamp: TS, nonce: N, signature }, 'POST', PATH, BODY, NOW), { ok: true });
    assert.deepEqual(verify(SECRET, { timestamp: TS, nonce: N, signature }, 'POST', PATH, BODY.replace('ABCD', 'ABCE'), NOW), { ok: false, code: 'BAD_SIGNATURE' });
    assert.deepEqual(verify(SECRET, { timestamp: TS, nonce: N, signature }, 'POST', '/api/v1/partner/coupons/redeem', BODY, NOW), { ok: false, code: 'BAD_SIGNATURE' });
    assert.deepEqual(verify('another-secret-that-is-at-least-32-chars', { timestamp: TS, nonce: N, signature }, 'POST', PATH, BODY, NOW), { ok: false, code: 'BAD_SIGNATURE' });
    assert.deepEqual(verify(SECRET, { timestamp: TS, nonce: N }, 'POST', PATH, BODY, NOW), { ok: false, code: 'BAD_SIGNATURE' });
  });

  it('needs a well-formed nonce that is part of the signature', () => {
    const signature = sign(SECRET, TS, N, 'POST', PATH, BODY);
    assert.deepEqual(verify(SECRET, { timestamp: TS, signature }, 'POST', PATH, BODY, NOW), { ok: false, code: 'BAD_NONCE' });
    assert.deepEqual(verify(SECRET, { timestamp: TS, nonce: 'short', signature }, 'POST', PATH, BODY, NOW), { ok: false, code: 'BAD_NONCE' });
    assert.deepEqual(verify(SECRET, { timestamp: TS, nonce: 'nonce-0123456789abcdeX', signature }, 'POST', PATH, BODY, NOW), { ok: false, code: 'BAD_SIGNATURE' });
  });

  it('refuses stale, future and malformed timestamps', () => {
    const signature = sign(SECRET, TS, N, 'POST', PATH, BODY);
    assert.deepEqual(verify(SECRET, { timestamp: TS, nonce: N, signature }, 'POST', PATH, BODY, NOW + 301), { ok: false, code: 'STALE_REQUEST' });
    assert.deepEqual(verify(SECRET, { timestamp: TS, nonce: N, signature }, 'POST', PATH, BODY, NOW - 301), { ok: false, code: 'STALE_REQUEST' });
    assert.deepEqual(verify(SECRET, { timestamp: TS, nonce: N, signature }, 'POST', PATH, BODY, NOW + 300), { ok: true });
    assert.deepEqual(verify(SECRET, { timestamp: 'abc', nonce: N, signature }, 'POST', PATH, BODY, NOW), { ok: false, code: 'BAD_TIMESTAMP' });
    assert.deepEqual(verify(SECRET, { nonce: N, signature }, 'POST', PATH, BODY, NOW), { ok: false, code: 'BAD_TIMESTAMP' });
  });
});

describe('partner helpers', () => {
  it('member refs are stable, opaque and differ per partner', () => {
    const id = '7c0b6f0e-0000-4000-8000-000000000001';
    assert.equal(memberRef('FGSN', id), memberRef('FGSN', id));
    assert.match(memberRef('FGSN', id), /^m_[0-9a-f]{24}$/);
    assert.notEqual(memberRef('FGSN', id), memberRef('OTHER', id));
    assert.ok(!memberRef('FGSN', id).includes(id.slice(0, 8)));
  });

  it('IP allow-list (empty allows any; IPv4-mapped IPv6 counts)', () => {
    assert.equal(ipAllowed('1.2.3.4', []), true);
    assert.equal(ipAllowed('1.2.3.4', ['1.2.3.4', '5.6.7.8']), true);
    assert.equal(ipAllowed('::ffff:1.2.3.4', ['1.2.3.4']), true);
    assert.equal(ipAllowed('9.9.9.9', ['1.2.3.4']), false);
  });

  it('webhook retries back off up to 6 hours', () => {
    assert.equal(backoffMs(1), 60_000);
    assert.equal(backoffMs(2), 120_000);
    assert.equal(backoffMs(5), 16 * 60_000);
    assert.equal(backoffMs(20), 6 * 3600_000);
  });
});
