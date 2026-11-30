import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Notifications from 'expo-notifications';
import { useRouter } from 'expo-router';
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { Platform } from 'react-native';
import { date } from './format';
import type { CatalogProgram } from './types';

/**
 * Saved scholarships and deadline reminders, kept on the phone (no account needed).
 * Reminders are local notifications 7 days and 1 day before the closing date, at 9 AM; tapping one opens the scholarship.
 */

const KEY = 'aci.shortlist.v1';
const CHANNEL = 'deadlines';

interface Saved {
  id: string;
  name: string;
  university: string;
  closesAt: string | null;
  savedAt: string;
}
interface Stored {
  saved: Record<string, Saved>;
  reminders: Record<string, string[]>;
}

interface ShortlistState {
  ready: boolean;
  saved: Saved[];
  isSaved: (id: string) => boolean;
  toggleSaved: (p: CatalogProgram) => Promise<boolean>;
  hasReminder: (id: string) => boolean;
  /** Returns 'on' / 'off', 'denied' when notifications are blocked, or 'none' when there is no deadline left to remind about. */
  toggleReminder: (p: CatalogProgram) => Promise<'on' | 'off' | 'denied' | 'none'>;
}

const Ctx = createContext<ShortlistState | null>(null);

if (Platform.OS !== 'web') {
  Notifications.setNotificationHandler({
    handleNotification: async () => ({ shouldShowBanner: true, shouldShowList: true, shouldPlaySound: true, shouldSetBadge: false }),
  });
}

async function ensurePermission(): Promise<boolean> {
  if (Platform.OS === 'web') return false;
  if (Platform.OS === 'android') {
    await Notifications.setNotificationChannelAsync(CHANNEL, { name: 'Scholarship deadlines', importance: Notifications.AndroidImportance.HIGH }).catch(() => null);
  }
  const current = await Notifications.getPermissionsAsync();
  if (current.granted) return true;
  if (!current.canAskAgain) return false;
  return (await Notifications.requestPermissionsAsync()).granted;
}

/** 9 AM local time, `days` before the closing date. */
function at9(closes: Date, days: number) {
  const d = new Date(closes);
  d.setDate(d.getDate() - days);
  d.setHours(9, 0, 0, 0);
  return d;
}

export function ShortlistProvider({ children }: { children: ReactNode }) {
  const router = useRouter();
  const [data, setData] = useState<Stored>({ saved: {}, reminders: {} });
  const [ready, setReady] = useState(false);

  useEffect(() => {
    AsyncStorage.getItem(KEY)
      .then((raw) => raw && setData({ saved: {}, reminders: {}, ...JSON.parse(raw) }))
      .catch(() => undefined)
      .finally(() => setReady(true));
  }, []);

  // Tapping a reminder opens its scholarship.
  useEffect(() => {
    if (Platform.OS === 'web') return;
    const sub = Notifications.addNotificationResponseReceivedListener((r) => {
      const id = r.notification.request.content.data?.programId;
      if (typeof id === 'string') router.push({ pathname: '/programme/[id]', params: { id } });
    });
    return () => sub.remove();
  }, [router]);

  const save = useCallback(async (next: Stored) => {
    setData(next);
    await AsyncStorage.setItem(KEY, JSON.stringify(next)).catch(() => undefined);
  }, []);

  const toggleSaved = useCallback(
    async (p: CatalogProgram) => {
      const saved = { ...data.saved };
      const on = !saved[p.id];
      if (on) saved[p.id] = { id: p.id, name: p.name, university: p.university.name, closesAt: p.applicationClosesAt, savedAt: new Date().toISOString() };
      else delete saved[p.id];
      await save({ ...data, saved });
      return on;
    },
    [data, save],
  );

  const toggleReminder = useCallback(
    async (p: CatalogProgram): Promise<'on' | 'off' | 'denied' | 'none'> => {
      const reminders = { ...data.reminders };
      if (reminders[p.id]) {
        await Promise.all(reminders[p.id].map((id) => Notifications.cancelScheduledNotificationAsync(id).catch(() => undefined)));
        delete reminders[p.id];
        await save({ ...data, reminders });
        return 'off';
      }
      if (!p.applicationClosesAt) return 'none';
      const closes = new Date(p.applicationClosesAt);
      const times = [
        { when: at9(closes, 7), body: `Applications close in 7 days, on ${date(closes)}. Applying is free.` },
        { when: at9(closes, 1), body: `Last day tomorrow: applications close on ${date(closes)}.` },
      ].filter((t) => t.when.getTime() > Date.now());
      if (!times.length) return 'none';
      if (!(await ensurePermission())) return 'denied';
      const ids: string[] = [];
      for (const t of times) {
        ids.push(
          await Notifications.scheduleNotificationAsync({
            content: { title: p.name, body: `${p.university.name}. ${t.body}`, data: { programId: p.id } },
            trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date: t.when, channelId: CHANNEL },
          }),
        );
      }
      reminders[p.id] = ids;
      // A reminder implies interest: keep it in the saved list too.
      const saved = { ...data.saved };
      if (!saved[p.id]) saved[p.id] = { id: p.id, name: p.name, university: p.university.name, closesAt: p.applicationClosesAt, savedAt: new Date().toISOString() };
      await save({ saved, reminders });
      return 'on';
    },
    [data, save],
  );

  const value = useMemo<ShortlistState>(
    () => ({
      ready,
      saved: Object.values(data.saved).sort((a, b) => b.savedAt.localeCompare(a.savedAt)),
      isSaved: (id) => !!data.saved[id],
      toggleSaved,
      hasReminder: (id) => !!data.reminders[id],
      toggleReminder,
    }),
    [ready, data, toggleSaved, toggleReminder],
  );
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useShortlist() {
  const v = useContext(Ctx);
  if (!v) throw new Error('useShortlist must be used inside <ShortlistProvider>');
  return v;
}
