import type { Tone } from './format';
import type { WorkPath } from './rules';

/** Figures of the last 7 days, as answered by the /kpis routes. Waiting time counts support hours only. */
interface Replies {
  answered: number;
  answeredToday: number;
  medianMinutes: number | null;
  inTarget: number | null;
}
export interface ChatKpis {
  targetMinutes: number;
  waiting: number;
  late: number;
  closing: number;
  oldestAt: string | null;
  mine: Replies & { open: number; waiting: number };
  team: Replies;
  days: { day: string; answered: number; mine: number }[];
  /** Only for those who manage the inbox */
  people?: (Replies & { id: string; name: string; open: number })[];
}
interface Late {
  days: number;
  count: number;
}
export interface RequestKpis {
  status: Record<string, number>;
  oldestNewAt: string | null;
  late: Late;
  noAnswer: Late;
  sentWeek: { team: number; mine: number };
}
export interface CheckKpis {
  waiting: number;
  late: Late;
  oldestAt: string | null;
  decidedWeek: { team: number; mine: number };
}
export interface ApplicationKpis {
  status: Record<string, number>;
  oldestNewAt: string | null;
  late: Late;
  noAnswer: Late;
  decidedWeek: { team: number; mine: number };
  renewals: { due: number; overdue: number };
}
export interface MoneyKpis {
  netInr: number;
  refundedInr: number;
  paidCount: number;
}

export function duration(min: number | null | undefined): string {
  if (min === null || min === undefined) return '—';
  if (min < 1) return 'under 1 min';
  if (min < 60) return `${min} min`;
  const h = Math.floor(min / 60);
  return min % 60 ? `${h} h ${min % 60} min` : `${h} h`;
}

export interface WorkAlert {
  key: string;
  tone: Extract<Tone, 'red' | 'amber'>;
  title: string;
  sub: string;
  path: WorkPath;
}
const n = (count: number, one: string, many: string) => (count === 1 ? `1 ${one}` : `${count} ${many}`);

/** What needs somebody now, the most urgent first. Work that only waits its turn is not an alert. */
export function alertsFor(w: { chats?: ChatKpis; requests?: RequestKpis; checks?: CheckKpis; applications?: ApplicationKpis; approvals: number; phones: number; remindersDue: number }): WorkAlert[] {
  const list: (WorkAlert | false | undefined)[] = [
    !!w.chats?.closing && { key: 'closing', tone: 'red', title: `${n(w.chats.closing, 'chat closes', 'chats close')} in under 2 hours`, sub: 'After that only a template can be sent', path: '/chats' },
    !!w.chats?.late && { key: 'late', tone: 'red', title: `${n(w.chats.late, 'chat waits', 'chats wait')} over ${duration(w.chats.targetMinutes)}`, sub: 'Later than our reply target', path: '/chats' },
    !!w.remindersDue && { key: 'reminders', tone: 'red', title: n(w.remindersDue, 'reminder is due', 'reminders are due'), sub: 'Follow-ups you set', path: '/reminders' },
    !!w.approvals && { key: 'approvals', tone: 'amber', title: n(w.approvals, 'approval waits for you', 'approvals wait for you'), sub: 'A colleague needs a second person', path: '/approvals' },
    !!w.phones && { key: 'phones', tone: 'amber', title: n(w.phones, 'phone asks for ID checks', 'phones ask for ID checks'), sub: 'Check who is asking', path: '/phones' },
    !!w.checks?.late.count && { key: 'checks', tone: 'amber', title: `${n(w.checks.late.count, 'profile waits', 'profiles wait')} over ${w.checks.late.days} days`, sub: 'Sent by athletes, not decided yet', path: '/checks' },
    !!w.requests?.late.count && { key: 'requests', tone: 'amber', title: `${n(w.requests.late.count, 'request waits', 'requests wait')} over ${w.requests.late.days} days`, sub: 'Nobody has started with them', path: '/requests' },
    !!w.requests?.noAnswer.count && { key: 'answer', tone: 'amber', title: `${n(w.requests.noAnswer.count, 'university has', 'universities have')} not answered for ${w.requests.noAnswer.days} days`, sub: 'Ask them again', path: '/requests' },
    !!w.applications?.late.count && { key: 'applications', tone: 'amber', title: `${n(w.applications.late.count, 'application waits', 'applications wait')} over ${w.applications.late.days} days`, sub: 'Nobody has started with them', path: '/applications' },
    !!w.applications?.noAnswer.count && { key: 'decision', tone: 'amber', title: `${n(w.applications.noAnswer.count, 'application has', 'applications have')} no answer for ${w.applications.noAnswer.days} days`, sub: 'The university has not decided yet', path: '/applications' },
    !!w.applications?.renewals.overdue && { key: 'renewals', tone: 'amber', title: n(w.applications.renewals.overdue, 'renewal is overdue', 'renewals are overdue'), sub: 'Remind the students', path: '/renewals' },
  ];
  return list.filter((a): a is WorkAlert => !!a);
}
