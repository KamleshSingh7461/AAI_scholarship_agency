'use client';
/** Types and small pieces shared by the WhatsApp inbox screens (mirror notification-service/src/inbox.service.ts). */
import { useEffect, useState } from 'react';
import { AlertCircle, Check, CheckCheck, Clock } from 'lucide-react';
import { getAccessToken } from '@aci/web-shared';

export type ConvStatus = 'NEW' | 'OPEN' | 'WAITING' | 'RESOLVED';

export interface Conversation {
  id: string;
  phone: string;
  profileName: string | null;
  userId: string | null;
  status: ConvStatus;
  assigneeId: string | null;
  assigneeName: string | null;
  tags: string[];
  source: string;
  unreadCount: number;
  lastMessageAt: string;
  lastMessagePreview: string | null;
  lastDirection: 'IN' | 'OUT' | null;
  lastInboundAt: string | null;
  resolvedAt: string | null;
  createdAt: string;
  windowOpen: boolean;
  /** Auto-reply menu: BOT (it answers) or HUMAN (handed to the team / staff took over) */
  botMode: 'BOT' | 'HUMAN';
  botHandoverAt: string | null;
}

/** Tag the auto-reply puts on chats it handed to the team */
export const NEEDS_REPLY_TAG = 'needs-reply';

export interface ConversationDetail extends Conversation {
  windowClosesAt: string | null;
  optedOut: boolean;
  provider: string;
  /** The auto-reply menu is switched on (Admin → WhatsApp → Auto-reply) */
  botEnabled: boolean;
  contact: { name: string | null; sport: string | null; city: string | null; state: string | null; tags: string[]; source: string; note: string | null } | null;
}

export interface ListResponse {
  unread: Conversation[];
  items: Conversation[];
  total: number;
  unreadTotal: number;
}

export interface Counts {
  status: Record<ConvStatus, number>;
  mine: number;
  unassigned: number;
  unread: number;
  /** Chats the auto-reply handed to the team, not yet resolved */
  needsReply: number;
  tags: { value: string; count: number }[];
}

export interface Message {
  type: 'message';
  id: string;
  at: string;
  /** When we stored it (`at` is Meta's time for messages from the person) */
  receivedAt: string;
  direction: 'IN' | 'OUT';
  kind: string;
  body: string;
  mediaId: string | null;
  mediaMime: string | null;
  fileName: string | null;
  providerMessageId: string | null;
  replyToProviderId: string | null;
  status: string | null;
  error: string | null;
  templateName: string | null;
  sentByName: string | null;
  /** Sent by the auto-reply menu */
  auto: boolean;
}
export interface SystemMessage {
  type: 'system';
  id: string;
  at: string;
  templateKey: string;
  subject: string | null;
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

/** The newest message on screen, sent with every answer so that two people cannot answer the same question. */
export const newestMessage = (items: TimelineItem[] | undefined) =>
  (items ?? []).reduce<Message | undefined>((last, i) => (i.type === 'message' && (!last || i.receivedAt > last.receivedAt) ? i : last), undefined);

export interface Staff {
  id: string;
  fullName: string | null;
  phone: string;
  role: string;
}

export interface QuickReply {
  id: string;
  title: string;
  shortcut: string;
  body: string;
}

export interface AthleteCard {
  none?: true;
  profileId: string;
  userId: string;
  athleteCode: string | null;
  fullName: string | null;
  age: number | null;
  gender: string | null;
  email: string | null;
  city: string | null;
  state: string | null;
  primarySport: string | null;
  status: string;
  stage: string;
  stepsCompleted: number;
  stepsTotal: number;
  submittedAt: string | null;
  updatedAt: string;
}

export const STATUS: Record<ConvStatus, { label: string; tone: 'green' | 'blue' | 'amber' | 'gray' }> = {
  NEW: { label: 'New', tone: 'green' },
  OPEN: { label: 'Open', tone: 'blue' },
  WAITING: { label: 'Waiting on athlete', tone: 'amber' },
  RESOLVED: { label: 'Resolved', tone: 'gray' },
};

export const STAGE: Record<string, string> = {
  NOT_STARTED: 'Signed up, profile not started',
  IN_PROGRESS: 'Filling in profile',
  READY: 'Profile ready to submit',
  SUBMITTED: 'Profile submitted',
  CHANGES_REQUESTED: 'Changes requested',
  VERIFIED: 'Profile verified',
  REJECTED: 'Profile rejected',
};

export const displayName = (c: Pick<Conversation, 'profileName' | 'phone'>) => c.profileName?.trim() || prettyPhone(c.phone);

export function prettyPhone(p: string) {
  const m = /^\+91(\d{5})(\d{5})$/.exec(p);
  return m ? `+91 ${m[1]} ${m[2]}` : p;
}

/** "14:05" today, "Yesterday", weekday this week, else "3 Dec". */
export function listTime(iso: string, now = new Date()) {
  const d = new Date(iso);
  const day = (x: Date) => new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime();
  const diff = Math.round((day(now) - day(d)) / 86_400_000);
  if (diff === 0) return d.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', hour12: false });
  if (diff === 1) return 'Yesterday';
  if (diff < 7) return d.toLocaleDateString('en-IN', { weekday: 'short' });
  return d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', ...(d.getFullYear() !== now.getFullYear() ? { year: 'numeric' } : {}) });
}

export const bubbleTime = (iso: string) => new Date(iso).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', hour12: false });

export function dayLabel(iso: string, now = new Date()) {
  const d = new Date(iso);
  const t = listTime(iso, now);
  if (/^\d\d:\d\d$/.test(t)) return 'Today';
  if (t === 'Yesterday') return t;
  return d.toLocaleDateString('en-IN', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
}

/** WhatsApp-style ticks for our messages. */
export function Ticks({ status, error }: { status: string | null; error?: string | null }) {
  if (status === 'failed') return <AlertCircle className="size-3.5 text-red-600" aria-label={`Not delivered${error ? `: ${error}` : ''}`} />;
  if (status === 'read') return <CheckCheck className="size-4 text-sky-500" aria-label="Read" />;
  if (status === 'delivered') return <CheckCheck className="size-4 text-slate-400" aria-label="Delivered" />;
  if (status === 'sent' || status === 'accepted' || status === 'SENT') return <Check className="size-4 text-slate-400" aria-label="Sent" />;
  return <Clock className="size-3 text-slate-400" aria-label="Sending" />;
}

/** Photo / sticker / document the person sent, fetched with the staff login (Meta media needs our token). */
export function MediaPreview({ conversationId, m }: { conversationId: string; m: Message }) {
  const [url, setUrl] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const isImage = m.kind === 'image' || m.kind === 'sticker';
  const load = async (open: boolean) => {
    try {
      const res = await fetch(`/api/v1/notifications/whatsapp/inbox/${conversationId}/media/${m.id}`, {
        headers: { authorization: `Bearer ${getAccessToken() ?? ''}`, 'x-aci-client': 'web' },
        credentials: 'same-origin',
      });
      if (!res.ok) throw new Error((await res.json().catch(() => null))?.message ?? 'Could not open the attachment');
      const u = URL.createObjectURL(await res.blob());
      if (open) window.open(u, '_blank', 'noopener');
      else setUrl(u);
    } catch (e) {
      setErr((e as Error).message);
    }
  };
  useEffect(() => {
    if (isImage) void load(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [m.id]);
  useEffect(() => () => void (url && URL.revokeObjectURL(url)), [url]);
  if (err) return <p className="text-xs italic text-slate-500">{err}</p>;
  if (isImage)
    return url ? (
      // eslint-disable-next-line @next/next/no-img-element
      <img src={url} alt={m.body} className={m.kind === 'sticker' ? 'size-32 object-contain' : 'max-h-72 max-w-full rounded-md'} />
    ) : (
      <div className="h-32 w-48 animate-pulse rounded-md bg-slate-200" />
    );
  return (
    <button type="button" onClick={() => void load(true)} className="text-left text-sm font-semibold text-sky-700 underline underline-offset-2">
      Open {m.kind === 'audio' ? 'audio' : m.kind === 'video' ? 'video' : m.fileName ?? 'attachment'}
    </button>
  );
}
