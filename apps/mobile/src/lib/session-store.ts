import { Platform } from 'react-native';
import * as SecureStore from 'expo-secure-store';

/**
 * Where the 30-day refresh token lives between app launches.
 * Android: Keystore-backed encrypted storage. iOS: Keychain (this device only).
 * On web (only used for quick layout checks) nothing is persisted.
 */
const KEY = 'aci.refreshToken';
const OPTS: SecureStore.SecureStoreOptions = { keychainAccessible: SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY };

let webMemory: string | null = null;

export async function readRefreshToken(): Promise<string | null> {
  if (Platform.OS === 'web') return webMemory;
  try {
    return await SecureStore.getItemAsync(KEY, OPTS);
  } catch {
    return null;
  }
}

export async function saveRefreshToken(token: string): Promise<void> {
  if (Platform.OS === 'web') {
    webMemory = token;
    return;
  }
  await SecureStore.setItemAsync(KEY, token, OPTS);
}

export async function clearRefreshToken(): Promise<void> {
  if (Platform.OS === 'web') {
    webMemory = null;
    return;
  }
  await SecureStore.deleteItemAsync(KEY, OPTS).catch(() => undefined);
}
