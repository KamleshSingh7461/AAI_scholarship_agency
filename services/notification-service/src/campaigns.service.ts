import { BadRequestException, Inject, Injectable, Logger, NotFoundException, OnApplicationBootstrap, OnApplicationShutdown } from '@nestjs/common';
import { randomBytes } from 'node:crypto';
import { maskPhone, normalizePhone } from '@aci/contracts';
import { APP_CONFIG, AuditService, InternalHttpClient, type AuthUser } from '@aci/nest-common';
import type { NotificationConfig } from './config';
import { MetaGraph } from './meta-graph';
import { NotificationService } from './notification.service';
import { PrismaService } from './prisma.service';
import { WA_FOOTER, WA_TEMPLATES } from './wa-templates';
import {
  buildComponents,
  checkParams,
  localSampleTemplates,
  parseMetaTemplate,
  renderText,
  slugify,
  type CampaignParams,
  type CampaignTemplate,
  type Recipient,
  splitNumbers,
} from './campaign-templates';

/** Who a campaign goes to: athletes matching filters, and/or numbers pasted by the admin. */
export interface CampaignAudience {
  athletes?: {
    enabled: boolean;
    sports?: string[];
    states?: string[];
    genders?: string[];
    statuses?: string[];
    joinedFrom?: string;
    joinedTo?: string;
    adultsOnly?: boolean;
  };
  /** Raw numbers, one per line or comma separated */
  numbers?: string;
}

export interface CampaignInput {
  name: string;
  templateName: string;
  params: CampaignParams;
  audience: CampaignAudience;
}

const MAX_NUMBERS = 10_000;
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
    private readonly http: InternalHttpClient,
    private readonly notify: NotificationService,
    private readonly audit: AuditService,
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
      return { items: localSampleTemplates(WA_TEMPLATES, e.META_WA_TEMPLATE_LANG, this.config.publicWebUrl, WA_FOOTER), error: null, connected: false };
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

  private async template(name: string): Promise<CampaignTemplate> {
    const { items, error } = await this.templates(true);
    const t = items.find((x) => x.name === name);
    if (!t) throw new BadRequestException(error ? `Could not read templates from Meta: ${error}` : `${name} is not an approved template on the WhatsApp account`);
    return t;
  }

  // ---------------------------------------------------------------- audience

  audienceOptions() {
    return this.http.get('athlete', '/internal/athletes/audience/options');
  }

  /** Everyone the audience reaches right now: deduplicated by number, opted-out and invalid numbers left out. */
  async resolve(a: CampaignAudience) {
    const byPhone = new Map<string, Recipient>();
    let invalid = 0;
    let duplicate = 0;
    let athletes = 0;
    if (a?.athletes?.enabled) {
      const { enabled: _e, ...filter } = a.athletes;
      const res = await this.http.post<{ rows: { userId: string; firstName: string | null; fullName: string | null; whatsapp: string; sport: string | null; city: string | null; state: string | null }[] }>(
        'athlete',
        '/internal/athletes/audience',
        filter,
        { timeoutMs: 60_000 },
      );
      athletes = res.rows.length;
      for (const r of res.rows) {
        const phone = normalizePhone(r.whatsapp ?? '');
        if (!phone) {
          invalid++;
          continue;
        }
        if (byPhone.has(phone)) duplicate++;
        else byPhone.set(phone, { phone, userId: r.userId, firstName: r.firstName, fullName: r.fullName, sport: r.sport, city: r.city, state: r.state });
      }
    }
    const raw = splitNumbers(a?.numbers);
    if (raw.length > MAX_NUMBERS) throw new BadRequestException(`Paste at most ${MAX_NUMBERS.toLocaleString('en-IN')} numbers`);
    for (const n of raw) {
      const phone = normalizePhone(n);
      if (!phone) {
        invalid++;
        continue;
      }
      if (byPhone.has(phone)) duplicate++;
      else byPhone.set(phone, { phone });
    }
    const optedOut = new Set(
      (await this.prisma.waOptOut.findMany({ where: { phone: { in: [...byPhone.keys()] } }, select: { phone: true } })).map((o) => o.phone),
    );
    const recipients = [...byPhone.values()].filter((r) => !optedOut.has(r.phone));
    return { recipients, athletes, numbers: raw.length, invalid, duplicate, optedOut: optedOut.size };
  }

  async preview(a: CampaignAudience) {
    const r = await this.resolve(a);
    return {
      total: r.recipients.length,
      athletes: r.athletes,
      numbers: r.numbers,
      invalid: r.invalid,
      duplicate: r.duplicate,
      optedOut: r.optedOut,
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
    const [stats, errors] = await Promise.all([this.statsFor(id), this.topErrors(id)]);
    const t = c.template as unknown as CampaignTemplate;
    const sample = renderText(t, c.params as unknown as CampaignParams, { phone: '', firstName: 'Aarav', fullName: 'Aarav Sharma', sport: 'Athletics', city: 'Pune', state: 'Maharashtra' }, c.slug);
    return { ...c, stats: stats.get(id) ?? emptyStats(), errors, preview: sample, utmCampaign: `wa-${c.slug}` };
  }

  private async validate(input: CampaignInput) {
    const name = String(input?.name ?? '').trim().replace(/\s+/g, ' ');
    if (!name) throw new BadRequestException('Give the campaign a name');
    if (name.length > 120) throw new BadRequestException('The name is too long');
    const t = await this.template(String(input?.templateName ?? ''));
    const problems = checkParams(t, input.params);
    if (problems.length) throw new BadRequestException(problems.join('. '));
    const a = input.audience ?? {};
    if (!a.athletes?.enabled && !(a.numbers ?? '').trim()) throw new BadRequestException('Choose who gets the message');
    return { name, t };
  }

  async create(input: CampaignInput, u: AuthUser) {
    const { name, t } = await this.validate(input);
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
        createdById: u.id,
        createdByName: u.name ?? null,
      },
    });
    await this.audit.log(u, { action: 'whatsapp.campaign.create', entityType: 'WaCampaign', entityId: c.id, after: { name, template: t.name, audience: input.audience } });
    return this.get(c.id);
  }

  async update(id: string, input: CampaignInput, u: AuthUser) {
    const before = await this.editable(id);
    const { name, t } = await this.validate(input);
    await this.prisma.waCampaign.update({
      where: { id },
      data: { name, templateName: t.name, templateLang: t.language, templateCategory: t.category, template: t as any, params: input.params as any, audience: input.audience as any },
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
    const r: Recipient = { phone, firstName: u.name?.split(' ')[0] ?? null, fullName: u.name ?? null };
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
    if (!['SCHEDULED', 'SENDING'].includes(c.status)) throw new BadRequestException('Only a scheduled or sending campaign can be cancelled');
    await this.prisma.waCampaign.update({ where: { id }, data: { status: 'CANCELLED', finishedAt: new Date() } });
    const skipped = await this.prisma.notificationLog.updateMany({ where: { campaignId: id, status: 'QUEUED' }, data: { status: 'SKIPPED', error: 'Campaign cancelled' } });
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

  /** Turns a due campaign into queued messages. Safe to call from several replicas: only one claims it. */
  private async start(id: string) {
    const claimed = await this.prisma.waCampaign.updateMany({ where: { id, status: 'SCHEDULED' }, data: { status: 'SENDING', startedAt: new Date() } });
    if (!claimed.count) return;
    const c = await this.prisma.waCampaign.findUniqueOrThrow({ where: { id } });
    const t = c.template as unknown as CampaignTemplate;
    const p = c.params as unknown as CampaignParams;
    try {
      const r = await this.resolve(c.audience as unknown as CampaignAudience);
      for (let i = 0; i < r.recipients.length; i += CHUNK) {
        await this.prisma.notificationLog.createMany({
          data: r.recipients.slice(i, i + CHUNK).map((x) => ({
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
        data: { recipientCount: r.recipients.length, skippedCount: r.invalid + r.duplicate + r.optedOut, ...(r.recipients.length ? {} : { status: 'SENT', finishedAt: new Date() }) },
      });
      this.logger.log(`Campaign "${c.name}" queued ${r.recipients.length} message(s)`);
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

  private async statsFor(id?: string) {
    const rows: { campaignId: string; status: string; delivery: string | null; n: bigint }[] = await this.prisma.$queryRawUnsafe(
      `SELECT "campaignId", status, "deliveryStatus" AS delivery, count(*) AS n FROM notification_logs
       WHERE "campaignId" IS NOT NULL ${id ? `AND "campaignId" = $1::uuid` : ''} GROUP BY 1, 2, 3`,
      ...(id ? [id] : []),
    );
    const map = new Map<string, ReturnType<typeof emptyStats>>();
    for (const r of rows) {
      const s = map.get(r.campaignId) ?? emptyStats();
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
      map.set(r.campaignId, s);
    }
    return map;
  }

  private async topErrors(id: string) {
    const rows: { reason: string; n: bigint }[] = await this.prisma.$queryRawUnsafe(
      `SELECT coalesce("deliveryError", error) AS reason, count(*) AS n FROM notification_logs
       WHERE "campaignId" = $1::uuid AND (status = 'FAILED' OR "deliveryStatus" = 'failed') GROUP BY 1 ORDER BY 2 DESC LIMIT 5`,
      id,
    );
    return rows.map((r) => ({ reason: r.reason ?? 'Unknown', count: Number(r.n) }));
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

export function emptyStats() {
  return { queued: 0, accepted: 0, failed: 0, cancelled: 0, delivered: 0, read: 0, notDelivered: 0 };
}
