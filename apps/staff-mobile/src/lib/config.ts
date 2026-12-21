import Constants from 'expo-constants';
import { Platform } from 'react-native';

const extra = (Constants.expoConfig?.extra ?? {}) as { apiUrl?: string; eas?: { projectId?: string } };

/** Gateway origin. In a desktop browser the calls go through scripts/web-dev-proxy.mjs, because the gateway refuses other origins. */
export const API_URL = ((Platform.OS === 'web' && process.env.EXPO_PUBLIC_WEB_API_URL) || process.env.EXPO_PUBLIC_API_URL || extra.apiUrl || '').replace(/\/+$/, '');

export const APP_VERSION = Constants.expoConfig?.version ?? '0.0.0';

/** Needed for push messages; added to app.json by `eas init`. */
export const EXPO_PROJECT_ID = extra.eas?.projectId;
