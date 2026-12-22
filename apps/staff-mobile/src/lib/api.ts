import { API_URL } from './config';
import { clearRefreshToken, readRefreshToken, saveRefreshToken } from './session-store';
import type { SessionUser } from './types';

/**
 * Client for the API gateway. The 15-minute access token stays in memory; the refresh token, new on every use, is in the
 * phone's secure storage.
 */
export class ApiError extends Error {
  constructor(
    readonly status: number,
    readonly code: string | undefined,
    message: string,
    readonly body?: any,
  ) {
    super(message);
  }
}

const TIMEOUT_MS = 20_000;
/** These answer 401 for their own reasons, so a refresh would not help. */
const NO_REFRESH = ['/auth/otp/', '/auth/refresh', '/auth/logout'];

let accessToken: string | null = null;
let refreshing: Promise<Refresh> | null = null;
let onLost: (() => void) | null = null;

/** Called when the server ended this session: signed out from elsewhere, disabled, or expired. */
export const onSessionLost = (fn: (() => void) | null) => void (onLost = fn);

export const readBlob = (b: Blob) =>
  new Promise<string>((done, fail) => {
    const r = new FileReader();
    r.onload = () => done(r.result as string);
    r.onerror = () => fail(new Error('The file could not be opened'));
    r.readAsDataURL(b);
  });

/** A picture held in memory only, as a data: address. `pages`: how many the document has. */
export interface Picture {
  uri: string;
  pages: number;
}

/** `file`: the answer is a picture, and `json` becomes a Picture. */
async function send(path: string, method: string, body?: unknown, token?: string | null, file = false, timeoutMs = TIMEOUT_MS): Promise<{ res: Response; json: any }> {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const res = await fetch(`${API_URL}/api/v1${path}`, {
      method,
      signal: ctrl.signal,
      // The session is the token in the header, never a cookie.
      credentials: 'omit',
      headers: {
        accept: 'application/json',
        'x-aci-client': 'mobile',
        ...(body !== undefined ? { 'content-type': 'application/json' } : {}),
        ...(token ? { authorization: `Bearer ${token}` } : {}),
      },
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });
    if (file && res.ok) return { res, json: { uri: await readBlob(await res.blob()), pages: Number(res.headers.get('x-pages') ?? 1) } satisfies Picture };
    const text = await res.text();
    let json: any;
    try {
      json = text ? JSON.parse(text) : undefined;
    } catch {
      json = undefined;
    }
    return { res, json };
  } catch (e) {
    throw new ApiError(0, 'NETWORK', (e as Error)?.name === 'AbortError' ? 'The server took too long to answer. Please try again.' : 'No internet connection. Please check your network and try again.');
  } finally {
    clearTimeout(timer);
  }
}

function errorFrom(status: number, body: any): ApiError {
  if (status >= 500 && !body?.code) return new ApiError(status, undefined, 'The server has a problem. Please try again in a moment.', body);
  const msg = Array.isArray(body?.message) ? body.message.join(', ') : (body?.message ?? `Request failed (${status})`);
  return new ApiError(status, body?.code, msg, body);
}

type Refresh = { state: 'ok'; user: SessionUser } | { state: 'signed-out' } | { state: 'offline' };

/** Gets a new access token; calls made at the same time share one refresh. Only a clear "no" from the server ends the session. */
export function refreshSession(): Promise<Refresh> {
  refreshing ??= (async (): Promise<Refresh> => {
    try {
      const stored = await readRefreshToken();
      if (!stored) return { state: 'signed-out' };
      const { res, json } = await send('/auth/refresh', 'POST', { refreshToken: stored });
      if (res.ok) {
        accessToken = json.accessToken;
        await saveRefreshToken(json.refreshToken);
        return { state: 'ok', user: json.user };
      }
      if (res.status !== 401 && res.status !== 403) return { state: 'offline' };
      accessToken = null;
      await clearRefreshToken();
      return { state: 'signed-out' };
    } catch {
      return { state: 'offline' };
    }
  })().finally(() => (refreshing = null));
  return refreshing;
}

export async function api<T = unknown>(path: string, opts: { method?: string; body?: unknown; query?: Record<string, string | number | undefined>; file?: boolean; timeoutMs?: number } = {}): Promise<T> {
  const qs = Object.entries(opts.query ?? {})
    .filter(([, v]) => v !== undefined && v !== '')
    .map(([k, v]) => `${encodeURIComponent(k)}=${encodeURIComponent(String(v))}`)
    .join('&');
  const method = opts.method ?? (opts.body !== undefined ? 'POST' : 'GET');
  const go = () => send(qs ? `${path}?${qs}` : path, method, opts.body, accessToken, opts.file, opts.timeoutMs);

  let { res, json } = await go();
  if (res.status === 401 && !NO_REFRESH.some((p) => path.startsWith(p))) {
    const r = await refreshSession();
    if (r.state === 'ok') ({ res, json } = await go());
    else if (r.state === 'signed-out') onLost?.();
    else throw new ApiError(0, 'NETWORK', 'No internet connection. Please check your network and try again.');
  }
  if (!res.ok) throw errorFrom(res.status, json);
  return json as T;
}

export async function verifyOtp(challengeId: string, code: string): Promise<SessionUser> {
  const r = await api<{ accessToken: string; refreshToken: string; user: SessionUser }>('/auth/otp/verify', { body: { challengeId, code } });
  accessToken = r.accessToken;
  await saveRefreshToken(r.refreshToken);
  return r.user;
}

/** Signs this phone out, also without internet: the token is gone from the phone either way. */
export async function logout(): Promise<void> {
  const stored = await readRefreshToken();
  accessToken = null;
  await clearRefreshToken();
  if (stored) await send('/auth/logout', 'POST', { refreshToken: stored }).catch(() => undefined);
}
