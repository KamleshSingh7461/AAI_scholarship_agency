/**
 * Web version of apps/mobile/src/lib/api.ts: the portal's API client (same-origin /api/v1, refresh cookie, access
 * token in memory) with the app's function names.
 */
import { api as webApi, ApiError, refreshAccessToken, setAccessToken, type RequestOptions as WebRequestOptions } from '@aci/web-shared';
import { clearReferralCode, getReferralCode } from '@aci/web-shared/tracking';
import type { OtpChallenge, SessionUser, VerifyOtpResponse } from '@/native/src/lib/types';

export { ApiError };

export interface RequestOptions {
  method?: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
  body?: unknown;
  query?: WebRequestOptions['query'];
}

export function api<T = unknown>(path: string, opts: RequestOptions = {}): Promise<T> {
  return webApi<T>(path, opts);
}

export interface RefreshResult {
  accessToken: string;
  user: SessionUser;
}

export async function refreshSession(): Promise<RefreshResult | null> {
  const token = await refreshAccessToken();
  if (!token) return null;
  try {
    return { accessToken: token, user: await webApi<SessionUser>('/auth/me') };
  } catch {
    return null;
  }
}

export function onSessionLost(_fn: (() => void) | null) {}

export const requestOtp = (phone: string, channel: 'WHATSAPP' | 'SMS') =>
  api<OtpChallenge>('/auth/otp/request', { method: 'POST', body: { phone, channel, audience: 'student' } });

/** As on the portal's sign-up, a staff referral code from a ?ref= link is kept with a new account. */
export async function verifyOtp(challengeId: string, code: string): Promise<VerifyOtpResponse> {
  const referralCode = getReferralCode();
  const r = await api<VerifyOtpResponse>('/auth/otp/verify', { method: 'POST', body: { challengeId, code, ...(referralCode ? { referralCode } : {}) } });
  if (referralCode && r.isNewUser) clearReferralCode();
  return r;
}

export async function logout(): Promise<void> {
  await fetch('/api/v1/auth/logout', { method: 'POST', credentials: 'same-origin', headers: { 'x-aci-client': 'web' } }).catch(() => undefined);
  setAccessToken(null);
}

export const isLoggedInLocally = () => true;
