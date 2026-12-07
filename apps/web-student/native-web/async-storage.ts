/** @react-native-async-storage/async-storage on the web: localStorage (as the app itself uses on web). */
const ls = () => (typeof window === 'undefined' ? null : window.localStorage);
const AsyncStorage = {
  async getItem(k: string): Promise<string | null> {
    return ls()?.getItem(k) ?? null;
  },
  async setItem(k: string, v: string): Promise<void> {
    ls()?.setItem(k, v);
  },
  async removeItem(k: string): Promise<void> {
    ls()?.removeItem(k);
  },
};
export default AsyncStorage;
