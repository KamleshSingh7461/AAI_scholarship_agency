import * as Crypto from 'expo-crypto';
import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';

/** Secrets kept in the phone's keystore / keychain, on this phone only. In a browser (layout checks) nothing is kept. */
const OPTS: SecureStore.SecureStoreOptions = { keychainAccessible: SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY };
const REFRESH = 'aci.staff.refreshToken';
const INSTALL = 'aci.staff.installId';

const memory = new Map<string, string>();
const web = Platform.OS === 'web';
const read = async (k: string) => (web ? (memory.get(k) ?? null) : SecureStore.getItemAsync(k, OPTS).catch(() => null));
const write = async (k: string, v: string) => (web ? void memory.set(k, v) : SecureStore.setItemAsync(k, v, OPTS));

export const readRefreshToken = () => read(REFRESH);
export const saveRefreshToken = (t: string) => write(REFRESH, t);
export const clearRefreshToken = async () => (web ? void memory.delete(REFRESH) : SecureStore.deleteItemAsync(REFRESH, OPTS).catch(() => undefined));

/** Random value that tells the server this is the same phone as last time. Never shown. */
export async function installId(): Promise<string> {
  const known = await read(INSTALL);
  if (known) return known;
  const id = Array.from(await Crypto.getRandomBytesAsync(32), (b) => b.toString(16).padStart(2, '0')).join('');
  await write(INSTALL, id);
  return id;
}
