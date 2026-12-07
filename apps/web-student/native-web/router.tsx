'use client';
/**
 * expo-router for the copied screens, on top of Next.js navigation: the same hooks and `router` object, with the
 * app's routes mapped to the portal's URLs (routes.ts). Screens set their header with <Stack.Screen options>, which
 * the native frame (frame.tsx) reads from HeaderContext.
 */
import { useParams, usePathname, useRouter as useNextRouter, useSearchParams } from 'next/navigation';
import { createContext, useContext, useEffect, useLayoutEffect, useMemo, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { fromWeb, toWeb, type Href } from './routes';

export type { Href };

// ------------------------------------------------------------------------------------------------ router
type NextRouter = ReturnType<typeof useNextRouter>;
let next: NextRouter | null = null;
/** How many in-app screens deep we are (so "back" never leaves the portal). */
let depth = 0;

const go = (href: Href, mode: 'push' | 'replace') => {
  const url = toWeb(href);
  if (!next) return void (window.location.href = url);
  if (mode === 'push') {
    depth++;
    next.push(url);
  } else next.replace(url);
};

export const router = {
  push: (href: Href) => go(href, 'push'),
  navigate: (href: Href) => go(href, 'push'),
  replace: (href: Href) => go(href, 'replace'),
  /** Back to a screen lower in the stack: on the web, go there without adding history. */
  dismissTo: (href: Href) => {
    depth = 0;
    // After logging in from a page that needed it (/login?next=…), go back to that page.
    const nextUrl = window.location.pathname === '/login' ? new URLSearchParams(window.location.search).get('next') : null;
    if (nextUrl && nextUrl.startsWith('/') && !nextUrl.startsWith('//')) return void next?.replace(nextUrl);
    go(href, 'replace');
  },
  dismiss: () => router.back(),
  back: () => {
    if (depth > 0) {
      depth--;
      window.history.back();
    } else go('/', 'replace');
  },
  canGoBack: () => depth > 0,
  setParams: (params: Record<string, string | undefined>) => {
    const url = new URL(window.location.href);
    for (const [k, v] of Object.entries(params)) (v === undefined ? url.searchParams.delete(k) : url.searchParams.set(k, v));
    next?.replace(url.pathname + url.search);
  },
};

/** Mounted once by the frame: gives the module-level `router` the Next.js router, tracks browser back. */
export function RouterBridge() {
  const r = useNextRouter();
  next = r;
  useEffect(() => {
    const onPop = () => (depth = Math.max(0, depth - 1));
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, []);
  return null;
}

export const useRouter = () => router;

// ------------------------------------------------------------------------------------------------ params
export function useLocalSearchParams<T extends Record<string, string | undefined> = Record<string, string>>(): T {
  const pathname = usePathname();
  const search = useSearchParams();
  const raw = useParams();
  const key = `${pathname}?${search.toString()}`;
  return useMemo(() => {
    const out: Record<string, string> = {};
    search.forEach((v, k) => (out[k] = v));
    Object.assign(out, fromWeb(pathname)?.params ?? {});
    for (const [k, v] of Object.entries(raw ?? {})) if (typeof v === 'string') out[k] = decodeURIComponent(v);
    return out as T;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
}
export const useGlobalSearchParams = useLocalSearchParams;

export function useSegments(): string[] {
  const pathname = usePathname();
  const r = fromWeb(pathname);
  return r ? r.route.replace(/\/index$/, '').split('/') : pathname.split('/').filter(Boolean);
}

export function usePathnameNative() {
  return usePathname();
}

/** Runs when the screen is shown (on the web: when it mounts, and again when the callback changes). */
export function useFocusEffect(cb: () => void | (() => void)) {
  useEffect(() => {
    const cleanup = cb();
    return typeof cleanup === 'function' ? cleanup : undefined;
  }, [cb]);
}

// ------------------------------------------------------------------------------------------------ header options
export interface ScreenOptions {
  title?: string;
  headerShown?: boolean;
  headerTransparent?: boolean;
  headerLeft?: (() => ReactNode) | null;
  headerRight?: (() => ReactNode) | null;
  headerBackVisible?: boolean;
  headerStyle?: { backgroundColor?: string };
  [k: string]: unknown;
}
/**
 * The frame renders the header of the screen on show. A screen's <Stack.Screen options> draws that header itself,
 * through a portal into the frame's header slot, so it updates with the screen's own state (e.g. a heart button).
 */
export const HeaderContext = createContext<{
  slot: Element | null;
  register: () => () => void;
  Header: (p: { options: ScreenOptions }) => ReactNode;
} | null>(null);

function Screen({ options }: { name?: string; options?: ScreenOptions }) {
  const ctx = useContext(HeaderContext);
  const register = ctx?.register;
  useLayoutEffect(() => register?.(), [register]);
  if (!ctx?.slot || !options) return null;
  return createPortal(<ctx.Header options={options} />, ctx.slot);
}

export const Stack = Object.assign(function Stack({ children }: { children?: ReactNode }) {
  return <>{children}</>;
}, { Screen });

export const Tabs = Object.assign(function Tabs({ children }: { children?: ReactNode }) {
  return <>{children}</>;
}, { Screen });

export function Link({ href, children }: { href: Href; children: ReactNode; asChild?: boolean }) {
  return (
    <a href={toWeb(href)} onClick={(e) => (e.preventDefault(), router.push(href))}>
      {children}
    </a>
  );
}
