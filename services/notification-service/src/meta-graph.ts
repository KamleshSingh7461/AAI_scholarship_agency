/**
 * Meta Graph API calls for managing the WhatsApp Business account: template review status, submitting templates,
 * and the connection health shown in the admin panel. Shared by the admin endpoints and wa-templates.cli.ts.
 */
import { WA_FOOTER, WA_MARKETING_TEMPLATES, WA_OTP_TEMPLATE, WA_TEMPLATES, waButtonSuffix, type WaTemplateDef } from './wa-templates';

export interface MetaGraphOptions {
  token: string;
  wabaId: string;
  phoneNumberId?: string;
  appId?: string;
  version: string;
  lang: string;
  studentWebUrl: string;
  adminWebUrl: string;
  publicWebUrl: string;
}

export interface MetaTemplateStatus {
  name: string;
  status: string;
  category: string;
  reason?: string;
  id?: string;
}

export class MetaGraph {
  private readonly G: string;
  private headerHandle: string | null = null;

  constructor(private readonly o: MetaGraphOptions) {
    this.G = `https://graph.facebook.com/${o.version}`;
  }

  get configured(): boolean {
    return !!(this.o.token && this.o.wabaId);
  }

  async graph(method: 'GET' | 'POST' | 'DELETE', path: string, body?: unknown): Promise<any> {
    const res = await fetch(`${this.G}/${path}`, {
      method,
      headers: { authorization: `Bearer ${this.o.token}`, ...(body ? { 'content-type': 'application/json' } : {}) },
      body: body ? JSON.stringify(body) : undefined,
      signal: AbortSignal.timeout(20_000),
    });
    const json = (await res.json().catch(() => ({}))) as any;
    if (!res.ok) throw new Error(json?.error?.error_user_msg || json?.error?.message || `HTTP ${res.status}`);
    return json;
  }

  /** A one-page sample PDF for Meta's review of document-header templates. */
  private samplePdf(): Buffer {
    const objs = [
      '<< /Type /Catalog /Pages 2 0 R >>',
      '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
      '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>',
      null,
      '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>',
    ];
    const stream = 'BT /F1 18 Tf 72 770 Td (Alumni Connect India - sample document) Tj ET';
    objs[3] = `<< /Length ${stream.length} >>\nstream\n${stream}\nendstream`;
    let out = '%PDF-1.4\n';
    const offsets: number[] = [];
    objs.forEach((o, i) => {
      offsets.push(out.length);
      out += `${i + 1} 0 obj\n${o}\nendobj\n`;
    });
    const xref = out.length;
    out += `xref\n0 ${objs.length + 1}\n0000000000 65535 f \n${offsets.map((o) => `${String(o).padStart(10, '0')} 00000 n \n`).join('')}`;
    out += `trailer\n<< /Size ${objs.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
    return Buffer.from(out, 'latin1');
  }

  private async appId(): Promise<string | undefined> {
    if (this.o.appId) return this.o.appId;
    const dbg = await this.graph('GET', `debug_token?input_token=${encodeURIComponent(this.o.token)}`);
    return dbg?.data?.app_id;
  }

  /** Resumable Upload API: returns a handle Meta accepts as the example for a DOCUMENT header. */
  private async documentHandle(): Promise<string> {
    if (this.headerHandle) return this.headerHandle;
    const appId = await this.appId();
    if (!appId) throw new Error('META_APP_ID is needed for document templates');
    const pdf = this.samplePdf();
    const session = await this.graph('POST', `${appId}/uploads?file_name=sample.pdf&file_length=${pdf.length}&file_type=application/pdf`);
    const res = await fetch(`${this.G}/${session.id}`, { method: 'POST', headers: { authorization: `OAuth ${this.o.token}`, file_offset: '0' }, body: new Uint8Array(pdf) });
    const json = (await res.json()) as any;
    if (!res.ok || !json.h) throw new Error(`sample upload failed: ${JSON.stringify(json).slice(0, 200)}`);
    this.headerHandle = json.h as string;
    return this.headerHandle;
  }

  private base(portal: 'student' | 'admin') {
    return (portal === 'student' ? this.o.studentWebUrl : this.o.adminWebUrl).replace(/\/$/, '');
  }

  /** The components Meta needs to review a template, with our sample values. */
  async components(t: WaTemplateDef): Promise<any[]> {
    const c: any[] = [];
    if (t.header && 'text' in t.header) c.push({ type: 'HEADER', format: 'TEXT', text: t.header.text });
    if (t.header && 'document' in t.header) c.push({ type: 'HEADER', format: 'DOCUMENT', example: { header_handle: [await this.documentHandle()] } });
    const sample = (p: string) => (t.samples[p] ?? 'Sample').replace('{{studentWebUrl}}', this.base('student'));
    c.push({ type: 'BODY', text: t.body, ...(t.params.length ? { example: { body_text: [t.params.map(sample)] } } : {}) });
    c.push({ type: 'FOOTER', text: WA_FOOTER });
    const buttons: any[] = [];
    if (t.button) {
      const base = this.base(t.button.portal);
      if (!base) throw new Error('STUDENT_WEB_URL and ADMIN_WEB_URL must be set');
      buttons.push({ type: 'URL', text: t.button.text, url: `${base}/{{1}}`, example: [`${base}/${waButtonSuffix(t, t.samples)}`] });
    }
    if (t.siteButton) {
      const site = this.o.publicWebUrl.replace(/\/$/, '');
      if (!site) throw new Error('PUBLIC_WEB_URL must be set');
      buttons.push({ type: 'URL', text: t.siteButton.text, url: `${site}/${t.siteButton.path}` });
    }
    if (t.quickReply) buttons.push({ type: 'QUICK_REPLY', text: t.quickReply });
    if (buttons.length) c.push({ type: 'BUTTONS', buttons });
    return c;
  }

  /** Every template on the WhatsApp Business account in our language, by name. */
  async templates(): Promise<Map<string, MetaTemplateStatus>> {
    const map = new Map<string, MetaTemplateStatus>();
    let next: string | null = `${this.o.wabaId}/message_templates?fields=id,name,status,category,language,rejected_reason&limit=200`;
    while (next) {
      const page: any = await this.graph('GET', next);
      for (const t of page.data ?? [])
        if (t.language === this.o.lang) map.set(t.name, { id: t.id, name: t.name, status: t.status, category: t.category, reason: t.rejected_reason });
      next = page.paging?.next ? String(page.paging.next).replace(`${this.G}/`, '') : null;
    }
    return map;
  }

  /** Approved templates in our language with their full components, for broadcast campaigns (login-code templates left out). */
  async approvedTemplatesRaw(): Promise<any[]> {
    const out: any[] = [];
    let next: string | null = `${this.o.wabaId}/message_templates?fields=name,status,category,language,parameter_format,components&status=APPROVED&limit=200`;
    while (next) {
      const page: any = await this.graph('GET', next);
      for (const t of page.data ?? []) if (t.language === this.o.lang && t.status === 'APPROVED' && t.category !== 'AUTHENTICATION') out.push(t);
      next = page.paging?.next ? String(page.paging.next).replace(`${this.G}/`, '') : null;
    }
    return out;
  }

  /** Submits one of our templates (or the login-code template) for Meta's review. */
  async submit(name: string): Promise<{ status?: string; category?: string }> {
    if (name === WA_OTP_TEMPLATE.name) {
      return this.graph('POST', `${this.o.wabaId}/message_templates`, {
        name,
        language: this.o.lang,
        category: 'AUTHENTICATION',
        components: [
          { type: 'BODY', add_security_recommendation: true },
          { type: 'FOOTER', code_expiration_minutes: WA_OTP_TEMPLATE.expiryMinutes },
          { type: 'BUTTONS', buttons: [{ type: 'OTP', otp_type: 'COPY_CODE', text: WA_OTP_TEMPLATE.buttonText }] },
        ],
      });
    }
    const t = [...WA_TEMPLATES, ...WA_MARKETING_TEMPLATES].find((x) => x.name === name);
    if (!t) throw new Error(`${name} is not one of our templates`);
    return this.graph('POST', `${this.o.wabaId}/message_templates`, { name: t.name, language: this.o.lang, category: t.category ?? 'UTILITY', components: await this.components(t) });
  }

  /** The number's conversational components (ice breakers, commands, welcome-message event) as Meta has them. */
  async conversationalAutomation(): Promise<{ enable_welcome_message?: boolean; prompts?: string[]; commands?: { command_name: string; command_description: string }[] } | null> {
    if (!this.o.phoneNumberId) throw new Error('META_WA_PHONE_NUMBER_ID is not set');
    const r = await this.graph('GET', `${this.o.phoneNumberId}?fields=conversational_automation`);
    return r?.conversational_automation ?? null;
  }

  /** Sets the number's ice breakers, commands and welcome-message event (replaces what Meta had). */
  async setConversationalAutomation(body: { enable_welcome_message: boolean; prompts: string[]; commands: { command_name: string; command_description: string }[] }) {
    if (!this.o.phoneNumberId) throw new Error('META_WA_PHONE_NUMBER_ID is not set');
    return this.graph('POST', `${this.o.phoneNumberId}/conversational_automation`, body);
  }

  /**
   * The messaging limit tier ("TIER_2K"). Since October 2025 Meta sets it for the whole business portfolio in a new
   * field; the old per-number field is deprecated and only used when the new one cannot be read.
   */
  async messagingLimit(): Promise<string | null> {
    if (!this.o.phoneNumberId) throw new Error('META_WA_PHONE_NUMBER_ID is not set');
    const read = async (field: string) => {
      const v = (await this.graph('GET', `${this.o.phoneNumberId}?fields=${field}`))?.[field];
      return typeof v === 'string' && v && v !== 'TIER_NOT_SET' ? v : null;
    };
    const current = await read('whatsapp_business_manager_messaging_limit').catch(() => null);
    return current ?? (await read('messaging_limit_tier'));
  }

  /**
   * Health of the WhatsApp connection: the phone number (name, quality, messaging limit), the business account, the
   * access token and whether our app receives the webhook. Each part fails on its own so one error does not hide the rest.
   */
  async connection() {
    const part = async <T>(fn: () => Promise<T>): Promise<{ ok: true; data: T } | { ok: false; error: string }> => {
      try {
        return { ok: true, data: await fn() };
      } catch (err) {
        return { ok: false, error: (err as Error).message };
      }
    };
    const [phone, account, token, webhook] = await Promise.all([
      part(async () => {
        if (!this.o.phoneNumberId) throw new Error('META_WA_PHONE_NUMBER_ID is not set');
        const [p, limit] = await Promise.all([
          this.graph('GET', `${this.o.phoneNumberId}?fields=display_phone_number,verified_name,quality_rating,code_verification_status,name_status,status,platform_type,throughput`),
          this.messagingLimit().catch(() => null),
        ]);
        return {
          displayPhoneNumber: p.display_phone_number as string | undefined,
          verifiedName: p.verified_name as string | undefined,
          qualityRating: p.quality_rating as string | undefined,
          messagingLimit: limit ?? undefined,
          nameStatus: p.name_status as string | undefined,
          verification: p.code_verification_status as string | undefined,
          status: p.status as string | undefined,
          throughput: p.throughput?.level as string | undefined,
        };
      }),
      part(async () => {
        const a = await this.graph('GET', `${this.o.wabaId}?fields=name,account_review_status,business_verification_status,currency,timezone_id`);
        return {
          id: this.o.wabaId,
          name: a.name as string | undefined,
          reviewStatus: a.account_review_status as string | undefined,
          businessVerification: a.business_verification_status as string | undefined,
          currency: a.currency as string | undefined,
        };
      }),
      part(async () => {
        const d = (await this.graph('GET', `debug_token?input_token=${encodeURIComponent(this.o.token)}`))?.data ?? {};
        return {
          valid: !!d.is_valid,
          type: d.type as string | undefined,
          appName: d.application as string | undefined,
          expiresAt: d.expires_at ? new Date(d.expires_at * 1000).toISOString() : null,
          scopes: (d.scopes ?? []) as string[],
        };
      }),
      part(async () => {
        const s = await this.graph('GET', `${this.o.wabaId}/subscribed_apps`);
        const apps = (s.data ?? []).map((x: any) => x.whatsapp_business_api_data ?? x);
        return { subscribed: apps.length > 0, apps: apps.map((x: any) => x.name ?? x.id).filter(Boolean) as string[] };
      }),
    ]);
    return { phone, account, token, webhook };
  }
}

/** A MetaGraph for this server's WhatsApp settings. */
export function metaGraphFromEnv(c: {
  env: { META_WA_ACCESS_TOKEN?: string; META_WA_WABA_ID?: string; META_WA_PHONE_NUMBER_ID?: string; META_APP_ID?: string; META_WA_API_VERSION: string; META_WA_TEMPLATE_LANG: string };
  studentWebUrl: string;
  adminWebUrl: string;
  universityWebUrl?: string;
  publicWebUrl: string;
}): MetaGraph {
  const e = c.env;
  return new MetaGraph({
    token: e.META_WA_ACCESS_TOKEN ?? '',
    wabaId: e.META_WA_WABA_ID ?? '',
    phoneNumberId: e.META_WA_PHONE_NUMBER_ID,
    appId: e.META_APP_ID,
    version: e.META_WA_API_VERSION,
    lang: e.META_WA_TEMPLATE_LANG,
    studentWebUrl: c.studentWebUrl,
    adminWebUrl: c.adminWebUrl,
    publicWebUrl: c.publicWebUrl,
  });
}
