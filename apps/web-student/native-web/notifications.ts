/** expo-notifications: the app schedules no local notifications on web (it checks Platform.OS first). */
export const AndroidImportance = { HIGH: 4 } as const;
export const SchedulableTriggerInputTypes = { DATE: 'date' } as const;
export function setNotificationHandler(_h: unknown) {}
export async function setNotificationChannelAsync(_id: string, _c: unknown) {
  return null;
}
export async function getPermissionsAsync() {
  return { granted: false, canAskAgain: false };
}
export async function requestPermissionsAsync() {
  return { granted: false, canAskAgain: false };
}
export async function scheduleNotificationAsync(_r: unknown): Promise<string> {
  return '';
}
export async function cancelScheduledNotificationAsync(_id: string) {}
export function addNotificationResponseReceivedListener(_fn: (r: any) => void) {
  return { remove() {} };
}
