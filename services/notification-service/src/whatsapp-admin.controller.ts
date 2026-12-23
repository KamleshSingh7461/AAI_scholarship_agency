import { BadRequestException, Body, Controller, Get, HttpCode, Inject, Post, ServiceUnavailableException } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { IsOptional, IsString, MaxLength } from 'class-validator';
import { normalizePhone, Role } from '@aci/contracts';
import { API, APP_CONFIG, AuditService, CurrentUser, Roles, type AuthUser } from '@aci/nest-common';
import type { NotificationConfig } from './config';
import { MetaGraph, type MetaTemplateStatus } from './meta-graph';
import { NotificationService } from './notification.service';
import { PrismaService } from './prisma.service';
import { noteOutbound } from './inbox-outbound';
import { WA_FOOTER, WA_MARKETING_TEMPLATES, WA_OTP_TEMPLATE, WA_TEMPLATES } from './wa-templates';
import { WHATSAPP_PROVIDER, type WhatsAppProvider } from './providers/provider.types';

class SubmitDto {
  /** One template name; leave out to submit every template Meta does not have yet */
  @IsOptional()
  @IsString()
  @MaxLength(100)
  name?: string;
}

class TestDto {
  @IsString()
  @MaxLength(20)
  phone: string;
  /** Notification key to send with its sample values; leave out for a plain test message */
  @IsOptional()
  @IsString()
  @MaxLength(60)
  templateKey?: string;
}

/**
 * WhatsApp (Meta Cloud API) control for super admins: connection health, template review status, submitting
 * templates to Meta and sending test messages. Credentials stay in the server environment.
 */
@ApiTags('notifications')
@Roles(Role.SUPER_ADMIN)
@Controller(`${API}/notifications/whatsapp`)
export class WhatsAppAdminController {
  private readonly meta: MetaGraph;

  constructor(
    @Inject(APP_CONFIG) private readonly config: NotificationConfig,
    @Inject(WHATSAPP_PROVIDER) private readonly whatsapp: WhatsAppProvider,
    private readonly prisma: PrismaService,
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

  private requireMeta() {
    if (this.config.env.WHATSAPP_PROVIDER !== 'meta' || !this.meta.configured)
      throw new ServiceUnavailableException('WhatsApp is not connected to Meta on this server (WHATSAPP_PROVIDER, META_WA_ACCESS_TOKEN, META_WA_WABA_ID).');
  }

  /** Which providers are in use, and the live state of the WhatsApp number, business account, token and webhook. */
  @Get('overview')
  async overview() {
    const e = this.config.env;
    const since = new Date(Date.now() - 24 * 3600_000);
    const [rows, notDelivered] = await Promise.all([
      this.prisma.notificationLog.groupBy({ by: ['status'], where: { channel: 'WHATSAPP', createdAt: { gte: since } }, _count: { _all: true } }),
      this.prisma.notificationLog.count({ where: { channel: 'WHATSAPP', status: 'SENT', deliveryStatus: 'failed', createdAt: { gte: since } } }),
    ]);
    // Messages Meta accepted but then did not deliver are failures, not sent messages
    const last24h: Record<string, number> = Object.fromEntries(rows.map((r) => [r.status, r._count._all]));
    last24h.SENT = (last24h.SENT ?? 0) - notDelivered;
    last24h.FAILED = (last24h.FAILED ?? 0) + notDelivered;
    const isMeta = e.WHATSAPP_PROVIDER === 'meta' && this.meta.configured;
    return {
      providers: { whatsapp: e.WHATSAPP_PROVIDER, sms: e.SMS_PROVIDER, email: e.EMAIL_PROVIDER },
      settings: {
        apiVersion: e.META_WA_API_VERSION,
        language: e.META_WA_TEMPLATE_LANG,
        loginTemplate: e.META_WA_OTP_TEMPLATE,
        fallbackTemplate: e.META_WA_NOTIFY_TEMPLATE,
        phoneNumberId: e.META_WA_PHONE_NUMBER_ID ?? null,
        wabaId: e.META_WA_WABA_ID ?? null,
        appId: e.META_APP_ID ?? null,
        webhookUrl: `${this.config.apiPublicUrl.replace(/\/$/, '')}/api/v1/notifications/whatsapp/webhook`,
        webhookVerifyTokenSet: !!e.META_WA_WEBHOOK_VERIFY_TOKEN,
        appSecretSet: !!e.META_APP_SECRET,
      },
      last24h,
      meta: isMeta ? await this.meta.connection() : null,
    };
  }

  /**
   * Our WhatsApp templates with their Meta review status, plus any other templates on the account (so the login and
   * fallback templates set in the environment show up too).
   */
  @Get('templates')
  async templates() {
    let onMeta = new Map<string, MetaTemplateStatus>();
    let metaError: string | null = null;
    if (this.config.env.WHATSAPP_PROVIDER === 'meta' && this.meta.configured) {
      try {
        onMeta = await this.meta.templates();
      } catch (err) {
        metaError = (err as Error).message;
      }
    } else metaError = 'WhatsApp is not connected to Meta on this server';

    const local = await this.prisma.notificationTemplate.findMany({ where: { channel: 'WHATSAPP' }, select: { key: true, active: true, providerTemplate: true } });
    const byKey = new Map(local.map((t) => [t.key, t]));
    const e = this.config.env;
    const base = (portal: 'student' | 'admin') => (portal === 'student' ? this.config.studentWebUrl : this.config.adminWebUrl).replace(/\/$/, '');

    const marketingNames = new Set(WA_MARKETING_TEMPLATES.map((t) => t.name));
    const ours = [...WA_TEMPLATES, ...WA_MARKETING_TEMPLATES].map((t) => ({
      kind: marketingNames.has(t.name) ? ('marketing' as const) : ('notification' as const),
      key: t.key,
      name: t.name,
      category: t.category ?? 'UTILITY',
      header: t.header ? ('text' in t.header ? t.header.text : '[PDF document]') : null,
      body: t.body,
      footer: WA_FOOTER,
      params: t.params,
      samples: Object.fromEntries(Object.entries(t.samples).map(([k, v]) => [k, v.replace('{{studentWebUrl}}', base('student'))])),
      buttons: [
        ...(t.button ? [{ text: t.button.text, url: `${base(t.button.portal)}/${t.button.path}` }] : []),
        ...(t.siteButton ? [{ text: t.siteButton.text, url: `${this.config.publicWebUrl.replace(/\/$/, '')}/${t.siteButton.path}` }] : []),
        ...(t.quickReply ? [{ text: t.quickReply, url: '' }] : []),
      ],
      enabled: byKey.get(t.key)?.active ?? false,
      overriddenBy: byKey.get(t.key)?.providerTemplate || null,
      meta: onMeta.get(t.name) ?? null,
    }));
    const login = {
      kind: 'login' as const,
      key: 'otp',
      name: WA_OTP_TEMPLATE.name,
      category: 'AUTHENTICATION',
      header: null,
      body: '{{1}} is your verification code. For your security, do not share this code.',
      footer: `This code expires in ${WA_OTP_TEMPLATE.expiryMinutes} minutes.`,
      params: ['code'],
      samples: { code: '482913' },
      buttons: [{ text: WA_OTP_TEMPLATE.buttonText, url: '' }],
      enabled: e.META_WA_OTP_TEMPLATE === WA_OTP_TEMPLATE.name,
      overriddenBy: null,
      meta: onMeta.get(WA_OTP_TEMPLATE.name) ?? null,
    };
    const known = new Set([...WA_TEMPLATES.map((t) => t.name), ...marketingNames, WA_OTP_TEMPLATE.name]);
    const others = [...onMeta.values()]
      .filter((m) => !known.has(m.name))
      .map((m) => ({
        name: m.name,
        meta: m,
        usedFor: m.name === e.META_WA_OTP_TEMPLATE ? 'Login codes (in use)' : m.name === e.META_WA_NOTIFY_TEMPLATE ? 'Fallback for every notification (in use)' : null,
      }));
    return { metaError, items: [...ours, login], others, loginTemplateInUse: e.META_WA_OTP_TEMPLATE, fallbackTemplate: e.META_WA_NOTIFY_TEMPLATE };
  }

  /** Submits one template, or every one Meta does not have yet, for Meta's review. */
  @Post('templates/submit')
  @HttpCode(200)
  async submit(@Body() dto: SubmitDto, @CurrentUser() u: AuthUser) {
    this.requireMeta();
    const all = [...WA_TEMPLATES.map((t) => t.name), ...WA_MARKETING_TEMPLATES.map((t) => t.name), WA_OTP_TEMPLATE.name];
    if (dto.name && !all.includes(dto.name)) throw new BadRequestException(`${dto.name} is not one of our templates`);
    const have = await this.meta.templates();
    const names = dto.name ? [dto.name] : all.filter((n) => !have.has(n));
    const results: { name: string; ok: boolean; status?: string; error?: string }[] = [];
    for (const name of names) {
      if (have.has(name) && have.get(name)!.status !== 'REJECTED') {
        results.push({ name, ok: false, error: `Already on Meta (${have.get(name)!.status})` });
        continue;
      }
      try {
        const r = await this.meta.submit(name);
        results.push({ name, ok: true, status: r.status });
      } catch (err) {
        results.push({ name, ok: false, error: (err as Error).message });
      }
    }
    await this.audit.log(u, { action: 'whatsapp.templates.submit', entityType: 'WhatsAppTemplate', entityId: dto.name ?? 'all-missing', after: results });
    return { results };
  }

  /** Sends a test WhatsApp to a number: one of our notifications with sample values, or a plain test message. */
  @Post('test')
  @HttpCode(200)
  async test(@Body() dto: TestDto, @CurrentUser() u: AuthUser) {
    const phone = normalizePhone(dto.phone);
    if (!phone) throw new BadRequestException('Enter a valid mobile number');
    let result: { queued?: number; sent?: boolean; messageId?: string };
    if (dto.templateKey) {
      const def = WA_TEMPLATES.find((t) => t.key === dto.templateKey);
      if (!def) throw new BadRequestException('Unknown template');
      const data = Object.fromEntries(Object.entries(def.samples).map(([k, v]) => [k, v.replace('{{studentWebUrl}}', this.config.studentWebUrl.replace(/\/$/, ''))]));
      const queued = await this.notify.enqueue({ templateKey: def.key, channels: ['WHATSAPP'], to: { whatsapp: phone }, data });
      if (!queued) throw new BadRequestException('This notification is switched off for WhatsApp in Settings → Message templates');
      result = { queued };
    } else {
      const body = `This is a test message from the ${this.config.env.COMPANY_BRAND_NAME} admin panel, sent by ${u.name ?? 'a super admin'}.`;
      try {
        const r = await this.whatsapp.send(phone, body);
        await this.prisma.notificationLog.create({
          data: { templateKey: 'test', channel: 'WHATSAPP', recipient: phone, body, status: 'SENT', provider: r.provider, providerMessageId: r.messageId, attempts: 1, sentAt: new Date() },
        });
        await noteOutbound(this.prisma, { phone, body });
        result = { sent: true, messageId: r.messageId };
      } catch (err) {
        await this.prisma.notificationLog.create({
          data: { templateKey: 'test', channel: 'WHATSAPP', recipient: phone, body, status: 'FAILED', error: (err as Error).message.slice(0, 500), attempts: 1 },
        });
        throw new BadRequestException(`Meta did not accept the message: ${(err as Error).message}`);
      }
    }
    await this.audit.log(u, { action: 'whatsapp.test', entityType: 'WhatsApp', entityId: dto.templateKey ?? 'test', after: { phone, ...result } });
    return result;
  }
}
