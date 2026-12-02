import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { Role } from '@aci/contracts';
import { logout as apiLogout, onSessionLost, refreshSession, verifyOtp } from '@/lib/api';
import type { SessionUser } from '@/lib/types';

type Status = 'loading' | 'authenticated' | 'anonymous';

interface AuthState {
  status: Status;
  user: SessionUser | null;
  /** Finishes an OTP login. Throws if the account is not an athlete account. */
  signIn: (challengeId: string, code: string, referralCode?: string) => Promise<{ isNewUser: boolean }>;
  signOut: () => Promise<void>;
}

const Ctx = createContext<AuthState | null>(null);

export class NotAnAthleteError extends Error {
  constructor() {
    super('This app is for athletes. Staff and university accounts please use the web portal.');
  }
}

/** Restores the session from the stored refresh token on launch. */
export function AuthProvider({ children }: { children: ReactNode }) {
  const [status, setStatus] = useState<Status>('loading');
  const [user, setUser] = useState<SessionUser | null>(null);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const r = await refreshSession();
      if (cancelled) return;
      if (r && r.user.role === Role.ATHLETE) {
        setUser(r.user);
        setStatus('authenticated');
      } else {
        if (r) await apiLogout();
        setStatus('anonymous');
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    onSessionLost(() => {
      setUser(null);
      setStatus('anonymous');
    });
    return () => onSessionLost(null);
  }, []);

  const signIn = useCallback(async (challengeId: string, code: string, referralCode?: string) => {
    const r = await verifyOtp(challengeId, code, referralCode);
    if (r.user.role !== Role.ATHLETE) {
      await apiLogout();
      throw new NotAnAthleteError();
    }
    setUser(r.user);
    setStatus('authenticated');
    return { isNewUser: r.isNewUser };
  }, []);

  const signOut = useCallback(async () => {
    await apiLogout();
    setUser(null);
    setStatus('anonymous');
  }, []);

  const value = useMemo(() => ({ status, user, signIn, signOut }), [status, user, signIn, signOut]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useAuth(): AuthState {
  const v = useContext(Ctx);
  if (!v) throw new Error('useAuth must be used inside <AuthProvider>');
  return v;
}
