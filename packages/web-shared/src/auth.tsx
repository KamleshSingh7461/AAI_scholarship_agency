'use client';
import { usePathname, useRouter } from 'next/navigation';
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { api, getActingUniversity, refreshAccessToken, setAccessToken, setActingUniversity, type ActingUniversity } from './api';
import { PageLoader } from './ui';

export interface SessionUser {
  id: string;
  /** null only for a university point of contact who signs in by email */
  phone: string | null;
  email: string | null;
  fullName: string | null;
  role: string;
  status: string;
  universityId: string | null;
}

interface AuthState {
  status: 'loading' | 'authenticated' | 'anonymous';
  /** While a super admin manages a university, the university's view: role UNIVERSITY_REP and that university. */
  user: SessionUser | null;
  /** The university a super admin is managing in this tab, or null. */
  actingAs: ActingUniversity | null;
  /** The signed-in person's own role (differs from user.role while managing a university). */
  realRole: string | null;
  /** Super admin only: switch this tab to the university's own portal view (reloads the page). */
  startActingAs: (u: ActingUniversity, path?: string) => void;
  stopActingAs: (path?: string) => void;
  setSession: (accessToken: string, user: SessionUser) => void;
  refreshUser: () => Promise<void>;
  logout: () => Promise<void>;
}

const Ctx = createContext<AuthState | null>(null);

/** Restores the session from the httpOnly refresh cookie on load and keeps the access token fresh. */
export function AuthProvider({ children, allowedRoles }: { children: ReactNode; allowedRoles?: string[] }) {
  const [status, setStatus] = useState<AuthState['status']>('loading');
  const [me, setUser] = useState<SessionUser | null>(null);
  const [actingAs, setActingAs] = useState<ActingUniversity | null>(null);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const token = await refreshAccessToken();
      if (cancelled) return;
      if (!token) {
        setStatus('anonymous');
        return;
      }
      try {
        const me = await api<SessionUser>('/auth/me');
        if (allowedRoles && !allowedRoles.includes(me.role)) {
          setAccessToken(null);
          setStatus('anonymous');
          return;
        }
        // Only a super admin can manage a university on its behalf; anything else left in this tab is dropped.
        const acting = getActingUniversity();
        if (acting && me.role !== 'SUPER_ADMIN') setActingUniversity(null);
        setActingAs(acting && me.role === 'SUPER_ADMIN' ? acting : null);
        setUser(me);
        setStatus('authenticated');
      } catch {
        setStatus('anonymous');
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [allowedRoles]);

  // Proactively refresh a minute before the 15-minute access token expires.
  useEffect(() => {
    if (status !== 'authenticated') return;
    const t = setInterval(() => void refreshAccessToken(), 13 * 60_000);
    return () => clearInterval(t);
  }, [status]);

  const setSession = useCallback((accessToken: string, u: SessionUser) => {
    setActingUniversity(null);
    setActingAs(null);
    setAccessToken(accessToken);
    setUser(u);
    setStatus('authenticated');
  }, []);

  const refreshUser = useCallback(async () => {
    setUser(await api<SessionUser>('/auth/me'));
  }, []);

  const logout = useCallback(async () => {
    await fetch('/api/v1/auth/logout', { method: 'POST', credentials: 'same-origin', headers: { 'x-aci-client': 'web' } }).catch(() => undefined);
    setActingUniversity(null);
    setActingAs(null);
    setAccessToken(null);
    setUser(null);
    setStatus('anonymous');
  }, []);

  // A full reload, so nothing fetched for the other view stays on screen from the cache.
  const startActingAs = useCallback((u: ActingUniversity, path = '/') => {
    setActingUniversity(u);
    window.location.assign(path);
  }, []);
  const stopActingAs = useCallback((path = '/') => {
    setActingUniversity(null);
    window.location.assign(path);
  }, []);

  const user = useMemo(
    () => (me && actingAs && me.role === 'SUPER_ADMIN' ? { ...me, role: 'UNIVERSITY_REP', universityId: actingAs.id } : me),
    [me, actingAs],
  );
  const value = useMemo(
    () => ({ status, user, actingAs, realRole: me?.role ?? null, startActingAs, stopActingAs, setSession, refreshUser, logout }),
    [status, user, actingAs, me, startActingAs, stopActingAs, setSession, refreshUser, logout],
  );
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useAuth(): AuthState {
  const v = useContext(Ctx);
  if (!v) throw new Error('useAuth must be used inside <AuthProvider>');
  return v;
}

/** Client-side guard: shows a loader while restoring the session, redirects to /login otherwise. */
export function RequireAuth({ children, loginPath = '/login' }: { children: ReactNode; loginPath?: string }) {
  const { status } = useAuth();
  const router = useRouter();
  const pathname = usePathname();
  useEffect(() => {
    if (status === 'anonymous') router.replace(`${loginPath}?next=${encodeURIComponent(pathname)}`);
  }, [status, router, pathname, loginPath]);
  if (status !== 'authenticated') return <PageLoader label={status === 'loading' ? 'Checking your session…' : 'Redirecting to login…'} />;
  return <>{children}</>;
}
