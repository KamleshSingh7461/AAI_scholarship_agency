import { BadRequestException, Inject, Injectable, Logger, NotFoundException, OnApplicationBootstrap, OnApplicationShutdown } from '@nestjs/common';
import { randomBytes } from 'node:crypto';
import { maskPhone } from '@aci/contracts';
import { APP_CONFIG, AuditService, InternalHttpClient, type AuthUser } from '@aci/nest-common';
import type { NotificationConfig } from './config';
import { NotificationService } from './notification.service';
import { PrismaService } from './prisma.service';
import { pauseReason, tally } from './delivery-guard';
import type { ResultRow } from './delivery-guard';
import { AudienceService, hasAudience, type CampaignAudience } from './audience.service';
import { CampaignsService, emptyStats, failedPlan, logStats, retrySummary, SAMPLE_RECIPIENT, topErrors } from './campaigns.service';
import { buildComponents, checkParams, renderText, slugify, usesMatchFields, type CampaignParams, type CampaignTemplate, type Recipient } from './campaign-templates';

export interface AutomationInput {
  name: string;
  recipe?: string | null;
  templateName: string;
  params: CampaignParams;
  audience: CampaignAudience;
  waitDays: number;
  repeatEveryDays: number;
  maxSends: number;
  onlyWithMatches: boolean;
  dailyLimit: number;
}

/** Messages go out between 10:00 and 20:00 India time. */
const SEND_FROM_HOUR_IST = 10;
const SEND_UNTIL_HOUR_IST = 20;
/** Each automation runs at most once an hour. */
const RUN_EVERY_MS = 60 * 60_000;
/** Nobody gets more than one promotional message (campaign or automation) in this window. */
const QUIET_MS = 20 * 60 * 60_000;
const IST_MS = 330 * 60_000;
const CHUNK = 1000;

const istHour = (d = new Date()) => new Date(d.getTime() + IST_MS).getUTCHours();
/** Midnight India time today, as a Date */
const istDayStart = (d = new Date()) => {
  const ist = new Date(d.getTime() + IST_MS);
  return new Date(Date.UTC(ist.getUTCFullYear(), ist.getUTCMonth(), ist.getUTCDate()) - IST_MS);
};

const s = (field: 'firstName' | 'scholarshipCount' | 'stepsLeft' | 'topScholarship', fallback: string) => ({ kind: 'field' as const, field, fallback });
const athletesAt = (...stages: string[]): CampaignAudience => ({ athletes: { enabled: true, stages } });

/** Ready-made automations an admin starts from. Each needs its template approved by Meta first. */
export const RECIPES: (Omit<AutomationInput, 'dailyLimit'> & { recipe: string; description: string })[] = [
  {
    recipe: 'signup_invite',
    name: 'Invite contacts to sign up',
    description: 'Contacts who have not signed up yet get an invite to create their athlete profile, with how many scholarships are open.',
    templateName: 'aci_signup_invite',
    params: { body: [s('firstName', 'Athlete'), s('scholarshipCount', 'Many')], buttons: [{ index: 0, value: 'login?signup=1', utm: true }] },
    audience: { contacts: { enabled: true, tags: [], notSignedUp: true } },
    waitDays: 0,
    repeatEveryDays: 5,
    maxSends: 2,
    onlyWithMatches: false,
  },
  {
    recipe: 'finish_not_started',
    name: 'Signed up, profile not started',
    description: 'Athletes who signed up but filled nothing in: "scholarships are waiting for you, finish your profile".',
    templateName: 'aci_finish_profile',
    params: { body: [s('firstName', 'Athlete'), s('scholarshipCount', 'Many'), s('stepsLeft', '4')], buttons: [{ index: 0, value: 'onboarding', utm: true }] },
    audience: athletesAt('NOT_STARTED'),
    waitDays: 1,
    repeatEveryDays: 3,
    maxSends: 3,
    onlyWithMatches: false,
  },
  {
    recipe: 'finish_in_progress',
    name: 'Profile half done',
    description: 'Athletes who started their profile and stopped: how many steps are left and how many scholarships they could apply for.',
    templateName: 'aci_finish_profile',
    params: { body: [s('firstName', 'Athlete'), s('scholarshipCount', 'Many'), s('stepsLeft', 'a few')], buttons: [{ index: 0, value: 'onboarding', utm: true }] },
    audience: athletesAt('IN_PROGRESS'),
    waitDays: 2,
    repeatEveryDays: 4,
    maxSends: 3,
    onlyWithMatches: false,
  },
  {
    recipe: 'submit_ready',
    name: 'Profile complete, not submitted',
    description: 'Every step is filled but the athlete never pressed submit.',
    templateName: 'aci_submit_profile',
    params: { body: [s('firstName', 'Athlete'), s('scholarshipCount', 'many')], buttons: [{ index: 0, value: 'profile', utm: true }] },
    audience: athletesAt('READY'),
    waitDays: 1,
    repeatEveryDays: 3,
    maxSends: 2,
    onlyWithMatches: false,
  },
  {
    recipe: 'changes_requested',
    name: 'Changes requested, not updated',
    description: 'Our team asked for changes and the athlete has not updated the profile.',
    templateName: 'aci_profile_changes_reminder',
    params: { body: [s('firstName', 'Athlete')], buttons: [{ index: 0, value: 'profile', utm: true }] },
    audience: athletesAt('CHANGES_REQUESTED'),
    waitDays: 2,
    repeatEveryDays: 4,
    maxSends: 3,
    onlyWithMatches: false,
  },
  {
    recipe: 'eligible_verified',
    name: 'Verified: scholarships you can apply for',
    description: 'Once a profile is verified: "you are eligible for N scholarships, including …" (only athletes with at least one that fits).',
    templateName: 'aci_eligible_scholarships',
    params: { body: [s('firstName', 'Athlete'), s('scholarshipCount', 'several'), s('topScholarship', 'our partner universities')], buttons: [{ index: 0, value: 'programs', utm: true }] },
    audience: athletesAt('VERIFIED'),
    waitDays: 0,
    repeatEveryDays: 0,
    maxSends: 1,
    onlyWithMatches: true,
  },
  {
    recipe: 'membership_applied',
    name: 'Membership: athletes who applied',
    description: 'Athletes who applied and are not members: universities see members first, and members can apply to every university. Stops when they join.',
    templateName: 'aci_membership_benefits',
    params: { body: [s('firstName', 'Athlete')], buttons: [{ index: 0, value: 'membership', utm: true }] },
    audience: { athletes: { enabled: true, applied: true, notMembers: true } },
    waitDays: 1,
    repeatEveryDays: 7,
    maxSends: 3,
    onlyWithMatches: false,
  },
  {
    recipe: 'membership_profile_done',
    name: 'Membership: profile submitted or verified',
    description: 'Athletes who finished their profile and are not members. Stops when they join.',
    templateName: 'aci_membership_benefits',
    params: { body: [s('firstName', 'Athlete')], buttons: [{ index: 0, value: 'membership', utm: true }] },
    audience: { athletes: { enabled: true, stages: ['SUBMITTED', 'VERIFIED'], notMembers: true } },
    waitDays: 3,
    repeatEveryDays: 14,
    maxSends: 2,
    onlyWithMatches: false,
  },
];

interface Plan {
  matched: number;
  noMatch: number;
  alreadySent: number;
  recent: number;
  overLimit: number;
  send: Recipient[];
}

/**
 * WhatsApp automations: approved templates sent by themselves to people who match (athletes at a profile stage for some
 * days, contacts not signed up …), at most once an hour per automation, in the daytime, never more often than the
 * automation allows, and never two promotions to one person within 20 hours.
 */
@Injectable()
export class AutomationsService implements OnApplicationBootstrap, OnApplicationShutdown {
  private readonly logger = new Logger(AutomationsService.name);
  private timer?: NodeJS.Timeout;
  private ticking = false;

  constructor(
    @Inject(APP_CONFIG) private readonly config: NotificationConfig,
    private readonly prisma: PrismaService,
    private readonly http: InternalHttpClient,
    private readonly notify: NotificationService,
    private readonly audit: AuditService,
    private readonly audience: AudienceService,
    private readonly campaigns: CampaignsService,
  ) {}

  onApplicationBootstrap() {
    this.timer = setInterval(() => void this.tick(), 60_000);
  }
  onApplicationShutdown() {
    if (this.timer) clearInterval(this.timer);
  }

  private get onMeta() {
    return this.config.env.WHATSAPP_PROVIDER === 'meta';
  }

  recipes() {
    return { recipes: RECIPES, sendWindow: { fromHour: SEND_FROM_HOUR_IST, untilHour: SEND_UNTIL_HOUR_IST, timezone: 'Asia/Kolkata' }, quietHours: QUIET_MS / 3_600_000 };
  }

  // ---------------------------------------------------------------- CRUD

  async list() {
    const [rows, stats, week, reach] = await Promise.all([
      this.prisma.waAutomation.findMany({ orderBy: { createdAt: 'asc' }, omit: { template: true } }),
      logStats(this.prisma, 'automationId'),
      logStats(this.prisma, 'automationId', undefined, new Date(Date.now() - 7 * 86_400_000)),
      this.prisma.waAutomationSend.groupBy({ by: ['automationId'], _count: { _all: true } }),
    ]);
    const people = new Map(reach.map((r) => [r.automationId, r._count._all]));
    return rows.map((a) => ({ ...a, stats: stats.get(a.id) ?? emptyStats(), last7Days: week.get(a.id) ?? emptyStats(), people: people.get(a.id) ?? 0 }));
  }

  async get(id: string) {
    const a = await this.prisma.waAutomation.findUnique({ where: { id } });
    if (!a) throw new NotFoundException('Automation not found');
    const [stats, week, errors, results, retry] = await Promise.all([
      logStats(this.prisma, 'automationId', id),
      logStats(this.prisma, 'automationId', id, new Date(Date.now() - 7 * 86_400_000)),
      topErrors(this.prisma, 'automationId', id),
      this.results(a.id, a.audience as unknown as CampaignAudience),
      failedPlan(this.prisma, 'automationId', id),
    ]);
    const t = a.template as unknown as CampaignTemplate;
    return {
      ...a,
      stats: stats.get(id) ?? emptyStats(),
      last7Days: week.get(id) ?? emptyStats(),
      errors,
      results,
      /** What "Retry failed" would do now */
      retry: retrySummary(retry),
      preview: renderText(t, a.params as unknown as CampaignParams, SAMPLE_RECIPIENT, a.slug),
      utmCampaign: `wa-${a.slug}`,
    };
  }

  /**
   * What happened after the messages: how many people were messaged, and how many have since moved on (athletes whose
   * profile left the stage the automation targets, contacts who signed up).
   */
  private async results(id: string, audience: CampaignAudience) {
    const sends = await this.prisma.waAutomationSend.findMany({ where: { automationId: id }, select: { phone: true, userId: true } });
    const out = { people: sends.length, movedOn: null as number | null, movedOnLabel: null as string | null, byStage: [] as { stage: string; count: number }[] };
    if (!sends.length) return out;
    const stages = audience?.athletes?.enabled ? (audience.athletes.stages ?? []) : [];
    if (stages.length) {
      const ids = sends.map((x) => x.userId).filter((x): x is string => !!x);
      const now = ids.length ? await this.http.post<{ userId: string; stage: string }[]>('athlete', '/internal/athletes/stages', { userIds: ids }).catch(() => null) : [];
      if (now) {
        const count = new Map<string, number>();
        for (const r of now) count.set(r.stage, (count.get(r.stage) ?? 0) + 1);
        out.byStage = [...count.entries()].map(([stage, c]) => ({ stage, count: c })).sort((x, y) => y.count - x.count);
        out.movedOn = now.filter((r) => !stages.includes(r.stage)).length;
        out.movedOnLabel = 'Moved to a later profile stage';
      }
    } else if (audience?.contacts?.enabled && audience.contacts.notSignedUp) {
      out.movedOn = await this.prisma.waContact.count({ where: { phone: { in: sends.map((x) => x.phone) }, userId: { not: null } } });
      out.movedOnLabel = 'Signed up';
    }
    return out;
  }

  private async validate(input: AutomationInput) {
    const name = String(input?.name ?? '').trim().replace(/\s+/g, ' ');
    if (!name) throw new BadRequestException('Give the automation a name');
    if (name.length > 120) throw new BadRequestException('The name is too long');
    const t = await this.campaigns.template(String(input?.templateName ?? ''));
    const problems = checkParams(t, input.params);
    if (problems.length) throw new BadRequestException(problems.join('. '));
    if (!hasAudience(input.audience)) throw new BadRequestException('Choose who gets the message');
    if (input.audience?.numbers?.trim()) throw new BadRequestException('Automations go to athletes or saved contacts, not pasted numbers. Save the numbers as contacts with a tag instead.');
    const int = (v: unknown, min: number, max: number, label: string) => {
      const n = Number(v);
      if (!Number.isInteger(n) || n < min || n > max) throw new BadRequestException(`${label} must be a whole number from ${min} to ${max}`);
      return n;
    };
    return {
      name,
      t,
      waitDays: int(input.waitDays, 0, 365, 'Wait days'),
      repeatEveryDays: int(input.repeatEveryDays, 0, 365, 'Repeat every'),
      maxSends: int(input.maxSends, 1, 20, 'Most messages per person'),
      dailyLimit: int(input.dailyLimit, 1, 100_000, 'Daily limit'),
      onlyWithMatches: !!input.onlyWithMatches,
    };
  }

  async create(input: AutomationInput, u: AuthUser) {
    const v = await this.validate(input);
    const a = await this.prisma.waAutomation.create({
      data: {
        name: v.name,
        slug: `auto-${slugify(v.name).slice(0, 30)}-${randomBytes(2).toString('hex')}`,
        recipe: input.recipe ?? null,
        audience: input.audience as any,
        templateName: v.t.name,
        templateLang: v.t.language,
        templateCategory: v.t.category,
        template: v.t as any,
        params: input.params as any,
        waitDays: v.waitDays,
        repeatEveryDays: v.repeatEveryDays,
        maxSends: v.maxSends,
        dailyLimit: v.dailyLimit,
        onlyWithMatches: v.onlyWithMatches,
        createdById: u.id,
        createdByName: u.name ?? null,
      },
    });
    await this.audit.log(u, { action: 'whatsapp.automation.create', entityType: 'WaAutomation', entityId: a.id, after: { name: v.name, template: v.t.name } });
    return this.get(a.id);
  }

  async update(id: string, input: AutomationInput, u: AuthUser) {
    const before = await this.prisma.waAutomation.findUnique({ where: { id } });
    if (!before) throw new NotFoundException('Automation not found');
    const v = await this.validate(input);
    await this.prisma.waAutomation.update({
      where: { id },
      data: {
        name: v.name,
        audience: input.audience as any,
        templateName: v.t.name,
        templateLang: v.t.language,
        templateCategory: v.t.category,
        template: v.t as any,
        params: input.params as any,
        waitDays: v.waitDays,
        repeatEveryDays: v.repeatEveryDays,
        maxSends: v.maxSends,
        dailyLimit: v.dailyLimit,
        onlyWithMatches: v.onlyWithMatches,
      },
    });
    await this.audit.log(u, { action: 'whatsapp.automation.update', entityType: 'WaAutomation', entityId: id, before: { name: before.name, template: before.templateName }, after: { name: v.name, template: v.t.name } });
    return this.get(id);
  }

  async setEnabled(id: string, enabled: boolean, u: AuthUser) {
    const a = await this.prisma.waAutomation.findUnique({ where: { id } });
    if (!a) throw new NotFoundException('Automation not found');
    if (enabled && (a.template as unknown as CampaignTemplate).localSample && this.onMeta)
      throw new BadRequestException('This automation uses a local sample template. Edit it and pick a template Meta has approved.');
    await this.prisma.waAutomation.update({ where: { id }, data: { enabled } });
    await this.audit.log(u, { action: enabled ? 'whatsapp.automation.enable' : 'whatsapp.automation.pause', entityType: 'WaAutomation', entityId: id });
    return this.get(id);
  }

  async remove(id: string, u: AuthUser) {
    const a = await this.prisma.waAutomation.findUnique({ where: { id } });
    if (!a) throw new NotFoundException('Automation not found');
    if (a.enabled) throw new BadRequestException('Pause the automation before deleting it');
    await this.prisma.$transaction([this.prisma.waAutomationSend.deleteMany({ where: { automationId: id } }), this.prisma.waAutomation.delete({ where: { id } })]);
    await this.audit.log(u, { action: 'whatsapp.automation.delete', entityType: 'WaAutomation', entityId: id, before: { name: a.name } });
    return { ok: true };
  }

  // ---------------------------------------------------------------- running

  /** Who would get a message if the automation (saved or being edited) ran now, without sending anything. */
  async preview(input: Pick<AutomationInput, 'audience' | 'params' | 'waitDays' | 'repeatEveryDays' | 'maxSends' | 'onlyWithMatches' | 'dailyLimit'>, id?: string) {
    const p = await this.plan({ id: id ?? null, ...input });
    return {
      matched: p.matched,
      noMatch: p.noMatch,
      alreadySent: p.alreadySent,
      recent: p.recent,
      overLimit: p.overLimit,
      willSend: p.send.length,
      sample: p.send.slice(0, 5).map((x) => ({ name: x.fullName ?? null, phone: maskPhone(x.phone), stage: x.stage ?? null, scholarships: x.scholarshipCount ?? null })),
    };
  }

  private async plan(a: {
    id: string | null;
    audience: CampaignAudience;
    params: CampaignParams;
    waitDays: number;
    repeatEveryDays: number;
    maxSends: number;
    onlyWithMatches: boolean;
    dailyLimit: number;
  }): Promise<Plan> {
    const wait = Math.max(0, Number(a.waitDays) || 0);
    const aud: CampaignAudience = {
      ...a.audience,
      numbers: undefined,
      ...(a.audience?.athletes ? { athletes: { ...a.audience.athletes, idleDays: Math.max(wait, Number(a.audience.athletes.idleDays) || 0) } } : {}),
      ...(a.audience?.contacts ? { contacts: { ...a.audience.contacts, addedDaysAgo: Math.max(wait, Number(a.audience.contacts.addedDaysAgo) || 0) } } : {}),
    };
    const r = await this.audience.resolve(aud, { matches: !!a.onlyWithMatches || usesMatchFields(a.params) });
    let people = r.recipients;
    const matched = people.length;
    let noMatch = 0;
    if (a.onlyWithMatches) {
      const fit = people.filter((x) => (x.scholarshipCount ?? 0) > 0);
      noMatch = people.length - fit.length;
      people = fit;
    }

    // Already messaged by this automation as often as it allows
    let alreadySent = 0;
    if (a.id && people.length) {
      const sends = new Map<string, { count: number; lastSentAt: Date }>();
      for (let i = 0; i < people.length; i += 5000) {
        const rows = await this.prisma.waAutomationSend.findMany({ where: { automationId: a.id, phone: { in: people.slice(i, i + 5000).map((x) => x.phone) } } });
        for (const row of rows) sends.set(row.phone, row);
      }
      const repeatMs = Math.max(0, Number(a.repeatEveryDays) || 0) * 86_400_000;
      const max = Math.max(1, Number(a.maxSends) || 1);
      const ok = people.filter((x) => {
        const s0 = sends.get(x.phone);
        // count 0: every message so far was held back by Meta and released for another try (see delivery-guard.service.ts)
        if (!s0 || s0.count <= 0) return true;
        return repeatMs > 0 && s0.count < max && s0.lastSentAt.getTime() <= Date.now() - repeatMs;
      });
      alreadySent = people.length - ok.length;
      people = ok;
    }

    // Got a promotion (any campaign or automation) recently
    let recent = 0;
    if (people.length) {
      const since = new Date(Date.now() - QUIET_MS);
      const hit = new Set<string>();
      for (let i = 0; i < people.length; i += 5000) {
        const rows = await this.prisma.notificationLog.findMany({
          where: { recipient: { in: people.slice(i, i + 5000).map((x) => x.phone) }, createdAt: { gte: since }, retriedAt: null, OR: [{ campaignId: { not: null } }, { automationId: { not: null } }] },
          select: { recipient: true },
          distinct: ['recipient'],
        });
        for (const row of rows) hit.add(row.recipient);
      }
      const ok = people.filter((x) => !hit.has(x.phone));
      recent = people.length - ok.length;
      people = ok;
    }

    // Daily limit
    const today = a.id ? await this.prisma.notificationLog.count({ where: { automationId: a.id, createdAt: { gte: istDayStart() } } }) : 0;
    const room = Math.max(0, (Number(a.dailyLimit) || 0) - today);
    const overLimit = Math.max(0, people.length - room);
    return { matched, noMatch, alreadySent, recent, overLimit, send: people.slice(0, room) };
  }

  /**
   * Lets the automation message people again whose message failed: they count as not messaged yet, so its next hourly
   * check sends to those who still match. Ones Meta held back in the last 24 hours are left for later.
   */
  async retryFailed(id: string, u: AuthUser) {
    const a = await this.prisma.waAutomation.findUnique({ where: { id }, select: { id: true, enabled: true } });
    if (!a) throw new NotFoundException('Automation not found');
    const now = new Date();
    const plan = await failedPlan(this.prisma, 'automationId', id, undefined, now);
    const ids = plan.retry.filter((r) => r.at.getTime() <= now.getTime()).map((r) => r.id);
    if (!ids.length) throw new BadRequestException(plan.retry.length ? 'Meta held these back less than 24 hours ago. Try again later' : 'No failed messages to retry');
    const released = await this.prisma.$executeRawUnsafe(
      `WITH claimed AS (
         UPDATE notification_logs SET "retriedAt" = now() WHERE id = ANY($2::uuid[]) AND "retriedAt" IS NULL RETURNING recipient
       )
       UPDATE wa_automation_sends SET count = greatest(count - 1, 0), "heldCount" = "heldCount" + 1
       WHERE "automationId" = $1::uuid AND phone IN (SELECT recipient FROM claimed)`,
      id,
      ids,
    );
    await this.audit.log(u, { action: 'whatsapp.automation.retry', entityType: 'WaAutomation', entityId: id, after: { released } });
    return { released, enabled: a.enabled };
  }

  /** Runs one automation now. `manual` skips the hourly spacing and the daytime window (an admin pressed "Run now"). */
  async run(id: string, manual = false, u?: AuthUser) {
    const cutoff = new Date(Date.now() - RUN_EVERY_MS + 5 * 60_000);
    const claimed = await this.prisma.waAutomation.updateMany({
      where: { id, enabled: true, ...(manual ? {} : { OR: [{ lastRunAt: null }, { lastRunAt: { lte: cutoff } }] }) },
      data: { lastRunAt: new Date() },
    });
    if (!claimed.count) {
      if (manual) throw new BadRequestException('Turn the automation on first');
      return null;
    }
    const a = await this.prisma.waAutomation.findUniqueOrThrow({ where: { id } });
    const t = a.template as unknown as CampaignTemplate;
    const p = a.params as unknown as CampaignParams;
    let note: string;
    let sent = 0;
    try {
      if (t.localSample && this.onMeta) throw new Error('uses a local sample template; pick an approved template');
      const stop = await this.refusals(id);
      if (stop) {
        await this.prisma.waAutomation.update({ where: { id }, data: { enabled: false } });
        throw new Error(`turned off automatically. ${stop}`);
      }
      const plan = await this.plan({ ...a, audience: a.audience as unknown as CampaignAudience, params: p });
      const send = plan.send;
      for (let i = 0; i < send.length; i += CHUNK) {
        const chunk = send.slice(i, i + CHUNK);
        await this.prisma.$transaction([
          this.prisma.notificationLog.createMany({
            data: chunk.map((x) => ({
              userId: x.userId ?? null,
              automationId: a.id,
              templateKey: 'automation',
              channel: 'WHATSAPP',
              recipient: x.phone,
              subject: a.name,
              body: renderText(t, p, x, a.slug),
              meta: { campaign: { id: a.id, template: t.name, components: buildComponents(t, p, x, a.slug), automation: true } } as any,
            })),
          }),
          this.prisma.$executeRawUnsafe(
            `INSERT INTO wa_automation_sends ("automationId", phone, "userId", count, "firstSentAt", "lastSentAt")
             SELECT $1::uuid, p, nullif(u, '')::uuid, 1, now(), now() FROM unnest($2::text[], $3::text[]) AS t(p, u)
             ON CONFLICT ("automationId", phone) DO UPDATE SET count = wa_automation_sends.count + 1, "lastSentAt" = now(),
               "userId" = coalesce(EXCLUDED."userId", wa_automation_sends."userId")`,
            a.id,
            chunk.map((x) => x.phone),
            chunk.map((x) => x.userId ?? ''),
          ),
        ]);
        sent += chunk.length;
      }
      const parts = [`${plan.matched} matched`];
      if (plan.noMatch) parts.push(`${plan.noMatch} with no fitting scholarship`);
      if (plan.alreadySent) parts.push(`${plan.alreadySent} already messaged`);
      if (plan.recent) parts.push(`${plan.recent} had a promotion in the last 20 hours`);
      if (plan.overLimit) parts.push(`${plan.overLimit} over today's limit`);
      note = `Sent ${sent}: ${parts.join(', ')}`;
      if (sent) setTimeout(() => void this.notify.dispatch(), 50);
    } catch (err) {
      note = `Did not run: ${(err as Error).message}`;
      this.logger.warn(`Automation "${a.name}" ${note}`);
    }
    await this.prisma.waAutomation.update({ where: { id }, data: { lastRunSent: sent, lastRunNote: note.slice(0, 500) } });
    if (u) await this.audit.log(u, { action: 'whatsapp.automation.run', entityType: 'WaAutomation', entityId: id, after: { sent, note } });
    if (sent) this.logger.log(`Automation "${a.name}": ${note}`);
    return { sent, note };
  }

  /** Why the automation should stop, judged on its messages of the last 3 days (same rule as broadcasts; a retry held back again does not count), or null. */
  private async refusals(id: string): Promise<string | null> {
    const rows: ResultRow[] = await this.prisma.$queryRawUnsafe(
      `SELECT status, "deliveryStatus" AS delivery, CASE WHEN status = 'FAILED' THEN error ELSE "deliveryError" END AS reason, count(*) AS n
       FROM notification_logs l WHERE "automationId" = $1::uuid AND "retriedAt" IS NULL AND "createdAt" >= now() - interval '3 days'
         AND NOT (coalesce("deliveryError", error, '') ~ '(^|"code":\\s*)131049' AND EXISTS (SELECT 1 FROM notification_logs p
                    WHERE p."automationId" = l."automationId" AND p.recipient = l.recipient AND p."retriedAt" IS NOT NULL AND p."createdAt" < l."createdAt"))
         AND (status = 'FAILED' OR "deliveryStatus" IN ('delivered', 'read', 'failed'))
       GROUP BY 1, 2, 3`,
      id,
    );
    return pauseReason(tally(rows));
  }

  private async tick() {
    if (this.ticking) return;
    const h = istHour();
    if (h < SEND_FROM_HOUR_IST || h >= SEND_UNTIL_HOUR_IST) return;
    this.ticking = true;
    try {
      const cutoff = new Date(Date.now() - RUN_EVERY_MS);
      const due = await this.prisma.waAutomation.findMany({ where: { enabled: true, OR: [{ lastRunAt: null }, { lastRunAt: { lte: cutoff } }] }, select: { id: true }, orderBy: { lastRunAt: { sort: 'asc', nulls: 'first' } } });
      for (const d of due) await this.run(d.id).catch((err) => this.logger.warn(`automation run failed: ${(err as Error).message}`));
    } catch (err) {
      this.logger.warn(`automation tick failed: ${(err as Error).message}`);
    } finally {
      this.ticking = false;
    }
  }
}
