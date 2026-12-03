// Request signing for the partner API (FGSN Learn) and our webhooks to partners. Pure functions, unit-tested in
// test/partner.test.ts; the same scheme is documented for the partner in docs/partners/fgsn-api.md.
//
//   X-ACI-Key-Id:    the partner's key id
//   X-ACI-Timestamp: unix seconds when the request was signed
//   X-ACI-Nonce:     a new random value for every request (16-64 of A-Z a-z 0-9 _ -)
//   X-ACI-Signature: v1=<hex HMAC-SHA256(secret, timestamp + LF + nonce + LF + METHOD + LF + path with query + LF + hex SHA-256 of body)>
//
// Requests older or newer than MAX_SKEW_SECONDS are refused, and each nonce is accepted once (replay check), so a
// retry is simply signed again with a new nonce.
import { createHash, createHmac, timingSafeEqual } from 'node:crypto';

export const MAX_SKEW_SECONDS = 300;
export const NONCE = /^[A-Za-z0-9_-]{16,64}$/;

export const sha256Hex = (body: Buffer | string) => createHash('sha256').update(body).digest('hex');

export function canonical(timestamp: string, nonce: string, method: string, path: string, body: Buffer | string): string {
  return [timestamp, nonce, method.toUpperCase(), path, sha256Hex(body)].join('\n');
}

export function sign(secret: string, timestamp: string, nonce: string, method: string, path: string, body: Buffer | string): string {
  return `v1=${createHmac('sha256', secret).update(canonical(timestamp, nonce, method, path, body)).digest('hex')}`;
}

export type VerifyResult = { ok: true } | { ok: false; code: 'BAD_TIMESTAMP' | 'STALE_REQUEST' | 'BAD_NONCE' | 'BAD_SIGNATURE' };

export function verify(
  secret: string,
  h: { timestamp?: string; nonce?: string; signature?: string },
  method: string,
  path: string,
  body: Buffer | string,
  nowSeconds = Math.floor(Date.now() / 1000),
): VerifyResult {
  if (!h.timestamp || !/^\d{9,11}$/.test(h.timestamp)) return { ok: false, code: 'BAD_TIMESTAMP' };
  if (Math.abs(nowSeconds - Number(h.timestamp)) > MAX_SKEW_SECONDS) return { ok: false, code: 'STALE_REQUEST' };
  if (!h.nonce || !NONCE.test(h.nonce)) return { ok: false, code: 'BAD_NONCE' };
  const want = Buffer.from(sign(secret, h.timestamp, h.nonce, method, path, body));
  const got = Buffer.from(h.signature ?? '');
  return want.length === got.length && timingSafeEqual(want, got) ? { ok: true } : { ok: false, code: 'BAD_SIGNATURE' };
}

/** Stable, opaque id for an athlete as a partner sees them (never our user id, phone or name). */
export function memberRef(partner: string, userId: string): string {
  return `m_${createHash('sha256').update(`aci-partner:${partner}:${userId}`).digest('hex').slice(0, 24)}`;
}

/** Client IP allowed? An empty list allows any IP (signature still required). IPv4-mapped IPv6 counts as IPv4. */
export function ipAllowed(ip: string, allow: string[]): boolean {
  if (!allow.length) return true;
  const plain = ip.replace(/^::ffff:/i, '');
  return allow.includes(plain);
}

/** Retry delay after `attempts` failed webhook calls: 1, 2, 4 … minutes, at most 6 hours. */
export function backoffMs(attempts: number): number {
  return Math.min(60_000 * 2 ** Math.max(0, attempts - 1), 6 * 3600_000);
}
