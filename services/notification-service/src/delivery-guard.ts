// Rules that keep broadcasts and automations inside what Meta accepts: retrying people Meta held back (131049),
// spreading a large broadcast over several days, and stopping a broadcast when Meta starts refusing it.
// Pure functions only, so they can be unit tested without a database.

/**
 * People Meta held back with 131049 get the message again after this wait. Meta asks for at least 24 hours, and blocks
 * further tries to a person for up to a day after several within 24 hours; so far 24 hours works as well as 3 days.
 */
export const RETRY_AFTER_HOURS = 24;
/** By itself at most this many times. */
export const MAX_RETRIES = 5;
/** Two rounds of automatic retries a day, from these hours India time ... */
export const RETRY_ROUNDS_IST = [10, 16];
/** ... each open this long, so a restart or a message a few minutes short of its wait does not miss the round. */
const RETRY_ROUND_HOURS = 2;

/** Broadcasts and retries go out between 10:00 and 20:00 India time. */
export const SEND_FROM_HOUR_IST = 10;
export const SEND_UNTIL_HOUR_IST = 20;

/** A broadcast pauses itself once at least this many messages have a result ... */
export const PAUSE_MIN_RESULTS = 200;
/**
 * ... and this share of them were refused by Meta. Meta normally holds back about a third of marketing messages
 * (131049, each person's own limit across all businesses), so only a far higher share means something is wrong.
 */
export const PAUSE_REFUSED_SHARE = 0.6;

const IST_MS = 330 * 60_000;
const DAY_MS = 86_400_000;

const hasMetaCode = (error: string | null | undefined, codes: string): boolean => new RegExp(`(^\\s*|"code":\\s*)(${codes})\\b`).test(error ?? '');

/** Meta's "not delivered to maintain healthy ecosystem engagement": a per-person limit on marketing messages, worth retrying later. */
export function isEcosystemHold(error: string | null | undefined): boolean {
  return hasMetaCode(error, '131049');
}

/** Meta refused the message for reasons that say "you are sending too much / too spammy", not "this number cannot get it". */
export function isRefusal(error: string | null | undefined): boolean {
  return hasMetaCode(error, '131049|131048|131056|368');
}

/** Errors after which a broadcast must stop at once: spam rate limit, or the account is restricted. */
export function isHardStop(error: string | null | undefined): boolean {
  return hasMetaCode(error, '131048|368');
}

/** Recipient opted out of marketing messages from businesses (Meta 131050). */
export function isOptOutError(error: string | null | undefined): boolean {
  return hasMetaCode(error, '131050');
}

/** Campaign send errors that should mark FAILED immediately rather than retrying in the background dispatcher. */
export function isPermanentCampaignError(error: string | null | undefined): boolean {
  return hasMetaCode(error, '131050|131049|131048|368|131026|132000|132001|132012|132015|132016');
}

export interface RefusalStats {
  /** Messages with a final result: delivered, read, failed to send, or not delivered */
  results: number;
  /** Of those, refused by Meta (see isRefusal) */
  refused: number;
  /** Of those, a hard stop (see isHardStop) */
  hardStops: number;
}

/** One group of messages by outcome: send status, Meta's delivery status, the error, and how many. */
export interface ResultRow {
  status: string;
  delivery: string | null;
  reason: string | null;
  n: bigint | number;
}

/** Adds up results, refusals and hard stops. */
export function tally(rows: ResultRow[]): RefusalStats {
  const s: RefusalStats = { results: 0, refused: 0, hardStops: 0 };
  for (const r of rows) {
    const n = Number(r.n);
    s.results += n;
    const failed = r.status === 'FAILED' || r.delivery === 'failed';
    if (failed && isRefusal(r.reason)) s.refused += n;
    if (failed && isHardStop(r.reason)) s.hardStops += n;
  }
  return s;
}

/** Why a broadcast should pause itself now, or null to keep going. */
export function pauseReason(s: RefusalStats): string | null {
  if (s.hardStops > 0) return `Meta reported a spam rate limit or account restriction (${s.hardStops} message${s.hardStops === 1 ? '' : 's'}). Check WhatsApp Manager before resuming.`;
  if (s.results >= PAUSE_MIN_RESULTS && s.refused / s.results >= PAUSE_REFUSED_SHARE)
    return `Meta refused ${s.refused} of ${s.results} messages (${Math.round((s.refused / s.results) * 100)}%). Wait a day or two before resuming.`;
  return null;
}

const istHour = (d: Date) => new Date(d.getTime() + IST_MS).getUTCHours();
const istDayStart = (d: Date) => {
  const ist = new Date(d.getTime() + IST_MS);
  return new Date(Date.UTC(ist.getUTCFullYear(), ist.getUTCMonth(), ist.getUTCDate()) - IST_MS);
};

/** Whether a round of automatic retries is open now. */
export function inRetryRound(d: Date): boolean {
  const h = istHour(d);
  return RETRY_ROUNDS_IST.some((from) => h >= from && h < from + RETRY_ROUND_HOURS);
}

/** The time itself if it is within sending hours, else the next 10:00 India time. */
export function inSendingHours(d: Date): Date {
  const h = istHour(d);
  if (h >= SEND_FROM_HOUR_IST && h < SEND_UNTIL_HOUR_IST) return d;
  const day = istDayStart(d);
  const from = new Date(day.getTime() + SEND_FROM_HOUR_IST * 3_600_000);
  return h < SEND_FROM_HOUR_IST ? from : new Date(from.getTime() + DAY_MS);
}

/**
 * When the i-th day's batch of a capped broadcast goes out: the first now, each next one a full 24 hours later
 * (Meta's limit counts people over a rolling 24 hours), moved into sending hours.
 */
export function batchTime(start: Date, day: number): Date {
  return day <= 0 ? start : inSendingHours(new Date(start.getTime() + day * DAY_MS));
}

/** People a day from user input: null for no limit (empty or 0), undefined when it is not a number from 10 to 100,000. */
export function parseDailyLimit(raw: unknown): number | null | undefined {
  if (raw == null || raw === '' || Number(raw) === 0) return null;
  const n = Math.floor(Number(raw));
  return Number.isFinite(n) && n >= 10 && n <= 100_000 ? n : undefined;
}

/** The send time of each of `count` messages when at most `dailyLimit` go out per day (no limit: all now). */
export function spread(count: number, dailyLimit: number | null | undefined, start: Date): Date[] {
  const cap = dailyLimit && dailyLimit > 0 ? Math.floor(dailyLimit) : 0;
  const out: Date[] = [];
  for (let i = 0; i < count; i++) out.push(cap ? batchTime(start, Math.floor(i / cap)) : start);
  return out;
}

/** Days a capped broadcast needs. */
export function daysNeeded(count: number, dailyLimit: number | null | undefined): number {
  return dailyLimit && dailyLimit > 0 ? Math.max(1, Math.ceil(count / dailyLimit)) : 1;
}

/** Whether a message held back by Meta should be sent again now. */
export function retryDue(o: { error: string | null | undefined; retryCount: number; failedAt: Date; now?: Date }): boolean {
  const now = o.now ?? new Date();
  return isEcosystemHold(o.error) && o.retryCount < MAX_RETRIES && now.getTime() - o.failedAt.getTime() >= RETRY_AFTER_HOURS * 3_600_000;
}

export interface FailedMessage {
  id: string;
  recipient: string;
  error: string | null;
  failedAt: Date;
  /** When Meta last held back any broadcast or automation to this person: its 24 hours are per person, not per campaign */
  heldAt?: Date | null;
}

export interface RetryPlan {
  /** Messages to send again and the earliest time for each, soonest first */
  retry: { id: string; at: Date }[];
  /** Left out: opted out, or an error that sending again does not fix */
  optedOut: number;
  unreachable: number;
}

/**
 * Which failed messages an admin's "Retry failed" sends again, and when. Left out: people who opted out, numbers that
 * cannot get the message (131026) and people Meta keeps out of marketing messages for a test (130472). `single` is a
 * retry of one chosen message: then only the opt-out counts.
 */
export function planRetry(rows: FailedMessage[], optedOut: ReadonlySet<string>, now: Date, single = false): RetryPlan {
  const out: RetryPlan = { retry: [], optedOut: 0, unreachable: 0 };
  for (const r of rows) {
    if (optedOut.has(r.recipient) || isOptOutError(r.error)) out.optedOut++;
    else if (!single && hasMetaCode(r.error, '131026|130472')) out.unreachable++;
    else {
      const own = isEcosystemHold(r.error) || isHardStop(r.error) ? r.failedAt.getTime() : 0;
      const from = Math.max(own, r.heldAt?.getTime() ?? 0) + RETRY_AFTER_HOURS * 3_600_000;
      out.retry.push({ id: r.id, at: new Date(Math.max(now.getTime(), from)) });
    }
  }
  out.retry.sort((a, b) => a.at.getTime() - b.at.getTime());
  return out;
}

/** Send times for a retry: not before each message's own time, within the daily limit and in sending hours. */
export function retryTimes(plan: RetryPlan, dailyLimit: number | null | undefined, now: Date): Date[] {
  const slots = spread(plan.retry.length, dailyLimit, now);
  return plan.retry.map((r, i) => inSendingHours(new Date(Math.max(r.at.getTime(), slots[i].getTime()))));
}
