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
  lastMessageAt: string;
  lastMessagePreview: string | null;
  lastDirection: 'IN' | 'OUT' | null;
  lastInboundAt: string | null;
  windowOpen: boolean;
  botMode: 'BOT' | 'HUMAN';
}
export interface ChatDetail extends Chat {
  windowClosesAt: string | null;
  optedOut: boolean;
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
  WAITING: { label: 'Answered', tone: 'gray' },
  RESOLVED: { label: 'Closed', tone: 'gray' },
};

type Named = { profileName: string | null };
export const prettyPhone = (p: string) => p.replace(/^\+91(\d{5})(\d{5})$/, '+91 $1 $2');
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

export const clock = (d: string) => new Date(d).toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit' });
export function dayLabel(d: string, now = new Date()): string {
  const day = (x: Date) => new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime();
  const n = Math.round((day(now) - day(new Date(d))) / 86_400_000);
  if (n === 0) return 'Today';
  if (n === 1) return 'Yesterday';
  return new Date(d).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
}
export const listTime = (d: string) => (dayLabel(d) === 'Today' ? clock(d) : dayLabel(d));
