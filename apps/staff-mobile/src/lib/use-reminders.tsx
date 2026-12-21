import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import { planReminders } from './push';
import { groupReminders, REMINDERS, type ReminderList } from './reminders';
import { useApi } from './use-api';
import { usePoll } from './use-poll';

function useLoad() {
  const list = useApi<ReminderList>(REMINDERS);
  const [now, setNow] = useState(() => new Date());
  usePoll(() => (setNow(new Date()), list.reload()), 30_000);
  useEffect(() => {
    if (list.data) void planReminders(list.data.open).catch(() => undefined);
  }, [list.data]);
  const groups = groupReminders(list.data?.open ?? [], now);
  return { ...list, now, groups, due: groups.due.length };
}

const Context = createContext<ReturnType<typeof useLoad> | null>(null);

/** One list for the tab badge, the home screen and the reminders tab. */
export function RemindersProvider({ children }: { children: ReactNode }) {
  return <Context.Provider value={useLoad()}>{children}</Context.Provider>;
}
export const useReminders = () => useContext(Context)!;
