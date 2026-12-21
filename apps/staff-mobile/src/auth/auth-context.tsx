import * as Device from 'expo-device';
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { AppState, Platform } from 'react-native';
import { api, logout, onSessionLost, refreshSession, verifyOtp } from '@/lib/api';
import { APP_VERSION } from '@/lib/config';
import { clearShownPush, pushToken } from '@/lib/push';
import { mayUseApp } from '@/lib/rules';
import { installId } from '@/lib/session-store';
import type { Registration, SessionUser } from '@/lib/types';

/** How often an open app asks the server whether it may still be used. */
const CHECK_MS = 60_000;

type Status = 'loading' | 'offline' | 'signed-out' | 'signed-in';

interface AuthState {
  status: Status;
  user: SessionUser | null;
  /** This phone as the server knows it; null until it answered. */
  phone: Registration | null;
  /** Why the app is back at the sign-in screen, when the person did not sign out. */
  notice: string | null;
  signIn: (challengeId: string, code: string) => Promise<void>;
  signOut: () => Promise<void>;
  /** Tells the server about this phone again (e.g. after notifications were allowed) and gets its answer. */
  checkPhone: () => Promise<void>;
  retry: () => void;
}

const Ctx = createContext<AuthState | null>(null);
const NOT_STAFF = 'This app is for the Alumni Connect India team. University and referral accounts please use the web portal.';

export function AuthProvider({ children }: { children: ReactNode }) {
  const [status, setStatus] = useState<Status>('loading');
  const [user, setUser] = useState<SessionUser | null>(null);
  const [phone, setPhone] = useState<Registration | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const end = useCallback((why: string | null) => {
    setUser(null);
    setPhone(null);
    setNotice(why);
    setStatus('signed-out');
    void clearShownPush();
  }, []);

  const checking = useRef<Promise<void> | null>(null);
  const checkPhone = useCallback((): Promise<void> => {
    checking.current ??= (async () => {
      const r = await api<Registration>('/auth/me/phone', {
        method: 'PUT',
        body: {
          installId: await installId(),
          name: (Device.deviceName ?? Device.modelName ?? 'Phone').slice(0, 80),
          platform: Platform.OS === 'ios' ? 'IOS' : Platform.OS === 'android' ? 'ANDROID' : 'WEB',
          osVersion: Device.osVersion?.slice(0, 40) || undefined,
          appVersion: APP_VERSION,
          pushToken: await pushToken(),
        },
      });
      // The approval for ID checks changed: what this phone may do is written in the access token.
      if (r.refreshNeeded) await refreshSession();
      setPhone(r);
    })()
      .catch(() => undefined) // offline: the next check tries again, and the server refuses what is not allowed
      .finally(() => (checking.current = null));
    return checking.current;
  }, []);

  const enter = useCallback(
    async (u: SessionUser) => {
      if (!mayUseApp(u)) {
        await logout();
        return end(NOT_STAFF);
      }
      setUser(u);
      setNotice(null);
      setStatus('signed-in');
      void checkPhone();
    },
    [checkPhone, end],
  );

  const start = useCallback(async () => {
    setStatus('loading');
    const r = await refreshSession();
    if (r.state === 'ok') await enter(r.user);
    else setStatus(r.state);
  }, [enter]);

  useEffect(() => {
    onSessionLost(() => end('You were signed out. Sign in again, or ask an admin.'));
    void start();
    return () => onSessionLost(null);
  }, [start, end]);

  // A person who was disabled, or a phone that was signed out, leaves the app without touching anything.
  useEffect(() => {
    if (status !== 'signed-in') return;
    const t = setInterval(() => AppState.currentState === 'active' && void checkPhone(), CHECK_MS);
    const s = AppState.addEventListener('change', (now) => now === 'active' && void checkPhone());
    return () => {
      clearInterval(t);
      s.remove();
    };
  }, [status, checkPhone]);

  const signIn = useCallback(async (challengeId: string, code: string) => enter(await verifyOtp(challengeId, code)), [enter]);
  const signOut = useCallback(async () => {
    await logout();
    end(null);
  }, [end]);

  const value = useMemo(() => ({ status, user, phone, notice, signIn, signOut, checkPhone, retry: () => void start() }), [status, user, phone, notice, signIn, signOut, checkPhone, start]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useAuth(): AuthState {
  const v = useContext(Ctx);
  if (!v) throw new Error('useAuth must be used inside <AuthProvider>');
  return v;
}
