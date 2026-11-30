import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import { AppState } from 'react-native';
import { useAuth } from '@/auth/auth-context';
import { api } from './api';
import type { MeResponse } from './types';

interface AthleteState {
  /** The logged-in athlete's profile (undefined when logged out or not loaded yet). */
  me: MeResponse | undefined;
  refresh: () => Promise<void>;
}

const Ctx = createContext<AthleteState>({ me: undefined, refresh: async () => undefined });

/**
 * One shared copy of /athletes/me for lightweight uses across the app (eligibility badges on every card), so lists do not
 * refetch it per card. Refreshed on login, when the app comes back to the foreground, and on demand.
 */
export function AthleteProvider({ children }: { children: ReactNode }) {
  const { status } = useAuth();
  const [me, setMe] = useState<MeResponse | undefined>(undefined);
  const busy = useRef(false);

  const refresh = useCallback(async () => {
    if (status !== 'authenticated' || busy.current) return;
    busy.current = true;
    try {
      setMe(await api<MeResponse>('/athletes/me'));
    } catch {
      // keep the last copy; badges fall back to "unknown" only when there is none
    } finally {
      busy.current = false;
    }
  }, [status]);

  useEffect(() => {
    if (status === 'authenticated') void refresh();
    else setMe(undefined);
  }, [status, refresh]);

  useEffect(() => {
    const sub = AppState.addEventListener('change', (s) => s === 'active' && void refresh());
    return () => sub.remove();
  }, [refresh]);

  return <Ctx.Provider value={{ me, refresh }}>{children}</Ctx.Provider>;
}

export const useAthlete = () => useContext(Ctx);
