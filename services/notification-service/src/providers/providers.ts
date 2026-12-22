import { Logger } from '@nestjs/common';
import * as nodemailer from 'nodemailer';
import { LOGO_PNG_BASE64 } from '../brand-logo';
import type { NotificationConfig } from '../config';
import {
  type OutgoingMedia,
  digitsOnly,
  postJson,
  ProviderError,
  type EmailAttachment,
  type EmailOptions,
  type EmailProvider,
  type SendResult,
  type SmsProvider,
  type WhatsAppProvider,
} from './provider.types';

// ---------------------------------------------------------------------------
// Console (local development): prints messages to the service log.
// ---------------------------------------------------------------------------
export class ConsoleSms implements SmsProvider {
  readonly name = 'console-sms';
  private readonly log = new Logger('SMS');
  async sendOtp(to: string, code: string, ttl: number): Promise<SendResult> {
    this.log.warn(`📱 OTP for ${to}: ${code} (valid ${ttl} min)`);
    return { provider: this.name };
  }
  async send(to: string, body: string): Promise<SendResult> {
    this.log.log(`📱 SMS to ${to}: ${body}`);
    return { provider: this.name };
  }
}

export class ConsoleWhatsApp implements WhatsAppProvider {
  readonly name = 'console-whatsapp';
  private readonly log = new Logger('WhatsApp');
  async sendOtp(to: string, code: string, ttl: number): Promise<SendResult> {
    this.log.warn(`💬 WhatsApp OTP for ${to}: ${code} (valid ${ttl} min)`);
    return { provider: this.name };
  }
  async send(to: string, body: string): Promise<SendResult> {
    this.log.log(`💬 WhatsApp to ${to}: ${body}`);
    return { provider: this.name };
  }
  async sendTemplate(to: string, name: string, components: unknown[]): Promise<SendResult> {
    this.log.log(`💬 WhatsApp template ${name} to ${to}: ${JSON.stringify(components)}`);
    return { provider: this.name, messageId: `console.${Date.now()}.${Math.random().toString(36).slice(2, 8)}` };
  }
  async sendText(to: string, body: string): Promise<SendResult> {
    this.log.log(`💬 WhatsApp reply to ${to}: ${body}`);
    return { provider: this.name, messageId: `console.${Date.now()}.${Math.random().toString(36).slice(2, 8)}` };
  }
  async sendInteractive(to: string, interactive: unknown): Promise<SendResult> {
    this.log.log(`💬 WhatsApp interactive to ${to}: ${JSON.stringify(interactive)}`);
    return { provider: this.name, messageId: `console.${Date.now()}.${Math.random().toString(36).slice(2, 8)}` };
  }
  /** What was sent from this computer, the last 20, so that it can be opened again in the chat */
  private readonly sent = new Map<string, { bytes: Buffer; mimeType: string }>();
  async uploadMedia(bytes: Buffer, mimeType: string, fileName: string): Promise<string> {
    this.log.log(`📎 WhatsApp upload ${fileName} (${mimeType}, ${bytes.length} bytes)`);
    const id = `console-media.${Date.now()}.${Math.random().toString(36).slice(2, 8)}`;
    this.sent.set(id, { bytes, mimeType });
    if (this.sent.size > 20) this.sent.delete(this.sent.keys().next().value!);
    return id;
  }
  async sendMedia(to: string, m: OutgoingMedia): Promise<SendResult> {
    this.log.log(`💬 WhatsApp ${m.kind} to ${to}: ${m.fileName ?? ''} ${m.caption ?? ''}`);
    return { provider: this.name, messageId: `console.${Date.now()}.${Math.random().toString(36).slice(2, 8)}` };
  }
  async markRead(): Promise<void> {}
  /** There is no real attachment from others locally: a sample picture */
  async downloadMedia(id?: string): Promise<{ bytes: Buffer; mimeType: string }> {
    return this.sent.get(id ?? '') ?? { bytes: Buffer.from(LOGO_PNG_BASE64, 'base64'), mimeType: 'image/png' };
  }
}

export class ConsoleEmail implements EmailProvider {
  readonly name = 'console-email';
  private readonly log = new Logger('Email');
  async send(to: string, subject: string, text: string, _html?: string, attachments?: EmailAttachment[], opts?: EmailOptions): Promise<SendResult> {
    this.log.log(`✉️  Email to ${to}${opts?.cc?.length ? ` (cc ${opts.cc.join(', ')})` : ''}${opts?.inReplyTo ? ' [thread reply]' : ''}: ${subject}\n${text}${attachments?.length ? `\n📎 ${attachments.map((a) => a.filename).join(', ')}` : ''}`);
    return { provider: this.name };
  }
}

// ---------------------------------------------------------------------------
// MSG91 (India). SMS in India requires DLT-registered sender ID + templates.
// Docs: https://docs.msg91.com  — OTP API v5 and Flow API v5.
// ---------------------------------------------------------------------------
export class Msg91Sms implements SmsProvider {
  readonly name = 'msg91';
  constructor(private readonly cfg: NotificationConfig['env']) {
    if (!cfg.MSG91_AUTH_KEY || !cfg.MSG91_OTP_TEMPLATE_ID) throw new Error('MSG91_AUTH_KEY and MSG91_OTP_TEMPLATE_ID are required');
  }
  async sendOtp(to: string, code: string, ttl: number): Promise<SendResult> {
    const url = new URL('https://control.msg91.com/api/v5/otp');
    url.searchParams.set('template_id', this.cfg.MSG91_OTP_TEMPLATE_ID!);
    url.searchParams.set('mobile', digitsOnly(to));
    url.searchParams.set('otp', code);
    url.searchParams.set('otp_expiry', String(ttl));
    const r = await postJson(url.toString(), {}, { authkey: this.cfg.MSG91_AUTH_KEY! }, this.name);
    if (r.type === 'error') throw new ProviderError(this.name, r.message ?? 'OTP send failed');
    return { provider: this.name, messageId: r.request_id };
  }
  async send(to: string, _body: string, opts?: { dltTemplateId?: string; variables?: Record<string, string> }): Promise<SendResult> {
    const flowId = opts?.dltTemplateId ?? this.cfg.MSG91_DEFAULT_FLOW_ID;
    if (!flowId) throw new ProviderError(this.name, 'No MSG91 flow/template id configured for this message', false);
    const r = await postJson(
      'https://control.msg91.com/api/v5/flow',
      { template_id: flowId, short_url: '0', recipients: [{ mobiles: digitsOnly(to), ...(opts?.variables ?? {}) }] },
      { authkey: this.cfg.MSG91_AUTH_KEY! },
      this.name,
    );
    if (r.type === 'error') throw new ProviderError(this.name, r.message ?? 'send failed');
    return { provider: this.name, messageId: r.message };
  }
}

// ---------------------------------------------------------------------------
// Twilio (SMS + WhatsApp). Good fallback / international numbers.
// ---------------------------------------------------------------------------
async function twilioSend(cfg: NotificationConfig['env'], from: string, to: string, body: string): Promise<SendResult> {
  const sid = cfg.TWILIO_ACCOUNT_SID!;
  const res = await fetch(`https://api.twilio.com/2010-04-01/Accounts/${sid}/Messages.json`, {
    method: 'POST',
    headers: {
      authorization: 'Basic ' + Buffer.from(`${sid}:${cfg.TWILIO_AUTH_TOKEN}`).toString('base64'),
      'content-type': 'application/x-www-form-urlencoded',
    },
    body: new URLSearchParams({ From: from, To: to, Body: body }).toString(),
  });
  const json: any = await res.json().catch(() => ({}));
  if (!res.ok) throw new ProviderError('twilio', `HTTP ${res.status}: ${json.message ?? ''}`, res.status >= 500 || res.status === 429);
  return { provider: 'twilio', messageId: json.sid };
}

export class TwilioSms implements SmsProvider {
  readonly name = 'twilio-sms';
  constructor(private readonly cfg: NotificationConfig['env'], private readonly brand: string) {
    if (!cfg.TWILIO_ACCOUNT_SID || !cfg.TWILIO_AUTH_TOKEN || !cfg.TWILIO_SMS_FROM) throw new Error('Twilio SMS credentials are required');
  }
  sendOtp(to: string, code: string, ttl: number) {
    return twilioSend(this.cfg, this.cfg.TWILIO_SMS_FROM!, to, `${code} is your ${this.brand} login code. Valid for ${ttl} minutes. Do not share it with anyone.`);
  }
  send(to: string, body: string) {
    return twilioSend(this.cfg, this.cfg.TWILIO_SMS_FROM!, to, body);
  }
}

export class TwilioWhatsApp implements WhatsAppProvider {
  readonly name = 'twilio-whatsapp';
  constructor(private readonly cfg: NotificationConfig['env'], private readonly brand: string) {
    if (!cfg.TWILIO_ACCOUNT_SID || !cfg.TWILIO_AUTH_TOKEN || !cfg.TWILIO_WHATSAPP_FROM) throw new Error('Twilio WhatsApp credentials are required');
  }
  sendOtp(to: string, code: string, ttl: number) {
    return twilioSend(this.cfg, `whatsapp:${this.cfg.TWILIO_WHATSAPP_FROM}`, `whatsapp:${to}`, `${code} is your ${this.brand} verification code. It expires in ${ttl} minutes.`);
  }
  send(to: string, body: string) {
    return twilioSend(this.cfg, `whatsapp:${this.cfg.TWILIO_WHATSAPP_FROM}`, `whatsapp:${to}`, body);
  }
  sendText(to: string, body: string) {
    return twilioSend(this.cfg, `whatsapp:${this.cfg.TWILIO_WHATSAPP_FROM}`, `whatsapp:${to}`, body);
  }
}

// ---------------------------------------------------------------------------
// Meta WhatsApp Cloud API. OTP uses an AUTHENTICATION category template with a copy-code button.
// ---------------------------------------------------------------------------
export class MetaWhatsApp implements WhatsAppProvider {
  readonly name = 'meta-whatsapp';
  constructor(private readonly cfg: NotificationConfig['env']) {
    if (!cfg.META_WA_PHONE_NUMBER_ID || !cfg.META_WA_ACCESS_TOKEN) throw new Error('META_WA_PHONE_NUMBER_ID and META_WA_ACCESS_TOKEN are required');
  }
  private url() {
    return `https://graph.facebook.com/${this.cfg.META_WA_API_VERSION}/${this.cfg.META_WA_PHONE_NUMBER_ID}/messages`;
  }
  private headers() {
    return { authorization: `Bearer ${this.cfg.META_WA_ACCESS_TOKEN}` };
  }
  async sendOtp(to: string, code: string): Promise<SendResult> {
    const r = await postJson(
      this.url(),
      {
        messaging_product: 'whatsapp',
        to: digitsOnly(to),
        type: 'template',
        template: {
          name: this.cfg.META_WA_OTP_TEMPLATE,
          language: { code: this.cfg.META_WA_TEMPLATE_LANG },
          components: [
            { type: 'body', parameters: [{ type: 'text', text: code }] },
            { type: 'button', sub_type: 'url', index: '0', parameters: [{ type: 'text', text: code }] },
          ],
        },
      },
      this.headers(),
      this.name,
    );
    return { provider: this.name, messageId: r.messages?.[0]?.id };
  }
  async send(to: string, body: string, opts?: { template?: string; params?: string[] }): Promise<SendResult> {
    // Business-initiated notifications: generic approved template with a single {{1}} body parameter.
    const template = opts?.template ?? this.cfg.META_WA_NOTIFY_TEMPLATE;
    const params = opts?.params ?? [body];
    const r = await postJson(
      this.url(),
      {
        messaging_product: 'whatsapp',
        to: digitsOnly(to),
        type: 'template',
        template: {
          name: template,
          language: { code: this.cfg.META_WA_TEMPLATE_LANG },
          components: [{ type: 'body', parameters: params.map((p) => ({ type: 'text', text: p })) }],
        },
      },
      this.headers(),
      this.name,
    );
    return { provider: this.name, messageId: r.messages?.[0]?.id };
  }
  async sendTemplate(to: string, name: string, components: unknown[]): Promise<SendResult> {
    const r = await postJson(
      this.url(),
      {
        messaging_product: 'whatsapp',
        to: digitsOnly(to),
        type: 'template',
        template: { name, language: { code: this.cfg.META_WA_TEMPLATE_LANG }, components },
      },
      this.headers(),
      this.name,
    );
    return { provider: this.name, messageId: r.messages?.[0]?.id };
  }
  async sendMedia(to: string, m: OutgoingMedia, opts?: { replyTo?: string }): Promise<SendResult> {
    const r = await postJson(
      this.url(),
      {
        messaging_product: 'whatsapp',
        recipient_type: 'individual',
        to: digitsOnly(to),
        type: m.kind,
        ...(opts?.replyTo ? { context: { message_id: opts.replyTo } } : {}),
        [m.kind]: { id: m.mediaId, ...(m.caption ? { caption: m.caption } : {}), ...(m.kind === 'document' && m.fileName ? { filename: m.fileName } : {}) },
      },
      this.headers(),
      this.name,
    );
    return { provider: this.name, messageId: r.messages?.[0]?.id };
  }

  async sendText(to: string, body: string, opts?: { replyTo?: string }): Promise<SendResult> {
    const r = await postJson(
      this.url(),
      {
        messaging_product: 'whatsapp',
        recipient_type: 'individual',
        to: digitsOnly(to),
        type: 'text',
        ...(opts?.replyTo ? { context: { message_id: opts.replyTo } } : {}),
        text: { preview_url: true, body },
      },
      this.headers(),
      this.name,
    );
    return { provider: this.name, messageId: r.messages?.[0]?.id };
  }
  async sendInteractive(to: string, interactive: unknown): Promise<SendResult> {
    const r = await postJson(
      this.url(),
      { messaging_product: 'whatsapp', recipient_type: 'individual', to: digitsOnly(to), type: 'interactive', interactive },
      this.headers(),
      this.name,
    );
    return { provider: this.name, messageId: r.messages?.[0]?.id };
  }
  async markRead(providerMessageId: string): Promise<void> {
    await postJson(this.url(), { messaging_product: 'whatsapp', status: 'read', message_id: providerMessageId }, this.headers(), this.name);
  }
  async downloadMedia(mediaId: string): Promise<{ bytes: Buffer; mimeType: string }> {
    const g = `https://graph.facebook.com/${this.cfg.META_WA_API_VERSION}`;
    const meta = await fetch(`${g}/${encodeURIComponent(mediaId)}`, { headers: this.headers(), signal: AbortSignal.timeout(15_000) });
    const info = (await meta.json().catch(() => ({}))) as { url?: string; mime_type?: string };
    if (!meta.ok || !info.url) throw new ProviderError(this.name, `media lookup HTTP ${meta.status}`, meta.status >= 500);
    // The media URL is only on Meta's CDN and needs the same token.
    if (!/^https:\/\/[a-z0-9.-]+\.(fbsbx|facebook|whatsapp)\.(com|net)\//i.test(info.url)) throw new ProviderError(this.name, 'unexpected media host', false);
    const res = await fetch(info.url, { headers: this.headers(), signal: AbortSignal.timeout(30_000) });
    if (!res.ok) throw new ProviderError(this.name, `media download HTTP ${res.status}`, res.status >= 500);
    return { bytes: Buffer.from(await res.arrayBuffer()), mimeType: info.mime_type ?? res.headers.get('content-type') ?? 'application/octet-stream' };
  }
  async uploadMedia(bytes: Buffer, mimeType: string, fileName: string): Promise<string> {
    const form = new FormData();
    form.append('messaging_product', 'whatsapp');
    form.append('type', mimeType);
    form.append('file', new Blob([new Uint8Array(bytes)], { type: mimeType }), fileName);
    const ctrl = new AbortController();
    const t = setTimeout(() => ctrl.abort(), 30_000);
    try {
      const res = await fetch(`https://graph.facebook.com/${this.cfg.META_WA_API_VERSION}/${this.cfg.META_WA_PHONE_NUMBER_ID}/media`, {
        method: 'POST',
        headers: this.headers(),
        body: form,
        signal: ctrl.signal,
      });
      const text = await res.text();
      if (!res.ok) throw new ProviderError(this.name, `media upload HTTP ${res.status}: ${text.slice(0, 300)}`, res.status >= 500 || res.status === 429);
      return JSON.parse(text).id as string;
    } finally {
      clearTimeout(t);
    }
  }
}

// ---------------------------------------------------------------------------
// SMTP email (Mailpit locally; SES/SendGrid/Zoho SMTP in production).
// ---------------------------------------------------------------------------
export class SmtpEmail implements EmailProvider {
  readonly name = 'smtp';
  private readonly transport: nodemailer.Transporter;
  constructor(private readonly cfg: NotificationConfig['env']) {
    this.transport = nodemailer.createTransport({
      host: cfg.SMTP_HOST,
      port: cfg.SMTP_PORT,
      secure: cfg.SMTP_SECURE,
      requireTLS: cfg.SMTP_REQUIRE_TLS,
      ...(cfg.SMTP_HELO_NAME ? { name: cfg.SMTP_HELO_NAME } : {}),
      auth: cfg.SMTP_USER ? { user: cfg.SMTP_USER, pass: cfg.SMTP_PASSWORD } : undefined,
    });
  }
  async send(to: string, subject: string, text: string, html?: string, attachments?: EmailAttachment[], opts?: EmailOptions): Promise<SendResult> {
    const info = await this.transport.sendMail({
      from: this.cfg.EMAIL_FROM,
      replyTo: this.cfg.COMPANY_EMAIL,
      to,
      subject,
      text,
      html,
      attachments,
      ...(opts?.cc?.length ? { cc: opts.cc } : {}),
      ...(opts?.messageId ? { messageId: opts.messageId } : {}),
      ...(opts?.inReplyTo ? { inReplyTo: opts.inReplyTo } : {}),
      ...(opts?.references?.length ? { references: opts.references } : {}),
    });
    return { provider: this.name, messageId: info.messageId };
  }
}
