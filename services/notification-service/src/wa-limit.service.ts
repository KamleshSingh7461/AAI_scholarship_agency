import { Inject, Injectable, Logger, OnApplicationBootstrap, OnApplicationShutdown } from '@nestjs/common';
import { APP_CONFIG } from '@aci/nest-common';
import type { NotificationConfig } from './config';
import { type MetaGraph, metaGraphFromEnv } from './meta-graph';
import { PrismaService } from './prisma.service';
import { broadcastRoom, parseTier, reserveFor } from './wa-limit';

/** Meta raises or lowers the limit by itself, so it is read again this often. */
const LIMIT_EVERY_MS = 60_000;
/** The count is read from the database at most this often while broadcasts are going out. */
const USED_EVERY_MS = 10_000;

/**
 * Every message that starts a conversation, one row each: notifications, login codes, broadcasts, automations and
 * templates staff send from the inbox. Left out: messages to someone who wrote to us in the 24 hours before (Meta's
 * customer service window) and messages Meta did not deliver, because its limit is on people a message is delivered
 * to. A message counts from the moment it is sent and stops counting if Meta reports it failed.
 */
const STARTED_SQL = `(
  SELECT l.recipient AS phone, l."sentAt" AS at,
         CASE WHEN l."campaignId" IS NOT NULL THEN 'broadcast' WHEN l."automationId" IS NOT NULL THEN 'automation' ELSE 'other' END AS kind
    FROM notification_logs l
   WHERE l.channel = 'WHATSAPP' AND l.status = 'SENT' AND coalesce(l."deliveryStatus", '') <> 'failed' AND l."sentAt" >= $1::timestamptz
     AND NOT EXISTS (SELECT 1 FROM wa_conversations c JOIN wa_messages i ON i."conversationId" = c.id
                      WHERE c.phone = l.recipient AND i.direction = 'IN' AND i."createdAt" <= l."sentAt" AND i."createdAt" > l."sentAt" - interval '24 hours')
  UNION ALL
  SELECT c.phone, m."createdAt", 'other'
    FROM wa_messages m JOIN wa_conversations c ON c.id = m."conversationId"
   WHERE m.direction = 'OUT' AND m.kind = 'template' AND coalesce(m.status, '') NOT IN ('queued', 'failed') AND m."createdAt" >= $1::timestamptz
     AND NOT EXISTS (SELECT 1 FROM wa_messages i WHERE i."conversationId" = c.id AND i.direction = 'IN' AND i."createdAt" <= m."createdAt" AND i."createdAt" > m."createdAt" - interval '24 hours')
) s`;

@Injectable()
export class WaLimitService implements OnApplicationBootstrap, OnApplicationShutdown {
  private readonly logger = new Logger(WaLimitService.name);
  private readonly meta: MetaGraph;
  private timer?: NodeJS.Timeout;
  /** The last limit Meta gave; kept when a later read fails */
  private tier: string | null = null;
  private checkedAt: Date | null = null;
  private error: string | null = null;
  /** False until the first read finished, so a restart cannot let broadcasts run before the limit is known */
  private ready = false;
  private used: { n: number; at: number } | null = null;

  constructor(
    @Inject(APP_CONFIG) private readonly config: NotificationConfig,
    private readonly prisma: PrismaService,
  ) {
    this.meta = metaGraphFromEnv(config);
  }

  private get connected() {
    return this.config.env.WHATSAPP_PROVIDER === 'meta' && this.meta.configured;
  }

  onApplicationBootstrap() {
    void this.refresh();
  }
  onApplicationShutdown() {
    if (this.timer) clearTimeout(this.timer);
  }

  private async refresh(): Promise<void> {
    if (!this.connected) {
      this.ready = true;
      return;
    }
    try {
      const tier = await this.meta.messagingLimit();
      if (parseTier(tier) === null) throw new Error(`Meta did not report a messaging limit (${tier ?? 'empty'})`);
      if (this.tier && this.tier !== tier) this.logger.log(`WhatsApp messaging limit changed: ${this.tier} -> ${tier}`);
      this.tier = tier;
      this.checkedAt = new Date();
      this.error = null;
    } catch (err) {
      this.error = (err as Error).message;
      this.logger.warn(`Could not read the WhatsApp messaging limit: ${this.error}`);
    } finally {
      this.ready = true;
      this.timer = setTimeout(() => void this.refresh(), LIMIT_EVERY_MS);
    }
  }

  private async countUsed(): Promise<number> {
    if (this.used && Date.now() - this.used.at < USED_EVERY_MS) return this.used.n;
    const [r] = await this.prisma.$queryRawUnsafe<{ n: bigint }[]>(`SELECT count(DISTINCT s.phone) AS n FROM ${STARTED_SQL}`, new Date(Date.now() - 86_400_000));
    this.used = { n: Number(r?.n ?? 0), at: Date.now() };
    return this.used.n;
  }

  /** How many more people broadcasts and automations may message now; null while the limit is still being read. */
  async room(): Promise<number | null> {
    if (!this.ready) return null;
    const limit = parseTier(this.tier);
    if (limit === null || !Number.isFinite(limit)) return Infinity;
    return broadcastRoom(limit, await this.countUsed());
  }

  /** Adds messages just sent to the count, until it is next read from the database. */
  note(sent: number) {
    if (this.used) this.used.n += sent;
  }

  /** For the admin panel: people messaged in the last 24 hours against Meta's limit, and the last 7 days. */
  async usage() {
    const since = new Date(Date.now() - 86_400_000);
    const weekStart = new Date(Date.now() - 7 * 86_400_000);
    const [[now], days, [week], notDelivered] = await Promise.all([
      this.prisma.$queryRawUnsafe<{ used: bigint; broadcast: bigint; automation: bigint; first: Date | null }[]>(
        `SELECT count(*) AS used, count(*) FILTER (WHERE p.broadcast) AS broadcast, count(*) FILTER (WHERE p.automation AND NOT p.broadcast) AS automation, min(p.last) AS first
           FROM (SELECT s.phone, max(s.at) AS last, bool_or(s.kind = 'broadcast') AS broadcast, bool_or(s.kind = 'automation') AS automation FROM ${STARTED_SQL} GROUP BY s.phone) p`,
        since,
      ),
      this.prisma.$queryRawUnsafe<{ day: string; n: bigint }[]>(
        `SELECT to_char(s.at + interval '330 minutes', 'YYYY-MM-DD') AS day, count(DISTINCT s.phone) AS n FROM ${STARTED_SQL} GROUP BY 1`,
        weekStart,
      ),
      this.prisma.$queryRawUnsafe<{ n: bigint }[]>(`SELECT count(DISTINCT s.phone) AS n FROM ${STARTED_SQL}`, weekStart),
      this.prisma.notificationLog.count({ where: { channel: 'WHATSAPP', status: 'SENT', deliveryStatus: 'failed', sentAt: { gte: since } } }),
    ]);
    const used = Number(now?.used ?? 0);
    const broadcast = Number(now?.broadcast ?? 0);
    const automation = Number(now?.automation ?? 0);
    const limit = parseTier(this.tier);
    const finite = limit !== null && Number.isFinite(limit);
    const room = broadcastRoom(limit, used);
    const byDay = new Map(days.map((d) => [d.day, Number(d.n)]));
    return {
      connected: this.connected,
      /** People per 24 hours; null when unlimited or unknown */
      limit: finite ? limit : null,
      unlimited: limit === Infinity,
      tier: this.tier,
      limitCheckedAt: this.checkedAt,
      limitError: this.error,
      used,
      byKind: { broadcast, automation, other: used - broadcast - automation },
      /** Kept free for login codes and application updates */
      reserve: finite ? reserveFor(limit) : 0,
      /** People broadcasts and automations may still message now; null = no limit known */
      room: Number.isFinite(room) ? room : null,
      /** When the first of the people counted now drops out of the 24 hours */
      nextFreeAt: now?.first ? new Date(new Date(now.first).getTime() + 86_400_000) : null,
      /** Different people in the last 7 days, the number WhatsApp Manager shows under Messaging limits */
      week: Number(week?.n ?? 0),
      /** Messages of the last 24 hours that Meta did not deliver; they do not use up the limit */
      notDelivered,
      /** Different people per calendar day, India time, oldest first */
      days: Array.from({ length: 7 }, (_, i) => {
        const day = new Date(Date.now() + 330 * 60_000 - (6 - i) * 86_400_000).toISOString().slice(0, 10);
        return { day, people: byDay.get(day) ?? 0 };
      }),
    };
  }
}
