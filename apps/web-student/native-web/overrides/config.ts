/**
 * Web version of apps/mobile/src/lib/config.ts: the portal calls its own /api proxy (same origin), so API-relative
 * URLs (logos, covers) work as they are.
 */
const trim = (s: string) => s.replace(/\/+$/, '');
export const API_URL = '';
export const ATHLETE_PORTAL_URL = typeof window === 'undefined' ? '' : window.location.origin;
export const PUBLIC_SITE_URL = trim(process.env.NEXT_PUBLIC_PUBLIC_SITE_URL ?? 'http://localhost:3000');
export const absoluteApiUrl = (u: string | null | undefined) => (!u ? null : u);
