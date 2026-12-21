import { Inject, Injectable, Logger, OnApplicationBootstrap, OnApplicationShutdown } from '@nestjs/common';
import { maskPhone, NotificationChannel, OtpChannel } from '@aci/contracts';
import { APP_CONFIG, InternalHttpClient } from '@aci/nest-common';
import type { NotificationConfig } from './config';
import { PrismaService } from './prisma.service';
import { inSendingHours } from './delivery-guard';
import { WaLimitService } from './wa-limit.service';
import { noteOutbound } from './inbox-outbound';
import { DEFAULT_TEMPLATES, TEMPLATE_UPGRADES, render } from './templates';
import { WA_BY_KEY, waButtonSuffix, waParam } from './wa-templates';
import { LOGO_CID, renderEmailHtml } from './email-layout';
import { LOGO_PNG_BASE64 } from './brand-logo';
import { isOptOutError, isPermanentCampaignError } from './delivery-guard';

const LOGO = Buffer.from(LOGO_PNG_BASE64, 'base64');
import {
  EMAIL_PROVIDER,
  SMS_PROVIDER,
  WHATSAPP_PROVIDER,
  type EmailProvider,
  type SmsProvider,
  type WhatsAppProvider,
  isTemplateUnavailable,
} from './providers/provider.types';

const hasDocumentHeader = (key: string) => {
  const h = WA_BY_KEY.get(key)?.header;
  return !!h && 'document' in h;
};

export interface EnqueueInput {
  templateKey: string;
  channels: NotificationChannel[];
  userId?: string;
  to?: { phone?: string; whatsapp?: string; email?: string };
  data?: Record<string, string | number | undefined>;
  sourceEventId?: string;
  /** Email only: stored documents attached to the message (e.g. a tax invoice PDF). */
  attachments?: { documentId: string; fileName: string }[];
}

const MAX_ATTEMPTS = 5;
/** Broadcast messages over Meta's 24-hour limit are looked at again after this wait, within sending hours. */
const LIMIT_WAIT_MS = 10 * 60_000;
/** Broadcast and automation messages, the ones that wait for room in the limit */
const BROADCAST = { status: 'QUEUED', OR: [{ campaignId: { not: null } }, { automationId: { not: null } }] };

@Injectable()
export class NotificationService implements OnApplicationBootstrap, OnApplicationShutdown {
  private readonly logger = new Logger(NotificationService.name);
  private timer?: NodeJS.Timeout;
  private busy = false;

  constructor(
    @Inject(APP_CONFIG) private readonly config: NotificationConfig,
    private readonly prisma: PrismaService,
    private readonly http: InternalHttpClient,
    @Inject(SMS_PROVIDER) private readonly sms: SmsProvider,
    @Inject(WHATSAPP_PROVIDER) private readonly whatsapp: WhatsAppProvider,
    @Inject(EMAIL_PROVIDER) private readonly email: EmailProvider,
    private readonly limit: WaLimitService,
  ) {}

  async onApplicationBootstrap(): Promise<void> {
    await this.prisma.notificationTemplate.createMany({
      data: DEFAULT_TEMPLATES.map((t) => ({ key: t.key, channel: t.channel, subject: t.subject, body: t.body })),
      skipDuplicates: true,
    });
    for (const u of TEMPLATE_UPGRADES) {
      await this.prisma.notificationTemplate.updateMany({ where: { key: u.key, channel: u.channel, body: u.from }, data: { body: u.to } });
    }
    this.timer = setInterval(() => void this.dispatch(), 2000);
  }

  onApplicationShutdown(): void {
    if (this.timer) clearInterval(this.timer);
  }

  private globals() {
    return {
      brand: this.config.env.COMPANY_BRAND_NAME,
      studentPortalUrl: this.config.studentWebUrl,
      publicSiteUrl: this.config.publicWebUrl,
      adminPortalUrl: this.config.adminWebUrl,
    };
  }

  /** Synchronous OTP delivery with WhatsApp → SMS fallback. The code is never written to the log. */
  async sendOtp(phone: string, channel: OtpChannel, code: string, ttlMinutes: number, fallbackToSms: boolean) {
    const attempt = async (ch: OtpChannel) => {
      const provider = ch === 'WHATSAPP' ? this.whatsapp : this.sms;
      const res = await provider.sendOtp(phone, code, ttlMinutes);
      await this.prisma.notificationLog.create({
        data: {
          templateKey: 'otp',
          channel: ch,
          recipient: phone,
          body: `OTP ****** (valid ${ttlMinutes} min)`,
          status: 'SENT',
          provider: res.provider,
          providerMessageId: res.messageId,
          attempts: 1,
          sentAt: new Date(),
        },
      });
      return { delivered: true, channel: ch, provider: res.provider };
    };
    try {
      return await attempt(channel);
    } catch (err) {
      this.logger.warn(`OTP via ${channel} to ${maskPhone(phone)} failed: ${(err as Error).message}`);
      await this.prisma.notificationLog.create({
        data: { templateKey: 'otp', channel, recipient: phone, body: 'OTP ******', status: 'FAILED', error: (err as Error).message.slice(0, 500), attempts: 1 },
      });
      if (fallbackToSms && channel === 'WHATSAPP') {
        try {
          return await attempt('SMS');
        } catch (err2) {
          this.logger.error(`OTP SMS fallback failed: ${(err2 as Error).message}`);
        }
      }
      return { delivered: false, channel, provider: 'none' };
    }
  }

  /** Synchronous login code by email (staff & university portal). The code is never written to the log. */
  async sendEmailOtp(email: string, code: string, ttlMinutes: number) {
    const subject = `${code} is your ${this.config.env.COMPANY_BRAND_NAME} login code`;
    const text = [
      `Use this code to log in to the ${this.config.env.COMPANY_BRAND_NAME} staff & university portal:`,
      code,
      `It expires in ${ttlMinutes} minutes. Do not share it with anyone; our team will never ask for it.`,
      'If you did not try to log in, you can ignore this email.',
    ].join('\n\n');
    const html = renderEmailHtml({
      key: 'otp',
      subject: 'Your login code',
      text,
      vars: { code, minutes: ttlMinutes },
      company: this.emailCompany(),
      footerNote: 'You are receiving this email because someone tried to log in to the staff & university portal with this address.',
    });
    try {
      const res = await this.email.send(email, subject, text, html, [{ filename: 'logo.png', content: LOGO, contentType: 'image/png', cid: LOGO_CID }]);
      await this.prisma.notificationLog.create({
        data: { templateKey: 'otp', channel: 'EMAIL', recipient: email, body: `OTP ****** (valid ${ttlMinutes} min)`, status: 'SENT', provider: res.provider, providerMessageId: res.messageId, attempts: 1, sentAt: new Date() },
      });
      return { delivered: true, channel: 'EMAIL', provider: res.provider };
    } catch (err) {
      this.logger.warn(`OTP via EMAIL failed: ${(err as Error).message}`);
      await this.prisma.notificationLog.create({
        data: { templateKey: 'otp', channel: 'EMAIL', recipient: email, body: 'OTP ******', status: 'FAILED', error: (err as Error).message.slice(0, 500), attempts: 1 },
      });
      return { delivered: false, channel: 'EMAIL', provider: 'none' };
    }
  }

  private emailCompany() {
    const e = this.config.env;
    return {
      legalName: e.COMPANY_LEGAL_NAME,
      address: e.COMPANY_ADDRESS,
      cin: e.COMPANY_CIN,
      gstin: e.COMPANY_GSTIN,
      supportEmail: e.COMPANY_EMAIL,
      studentPortalUrl: this.config.studentWebUrl.replace(/\/$/, ''),
      adminPortalUrl: this.config.adminWebUrl.replace(/\/$/, ''),
      publicSiteUrl: this.config.publicWebUrl.replace(/\/$/, ''),
    };
  }

  /** Renders templates and queues one log row per channel. Pass `tx` to commit atomically with an inbox marker. */
  async enqueue(input: EnqueueInput, tx?: any): Promise<number> {
    const db = tx ?? this.prisma;
    let contact = input.to ?? {};
    if (input.userId && (!contact.phone || !contact.email)) {
      try {
        const u = await this.http.get<{ phone: string; email?: string; fullName?: string }>('auth', `/internal/users/${input.userId}`);
        contact = { phone: contact.phone ?? u.phone, whatsapp: contact.whatsapp ?? u.phone, email: contact.email ?? u.email ?? undefined };
        input.data = { name: u.fullName ?? 'there', ...input.data };
      } catch (err) {
        this.logger.warn(`Could not resolve contact for user ${input.userId}: ${(err as Error).message}`);
      }
      // Athletes keep their email on the athlete profile, not on the login account.
      if (!contact.email) {
        const athlete = await this.http.get<{ email?: string | null; fullName?: string }>('athlete', `/internal/athletes/by-user/${input.userId}`).catch(() => null);
        if (athlete?.email) contact = { ...contact, email: athlete.email };
        if (athlete?.fullName && input.data?.name === 'there') input.data = { ...input.data, name: athlete.fullName };
      }
    }
    const vars = { ...this.globals(), name: 'there', ...input.data };
    const templates = await db.notificationTemplate.findMany({
      where: { key: input.templateKey, channel: { in: input.channels }, active: true },
    });
    let queued = 0;
    for (const t of templates) {
      const recipient = t.channel === 'EMAIL' ? contact.email : t.channel === 'WHATSAPP' ? contact.whatsapp ?? contact.phone : contact.phone;
      if (!recipient) continue;
      await db.notificationLog.create({
        data: {
          userId: input.userId,
          templateKey: t.key,
          channel: t.channel,
          recipient,
          subject: t.subject ? render(t.subject, vars) : null,
          body: render(t.body, vars),
          meta: {
            providerTemplate: t.providerTemplate,
            dltTemplateId: t.dltTemplateId,
            vars,
            ...(input.attachments?.length && (t.channel === 'EMAIL' || (t.channel === 'WHATSAPP' && hasDocumentHeader(t.key))) ? { attachments: input.attachments } : {}),
          } as any,
          sourceEventId: input.sourceEventId,
        },
      });
      queued++;
    }
    if (queued) setTimeout(() => void this.dispatch(), 100);
    return queued;
  }

  /**
   * Whether broadcasts and automations may send now. When Meta's 24-hour limit is used up, the ones that are due wait;
   * login codes and application updates are never held.
   */
  private async broadcastsAllowed(): Promise<boolean> {
    const due = { ...BROADCAST, nextAttemptAt: { lte: new Date() } };
    if (!(await this.prisma.notificationLog.findFirst({ where: due, select: { id: true } }))) return false;
    const room = await this.limit.room();
    if (room === null) return false;
    if (room > 0) return true;
    const held = await this.prisma.notificationLog.updateMany({ where: due, data: { nextAttemptAt: inSendingHours(new Date(Date.now() + LIMIT_WAIT_MS)) } });
    this.logger.log(`WhatsApp 24-hour limit used up: ${held.count} broadcast message(s) wait`);
    return false;
  }

  /** Worker: claims due rows (safe across replicas), sends them, retries with exponential backoff. */
  async dispatch(): Promise<void> {
    if (this.busy) return;
    this.busy = true;
    try {
      // Recover rows stuck in SENDING (e.g. a replica crashed mid-send).
      await this.prisma.$executeRawUnsafe(
        `UPDATE notification_logs SET status = 'QUEUED' WHERE status = 'SENDING' AND "nextAttemptAt" < now() - interval '5 minutes'`,
      );
      const broadcasts = await this.broadcastsAllowed().catch((err) => {
        this.logger.warn(`limit check failed, broadcasts wait: ${(err as Error).message}`);
        return false;
      });
      const claimed: { id: string; broadcast: boolean }[] = await this.prisma.$queryRawUnsafe(
        `UPDATE notification_logs SET status = 'SENDING', "nextAttemptAt" = now()
         WHERE id IN (SELECT id FROM notification_logs WHERE status = 'QUEUED' AND "nextAttemptAt" <= now()
                        AND ($1::boolean OR ("campaignId" IS NULL AND "automationId" IS NULL))
                      ORDER BY ("campaignId" IS NOT NULL OR "automationId" IS NOT NULL), "nextAttemptAt" LIMIT 25 FOR UPDATE SKIP LOCKED)
         RETURNING id, ("campaignId" IS NOT NULL OR "automationId" IS NOT NULL) AS broadcast`,
        broadcasts,
      );
      this.limit.note(claimed.filter((c) => c.broadcast).length);
      for (const { id } of claimed) await this.sendOne(id);
    } catch (err) {
      this.logger.warn(`dispatch failed: ${(err as Error).message}`);
    } finally {
      this.busy = false;
    }
  }

  private async sendOne(id: string): Promise<void> {
    const log = await this.prisma.notificationLog.findUniqueOrThrow({ where: { id } });
    const meta = (log.meta ?? {}) as {
      providerTemplate?: string;
      dltTemplateId?: string;
      vars?: Record<string, string>;
      attachments?: { documentId: string; fileName: string }[];
      campaign?: { id: string; template: string; components: unknown[]; test?: boolean };
    };
    try {
      let res;
      if (meta.campaign) {
        // Broadcast campaign: the approved template with this recipient's values. Never to a number that opted out
        // since the campaign was queued.
        if (!meta.campaign.test && (await this.prisma.waOptOut.findUnique({ where: { phone: log.recipient } }))) {
          await this.prisma.notificationLog.update({ where: { id }, data: { status: 'SKIPPED', error: 'Opted out of broadcasts' } });
          return;
        }
        res = this.whatsapp.sendTemplate
          ? await this.whatsapp.sendTemplate(log.recipient, meta.campaign.template, meta.campaign.components)
          : await this.whatsapp.send(log.recipient, log.body);
        await this.prisma.notificationLog.update({
          where: { id },
          data: { status: 'SENT', provider: res.provider, providerMessageId: res.messageId, attempts: { increment: 1 }, sentAt: new Date(), error: null },
        });
        await noteOutbound(this.prisma, { phone: log.recipient, body: log.body, userId: log.userId });
        return;
      }
      if (log.channel === 'EMAIL') {
        const attachments = await Promise.all(
          (meta.attachments ?? []).map(async (a) => {
            const d = await this.http.get<{ contentBase64: string; mimeType?: string }>('document', `/internal/documents/${a.documentId}/content`, { timeoutMs: 30_000 });
            return { filename: a.fileName, content: Buffer.from(d.contentBase64, 'base64'), contentType: d.mimeType ?? 'application/pdf' };
          }),
        );
        const subject = log.subject ?? this.config.env.COMPANY_BRAND_NAME;
        const html = renderEmailHtml({ key: log.templateKey, subject, text: log.body, vars: meta.vars ?? {}, company: this.emailCompany() });
        res = await this.email.send(log.recipient, subject, log.body, html, [
          { filename: 'logo.png', content: LOGO, contentType: 'image/png', cid: LOGO_CID },
          ...attachments,
        ]);
      }
      else if (log.channel === 'WHATSAPP') res = await this.sendWhatsApp(log.templateKey, log.recipient, log.body, meta);
      else res = await this.sms.send(log.recipient, log.body, { dltTemplateId: meta.dltTemplateId, variables: meta.vars });
      await this.prisma.notificationLog.update({
        where: { id },
        data: { status: 'SENT', provider: res.provider, providerMessageId: res.messageId, attempts: { increment: 1 }, sentAt: new Date(), error: null },
      });
      // Show it on the person's WhatsApp inbox chat (login codes are left out)
      if (log.channel === 'WHATSAPP' && log.templateKey !== 'otp') await noteOutbound(this.prisma, { phone: log.recipient, body: log.body, userId: log.userId });
    } catch (err) {
      const attempts = log.attempts + 1;
      const msg = (err as Error).message ?? '';
      // Do not retry opt-outs (131050), Meta limits (131049/131048/368), undeliverable numbers or unapproved templates.
      // 131048/368 must become FAILED immediately so the broadcast guard hard-stops without queuing further retries.
      const noRetry = !!meta.campaign && isPermanentCampaignError(msg);
      if (meta.campaign && isOptOutError(msg))
        await this.prisma.waOptOut.upsert({ where: { phone: log.recipient }, create: { phone: log.recipient, source: 'meta', note: 'Stopped marketing messages (Meta 131050)' }, update: {} });
      const retryable = !noRetry && (err as any).retryable !== false && attempts < MAX_ATTEMPTS;
      await this.prisma.notificationLog.update({
        where: { id },
        data: {
          status: retryable ? 'QUEUED' : 'FAILED',
          attempts,
          error: (err as Error).message.slice(0, 500),
          // Keep terminal failures timestamped at failure time (not pushed into the future) so campaign resume cutoffs stay accurate.
          nextAttemptAt: retryable ? new Date(Date.now() + 30_000 * 2 ** attempts) : new Date(),
        },
      });
      this.logger.warn(`Send ${log.channel} to ${maskPhone(log.recipient)} failed (attempt ${attempts}): ${(err as Error).message}`);
    }
  }

  private async documentContent(documentId: string) {
    const d = await this.http.get<{ contentBase64: string; mimeType?: string }>('document', `/internal/documents/${documentId}/content`, { timeoutMs: 30_000 });
    return { bytes: Buffer.from(d.contentBase64, 'base64'), mimeType: d.mimeType ?? 'application/pdf' };
  }

  /**
   * WhatsApp: the dedicated template for this notification (with its PDF attached when the template has a document
   * header); while Meta has not approved it yet, or if it does not apply, the generic notification template.
   */
  private async sendWhatsApp(
    key: string,
    to: string,
    body: string,
    meta: { providerTemplate?: string; vars?: Record<string, string>; attachments?: { documentId: string; fileName: string }[] },
  ) {
    const def = WA_BY_KEY.get(key);
    if (def && !meta.providerTemplate && this.whatsapp.sendTemplate) {
      const vars = meta.vars ?? {};
      const components: unknown[] = [];
      let usable = true;
      if (def.header && 'document' in def.header) {
        const file = meta.attachments?.[0];
        if (!file || !this.whatsapp.uploadMedia) usable = false;
        else {
          const { bytes, mimeType } = await this.documentContent(file.documentId);
          const id = await this.whatsapp.uploadMedia(bytes, mimeType, file.fileName);
          components.push({ type: 'header', parameters: [{ type: 'document', document: { id, filename: file.fileName } }] });
        }
      }
      if (usable) {
        if (def.params.length) {
          components.push({
            type: 'body',
            parameters: def.params.map((p) => ({ type: 'text', text: waParam(p === 'name' && (!vars.name || vars.name === 'there') ? 'Athlete' : vars[p]) })),
          });
        }
        if (def.button) components.push({ type: 'button', sub_type: 'url', index: '0', parameters: [{ type: 'text', text: waButtonSuffix(def, vars) }] });
        try {
          return await this.whatsapp.sendTemplate(to, def.name, components);
        } catch (err) {
          if (!isTemplateUnavailable(err)) throw err;
          this.logger.warn(`WhatsApp template ${def.name} not approved yet; sent with the generic template`);
        }
      }
    }
    return this.whatsapp.send(to, body, meta.providerTemplate ? { template: meta.providerTemplate } : undefined);
  }
}
