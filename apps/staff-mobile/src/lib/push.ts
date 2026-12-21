import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';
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
    if (Platform.OS === 'android') await Notifications.setNotificationChannelAsync('staff', { name: 'Staff messages', importance: Notifications.AndroidImportance.HIGH });
    return (await Notifications.getExpoPushTokenAsync({ projectId: EXPO_PROJECT_ID })).data;
  } catch {
    return undefined; // no internet, or no Google services on this phone: the app works without push
  }
}

export const clearShownPush = () => (web ? Promise.resolve() : Notifications.dismissAllNotificationsAsync().catch(() => undefined));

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
