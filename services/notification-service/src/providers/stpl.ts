import { ProviderError, type SendResult, type SmsProvider } from './provider.types';

// ---------------------------------------------------------------------------
// STPL / Smartping (Satzilio Telecom) SMS — India, DLT-registered.
//
// The HTTP request shape is driven entirely by env, so it can be matched to STPL's API document without a code
// change: URL, method, body format, parameter names and extra headers are templates filled from these placeholders:
//
//   {{apiKey}} {{username}} {{password}}   credentials (STPL_API_KEY / STPL_USERNAME / STPL_PASSWORD)
//   {{sender}}                             DLT header, e.g. ACONCT          (STPL_SENDER_ID)
//   {{entityId}}                           DLT PE id                        (STPL_ENTITY_ID)
//   {{templateId}}                         DLT template id of this message
//   {{mobile}}                             recipient, formatted per STPL_MOBILE_FORMAT
//   {{message}}                            final SMS text (must match the DLT template exactly)
//
// The OTP text comes from STPL_OTP_MESSAGE, which uses {{otp}} and {{minutes}} where the DLT template has {#var#}/{#num#}.
// ---------------------------------------------------------------------------

export interface StplConfig {
  STPL_API_URL?: string;
  STPL_HTTP_METHOD: 'GET' | 'POST';
  STPL_BODY_FORMAT: 'form' | 'json';
  STPL_PARAMS?: string;
  STPL_HEADERS?: string;
  STPL_API_KEY?: string;
  STPL_USERNAME?: string;
  STPL_PASSWORD?: string;
  STPL_SENDER_ID?: string;
  STPL_ENTITY_ID?: string;
  STPL_OTP_TEMPLATE_ID?: string;
  STPL_OTP_MESSAGE?: string;
  STPL_MOBILE_FORMAT: '91' | '10' | '+91';
  STPL_SUCCESS_REGEX?: string;
  STPL_TIMEOUT_MS: number;
}

/** Common Indian gateway parameter names. Override with STPL_PARAMS to match STPL's API document. */
export const STPL_DEFAULT_PARAMS: Record<string, string> = {
  apikey: '{{apiKey}}',
  senderid: '{{sender}}',
  number: '{{mobile}}',
  message: '{{message}}',
  templateid: '{{templateId}}',
  entityid: '{{entityId}}',
};

const REQUEST_KEYS = ['apiKey', 'username', 'password', 'sender', 'entityId', 'templateId', 'mobile', 'message'] as const;
type RequestVars = Record<(typeof REQUEST_KEYS)[number], string>;

const PLACEHOLDER = /\{\{\s*(\w+)\s*\}\}/g;

function fill(template: string, vars: Record<string, string>, encode: (v: string) => string = (v) => v): string {
  return template.replace(PLACEHOLDER, (_, k: string) => {
    if (!(k in vars)) throw new Error(`Unknown placeholder {{${k}}}`);
    return encode(vars[k]);
  });
}

function assertPlaceholders(name: string, template: string, allowed: readonly string[]) {
  for (const [, k] of template.matchAll(PLACEHOLDER)) {
    if (!allowed.includes(k)) throw new Error(`${name} uses unknown placeholder {{${k}}}; allowed: ${allowed.map((a) => `{{${a}}}`).join(' ')}`);
  }
}

function parseStringMap(name: string, raw: string | undefined, fallback: Record<string, string>): Record<string, string> {
  if (!raw?.trim()) return fallback;
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    throw new Error(`${name} must be a JSON object, e.g. {"apikey":"{{apiKey}}"}`);
  }
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed) || Object.values(parsed).some((v) => typeof v !== 'string')) {
    throw new Error(`${name} must be a JSON object whose values are strings`);
  }
  return parsed as Record<string, string>;
}

function pickMessageId(text: string): string | undefined {
  try {
    const j = JSON.parse(text);
    const candidates = [j, j?.data, Array.isArray(j?.data) ? j.data[0] : undefined, Array.isArray(j) ? j[0] : undefined];
    for (const c of candidates) {
      if (!c || typeof c !== 'object') continue;
      for (const k of ['messageid', 'messageId', 'message_id', 'msgid', 'msgId', 'jobid', 'jobId', 'transactionId', 'requestId', 'request_id', 'id']) {
        if (c[k] !== undefined && c[k] !== null && typeof c[k] !== 'object') return String(c[k]);
      }
    }
  } catch {
    /* plain-text response */
  }
  const t = text.trim();
  return t ? t.slice(0, 100) : undefined;
}

export class StplSms implements SmsProvider {
  readonly name = 'stpl-sms';
  private readonly params: Record<string, string>;
  private readonly headers: Record<string, string>;
  private readonly success?: RegExp;

  constructor(private readonly cfg: StplConfig) {
    const missing = (['STPL_API_URL', 'STPL_SENDER_ID', 'STPL_ENTITY_ID', 'STPL_OTP_TEMPLATE_ID', 'STPL_OTP_MESSAGE'] as const).filter((k) => !cfg[k]?.trim());
    if (missing.length) throw new Error(`SMS_PROVIDER=stpl needs: ${missing.join(', ')}`);
    if (!/\{\{\s*otp\s*\}\}/.test(cfg.STPL_OTP_MESSAGE!)) throw new Error('STPL_OTP_MESSAGE must contain {{otp}}');
    assertPlaceholders('STPL_OTP_MESSAGE', cfg.STPL_OTP_MESSAGE!, ['otp', 'minutes']);

    this.params = parseStringMap('STPL_PARAMS', cfg.STPL_PARAMS, STPL_DEFAULT_PARAMS);
    this.headers = parseStringMap('STPL_HEADERS', cfg.STPL_HEADERS, {});
    assertPlaceholders('STPL_API_URL', cfg.STPL_API_URL!, REQUEST_KEYS);
    for (const [k, v] of Object.entries({ ...this.params, ...this.headers })) assertPlaceholders(`STPL_PARAMS/STPL_HEADERS "${k}"`, v, REQUEST_KEYS);
    if (cfg.STPL_SUCCESS_REGEX) {
      try {
        this.success = new RegExp(cfg.STPL_SUCCESS_REGEX, 'i');
      } catch (e) {
        throw new Error(`STPL_SUCCESS_REGEX is not a valid regular expression: ${(e as Error).message}`);
      }
    }
  }

  async sendOtp(to: string, code: string, ttlMinutes: number): Promise<SendResult> {
    const message = fill(this.cfg.STPL_OTP_MESSAGE!, { otp: code, minutes: String(ttlMinutes) });
    return this.request(to, message, this.cfg.STPL_OTP_TEMPLATE_ID!, [code]);
  }

  async send(to: string, body: string, opts?: { dltTemplateId?: string }): Promise<SendResult> {
    if (!opts?.dltTemplateId) {
      throw new ProviderError(this.name, 'No DLT template id set for this SMS template (Admin → Settings → Notifications)', false);
    }
    return this.request(to, body, opts.dltTemplateId, []);
  }

  formatMobile(e164: string): string {
    const digits = e164.replace(/\D/g, '');
    if (this.cfg.STPL_MOBILE_FORMAT === '10') return digits.slice(-10);
    if (this.cfg.STPL_MOBILE_FORMAT === '+91') return `+${digits}`;
    return digits;
  }

  /** `secrets` (e.g. the OTP) are masked out of any error text that echoes the request. */
  private async request(to: string, message: string, templateId: string, secrets: string[]): Promise<SendResult> {
    const vars: RequestVars = {
      apiKey: this.cfg.STPL_API_KEY ?? '',
      username: this.cfg.STPL_USERNAME ?? '',
      password: this.cfg.STPL_PASSWORD ?? '',
      sender: this.cfg.STPL_SENDER_ID!,
      entityId: this.cfg.STPL_ENTITY_ID!,
      templateId,
      mobile: this.formatMobile(to),
      message,
    };
    const redact = (s: string) =>
      [...secrets, message, vars.apiKey, vars.password].filter((x) => x && x.length >= 4).reduce((acc, x) => acc.split(x).join('******'), s);

    const url = new URL(fill(this.cfg.STPL_API_URL!, vars, encodeURIComponent));
    const values = Object.fromEntries(Object.entries(this.params).map(([k, v]) => [k, fill(v, vars)]));
    const headers = Object.fromEntries(Object.entries(this.headers).map(([k, v]) => [k, fill(v, vars)]));
    const init: RequestInit = { method: this.cfg.STPL_HTTP_METHOD, headers };

    if (this.cfg.STPL_HTTP_METHOD === 'GET') {
      for (const [k, v] of Object.entries(values)) url.searchParams.set(k, v);
    } else if (this.cfg.STPL_BODY_FORMAT === 'json') {
      init.headers = { 'content-type': 'application/json', ...headers };
      init.body = JSON.stringify(values);
    } else {
      init.headers = { 'content-type': 'application/x-www-form-urlencoded', ...headers };
      init.body = new URLSearchParams(values).toString();
    }

    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), this.cfg.STPL_TIMEOUT_MS);
    let res: Response;
    let text: string;
    try {
      res = await fetch(url, { ...init, signal: ctrl.signal });
      text = await res.text();
    } catch (err) {
      throw new ProviderError(this.name, `request failed: ${redact((err as Error).message)}`, true);
    } finally {
      clearTimeout(timer);
    }

    if (!res.ok) throw new ProviderError(this.name, `HTTP ${res.status}: ${redact(text.slice(0, 300))}`, res.status >= 500 || res.status === 429);
    if (this.success && !this.success.test(text)) throw new ProviderError(this.name, `rejected: ${redact(text.slice(0, 300))}`, false);
    return { provider: this.name, messageId: redact(pickMessageId(text) ?? '') || undefined };
  }
}
