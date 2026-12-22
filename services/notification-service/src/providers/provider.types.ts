export interface SendResult {
  provider: string;
  messageId?: string;
}

export interface SmsProvider {
  readonly name: string;
  sendOtp(to: string, code: string, ttlMinutes: number): Promise<SendResult>;
  send(to: string, body: string, opts?: { dltTemplateId?: string; variables?: Record<string, string> }): Promise<SendResult>;
}

export interface OutgoingMedia {
  kind: 'image' | 'document';
  mediaId: string;
  caption?: string;
  fileName?: string;
}

export interface WhatsAppProvider {
  readonly name: string;
  sendOtp(to: string, code: string, ttlMinutes: number): Promise<SendResult>;
  /**
   * Business-initiated WhatsApp messages must use an approved template. `body` is the rendered
   * text (used by providers that allow free-form within the 24h window, and for the log).
   */
  send(to: string, body: string, opts?: { template?: string; params?: string[] }): Promise<SendResult>;
  /** Sends a named, approved template with fully built components (header / body / button parameters). */
  sendTemplate?(to: string, name: string, components: unknown[]): Promise<SendResult>;
  /** Uploads a file (e.g. a PDF) for use in a template's DOCUMENT header; returns the media id. */
  uploadMedia?(bytes: Buffer, mimeType: string, fileName: string): Promise<string>;
  /**
   * Free-form text reply. WhatsApp only allows these within 24 hours of the person's last message (the "customer
   * service window"); outside it a template must be used.
   */
  sendText?(to: string, body: string, opts?: { replyTo?: string }): Promise<SendResult>;
  /** A photo or file uploaded with uploadMedia, only within the 24-hour window. */
  sendMedia?(to: string, media: OutgoingMedia, opts?: { replyTo?: string }): Promise<SendResult>;
  /** An interactive message (list or reply buttons), only within the 24-hour window. Used by the auto-reply menu. */
  sendInteractive?(to: string, interactive: unknown): Promise<SendResult>;
  /** Shows the person's message as read (blue ticks) once staff open the chat. */
  markRead?(providerMessageId: string): Promise<void>;
  /** Downloads an attachment the person sent (Meta media id). */
  downloadMedia?(mediaId: string): Promise<{ bytes: Buffer; mimeType: string }>;
}

/** True when Meta refused a template send because the template is not (yet) approved / does not match. */
export function isTemplateUnavailable(err: unknown): boolean {
  return /"code":\s*(132000|132001|132005|132007|132012|132015|132016)\b/.test((err as Error)?.message ?? '');
}

export interface EmailAttachment {
  filename: string;
  content: Buffer;
  contentType: string;
  /** Inline image referenced from the HTML as cid:<value> */
  cid?: string;
}

/** Threading and copies, for emails that belong to one conversation (e.g. a WhatsApp enquiry). */
export interface EmailOptions {
  /** Our own Message-ID, "<...@domain>" */
  messageId?: string;
  /** The Message-ID this email answers, and the thread's earlier ids: mail apps group the emails into one thread */
  inReplyTo?: string;
  references?: string[];
  cc?: string[];
}

export interface EmailProvider {
  readonly name: string;
  send(to: string, subject: string, text: string, html?: string, attachments?: EmailAttachment[], opts?: EmailOptions): Promise<SendResult>;
}

export const SMS_PROVIDER = Symbol('SMS_PROVIDER');
export const WHATSAPP_PROVIDER = Symbol('WHATSAPP_PROVIDER');
export const EMAIL_PROVIDER = Symbol('EMAIL_PROVIDER');

export class ProviderError extends Error {
  constructor(provider: string, message: string, readonly retryable = true) {
    super(`[${provider}] ${message}`);
  }
}

export async function postJson(url: string, body: unknown, headers: Record<string, string>, provider: string, timeoutMs = 10_000) {
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'content-type': 'application/json', ...headers },
      body: JSON.stringify(body),
      signal: ctrl.signal,
    });
    const text = await res.text();
    let json: any;
    try {
      json = text ? JSON.parse(text) : {};
    } catch {
      json = { raw: text };
    }
    if (!res.ok) throw new ProviderError(provider, `HTTP ${res.status}: ${text.slice(0, 300)}`, res.status >= 500 || res.status === 429);
    return json;
  } finally {
    clearTimeout(t);
  }
}

/** Strip the leading + (most Indian providers want 91XXXXXXXXXX). */
export const digitsOnly = (e164: string) => e164.replace(/^\+/, '');
