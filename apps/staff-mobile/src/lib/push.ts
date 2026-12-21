import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';
import { APP } from '@/lib/app-info';
import { EXPO_PROJECT_ID } from './config';

const web = Platform.OS === 'web';

if (!web) {
  Notifications.setNotificationHandler({
    handleNotification: async () => ({ shouldShowBanner: true, shouldShowList: true, shouldPlaySound: true, shouldSetBadge: false }),
  });
}

/** 'unavailable': a browser, or a build without the Expo project that push needs. */
export type PushState = 'on' | 'off' | 'blocked' | 'unavailable';

export async function pushState(): Promise<PushState> {
  if (web || !EXPO_PROJECT_ID) return 'unavailable';
  const p = await Notifications.getPermissionsAsync();
  return p.granted ? 'on' : p.canAskAgain ? 'off' : 'blocked';
}

export async function askForPush(): Promise<PushState> {
  if ((await pushState()) === 'off') await Notifications.requestPermissionsAsync();
  return pushState();
}

/** This phone's push address, when the person allowed notifications. */
export async function pushToken(): Promise<string | undefined> {
  if ((await pushState()) !== 'on') return undefined;
  try {
    // Made before the address is asked for: Android shows nothing without a channel.
    if (Platform.OS === 'android') await Notifications.setNotificationChannelAsync('staff', { name: APP.pushChannel, importance: Notifications.AndroidImportance.HIGH });
    return (await Notifications.getExpoPushTokenAsync({ projectId: EXPO_PROJECT_ID })).data;
  } catch {
    return undefined; // no internet, or no Google services on this phone: the app works without push
  }
}

export const clearShownPush = () => (web ? Promise.resolve() : Notifications.dismissAllNotificationsAsync().catch(() => undefined));

const LOCAL = 'reminder:';
const MAX_LOCAL = 40; // iOS keeps at most 64

const planned = async () => (await Notifications.getAllScheduledNotificationsAsync()).map((n) => n.identifier).filter((id) => id.startsWith(LOCAL));

/**
 * Where our server cannot reach the phone (Expo Go, no push yet), the phone keeps the times itself. With push on it
 * keeps none, or the person would be told twice. The text never says what it is about: it shows on a locked screen.
 */
export async function planReminders(open: { id: string; dueAt: string }[]) {
  if (web) return;
  const allowed = (await pushState()) === 'unavailable' && (await Notifications.getPermissionsAsync()).granted;
  const want = new Map<string, Date>((allowed ? open : []).map((r) => [`${LOCAL}${r.id}:${new Date(r.dueAt).getTime()}`, new Date(r.dueAt)] as const).filter(([, at]) => at.getTime() > Date.now()).slice(0, MAX_LOCAL));
  const have = await planned();
  for (const id of have) if (!want.has(id)) await Notifications.cancelScheduledNotificationAsync(id);
  for (const [identifier, date] of want)
    if (!have.includes(identifier))
      await Notifications.scheduleNotificationAsync({
        identifier,
        content: { title: 'Reminder', body: 'A follow-up you set is due now.', sound: true, data: { path: '/reminders' } },
        trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date },
      });
}

/** Asked when somebody sets a reminder, so they know why. */
export async function allowReminders() {
  if (web || (await pushState()) !== 'unavailable') return;
  const p = await Notifications.getPermissionsAsync();
  if (!p.granted && p.canAskAgain) await Notifications.requestPermissionsAsync();
}

/** At sign-out: the next person on this phone must not get them. */
export async function forgetReminders() {
  if (web) return;
  for (const id of await planned()) await Notifications.cancelScheduledNotificationAsync(id);
}

/** Runs `open` when a push message is tapped, also the one that started the app. */
export function onPushTapped(open: (path: unknown) => void): () => void {
  if (web) return () => undefined;
  const handle = (r: Notifications.NotificationResponse | null) => {
    if (!r) return;
    Notifications.clearLastNotificationResponse();
    open(r.notification.request.content.data?.path);
  };
  handle(Notifications.getLastNotificationResponse());
  const s = Notifications.addNotificationResponseReceivedListener(handle);
  return () => s.remove();
}
