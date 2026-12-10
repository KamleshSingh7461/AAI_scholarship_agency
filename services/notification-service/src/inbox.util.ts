/**
 * WhatsApp inbox helpers with no I/O (unit tested): reading Meta's inbound message shapes, the 24-hour customer
 * service window, and recognising chats that started from the website's "Talk to a person" button.
 */

export const INBOX_STATUSES = ['NEW', 'OPEN', 'WAITING', 'RESOLVED'] as const;
export type InboxStatus = (typeof INBOX_STATUSES)[number];

/** WhatsApp allows free-form replies for 24 hours after the person's last message; after that only templates. */
export const SESSION_WINDOW_MS = 24 * 60 * 60 * 1000;

export function windowOpen(lastInboundAt: Date | string | null | undefined, now = new Date()): boolean {
  if (!lastInboundAt) return false;
  const t = new Date(lastInboundAt).getTime();
  return Number.isFinite(t) && now.getTime() - t < SESSION_WINDOW_MS;
}

/** When the free-form reply window closes (null when it is closed already). */
export function windowClosesAt(lastInboundAt: Date | string | null | undefined, now = new Date()): Date | null {
  if (!windowOpen(lastInboundAt, now)) return null;
  return new Date(new Date(lastInboundAt!).getTime() + SESSION_WINDOW_MS);
}

/**
 * The message the website's WhatsApp button fills in (wa.me/<number>?text=...). Kept in sync with
 * apps/web-public (WEBSITE_WA_TEXT); the inbox tags chats starting with it "website".
 */
export const WEBSITE_WA_TEXT = 'Hi Alumni Connect India, I found you on your website and would like to talk to a person.';

/** True when the first message looks like the website's pre-filled one (people often edit or shorten it). */
export function fromWebsite(text: string | null | undefined): boolean {
  const t = (text ?? '').toLowerCase().replace(/\s+/g, ' ');
  if (!t) return false;
  return /\b(on|from|via|through) (your|the) (website|site|web ?site)\b/.test(t) || t.includes('talk to a person') || t.includes('interested.alumniindia.com');
}

export interface MetaInboundMessage {
  id?: string;
  from?: string;
  timestamp?: string;
  type?: string;
  context?: { id?: string };
  text?: { body?: string };
  button?: { text?: string; payload?: string };
  interactive?: { type?: string; button_reply?: { id?: string; title?: string }; list_reply?: { id?: string; title?: string; description?: string } };
  image?: { id?: string; mime_type?: string; caption?: string };
  video?: { id?: string; mime_type?: string; caption?: string };
  audio?: { id?: string; mime_type?: string; voice?: boolean };
  document?: { id?: string; mime_type?: string; caption?: string; filename?: string };
  sticker?: { id?: string; mime_type?: string };
  location?: { latitude?: number; longitude?: number; name?: string; address?: string };
  contacts?: { name?: { formatted_name?: string }; phones?: { phone?: string }[] }[];
  reaction?: { message_id?: string; emoji?: string };
  errors?: { code?: number; title?: string }[];
}

export interface ParsedInbound {
  providerMessageId: string | null;
  kind: string;
  body: string;
  mediaId: string | null;
  mediaMime: string | null;
  fileName: string | null;
  replyToProviderId: string | null;
  at: Date;
}

/** One inbound Meta message as the inbox stores it. `body` is always readable text (a caption or a description). */
/** Kinds that are not a new message to answer: they do not count as unread or move the chat up the list. */
export const SILENT_KINDS = new Set(['reaction', 'request_welcome']);

/** Id of the menu row or reply button the person tapped (interactive replies), else null. */
export function replyIdOf(m: MetaInboundMessage): string | null {
  return m.interactive?.button_reply?.id ?? m.interactive?.list_reply?.id ?? m.button?.payload ?? null;
}

export function parseInbound(m: MetaInboundMessage, now = new Date()): ParsedInbound {
  const ts = Number(m.timestamp);
  const at = Number.isFinite(ts) && ts > 0 ? new Date(ts * 1000) : now;
  const base = { providerMessageId: m.id ? String(m.id) : null, replyToProviderId: m.context?.id ? String(m.context.id) : null, at, mediaId: null, mediaMime: null, fileName: null };
  const type = String(m.type ?? 'unsupported');
  const media = (kind: string, o: { id?: string; mime_type?: string; caption?: string; filename?: string } | undefined, label: string) => ({
    ...base,
    kind,
    body: (o?.caption ?? '').trim() || (o?.filename ? `${label}: ${o.filename}` : label),
    mediaId: o?.id ? String(o.id) : null,
    mediaMime: o?.mime_type ?? null,
    fileName: o?.filename ?? null,
  });
  switch (type) {
    case 'text':
      return { ...base, kind: 'text', body: String(m.text?.body ?? '') };
    case 'button':
      return { ...base, kind: 'button', body: String(m.button?.text ?? m.button?.payload ?? '') };
    case 'interactive': {
      const r = m.interactive?.button_reply ?? m.interactive?.list_reply;
      return { ...base, kind: 'interactive', body: String(r?.title ?? '') };
    }
    case 'image':
      return media('image', m.image, 'Photo');
    case 'video':
      return media('video', m.video, 'Video');
    case 'audio':
      return media('audio', m.audio, m.audio?.voice ? 'Voice message' : 'Audio');
    case 'document':
      return media('document', m.document, 'Document');
    case 'sticker':
      return media('sticker', m.sticker, 'Sticker');
    case 'location': {
      const l = m.location ?? {};
      const where = [l.name, l.address].filter(Boolean).join(', ');
      return { ...base, kind: 'location', body: `Location: ${where || `${l.latitude}, ${l.longitude}`}${l.latitude != null ? `\nhttps://maps.google.com/?q=${l.latitude},${l.longitude}` : ''}` };
    }
    case 'contacts':
      return {
        ...base,
        kind: 'contacts',
        body: `Shared contact: ${(m.contacts ?? []).map((c) => [c.name?.formatted_name, ...(c.phones ?? []).map((p) => p.phone)].filter(Boolean).join(' ')).join('; ')}`,
      };
    case 'request_welcome':
      // Meta's welcome-message event: the person opened the chat for the first time (no message typed yet)
      return { ...base, kind: 'request_welcome', body: 'Opened the chat' };
    case 'reaction':
      return { ...base, kind: 'reaction', body: m.reaction?.emoji ? `Reacted ${m.reaction.emoji}` : 'Removed a reaction', replyToProviderId: m.reaction?.message_id ?? base.replyToProviderId };
    default:
      return { ...base, kind: 'unsupported', body: `[${type} message — open WhatsApp on the phone to see it]` };
  }
}

/** A short single-line preview for the conversation list. */
export function preview(text: string, max = 90): string {
  const s = text.replace(/\s+/g, ' ').trim();
  return s.length > max ? `${s.slice(0, max - 1)}…` : s;
}

/** Lower-case shortcut: letters, digits and dashes. */
export function normalizeShortcut(s: unknown): string | null {
  const v = String(s ?? '')
    .trim()
    .toLowerCase()
    .replace(/^\/+/, '')
    .replace(/[^a-z0-9-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 30);
  return v || null;
}

const RANK: Record<string, number> = { queued: 0, sent: 1, delivered: 2, read: 3, failed: 4 };
/** Receipts arrive out of order: never move a message's ticks backwards (failed always wins). */
export function nextStatus(current: string | null | undefined, incoming: string): string {
  if (incoming === 'failed') return 'failed';
  return (RANK[current ?? ''] ?? -1) > (RANK[incoming] ?? -1) ? (current as string) : incoming;
}
