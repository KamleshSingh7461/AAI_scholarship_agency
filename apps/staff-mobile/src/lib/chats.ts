import { normalizePhone } from '@aci/contracts';
import type { Tone } from './format';

/** WhatsApp chats, as answered by /notifications/whatsapp/inbox. */
export const INBOX = '/notifications/whatsapp/inbox';

export type ChatStatus = 'NEW' | 'OPEN' | 'WAITING' | 'RESOLVED';
export interface Chat {
  id: string;
  phone: string;
  profileName: string | null;
  status: ChatStatus;
  assigneeId: string | null;
  assigneeName: string | null;
  /** Not read by me */
  unreadCount: number;
  /** Their messages nobody has answered yet */
  unanswered: number;
  lastMessageAt: string;
  lastMessagePreview: string | null;
  lastDirection: 'IN' | 'OUT' | null;
  /** What they last wrote, when the chat waits for an answer but our auto-reply came after it */
  waitingText?: string | null;
  lastInboundAt: string | null;
  windowOpen: boolean;
  botMode: 'BOT' | 'HUMAN';
  tags: string[];
  /** website: they came from our website */
  source: string;
  createdAt: string;
}
export interface ChatDetail extends Chat {
  windowClosesAt: string | null;
  optedOut: boolean;
  /** The auto-reply is switched on for the company */
  botEnabled: boolean;
}
export interface ChatList {
  unread: Chat[];
  items: Chat[];
  total: number;
}
export interface ChatCounts {
  mine: number;
  unassigned: number;
  unanswered: number;
  unread: number;
  status: Record<ChatStatus, number>;
  tags: { value: string; count: number }[];
}
export interface Colleague {
  id: string;
  fullName: string | null;
  phone: string;
}
export interface Message {
  type: 'message';
  id: string;
  at: string;
  receivedAt: string;
  direction: 'IN' | 'OUT';
  kind: string;
  body: string;
  mediaId: string | null;
  mediaMime: string | null;
  fileName: string | null;
  templateName: string | null;
  providerMessageId: string | null;
  replyToProviderId: string | null;
  status: string | null;
  error: string | null;
  sentByName: string | null;
  auto: boolean;
}
export interface SystemMessage {
  type: 'system';
  id: string;
  at: string;
  body: string;
  status: string;
  deliveryStatus: string | null;
  deliveryError: string | null;
  campaignId: string | null;
  automationId: string | null;
}
export interface ChatEvent {
  type: 'event';
  id: string;
  at: string;
  kind: string;
  body: string | null;
  actorName: string | null;
}
export type TimelineItem = Message | SystemMessage | ChatEvent;

export interface QuickReply {
  id: string;
  title: string;
  shortcut: string;
  body: string;
}
export interface Template {
  name: string;
  category: string;
  header: { format: string; text: string | null; params: string[] } | null;
  body: string;
  bodyParams: string[];
  footer: string | null;
  buttons: { index: number; text: string; dynamic: boolean }[];
}

export const CHAT_STATUS: Record<ChatStatus, { label: string; tone: Tone }> = {
  NEW: { label: 'New', tone: 'green' },
  OPEN: { label: 'Open', tone: 'blue' },
  WAITING: { label: 'Waiting for them', tone: 'amber' },
  RESOLVED: { label: 'Closed', tone: 'gray' },
};

/** What the auto-reply puts on a chat it gave to the team, in plain words. */
export const tagName = (t: string) => (t === 'needs-reply' ? 'needs a reply' : t);
/** The person's own words as a tag: small letters, once. */
export const addTag = (tags: string[], text: string) => {
  const t = text.trim().toLowerCase();
  return !t || tags.includes(t) ? tags : [...tags, t];
};

export interface ChatFilter {
  status: ChatStatus | null;
  unread: boolean;
  tag: string | null;
  person: string | null;
}
export const NO_FILTER: ChatFilter = { status: null, unread: false, tag: null, person: null };
export const filterCount = (f: ChatFilter) => [f.status, f.unread, f.tag, f.person].filter(Boolean).length;
export const filterQuery = (f: ChatFilter): Record<string, string> => ({
  ...(f.status ? { status: f.status } : {}),
  ...(f.unread ? { unread: 'true' } : {}),
  ...(f.tag ? { tag: f.tag } : {}),
  ...(f.person ? { assignee: f.person } : {}),
});

/** How an attachment opens: a picture, pages, sound, or only its name (video, Word files). */
export function mediaKind(m: Pick<Message, 'kind' | 'mediaId' | 'mediaMime'>): 'picture' | 'pages' | 'voice' | 'other' | null {
  if (!m.mediaId) return null;
  if (m.kind === 'image' || m.kind === 'sticker' || m.mediaMime?.startsWith('image/')) return 'picture';
  if (m.mediaMime?.startsWith('application/pdf')) return 'pages';
  if (m.kind === 'audio' || m.mediaMime?.startsWith('audio/')) return 'voice';
  return 'other';
}

type Named = { profileName: string | null };
export const prettyPhone = (p: string | null | undefined) => (p ?? '').replace(/^\+91(\d{5})(\d{5})$/, '+91 $1 $2');
/** The mobile number in a search box, when somebody typed a whole one. */
export const newNumber = (q: string) => (/^\+?[\d\s-]+$/.test(q) && q.replace(/\D/g, '').length >= 10 ? normalizePhone(q) : null);
export const chatName = (c: Named & { phone: string }) => c.profileName?.trim() || prettyPhone(c.phone);
export const firstName = (c: Named) => (c.profileName ?? '').trim().split(/\s+/)[0] ?? '';
export const fillQuick = (body: string, c: Named) => body.replace(/\{\{\s*(first_)?name\s*\}\}/gi, () => firstName(c) || 'there');

/** The newest message on screen, sent with every answer so that two people cannot answer the same question. */
export const newestMessage = (items: TimelineItem[] | undefined) =>
  (items ?? []).reduce<Message | undefined>((last, i) => (i.type === 'message' && (!last || i.receivedAt > last.receivedAt) ? i : last), undefined);

export const fillTemplate = (text: string, keys: string[], values: string[]) => text.replace(/\{\{\s*(\w+)\s*\}\}/g, (m, k: string) => values[keys.indexOf(k)]?.trim() || m);

/** How long a normal reply is still possible, once less than 2 hours are left. */
export function closingSoon(closesAt: string | null, now: number): string | null {
  const min = closesAt ? Math.floor((new Date(closesAt).getTime() - now) / 60_000) : -1;
  if (min < 0 || min >= 120) return null;
  return min >= 60 ? `1 hour ${min - 60} minutes` : `${min} minutes`;
}

/** For a chat that waits for an answer: how long a normal reply is still possible, or that only a template is left. */
export function replyLimit(c: Pick<Chat, 'unanswered' | 'lastInboundAt' | 'status'>, now: number): string | null {
  if (!c.unanswered || !c.lastInboundAt || c.status === 'RESOLVED') return null;
  const closes = new Date(c.lastInboundAt).getTime() + 24 * 3_600_000;
  if (closes <= now) return 'Only a template now';
  const left = closingSoon(new Date(closes).toISOString(), now);
  return left && `${left} left`;
}

export const clock = (d: string) => new Date(d).toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit' });
export function dayLabel(d: string, now = new Date()): string {
  const day = (x: Date) => new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime();
  const n = Math.round((day(now) - day(new Date(d))) / 86_400_000);
  if (n === 0) return 'Today';
  if (n === 1) return 'Yesterday';
  return new Date(d).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
}
export const listTime = (d: string) => (dayLabel(d) === 'Today' ? clock(d) : dayLabel(d));
