import { BadRequestException, Inject, Injectable, Logger, NotFoundException, OnApplicationBootstrap, OnApplicationShutdown } from '@nestjs/common';
import { randomBytes } from 'node:crypto';
import { maskPhone, normalizePhone } from '@aci/contracts';
import { APP_CONFIG, AuditService, type AuthUser } from '@aci/nest-common';
import type { NotificationConfig } from './config';
import { MetaGraph } from './meta-graph';
import { NotificationService } from './notification.service';
import { PrismaService } from './prisma.service';
import { WA_FOOTER, WA_MARKETING_TEMPLATES, WA_TEMPLATES } from './wa-templates';
import { daysNeeded, type FailedMessage, parseDailyLimit, pauseReason, planRetry, type RetryPlan, retryTimes, spread, tally } from './delivery-guard';
import type { ResultRow } from './delivery-guard';
import { AudienceService, hasAudience, type CampaignAudience } from './audience.service';
import {
  buildComponents,
  checkParams,
  localSampleTemplates,
  parseMetaTemplate,
  renderText,
  slugify,
  type CampaignParams,
  type CampaignTemplate,
  matchPrograms,
  usesMatchFields,
  type Recipient,
} from './campaign-templates';

export type { CampaignAudience } from './audience.service';

export interface CampaignInput {
  name: string;
  templateName: string;
  params: CampaignParams;
  audience: CampaignAudience;
  /** At most this many people a day; empty = everyone at once */
  dailyLimit?: number | null;
}

const CHUNK = 1000;

@Injectable()
export class CampaignsService implements OnApplicationBootstrap, OnApplicationShutdown {
  private readonly logger = new Logger(CampaignsService.name);
  private readonly meta: MetaGraph;
  private timer?: NodeJS.Timeout;
  private ticking = false;
  private cache: { at: number; list: CampaignTemplate[]; error: string | null } | null = null;

  constructor(
    @Inject(APP_CONFIG) private readonly config: NotificationConfig,
    private readonly prisma: PrismaService,
    private readonly notify: NotificationService,
    private readonly audit: AuditService,
    private readonly audience: AudienceService,
  ) {
    const e = config.env;
    this.meta = new MetaGraph({
      token: e.META_WA_ACCESS_TOKEN ?? '',
      wabaId: e.META_WA_WABA_ID ?? '',
      phoneNumberId: e.META_WA_PHONE_NUMBER_ID,
      appId: e.META_APP_ID,
      version: e.META_WA_API_VERSION,
      lang: e.META_WA_TEMPLATE_LANG,
      studentWebUrl: config.studentWebUrl,
      adminWebUrl: config.adminWebUrl,
      publicWebUrl: config.publicWebUrl,
    });
  }

  onApplicationBootstrap() {
    this.timer = setInterval(() => void this.tick(), 15_000);
  }
  onApplicationShutdown() {
    if (this.timer) clearInterval(this.timer);
  }

  private get onMeta() {
    return this.config.env.WHATSAPP_PROVIDER === 'meta' && this.meta.configured;
  }

  // ---------------------------------------------------------------- templates

  /** Approved templates a campaign can use. Without Meta (local dev) these are local samples that are never sent to Meta. */
  async templates(fresh = false): Promise<{ items: CampaignTemplate[]; error: string | null; connected: boolean }> {
    if (!this.onMeta) {
      const e = this.config.env;
      return {
        items: localSampleTemplates(WA_TEMPLATES, e.META_WA_TEMPLATE_LANG, this.config.publicWebUrl, WA_FOOTER, WA_MARKETING_TEMPLATES, this.config.studentWebUrl),
        error: null,
        connected: false,
      };
    }
    if (!fresh && this.cache && Date.now() - this.cache.at < 60_000) return { items: this.cache.list, error: this.cache.error, connected: true };
    try {
      const list = (await this.meta.approvedTemplatesRaw()).map(parseMetaTemplate).sort((a, b) => (a.category === b.category ? a.name.localeCompare(b.name) : a.category === 'MARKETING' ? -1 : 1));
      this.cache = { at: Date.now(), list, error: null };
    } catch (err) {
      this.cache = { at: Date.now(), list: this.cache?.list ?? [], error: (err as Error).message };
    }
    return { items: this.cache.list, error: this.cache.error, connected: true };
  }

  async template(name: string): Promise<CampaignTemplate> {
    const { items, error } = await this.templates(true);
    const t = items.find((x) => x.name === name);
    if (!t) throw new BadRequestException(error ? `Could not read templates from Meta: ${error}` : `${name} is not an approved template on the WhatsApp account`);
    return t;
  }

  // ---------------------------------------------------------------- audience

  audienceOptions() {
    return this.audience.options();
  }

  resolve(a: CampaignAudience, matches = false) {
    return this.audience.resolve(a, { matches });
  }

  async preview(a: CampaignAudience) {
    const r = await this.resolve(a);
    return {
      total: r.recipients.length,
      athletes: r.athletes,
      contacts: r.contacts,
      numbers: r.numbers,
      invalid: r.invalid,
      duplicate: r.duplicate,
      optedOut: r.optedOut,
      excluded: r.excluded,
      sample: r.recipients.slice(0, 5).map((x) => ({ name: x.fullName ?? null, phone: maskPhone(x.phone), sport: x.sport ?? null, city: x.city ?? null })),
    };
  }

  // ---------------------------------------------------------------- CRUD

  async list() {
    const [campaigns, stats] = await Promise.all([
      this.prisma.waCampaign.findMany({ orderBy: { createdAt: 'desc' }, take: 200, omit: { template: true, params: true } }),
      this.statsFor(),
    ]);
    return campaigns.map((c) => ({ ...c, stats: stats.get(c.id) ?? emptyStats() }));
  }

  async get(id: string) {
    const c = await this.prisma.waCampaign.findUnique({ where: { id } });
    if (!c) throw new NotFoundException('Campaign not found');
    const [stats, errors, next, retries, retry] = await Promise.all([
      this.statsFor(id),
      this.topErrors(id),
      this.prisma.notificationLog.aggregate({ where: { campaignId: id, status: 'QUEUED', nextAttemptAt: { gt: new Date() } }, _min: { nextAttemptAt: true }, _count: { _all: true } }),
      this.prisma.notificationLog.count({ where: { campaignId: id, retryCount: { gt: 0 } } }),
      failedPlan(this.prisma, 'campaignId', id),
    ]);
    const t = c.template as unknown as CampaignTemplate;
    const sample = renderText(t, c.params as unknown as CampaignParams, SAMPLE_RECIPIENT, c.slug);
    return {
      ...c,
      stats: stats.get(id) ?? emptyStats(),
      errors,
      preview: sample,
      utmCampaign: `wa-${c.slug}`,
      /** Messages waiting for a later day (daily limit) or for a retry, and when the next of them goes out */
      waiting: next._count._all,
      nextBatchAt: next._min.nextAttemptAt,
      /** Messages sent again after the first try failed */
      retries,
      /** What "Retry failed" would do now */
      retry: retrySummary(retry),
    };
  }

  private dailyLimit(raw: unknown): number | null {
    const n = parseDailyLimit(raw);
    if (n === undefined) throw new BadRequestException('People per day must be between 10 and 100,000, or empty for no limit');
    return n;
  }

  private async validate(input: CampaignInput) {
    const name = String(input?.name ?? '').trim().replace(/\s+/g, ' ');
    if (!name) throw new BadRequestException('Give the campaign a name');
    if (name.length > 120) throw new BadRequestException('The name is too long');
    const t = await this.template(String(input?.templateName ?? ''));
    const problems = checkParams(t, input.params);
    if (problems.length) throw new BadRequestException(problems.join('. '));
    const a = input.audience ?? {};
    if (!hasAudience(a)) throw new BadRequestException('Choose who gets the message');
    return { name, t, dailyLimit: this.dailyLimit(input.dailyLimit) };
  }

  async create(input: CampaignInput, u: AuthUser) {
    const { name, t, dailyLimit } = await this.validate(input);
    const slug = `${slugify(name)}-${randomBytes(2).toString('hex')}`;
    const c = await this.prisma.waCampaign.create({
      data: {
        name,
        slug,
        templateName: t.name,
        templateLang: t.language,
        templateCategory: t.category,
        template: t as any,
        params: input.params as any,
        audience: input.audience as any,
        dailyLimit,
        createdById: u.id,
        createdByName: u.name ?? null,
      },
    });
    await this.audit.log(u, { action: 'whatsapp.campaign.create', entityType: 'WaCampaign', entityId: c.id, after: { name, template: t.name, audience: input.audience } });
    return this.get(c.id);
  }

  async update(id: string, input: CampaignInput, u: AuthUser) {
    const before = await this.editable(id);
    const { name, t, dailyLimit } = await this.validate(input);
    await this.prisma.waCampaign.update({
      where: { id },
      data: { name, templateName: t.name, templateLang: t.language, templateCategory: t.category, template: t as any, params: input.params as any, audience: input.audience as any, dailyLimit },
    });
    await this.audit.log(u, { action: 'whatsapp.campaign.update', entityType: 'WaCampaign', entityId: id, before: { name: before.name, template: before.templateName }, after: { name, template: t.name } });
    return this.get(id);
  }

  async remove(id: string, u: AuthUser) {
    const c = await this.editable(id);
    await this.prisma.waCampaign.delete({ where: { id } });
    await this.audit.log(u, { action: 'whatsapp.campaign.delete', entityType: 'WaCampaign', entityId: id, before: { name: c.name } });
    return { ok: true };
  }

  private async editable(id: string) {
    const c = await this.prisma.waCampaign.findUnique({ where: { id } });
    if (!c) throw new NotFoundException('Campaign not found');
    if (c.status !== 'DRAFT') throw new BadRequestException('Only a draft can be changed. Cancel a scheduled campaign first.');
    return c;
  }

  // ---------------------------------------------------------------- sending

  /** Sends the campaign's message to one number now (not counted in the campaign's results). */
  async test(id: string, rawPhone: string, u: AuthUser) {
    const phone = normalizePhone(rawPhone ?? '');
    if (!phone) throw new BadRequestException('Enter a valid mobile number');
    const c = await this.prisma.waCampaign.findUnique({ where: { id } });
    if (!c) throw new NotFoundException('Campaign not found');
    const t = c.template as unknown as CampaignTemplate;
    const p = c.params as unknown as CampaignParams;
    const r: Recipient = { phone, firstName: u.name?.split(' ')[0] ?? null, fullName: u.name ?? null, stepsLeft: 2 };
    if (usesMatchFields(p)) {
      const m = matchPrograms(r, await this.audience.openPrograms());
      r.scholarshipCount = m.count || null;
      r.topScholarship = m.top;
    }
    await this.prisma.notificationLog.create({
      data: {
        templateKey: 'campaign-test',
        channel: 'WHATSAPP',
        recipient: phone,
        subject: c.name,
        body: renderText(t, p, r, c.slug),
        meta: { campaign: { id: c.id, template: t.name, components: buildComponents(t, p, r, c.slug), test: true } } as any,
      },
    });
    setTimeout(() => void this.notify.dispatch(), 50);
    await this.audit.log(u, { action: 'whatsapp.campaign.test', entityType: 'WaCampaign', entityId: id, after: { phone: maskPhone(phone) } });
    return { queued: true };
  }

  /** Sends now, or schedules for later. */
  async send(id: string, scheduledAt: string | undefined, u: AuthUser) {
    const c = await this.editable(id);
    const t = c.template as unknown as CampaignTemplate;
    if (t.localSample && this.onMeta) throw new BadRequestException('This campaign uses a local sample template. Pick an approved template from Meta.');
    if (scheduledAt) {
      const at = new Date(scheduledAt);
      if (Number.isNaN(at.getTime())) throw new BadRequestException('Invalid schedule time');
      if (at.getTime() < Date.now() + 60_000) throw new BadRequestException('Schedule at least a minute from now, or send now');
      if (at.getTime() > Date.now() + 60 * 86_400_000) throw new BadRequestException('Schedule within the next 60 days');
      await this.prisma.waCampaign.update({ where: { id }, data: { status: 'SCHEDULED', scheduledAt: at } });
      await this.audit.log(u, { action: 'whatsapp.campaign.schedule', entityType: 'WaCampaign', entityId: id, after: { scheduledAt: at } });
      return this.get(id);
    }
    await this.prisma.waCampaign.update({ where: { id }, data: { status: 'SCHEDULED', scheduledAt: new Date() } });
    await this.audit.log(u, { action: 'whatsapp.campaign.send', entityType: 'WaCampaign', entityId: id, after: { name: c.name } });
    await this.start(id);
    return this.get(id);
  }

  /** Stops a scheduled or sending campaign; messages not yet handed to Meta are not sent. */
  async cancel(id: string, u: AuthUser) {
    const c = await this.prisma.waCampaign.findUnique({ where: { id } });
    if (!c) throw new NotFoundException('Campaign not found');
    if (!['SCHEDULED', 'SENDING', 'PAUSED'].includes(c.status)) throw new BadRequestException('Only a scheduled, sending or paused campaign can be cancelled');
    await this.prisma.waCampaign.update({ where: { id }, data: { status: 'CANCELLED', finishedAt: new Date() } });
    const skipped = await this.prisma.notificationLog.updateMany({ where: { campaignId: id, status: { in: ['QUEUED', 'PAUSED'] } }, data: { status: 'SKIPPED', error: 'Campaign cancelled' } });
    await this.audit.log(u, { action: 'whatsapp.campaign.cancel', entityType: 'WaCampaign', entityId: id, after: { notSent: skipped.count } });
    return this.get(id);
  }

  /** Back to a draft (only a cancelled campaign that never started sending, so nobody gets it twice). */
  async reopen(id: string, u: AuthUser) {
    const c = await this.prisma.waCampaign.findUnique({ where: { id } });
    if (!c) throw new NotFoundException('Campaign not found');
    if (c.status !== 'CANCELLED' || c.startedAt) throw new BadRequestException('Only a campaign cancelled before it started can go back to draft');
    await this.prisma.waCampaign.update({ where: { id }, data: { status: 'DRAFT', scheduledAt: null, finishedAt: null } });
    await this.audit.log(u, { action: 'whatsapp.campaign.reopen', entityType: 'WaCampaign', entityId: id });
    return this.get(id);
  }

  /** Holds the messages not yet sent; resume sends them (still within the daily limit). */
  async pause(id: string, u: AuthUser | null, reason?: string) {
    const c = await this.prisma.waCampaign.findUnique({ where: { id } });
    if (!c) throw new NotFoundException('Campaign not found');
    if (c.status !== 'SENDING') throw new BadRequestException('Only a campaign that is sending can be paused');
    const claimed = await this.prisma.waCampaign.updateMany({ where: { id, status: 'SENDING' }, data: { status: 'PAUSED', pausedAt: new Date(), pauseReason: (reason ?? `Paused by ${u?.name ?? 'an admin'}`).slice(0, 500) } });
    if (!claimed.count) return this.get(id);
    const held = await this.prisma.notificationLog.updateMany({ where: { campaignId: id, status: 'QUEUED' }, data: { status: 'PAUSED' } });
    if (u) await this.audit.log(u, { action: 'whatsapp.campaign.pause', entityType: 'WaCampaign', entityId: id, after: { held: held.count } });
    else this.logger.warn(`Campaign "${c.name}" paused itself: ${reason} (${held.count} message(s) held)`);
    return this.get(id);
  }

  /**
   * Sends the messages on hold. `limit` changes the people per day from here on (null = no limit); left out, the
   * campaign keeps its own. Refusals from before the resume no longer count towards the automatic pause.
   */
  async resume(id: string, u: AuthUser, limit?: number | null) {
    const c = await this.prisma.waCampaign.findUnique({ where: { id } });
    if (!c) throw new NotFoundException('Campaign not found');
    if (c.status !== 'PAUSED') throw new BadRequestException('Only a paused campaign can be resumed');
    const dailyLimit = limit === undefined ? c.dailyLimit : this.dailyLimit(limit);
    const now = new Date();
    const claimed = await this.prisma.waCampaign.updateMany({ where: { id, status: 'PAUSED' }, data: { status: 'SENDING', pausedAt: null, pauseReason: null, resumedAt: now, dailyLimit } });
    if (!claimed.count) return this.get(id);
    // Spread what is left from now on, within the daily limit.
    const rows = await this.prisma.notificationLog.findMany({ where: { campaignId: id, status: 'PAUSED' }, select: { id: true }, orderBy: { createdAt: 'asc' } });
    const times = spread(rows.length, dailyLimit, now);
    for (let i = 0; i < rows.length; ) {
      const at = times[i];
      let j = i;
      while (j < rows.length && times[j].getTime() === at.getTime()) j++;
      await this.prisma.notificationLog.updateMany({ where: { id: { in: rows.slice(i, j).map((r) => r.id) }, status: 'PAUSED' }, data: { status: 'QUEUED', nextAttemptAt: at } });
      i = j;
    }
    await this.audit.log(u, { action: 'whatsapp.campaign.resume', entityType: 'WaCampaign', entityId: id, before: { dailyLimit: c.dailyLimit }, after: { queued: rows.length, dailyLimit } });
    setTimeout(() => void this.notify.dispatch(), 50);
    return this.get(id);
  }

  /**
   * Sends failed messages again: all that can work (see planRetry), or one chosen message. Each is queued as a new try
   * and the failed one is marked as retried, so results count the newer try. Ones Meta held back wait until 24 hours
   * after they failed; the daily limit, sending hours and Meta's own limit apply as for any broadcast.
   */
  async retryFailed(id: string, u: AuthUser, messageId?: string) {
    const c = await this.prisma.waCampaign.findUnique({ where: { id } });
    if (!c) throw new NotFoundException('Campaign not found');
    if (c.status === 'PAUSED') throw new BadRequestException('Resume the campaign first, then retry the failed messages');
    if (c.status !== 'SENDING' && c.status !== 'SENT') throw new BadRequestException('Only a campaign that was sent can be retried');
    const now = new Date();
    const plan = await failedPlan(this.prisma, 'campaignId', id, messageId, now);
    if (!plan.retry.length)
      throw new BadRequestException(plan.optedOut && messageId ? 'This person opted out of broadcasts' : messageId ? 'This message has already been retried' : 'No failed messages to retry');
    const times = retryTimes(plan, c.dailyLimit, now);
    let queued = 0;
    for (let i = 0; i < plan.retry.length; i += CHUNK) {
      // One statement: a message the hourly retry claimed in the meantime is not sent twice.
      queued += await this.prisma.$executeRawUnsafe(
        `WITH claimed AS (
           UPDATE notification_logs l SET "retriedAt" = now() FROM unnest($1::uuid[], $2::timestamptz[]) AS t(id, at)
           WHERE l.id = t.id AND l."retriedAt" IS NULL
           RETURNING l.id, l."userId", l."campaignId", l."templateKey", l.channel, l.recipient, l.subject, l.body, l.meta, l."retryOfId", l."retryCount", t.at
         )
         INSERT INTO notification_logs (id, "userId", "campaignId", "templateKey", channel, recipient, subject, body, meta, "nextAttemptAt", "retryOfId", "retryCount")
         SELECT gen_random_uuid(), "userId", "campaignId", "templateKey", channel, recipient, subject, body, meta, at, coalesce("retryOfId", id), "retryCount" + 1 FROM claimed`,
        plan.retry.slice(i, i + CHUNK).map((r) => r.id),
        times.slice(i, i + CHUNK).map((t) => t.toISOString()),
      );
    }
    // Back to "sending" so it can be paused and is watched for refusals, counting only results from now on.
    if (queued) await this.prisma.waCampaign.updateMany({ where: { id, status: 'SENT' }, data: { status: 'SENDING', finishedAt: null, resumedAt: now } });
    await this.audit.log(u, { action: 'whatsapp.campaign.retry', entityType: 'WaCampaign', entityId: id, after: { queued, ...(messageId ? { messageId } : {}) } });
    setTimeout(() => void this.notify.dispatch(), 50);
    return { queued, firstAt: times[0], lastAt: times[times.length - 1] };
  }

  /**
   * Pauses a sending campaign if Meta refuses too many of its messages (see delivery-guard.ts).
   * After a resume only messages sent since then count; otherwise the old refusals would pause it again at once.
   * A retry held back again (131049) does not count: it goes to people already at their limit, so most are.
   */
  private async guard(id: string) {
    const rows: ResultRow[] = await this.prisma.$queryRawUnsafe(
      `SELECT l.status, l."deliveryStatus" AS delivery, CASE WHEN l.status = 'FAILED' THEN l.error ELSE l."deliveryError" END AS reason, count(*) AS n
       FROM notification_logs l JOIN wa_campaigns c ON c.id = l."campaignId"
       WHERE l."campaignId" = $1::uuid AND l."retriedAt" IS NULL
         AND (l.status = 'FAILED' OR l."deliveryStatus" IN ('delivered', 'read', 'failed'))
         AND NOT (l."retryCount" > 0 AND coalesce(l."deliveryError", l.error, '') ~ '(^|"code":\\s*)131049')
         AND (c."resumedAt" IS NULL OR coalesce(l."sentAt", l."nextAttemptAt") >= c."resumedAt")
       GROUP BY 1, 2, 3`,
      id,
    );
    const why = pauseReason(tally(rows));
    if (why) await this.pause(id, null, `Paused automatically. ${why}`).catch(() => undefined);
  }

  /** Turns a due campaign into queued messages. Safe to call from several replicas: only one claims it. */
  private async start(id: string) {
    const claimed = await this.prisma.waCampaign.updateMany({ where: { id, status: 'SCHEDULED' }, data: { status: 'SENDING', startedAt: new Date() } });
    if (!claimed.count) return;
    const c = await this.prisma.waCampaign.findUniqueOrThrow({ where: { id } });
    const t = c.template as unknown as CampaignTemplate;
    const p = c.params as unknown as CampaignParams;
    try {
      const r = await this.resolve(c.audience as unknown as CampaignAudience, usesMatchFields(p));
      // With a daily limit, each day's share waits for its day (the dispatcher only sends rows that are due).
      const times = spread(r.recipients.length, c.dailyLimit, new Date());
      for (let i = 0; i < r.recipients.length; i += CHUNK) {
        await this.prisma.notificationLog.createMany({
          data: r.recipients.slice(i, i + CHUNK).map((x, k) => ({
            nextAttemptAt: times[i + k],
            userId: x.userId ?? null,
            campaignId: c.id,
            templateKey: 'campaign',
            channel: 'WHATSAPP',
            recipient: x.phone,
            subject: c.name,
            body: renderText(t, p, x, c.slug),
            meta: { campaign: { id: c.id, template: t.name, components: buildComponents(t, p, x, c.slug) } } as any,
          })),
        });
      }
      await this.prisma.waCampaign.update({
        where: { id },
        data: { recipientCount: r.recipients.length, skippedCount: r.invalid + r.duplicate + r.optedOut + r.excluded, ...(r.recipients.length ? {} : { status: 'SENT', finishedAt: new Date() }) },
      });
      this.logger.log(`Campaign "${c.name}" queued ${r.recipients.length} message(s)${c.dailyLimit ? ` over ${daysNeeded(r.recipients.length, c.dailyLimit)} day(s), ${c.dailyLimit} a day` : ''}`);
      setTimeout(() => void this.notify.dispatch(), 50);
    } catch (err) {
      // Nothing was queued (or only part): put it back so an admin can retry, and say why.
      this.logger.error(`Campaign "${c.name}" could not start: ${(err as Error).message}`);
      const queued = await this.prisma.notificationLog.count({ where: { campaignId: id } });
      await this.prisma.waCampaign.update({ where: { id }, data: queued ? { recipientCount: queued } : { status: 'DRAFT', startedAt: null, scheduledAt: null } });
      throw new BadRequestException(`Could not start the campaign: ${(err as Error).message}`);
    }
  }

  /** Starts due scheduled campaigns and marks finished ones as sent. */
  private async tick() {
    if (this.ticking) return;
    this.ticking = true;
    try {
      const due = await this.prisma.waCampaign.findMany({ where: { status: 'SCHEDULED', scheduledAt: { lte: new Date() } }, select: { id: true } });
      for (const d of due) await this.start(d.id).catch(() => undefined);
      const sending = await this.prisma.waCampaign.findMany({ where: { status: 'SENDING' }, select: { id: true } });
      for (const s of sending) {
        await this.guard(s.id).catch((err) => this.logger.warn(`campaign guard failed: ${(err as Error).message}`));
        const open = await this.prisma.notificationLog.count({ where: { campaignId: s.id, status: { in: ['QUEUED', 'SENDING'] } } });
        if (!open) await this.prisma.waCampaign.updateMany({ where: { id: s.id, status: 'SENDING' }, data: { status: 'SENT', finishedAt: new Date() } });
      }
    } catch (err) {
      this.logger.warn(`campaign tick failed: ${(err as Error).message}`);
    } finally {
      this.ticking = false;
    }
  }

  // ---------------------------------------------------------------- results

  private statsFor(id?: string) {
    return logStats(this.prisma, 'campaignId', id);
  }

  private topErrors(id: string) {
    return topErrors(this.prisma, 'campaignId', id);
  }

  // ---------------------------------------------------------------- opt-outs

  optOuts(q?: string) {
    return this.prisma.waOptOut.findMany({ where: q ? { phone: { contains: q.replace(/[^\d+]/g, '') } } : {}, orderBy: { createdAt: 'desc' }, take: 500 });
  }

  async addOptOut(rawPhone: string, note: string | undefined, u: AuthUser) {
    const phone = normalizePhone(rawPhone ?? '');
    if (!phone) throw new BadRequestException('Enter a valid mobile number');
    const row = await this.prisma.waOptOut.upsert({ where: { phone }, create: { phone, source: 'admin', note: note?.slice(0, 200) || null }, update: {} });
    await this.audit.log(u, { action: 'whatsapp.optout.add', entityType: 'WaOptOut', entityId: phone });
    return row;
  }

  async removeOptOut(rawPhone: string, u: AuthUser) {
    const phone = normalizePhone(rawPhone ?? '') ?? rawPhone;
    await this.prisma.waOptOut.deleteMany({ where: { phone } });
    await this.audit.log(u, { action: 'whatsapp.optout.remove', entityType: 'WaOptOut', entityId: phone });
    return { ok: true };
  }
}

/** Shown in previews of a saved campaign or automation */
export const SAMPLE_RECIPIENT: Recipient = {
  phone: '',
  firstName: 'Aarav',
  fullName: 'Aarav Sharma',
  sport: 'Athletics',
  city: 'Pune',
  state: 'Maharashtra',
  stepsLeft: 2,
  scholarshipCount: 6,
  topScholarship: 'Athletics Excellence Scholarship (LPU)',
};

export function emptyStats() {
  return { queued: 0, accepted: 0, failed: 0, cancelled: 0, delivered: 0, read: 0, notDelivered: 0 };
}

type Stats = ReturnType<typeof emptyStats>;

/** Delivery results of campaign or automation messages, by campaign / automation id (optionally only since a time). */
export async function logStats(prisma: PrismaService, column: 'campaignId' | 'automationId', id?: string, since?: Date): Promise<Map<string, Stats>> {
  const args: unknown[] = [];
  // A message Meta held back and that was tried again counts as its newer try.
  const conds = [`"${column}" IS NOT NULL`, `"retriedAt" IS NULL`];
  if (id) {
    args.push(id);
    conds.push(`"${column}" = $${args.length}::uuid`);
  }
  if (since) {
    args.push(since);
    conds.push(`"createdAt" >= $${args.length}`);
  }
  const rows: { key: string; status: string; delivery: string | null; n: bigint }[] = await prisma.$queryRawUnsafe(
    `SELECT "${column}"::text AS key, status, "deliveryStatus" AS delivery, count(*) AS n FROM notification_logs WHERE ${conds.join(' AND ')} GROUP BY 1, 2, 3`,
    ...args,
  );
  const map = new Map<string, Stats>();
  for (const r of rows) {
    const s = map.get(r.key) ?? emptyStats();
    const n = Number(r.n);
    if (r.status === 'SENT') s.accepted += n;
    else if (r.status === 'FAILED') s.failed += n;
    else if (r.status === 'SKIPPED') s.cancelled += n;
    else s.queued += n;
    if (r.delivery === 'delivered') s.delivered += n;
    if (r.delivery === 'read') {
      s.read += n;
      s.delivered += n;
    }
    if (r.delivery === 'failed') s.notDelivered += n;
    map.set(r.key, s);
  }
  return map;
}

/** Failed messages (each person's latest one, not retried yet) and which of them a retry would send again. */
export async function failedPlan(prisma: PrismaService, column: 'campaignId' | 'automationId', id: string, messageId?: string, now = new Date()): Promise<RetryPlan> {
  const rows: (FailedMessage & { failed: boolean })[] = await prisma.$queryRawUnsafe(
    `SELECT l.*, (SELECT max(h."sentAt") FROM notification_logs h WHERE h.recipient = l.recipient AND h."deliveryError" LIKE '131049%'
                    AND (h."campaignId" IS NOT NULL OR h."automationId" IS NOT NULL)) AS "heldAt"
     FROM (
       SELECT DISTINCT ON (recipient) id, recipient, coalesce("deliveryError", error) AS error, coalesce("sentAt", "nextAttemptAt") AS "failedAt",
              (status = 'FAILED' OR "deliveryStatus" = 'failed') AS failed
       FROM notification_logs WHERE "${column}" = $1::uuid AND "retriedAt" IS NULL ORDER BY recipient, "createdAt" DESC
     ) l WHERE failed AND ($2::uuid IS NULL OR id = $2::uuid)`,
    id,
    messageId ?? null,
  );
  const out = rows.length ? await prisma.waOptOut.findMany({ where: { phone: { in: rows.map((r) => r.recipient) } }, select: { phone: true } }) : [];
  return planRetry(rows, new Set(out.map((o) => o.phone)), now, !!messageId);
}

/** Counts for the admin panel: how many can go now, how many must wait and from when, how many are left out. */
export function retrySummary(p: RetryPlan, now = new Date()) {
  const later = p.retry.filter((r) => r.at.getTime() > now.getTime());
  return { now: p.retry.length - later.length, later: later.length, laterFrom: later[0]?.at ?? null, optedOut: p.optedOut, unreachable: p.unreachable };
}

/** The most common reasons messages failed. */
export async function topErrors(prisma: PrismaService, column: 'campaignId' | 'automationId', id: string) {
  const rows: { reason: string; n: bigint }[] = await prisma.$queryRawUnsafe(
    `SELECT coalesce("deliveryError", error) AS reason, count(*) AS n FROM notification_logs
     WHERE "${column}" = $1::uuid AND "retriedAt" IS NULL AND (status = 'FAILED' OR "deliveryStatus" = 'failed') GROUP BY 1 ORDER BY 2 DESC LIMIT 5`,
    id,
  );
  return rows.map((r) => ({ reason: r.reason ?? 'Unknown', count: Number(r.n) }));
}
