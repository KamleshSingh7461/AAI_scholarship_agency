/** Support hours in India (SUPPORT in bot-menu.ts) */
export interface Hours {
  fromHour: number;
  untilHour: number;
  /** 0 = Sunday */
  closedDays: readonly number[];
}

/** How long somebody should wait for an answer at most, in working time. */
export const REPLY_TARGET_MIN = 60;

const MIN = 60_000;
const DAY = 86_400_000;
const IST = 330 * MIN;

/** The calendar day in India, e.g. 2026-12-21 */
export const istDay = (at: Date) => new Date(at.getTime() + IST).toISOString().slice(0, 10);
export const istMidnight = (at: Date) => new Date(Math.floor((at.getTime() + IST) / DAY) * DAY - IST);

/** Minutes between two moments that fall inside support hours, so a question at night is not late in the morning. */
export function workingMinutes(from: Date, to: Date, hours: Hours): number {
  let total = 0;
  for (let day = istMidnight(from).getTime(); day < to.getTime(); day += DAY) {
    if (hours.closedDays.includes(new Date(day + IST).getUTCDay())) continue;
    const start = Math.max(from.getTime(), day + hours.fromHour * 60 * MIN);
    const end = Math.min(to.getTime(), day + hours.untilHour * 60 * MIN);
    if (end > start) total += end - start;
  }
  return Math.floor(total / MIN);
}

export function median(list: number[]): number | null {
  if (!list.length) return null;
  const s = [...list].sort((a, b) => a - b);
  const m = s.length >> 1;
  return s.length % 2 ? s[m] : Math.round((s[m - 1] + s[m]) / 2);
}

export interface ChatStep {
  at: Date;
  /** What the person wrote, an answer by our team or by the auto-reply, the auto-reply handing over, or the chat closed */
  kind: 'IN' | 'STAFF' | 'BOT' | 'HANDOVER' | 'CLOSED';
  by?: string | null;
}
export interface Answer {
  at: Date;
  by: string | null;
  minutes: number;
}

/**
 * The answers our team gave in one chat (steps in order of time), each with the working time the person waited. The wait
 * starts with their first unanswered message, or when the auto-reply handed over. What the auto-reply settled is left out.
 */
export function answers(steps: ChatStep[], hours: Hours): Answer[] {
  const out: Answer[] = [];
  let since: Date | null = null;
  let handed = false;
  for (const s of steps) {
    if (s.kind === 'IN') since ??= s.at;
    else if (s.kind === 'HANDOVER') {
      since = s.at;
      handed = true;
    } else if (s.kind === 'BOT') {
      if (!handed) since = null;
    } else {
      if (s.kind === 'STAFF' && since) out.push({ at: s.at, by: s.by ?? null, minutes: workingMinutes(since, s.at, hours) });
      since = null;
      handed = false;
    }
  }
  return out;
}

export interface ReplyFigures {
  answered: number;
  medianMinutes: number | null;
  /** Share answered within REPLY_TARGET_MIN, 0 to 100 */
  inTarget: number | null;
}
export function figures(list: Answer[]): ReplyFigures {
  return {
    answered: list.length,
    medianMinutes: median(list.map((a) => a.minutes)),
    inTarget: list.length ? Math.round((list.filter((a) => a.minutes <= REPLY_TARGET_MIN).length / list.length) * 100) : null,
  };
}
