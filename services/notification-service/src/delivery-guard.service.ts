import { Injectable, Logger, OnApplicationBootstrap, OnApplicationShutdown } from '@nestjs/common';
import { inRetryRound, inSendingHours, MAX_RETRIES, RETRY_AFTER_HOURS } from './delivery-guard';
import { NotificationService } from './notification.service';
import { PrismaService } from './prisma.service';

/** Looks for people Meta held back once an hour, while a retry round is open (see RETRY_ROUNDS_IST). */
const EVERY_MS = 60 * 60_000;
/** Only messages from the last two weeks are tried again. */
const LOOK_BACK_DAYS = 14;
/** Nobody gets more than one promotional message in this window (same rule as automations). */
const QUIET_HOURS = 20;

/** Meta held the message back: "131049 ... healthy ecosystem engagement", from the webhook or the send call itself. */
const HELD_SQL = `((l."deliveryStatus" = 'failed' AND l."deliveryError" LIKE '131049%') OR (l.status = 'FAILED' AND l.error ~ '"code":\\s*131049'))`;

/**
 * Meta limits how many marketing messages one person gets from all businesses; over that limit it holds ours back
 * (error 131049) and asks to try again later. This worker does that in two rounds a day: RETRY_AFTER_HOURS after
 * it was held back, a broadcast message is queued again (at most MAX_RETRIES times), and an automation may message the person again on its next run.
 * Skipped: people who opted out, wrote to us since, or got another promotion in the last 20 hours (tried next hour).
 */
@Injectable()
export class DeliveryGuardService implements OnApplicationBootstrap, OnApplicationShutdown {
  private readonly logger = new Logger(DeliveryGuardService.name);
  private timer?: NodeJS.Timeout;
  private first?: NodeJS.Timeout;
  private running = false;

  constructor(
    private readonly prisma: PrismaService,
    private readonly notify: NotificationService,
  ) {}

  onApplicationBootstrap() {
    this.first = setTimeout(() => void this.retryHeld(), 60_000);
    this.timer = setInterval(() => void this.retryHeld(), EVERY_MS);
  }
  onApplicationShutdown() {
    if (this.timer) clearInterval(this.timer);
    if (this.first) clearTimeout(this.first);
  }

  async retryHeld(now = new Date()): Promise<{ campaigns: number; automations: number }> {
    if (this.running || !inRetryRound(now)) return { campaigns: 0, automations: 0 };
    this.running = true;
    try {
      const campaigns = await this.retryCampaigns(now);
      const automations = await this.releaseAutomations(now);
      if (campaigns || automations) this.logger.log(`Meta held back earlier: queued ${campaigns} broadcast message(s) again, ${automations} person(s) may get their automation again`);
      if (campaigns) setTimeout(() => void this.notify.dispatch(), 50);
      return { campaigns, automations };
    } catch (err) {
      this.logger.warn(`retrying held-back messages failed: ${(err as Error).message}`);
      return { campaigns: 0, automations: 0 };
    } finally {
      this.running = false;
    }
  }

  /** Common conditions: due, recent enough, not opted out, no reply from them since, no promotion in the quiet window. */
  private where(now: Date) {
    return `${HELD_SQL} AND l."retriedAt" IS NULL
      AND coalesce(l."sentAt", l."createdAt") <= $1::timestamptz - interval '${RETRY_AFTER_HOURS} hours'
      AND l."createdAt" >= $1::timestamptz - interval '${LOOK_BACK_DAYS} days'
      AND NOT EXISTS (SELECT 1 FROM wa_opt_outs o WHERE o.phone = l.recipient)
      AND NOT EXISTS (SELECT 1 FROM wa_conversations c WHERE c.phone = l.recipient AND c."lastInboundAt" > l."createdAt")
      AND NOT EXISTS (SELECT 1 FROM notification_logs h WHERE h.recipient = l.recipient AND h.id <> l.id AND h."deliveryError" LIKE '131049%'
        AND (h."campaignId" IS NOT NULL OR h."automationId" IS NOT NULL) AND h."sentAt" > $1::timestamptz - interval '${RETRY_AFTER_HOURS} hours')
      AND NOT EXISTS (SELECT 1 FROM notification_logs r WHERE r.recipient = l.recipient AND r.id <> l.id AND r."retriedAt" IS NULL
        AND (r."campaignId" IS NOT NULL OR r."automationId" IS NOT NULL) AND r."createdAt" >= $1::timestamptz - interval '${QUIET_HOURS} hours')`;
  }

  /** Broadcast messages: a copy of the message is queued again; the held-back one is marked as retried. */
  private async retryCampaigns(now: Date): Promise<number> {
    // One message per person a round, even when several broadcasts were held back: the newest first.
    const due: { id: string; campaignId: string }[] = await this.prisma.$queryRawUnsafe(
      `SELECT DISTINCT ON (l.recipient) l.id, l."campaignId"::text AS "campaignId" FROM notification_logs l JOIN wa_campaigns w ON w.id = l."campaignId"
       WHERE w.status IN ('SENDING', 'SENT') AND l."retryCount" < ${MAX_RETRIES} AND ${this.where(now)}
       ORDER BY l.recipient, w."startedAt" DESC, l."createdAt" DESC LIMIT 5000`,
      now,
    );
    let n = 0;
    const at = inSendingHours(now);
    const campaigns = new Set<string>();
    for (const { id, campaignId } of due) {
      const done = await this.prisma.$transaction(async (tx) => {
        const claimed = await tx.notificationLog.updateMany({ where: { id, retriedAt: null }, data: { retriedAt: now } });
        if (!claimed.count) return false;
        const l = await tx.notificationLog.findUniqueOrThrow({ where: { id } });
        await tx.notificationLog.create({
          data: {
            userId: l.userId,
            campaignId: l.campaignId,
            templateKey: l.templateKey,
            channel: l.channel,
            recipient: l.recipient,
            subject: l.subject,
            body: l.body,
            meta: l.meta ?? undefined,
            nextAttemptAt: at,
            retryOfId: l.retryOfId ?? l.id,
            retryCount: l.retryCount + 1,
          },
        });
        return true;
      });
      if (done) {
        n++;
        campaigns.add(campaignId);
      }
    }
    // Back to "sending", so a spam limit or account restriction from Meta pauses them (see CampaignsService.guard).
    if (campaigns.size) await this.prisma.waCampaign.updateMany({ where: { id: { in: [...campaigns] }, status: 'SENT' }, data: { status: 'SENDING', finishedAt: null, resumedAt: now } });
    return n;
  }

  /** Automation messages: the person counts as not messaged yet, so the automation sends again if they still fit it. */
  private async releaseAutomations(now: Date): Promise<number> {
    const due: { id: string; automationId: string; recipient: string }[] = await this.prisma.$queryRawUnsafe(
      `SELECT l.id, l."automationId"::text AS "automationId", l.recipient FROM notification_logs l
       JOIN wa_automation_sends s ON s."automationId" = l."automationId" AND s.phone = l.recipient
       WHERE s."heldCount" < ${MAX_RETRIES} AND ${this.where(now)}
       ORDER BY l."createdAt" LIMIT 1000`,
      now,
    );
    let n = 0;
    for (const d of due) {
      const done = await this.prisma.$transaction(async (tx) => {
        const claimed = await tx.notificationLog.updateMany({ where: { id: d.id, retriedAt: null }, data: { retriedAt: now } });
        if (!claimed.count) return false;
        await tx.$executeRawUnsafe(
          `UPDATE wa_automation_sends SET count = greatest(count - 1, 0), "heldCount" = "heldCount" + 1 WHERE "automationId" = $1::uuid AND phone = $2`,
          d.automationId,
          d.recipient,
        );
        return true;
      });
      if (done) n++;
    }
    return n;
  }
}
