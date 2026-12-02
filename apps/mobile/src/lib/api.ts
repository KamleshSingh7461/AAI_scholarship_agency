import { API_URL } from './config';
import { clearRefreshToken, readRefreshToken, saveRefreshToken } from './session-store';
import type { OtpChallenge, SessionUser, VerifyOtpResponse } from './types';

/**
 * Typed client for the API gateway.
 *
 * Session model (see docs/ARCHITECTURE.md, "Security model"):
 *  - 15-minute access token, kept in memory only.
 *  - 30-day refresh token, rotated on every use. The app asks for it with `x-aci-client: mobile`; an auth-service with
 *    mobile support returns it in the JSON body and the app keeps it in SecureStore ("token" mode).
 *  - An auth-service without mobile support (older deploys) ignores that header and sets the usual httpOnly cookie.
 *    React Native's native HTTP stack keeps that cookie, so the app falls back to cookie refresh ("cookie" mode).
 */

export class ApiError extends Error {
  constructor(
    readonly status: number,
    readonly code: string | undefined,
    message: string,
    readonly body: any,
  ) {
    super(message);
  }
}

const PREFIX = '/api/v1';
const TIMEOUT_MS = 20_000;

let accessToken: string | null = null;
let refreshing: Promise<RefreshResult | null> | null = null;
let sessionLostListener: (() => void) | null = null;

export interface RefreshResult {
  accessToken: string;
  user: SessionUser;
}

/** Called when a refresh fails mid-session so the UI can return to the logged-out state. */
export function onSessionLost(fn: (() => void) | null) {
  sessionLostListener = fn;
}

async function parse(res: Response) {
  const text = await res.text();
  if (!text) return undefined;
  try {
    return JSON.parse(text);
  } catch {
    return { message: text };
  }
}

function errorFrom(res: Response, body: any): ApiError {
  const infra = res.status >= 500 && (!body?.statusCode || body?.message === 'Internal Server Error');
  const msg = infra
    ? 'We could not reach the server. Please check your connection and try again in a moment.'
    : Array.isArray(body?.message)
      ? body.message.join(', ')
      : (body?.message ?? `Request failed (${res.status})`);
  return new ApiError(res.status, body?.code, msg, body);
}

async function send(path: string, init: RequestInit & { headers?: Record<string, string> }): Promise<Response> {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), TIMEOUT_MS);
  try {
    return await fetch(`${API_URL}${PREFIX}${path}`, { credentials: 'include', ...init, signal: ctrl.signal });
  } catch (e) {
    throw new ApiError(0, 'NETWORK', (e as Error)?.name === 'AbortError' ? 'The server took too long to answer. Please try again.' : 'No internet connection. Please check your network and try again.', null);
  } finally {
    clearTimeout(timer);
  }
}

/** Stores whatever the server handed back after login/refresh. */
async function adoptTokens(body: { accessToken: string; refreshToken?: string }) {
  accessToken = body.accessToken;
  if (body.refreshToken) await saveRefreshToken(body.refreshToken);
}

/** Rotates the refresh token and returns a fresh access token (single-flight). Null = not logged in. */
export function refreshSession(): Promise<RefreshResult | null> {
  if (!refreshing) {
    refreshing = (async () => {
      try {
        const stored = await readRefreshToken();
        const res = stored
          ? await send('/auth/refresh', {
              method: 'POST',
              headers: { 'x-aci-client': 'mobile', 'content-type': 'application/json' },
              body: JSON.stringify({ refreshToken: stored }),
            })
          : await send('/auth/refresh', { method: 'POST', headers: { 'x-aci-client': 'web' } });
        const body = await parse(res);
        if (!res.ok) {
          // Only a definite "no" from the server ends the session; offline keeps the stored token for next time.
          if (res.status === 401 || res.status === 403) {
            accessToken = null;
            if (stored) await clearRefreshToken();
          }
          return null;
        }
        await adoptTokens(body);
        return { accessToken: body.accessToken, user: body.user };
      } catch {
        return null;
      } finally {
        setTimeout(() => (refreshing = null), 0);
      }
    })();
  }
  return refreshing;
}

export interface RequestOptions {
  method?: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
  body?: unknown;
  query?: Record<string, string | number | boolean | undefined | null>;
}

export async function api<T = unknown>(path: string, opts: RequestOptions = {}): Promise<T> {
  const qs = Object.entries(opts.query ?? {})
    .filter(([, v]) => v !== undefined && v !== null && v !== '')
    .map(([k, v]) => `${encodeURIComponent(k)}=${encodeURIComponent(String(v))}`)
    .join('&');
  const fullPath = qs ? `${path}?${qs}` : path;

  const go = (token: string | null) =>
    send(fullPath, {
      method: opts.method ?? (opts.body !== undefined ? 'POST' : 'GET'),
      headers: {
        accept: 'application/json',
        'x-aci-client': 'mobile',
        ...(opts.body !== undefined ? { 'content-type': 'application/json' } : {}),
        ...(token ? { authorization: `Bearer ${token}` } : {}),
      },
      body: opts.body !== undefined ? JSON.stringify(opts.body) : undefined,
    });

  let res = await go(accessToken);
  if (res.status === 401 && !path.startsWith('/auth/')) {
    const r = await refreshSession();
    if (r) res = await go(r.accessToken);
    else sessionLostListener?.();
  }
  const body = await parse(res);
  if (!res.ok) throw errorFrom(res, body);
  return body as T;
}

// ---- auth ----

export const requestOtp = (phone: string, channel: 'WHATSAPP' | 'SMS') =>
  api<OtpChallenge>('/auth/otp/request', { method: 'POST', body: { phone, channel, audience: 'student' } });

/** `referralCode` (a staff or athlete code) only counts when this creates a new account. */
export async function verifyOtp(challengeId: string, code: string, referralCode?: string): Promise<VerifyOtpResponse> {
  const ref = referralCode?.trim().toUpperCase();
  const r = await api<VerifyOtpResponse>('/auth/otp/verify', { method: 'POST', body: { challengeId, code, ...(ref ? { referralCode: ref } : {}) } });
  await adoptTokens(r);
  return r;
}

export async function logout(): Promise<void> {
  const stored = await readRefreshToken();
  try {
    if (stored) {
      await send('/auth/logout', { method: 'POST', headers: { 'x-aci-client': 'mobile', 'content-type': 'application/json' }, body: JSON.stringify({ refreshToken: stored }) });
    } else {
      await send('/auth/logout', { method: 'POST', headers: { 'x-aci-client': 'web' } });
    }
  } catch {
    // Logging out must work offline too; the server session then simply expires.
  } finally {
    accessToken = null;
    await clearRefreshToken();
  }
}

export const isLoggedInLocally = () => accessToken !== null;
