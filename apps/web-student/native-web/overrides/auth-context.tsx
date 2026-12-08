'use client';
/**
 * Web version of apps/mobile/src/auth/auth-context.tsx, on top of the portal's AuthProvider (cookie session), so the
 * app screens and the portal pages share one login.
 */
import { useAuth as useWebAuth } from '@aci/web-shared/auth';
import { Role } from '@aci/contracts';
import { useCallback, useMemo, type ReactNode } from 'react';
import { logout as apiLogout, verifyOtp } from './api';
import type { SessionUser } from '@/native/src/lib/types';

export class NotAnAthleteError extends Error {
  constructor() {
    super('This app is for athletes. Staff and university accounts please use the web portal.');
  }
}

export function AuthProvider({ children }: { children: ReactNode }) {
  return <>{children}</>;
}

export function useAuth() {
  const web = useWebAuth();
  const { setSession, logout } = web;
  const signIn = useCallback(
    async (challengeId: string, code: string, referralCode?: string) => {
      const r = await verifyOtp(challengeId, code, referralCode);
      if (r.user.role !== Role.ATHLETE) {
        await apiLogout();
        throw new NotAnAthleteError();
      }
      setSession(r.accessToken, r.user);
      return { isNewUser: r.isNewUser };
    },
    [setSession],
  );
  const signOut = useCallback(() => logout(), [logout]);
  return useMemo(() => ({ status: web.status, user: web.user as SessionUser | null, signIn, signOut }), [web.status, web.user, signIn, signOut]);
}
