/** Follow-ups this person set for themselves, as answered by /notifications/reminders. */
export const REMINDERS = '/notifications/reminders';

export type About = 'CHAT' | 'ATHLETE' | 'REQUEST';
export interface Reminder {
  id: string;
  note: string;
  dueAt: string;
  about: About | null;
  aboutId: string | null;
  label: string | null;
  doneAt: string | null;
}
export interface ReminderList {
  open: Reminder[];
  done: Reminder[];
}

export const ABOUT_LABEL: Record<About, string> = { CHAT: 'Open the chat', ATHLETE: 'Open the athlete', REQUEST: 'Open the request' };
export const aboutPath = (about: About, id: string) => ({ pathname: ({ CHAT: '/chats/[id]', ATHLETE: '/athletes/[id]', REQUEST: '/requests/[id]' } as const)[about], params: { id } });

const midnight = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate());
const plusDays = (d: Date, n: number) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n, d.getHours(), d.getMinutes());
const at = (d: Date, hour: number) => new Date(d.getFullYear(), d.getMonth(), d.getDate(), hour);
const MORNING = 10;

export const sameDay = (a: Date, b: Date) => midnight(a).getTime() === midnight(b).getTime();

/** The usual choices. "Next Monday" is left out when that is tomorrow. */
export function quickTimes(now: Date): { label: string; at: Date }[] {
  const hour = (n: number) => {
    const d = new Date(now.getTime() + n * 3_600_000);
    d.setSeconds(0, 0);
    return d;
  };
  const toMonday = (8 - now.getDay()) % 7 || 7;
  return [
    { label: 'In 1 hour', at: hour(1) },
    { label: 'In 3 hours', at: hour(3) },
    { label: 'Tomorrow morning', at: at(plusDays(now, 1), MORNING) },
    { label: 'In 3 days', at: at(plusDays(now, 3), MORNING) },
    ...(toMonday > 1 ? [{ label: 'Next Monday', at: at(plusDays(now, toMonday), MORNING) }] : []),
  ];
}

export function dayName(d: Date, now: Date): string {
  const n = Math.round((midnight(d).getTime() - midnight(now).getTime()) / 86_400_000);
  if (n === 0) return 'Today';
  if (n === 1) return 'Tomorrow';
  if (n === -1) return 'Yesterday';
  return d.toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short' });
}
export const dueText = (dueAt: string | Date, now = new Date()) => {
  const d = new Date(dueAt);
  return `${dayName(d, now)}, ${d.toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit' })}`;
};

/** The next two weeks, and every half hour of the working day. */
export const dayChoices = (now: Date) => Array.from({ length: 14 }, (_, i) => midnight(plusDays(now, i)));
export const timeChoices = Array.from({ length: 25 }, (_, i) => 8 * 60 + i * 30);

export type Group = 'due' | 'today' | 'later';
export function groupReminders(open: Reminder[], now: Date): Record<Group, Reminder[]> {
  const g: Record<Group, Reminder[]> = { due: [], today: [], later: [] };
  for (const r of open) {
    const d = new Date(r.dueAt);
    g[d <= now ? 'due' : sameDay(d, now) ? 'today' : 'later'].push(r);
  }
  return g;
}
export const GROUP: Record<Group, string> = { due: 'Due now', today: 'Later today', later: 'Coming up' };
