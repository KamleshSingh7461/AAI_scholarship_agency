'use client';
/**
 * Phone and tablet widths (up to 1024px) get the athlete app's screens; wider screens keep the portal layout.
 * `null` until mounted, so neither layout flashes before the width is known.
 */
import dynamic from 'next/dynamic';
import { useEffect, useState, type ReactNode } from 'react';

export const COMPACT_QUERY = '(max-width: 1024px)';

export function useCompact(): boolean | null {
  const [v, setV] = useState<boolean | null>(null);
  useEffect(() => {
    const q = window.matchMedia(COMPACT_QUERY);
    const on = () => setV(q.matches);
    on();
    q.addEventListener('change', on);
    return () => q.removeEventListener('change', on);
  }, []);
  return v;
}

/** The app frame, loaded only on compact screens (desktop never downloads react-native-web). */
export const NativeFrame = dynamic(() => import('./frame'), { ssr: false, loading: () => <div style={{ position: 'fixed', inset: 0, background: '#f3efe6' }} /> }) as (p: { children?: ReactNode }) => ReactNode;
