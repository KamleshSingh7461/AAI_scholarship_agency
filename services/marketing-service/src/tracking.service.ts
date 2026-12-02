import { Inject, Injectable, Logger } from '@nestjs/common';
import { Cron } from '@nestjs/schedule';
import { APP_CONFIG, RedisService } from '@aci/nest-common';
import type { MarketingConfig } from './config';
import { PrismaService } from './prisma.service';
import { AttributionService } from './attribution.service';
import {
  buildCampaignUrl,
  deriveTouch,
  deviceOf,
  hostOf,
  isBot,
  isDuplicateTouch,
  type CampaignParams,
  type TimedTouch,
} from './attribution';

export interface IngestInput {
  visitorId: string;
  type: 'page_view' | 'click';
  site: 'public' | 'portal';
  path: string;
  referrer?: string;
  params?: CampaignParams;
  href?: string;
  label?: string;
}

@Injectable()
export class TrackingService {
  private readonly logger = new Logger(TrackingService.name);
  readonly ownHosts: string[];

  constructor(
    private readonly prisma: PrismaService,
    private readonly attribution: AttributionService,
    private readonly redis: RedisService,
    @Inject(APP_CONFIG) private readonly config: MarketingConfig,
  ) {
    this.ownHosts = [
      ...[config.publicWebUrl, config.studentWebUrl, config.adminWebUrl, config.apiPublicUrl].map((u) => hostOf(u)),
      ...config.env.MARKETING_OWN_HOSTS.split(',').map((h) => h.trim().toLowerCase()),
    ].filter((h): h is string => !!h);
  }

  get enabled() {
    return this.config.env.MARKETING_TRACKING_ENABLED;
  }

  get shortLinkBase() {
    return (this.config.env.MARKETING_SHORT_LINK_BASE ?? `${this.config.publicWebUrl}/go`).replace(/\/$/, '');
  }

  /** Records a page view or tracked click; a page view may also start a new touch. */
  async ingest(input: IngestInput, userAgent: string | undefined): Promise<void> {
    if (!this.enabled || isBot(userAgent)) return;
    const now = new Date();
    const device = deviceOf(userAgent);

    await this.prisma.$transaction(async (tx) => {
      await tx.visitor.upsert({
        where: { id: input.visitorId },
        update: { lastSeenAt: now },
        create: { id: input.visitorId, firstSeenAt: now, lastSeenAt: now, device },
      });
      const ident = await tx.visitorIdentity.findFirst({ where: { visitorId: input.visitorId }, orderBy: { linkedAt: 'desc' } });
      const userId = ident?.userId ?? null;

      if (input.type === 'page_view') {
        const prev = await tx.touch.findFirst({ where: { visitorId: input.visitorId }, orderBy: { occurredAt: 'desc' } });
        const touch = deriveTouch({
          params: input.params ?? {},
          referrer: input.referrer,
          landingPath: input.path,
          isNewVisitor: !prev,
          ownHosts: this.ownHosts,
        });
        if (touch && !isDuplicateTouch(prev as TimedTouch | null, touch, now)) {
          await tx.touch.create({ data: { ...touch, visitorId: input.visitorId, occurredAt: now, site: input.site } });
          if (userId) await this.attribution.reattributeUser(tx, userId);
        }
      }

      await tx.webEvent.create({
        data: {
          visitorId: input.visitorId,
          userId,
          type: input.type,
          occurredAt: now,
          site: input.site,
          path: input.path.slice(0, 300),
          href: input.href?.slice(0, 500) ?? null,
          label: input.label?.slice(0, 120) ?? null,
        },
      });
    });
  }

  /**
   * Links the anonymous visitor to the signed-in athlete. Called by the website after sign-in.
   * Re-attributes the athlete's conversions when this is a new link (e.g. the signup event arrived first).
   */
  async identify(visitorId: string, userId: string): Promise<{ linked: boolean }> {
    if (!this.enabled) return { linked: false };
    return this.prisma.$transaction(async (tx) => {
      await tx.visitor.upsert({ where: { id: visitorId }, update: {}, create: { id: visitorId } });
      const created = await tx.visitorIdentity.createMany({ data: [{ visitorId, userId }], skipDuplicates: true });
      if (!created.count) return { linked: false };
      await tx.webEvent.updateMany({ where: { visitorId, userId: null }, data: { userId } });
      await this.attribution.reattributeUser(tx, userId);
      return { linked: true };
    });
  }

  /** Resolves a short link, counts the click (humans only) and returns where to send the browser. */
  async resolveShortLink(code: string, userAgent: string | undefined, referrer: string | undefined): Promise<string> {
    const link = await this.prisma.campaignLink.findUnique({ where: { code: code.toLowerCase() } });
    if (!link || link.archivedAt) return this.config.publicWebUrl;
    const bot = isBot(userAgent);
    await this.prisma.$transaction([
      this.prisma.linkClick.create({ data: { linkId: link.id, referrerHost: hostOf(referrer), device: deviceOf(userAgent), isBot: bot } }),
      ...(bot ? [] : [this.prisma.campaignLink.update({ where: { id: link.id }, data: { clickCount: { increment: 1 } } })]),
    ]);
    return buildCampaignUrl(link, link.code);
  }

  /**
   * Safety net for the signup race: the signup event and the website's identify call arrive at about the
   * same time, in separate transactions, so a conversion can be left unattributed although a link exists.
   */
  @Cron('0 */5 * * * *')
  async sweepUnattributed(): Promise<void> {
    await this.redis.withLock('marketing-attribution-sweep', 4 * 60_000, async () => {
      const rows = await this.prisma.$queryRaw<{ user_id: string }[]>`
        SELECT DISTINCT c.user_id FROM conversions c
        WHERE c.attributed_at IS NULL AND EXISTS (SELECT 1 FROM visitor_identities vi WHERE vi.user_id = c.user_id)
        LIMIT 500`;
      for (const r of rows) await this.prisma.$transaction((tx) => this.attribution.reattributeUser(tx, r.user_id));
      if (rows.length) this.logger.log(`attributed conversions of ${rows.length} athlete(s) in the sweep`);
    });
  }

  /** Data minimisation: raw page views/clicks and never-identified visitors are kept for a limited time. */
  @Cron('0 40 3 * * *')
  async purgeOld(): Promise<void> {
    await this.redis.withLock('marketing-retention', 30 * 60_000, async () => {
      const cutoff = new Date(Date.now() - this.config.env.MARKETING_RETENTION_DAYS * 86_400_000);
      const events = await this.prisma.webEvent.deleteMany({ where: { occurredAt: { lt: cutoff } } });
      const clicks = await this.prisma.linkClick.deleteMany({ where: { occurredAt: { lt: cutoff } } });
      const touches = await this.prisma.$executeRaw`
        DELETE FROM touches t WHERE t.occurred_at < ${cutoff}
          AND NOT EXISTS (SELECT 1 FROM visitor_identities vi WHERE vi.visitor_id = t.visitor_id)`;
      const visitors = await this.prisma.$executeRaw`
        DELETE FROM visitors v WHERE v.last_seen_at < ${cutoff}
          AND NOT EXISTS (SELECT 1 FROM visitor_identities vi WHERE vi.visitor_id = v.id)`;
      this.logger.log(`retention: removed ${events.count} events, ${clicks.count} clicks, ${touches} touches, ${visitors} visitors`);
    });
  }
}
