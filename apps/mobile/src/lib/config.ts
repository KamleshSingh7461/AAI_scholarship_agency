import Constants from 'expo-constants';
import { Platform } from 'react-native';

type Extra = { apiUrl?: string; athletePortalUrl?: string; publicSiteUrl?: string };
const extra = (Constants.expoConfig?.extra ?? {}) as Extra;

const trim = (s: string) => s.replace(/\/+$/, '');

/** Gateway origin. Override per machine with EXPO_PUBLIC_API_URL (e.g. http://192.168.1.20:8080 for a local stack). */
export const API_URL = trim(
  // Desktop-browser preview only: the gateway does not allow CORS from localhost, so `expo start --web` goes through
  // scripts/web-dev-proxy.mjs. Native builds ignore this.
  (Platform.OS === 'web' && process.env.EXPO_PUBLIC_WEB_API_URL) || process.env.EXPO_PUBLIC_API_URL || extra.apiUrl || 'https://api.interested.alumniindia.com',
);

/** Parts of the athlete journey not built in the app yet (profile steps, uploads, signing, payment) open the web portal. */
export const ATHLETE_PORTAL_URL = trim(process.env.EXPO_PUBLIC_ATHLETE_PORTAL_URL || extra.athletePortalUrl || 'https://athlete.interested.alumniindia.com');

export const PUBLIC_SITE_URL = trim(process.env.EXPO_PUBLIC_PUBLIC_SITE_URL || extra.publicSiteUrl || 'https://interested.alumniindia.com');

/** Turns an API-relative URL (e.g. a university logo at /api/v1/media/:id) into an absolute one. */
export const absoluteApiUrl = (u: string | null | undefined) => (!u ? null : /^https?:\/\//.test(u) ? u : `${API_URL}${u.startsWith('/') ? '' : '/'}${u}`);
