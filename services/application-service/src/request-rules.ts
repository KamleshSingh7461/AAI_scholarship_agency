/** Rules for asking applicants for missing documents. Pure, so they can be unit tested. */
export const MAX_ASKS = 3;
const HOUR = 3_600_000;
const DAY = 24 * HOUR;
/** Days after the last message before the next one: the 2nd after 2 days, the 3rd after 4 more. */
const GAP_DAYS = [0, 2, 4];
/** Staff can ask again by hand, but not twice on the same day. */
const MANUAL_GAP_MS = 20 * HOUR;

/** The messages so far, over all of one athlete's open requests: they get one message, not one per university. */
export interface Asked {
  docsAskedAt: Date | null;
  docsAskCount: number;
  requestedAt: Date;
}

const lastAsked = (rows: Asked[]) => rows.reduce<Date | null>((m, r) => (r.docsAskedAt && (!m || r.docsAskedAt > m) ? r.docsAskedAt : m), null);
export const askCount = (rows: Asked[]) => Math.max(0, ...rows.map((r) => r.docsAskCount));

export function reminderDue(rows: Asked[], now = new Date()): boolean {
  if (!rows.length) return false;
  const count = askCount(rows);
  if (count >= MAX_ASKS) return false;
  const at = lastAsked(rows);
  // Applied before these messages existed, or while the profile could not be read: give them a day.
  if (!at) return now.getTime() - Math.min(...rows.map((r) => r.requestedAt.getTime())) >= DAY;
  return now.getTime() - at.getTime() >= GAP_DAYS[count] * DAY;
}

export function canAskNow(rows: Asked[], now = new Date()): boolean {
  const at = lastAsked(rows);
  return !at || now.getTime() - at.getTime() >= MANUAL_GAP_MS;
}

/** "SAI University", or "SAI University and 2 others" */
export function universitiesText(names: string[]): string {
  if (names.length < 2) return names[0] ?? 'the university';
  return `${names[0]} and ${names.length - 1} other${names.length > 2 ? 's' : ''}`;
}

/** 10:00 to 20:00 India time */
export function sendingHours(now = new Date()): boolean {
  const h = new Date(now.getTime() + 5.5 * HOUR).getUTCHours();
  return h >= 10 && h < 20;
}
