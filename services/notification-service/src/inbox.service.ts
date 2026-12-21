import { BadRequestException, ConflictException, Inject, Injectable, Logger, NotFoundException } from '@nestjs/common';
import { can, maskPhone, normalizePhone } from '@aci/contracts';
import { APP_CONFIG, AuditService, InternalHttpClient, type AuthUser } from '@aci/nest-common';
import type { NotificationConfig } from './config';
import { PrismaService } from './prisma.service';
import { CampaignsService } from './campaigns.service';
import { buildComponents, checkParams, normalizeTags, renderText, type CampaignParams } from './campaign-templates';
import { WHATSAPP_PROVIDER, type WhatsAppProvider } from './providers/provider.types';
import {
  INBOX_STATUSES,
  SILENT_KINDS,
  fromWebsite,
  nextStatus,
  normalizeShortcut,
  parseInbound,
  preview,
  windowClosesAt,
  windowOpen,
  type InboxStatus,
  type MetaInboundMessage,
} from './inbox.util';
import { NEEDS_REPLY_TAG } from './bot-menu';
import type { Prisma, WaConversation, WaMessage } from './generated/prisma';
import { RoutingService } from './routing.service';

/** What ingest stored, for the auto-reply menu. */
export interface Ingested {
  conversationId: string;
  /** The chat did not exist before this message */
  created: boolean;
}

export interface InboxQuery {
  q?: string;
  /** NEW | OPEN | WAITING | RESOLVED, or "active" (everything not resolved) */
  status?: string;
  /** "me", "none" or a staff user id */
  assignee?: string;
  tag?: string;
  unread?: boolean;
  unanswered?: boolean;
  skip: number;
  pageSize: number;
}

export interface AthleteCard {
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

export interface TemplateReply {
  templateName: string;
  /** One value per body variable, in the template's order */
  body: string[];
  /** Text header variable */
  header?: string;
  /** https link for an image / video / document header */
  headerLink?: string;
  /** Dynamic URL buttons: the part after the template's base URL */
  buttons?: { index: number; value: string }[];
}

/** Sent with every answer, so that two people cannot answer the same question. */
export interface SendGuard {
  /** One per message, made by the phone or browser: a retry returns the first result */
  clientId?: string;
  /** The newest message the sender had on screen */
  seenId?: string;
}

const fromPerson = { direction: 'IN', kind: { notIn: [...SILENT_KINDS] } } satisfies Prisma.WaMessageWhereInput;
/** With the team (not the auto-reply), open, and the person wrote last. */
const UNANSWERED = { status: { not: 'RESOLVED' }, botMode: 'HUMAN', unreadCount: { gt: 0 } } satisfies Prisma.WaConversationWhereInput;
const MAX_TEXT = 4096;
const TIMELINE = 300;

/**
 * The staff WhatsApp inbox: stores what people write to our WhatsApp number, one chat per number, and lets super
 * admins and admins reply (free text inside WhatsApp's 24-hour window, an approved template outside it), assign,
 * tag, note and resolve chats. Every change is kept in the chat's history.
 */
@Injectable()
export class InboxService {
  private readonly logger = new Logger(InboxService.name);
  private readonly names = new Map<string, string>();

  constructor(
    @Inject(APP_CONFIG) private readonly config: NotificationConfig,
    @Inject(WHATSAPP_PROVIDER) private readonly whatsapp: WhatsAppProvider,
    private readonly prisma: PrismaService,
    private readonly http: InternalHttpClient,
    private readonly audit: AuditService,
    private readonly campaigns: CampaignsService,
    private readonly routing: RoutingService,
  ) {}

  private get onMeta() {
    return this.config.env.WHATSAPP_PROVIDER === 'meta';
  }

  // ------------------------------------------------------------------ webhook side

  /** Stores one inbound message from Meta's webhook. Retried webhook calls are ignored (same wamid): null then. */
  async ingest(m: MetaInboundMessage, profileName: string | null): Promise<Ingested | null> {
    const phone = normalizePhone(`+${String(m.from ?? '').replace(/\D/g, '')}`);
    if (!phone) return null;
    const p = parseInbound(m);
    if (p.providerMessageId && (await this.prisma.waMessage.findUnique({ where: { providerMessageId: p.providerMessageId }, select: { id: true } }))) return null;

    const existing = await this.prisma.waConversation.findUnique({ where: { phone } });
    const website = fromWebsite(p.body);
    const conv =
      existing ??
      (await this.prisma.waConversation
        .create({
          data: {
            phone,
            profileName: profileName?.slice(0, 120) ?? null,
            source: website ? 'website' : 'whatsapp',
            tags: website ? ['website'] : [],
            lastMessageAt: p.at,
          },
        })
        .catch(async () => this.prisma.waConversation.findUniqueOrThrow({ where: { phone } }))); // created by a parallel call
    if (!existing) await this.event(conv.id, 'created', website ? 'Chat started from the website' : 'Chat started on WhatsApp', null);

    try {
      await this.prisma.waMessage.create({
        data: {
          conversationId: conv.id,
          direction: 'IN',
          kind: p.kind,
          body: p.body.slice(0, MAX_TEXT * 2),
          mediaId: p.mediaId,
          mediaMime: p.mediaMime,
          fileName: p.fileName,
          providerMessageId: p.providerMessageId,
          replyToProviderId: p.replyToProviderId,
          createdAt: p.at,
        },
      });
    } catch (err) {
      if ((err as { code?: string }).code === 'P2002') return null; // the same message stored by a parallel retry
      throw err;
    }

    // A reaction (or Meta's "opened the chat" event) is not a new message to answer
    const counts = !SILENT_KINDS.has(p.kind);
    const reopen = conv.status === 'RESOLVED' && counts;
    const status: InboxStatus = reopen ? 'NEW' : conv.status === 'WAITING' && counts ? 'OPEN' : (conv.status as InboxStatus);
    const tags = website && existing && !conv.tags.includes('website') && reopen ? [...conv.tags, 'website'] : conv.tags;
    await this.prisma.waConversation.update({
      where: { id: conv.id },
      data: {
        status,
        tags,
        profileName: profileName ? profileName.slice(0, 120) : conv.profileName,
        ...(counts ? { unreadCount: { increment: 1 }, lastMessagePreview: preview(p.body), lastDirection: 'IN', lastMessageAt: p.at > conv.lastMessageAt ? p.at : conv.lastMessageAt } : {}),
        lastInboundAt: !conv.lastInboundAt || p.at > conv.lastInboundAt ? p.at : conv.lastInboundAt,
        ...(reopen ? { resolvedAt: null } : {}),
      },
    });
    if (reopen) await this.event(conv.id, 'reopened', conv.lastInboundAt ? 'The person wrote again' : 'The person replied for the first time', null);
    if (!conv.userId) await this.link(conv.id, phone).catch((err) => this.logger.warn(`inbox link failed: ${(err as Error).message}`));
    return { conversationId: conv.id, created: !existing };
  }

  /** A delivery receipt for one of our inbox replies; false when it is not an inbox message. */
  async receipt(s: { id: string; status: string; timestamp?: string; errors?: { code: number; title?: string; message?: string }[] }): Promise<boolean> {
    const msg = await this.prisma.waMessage.findUnique({ where: { providerMessageId: s.id } });
    if (!msg || msg.direction !== 'OUT') return false;
    const at = s.timestamp ? new Date(Number(s.timestamp) * 1000) : new Date();
    const err = s.errors?.[0];
    await this.prisma.waMessage.update({
      where: { id: msg.id },
      data: {
        status: nextStatus(msg.status, s.status),
        ...(s.status === 'delivered' && !msg.deliveredAt ? { deliveredAt: at } : {}),
        ...(s.status === 'read' ? { readAt: msg.readAt ?? at, deliveredAt: msg.deliveredAt ?? at } : {}),
        ...(s.status === 'failed' ? { error: err ? `${err.code} ${err.title ?? err.message ?? ''}`.slice(0, 500) : 'Not delivered' } : {}),
      },
    });
    return true;
  }

  /** Links the chat to the athlete account with this number (their login or WhatsApp number). */
  private async link(conversationId: string, phone: string): Promise<AthleteCard | null> {
    const users = await this.http.post<{ id: string; phone: string; role: string }[]>('auth', '/internal/users/by-phones', { phones: [phone] }).catch(() => []);
    const user = users.find((u) => u.role === 'ATHLETE') ?? null;
    const athlete = await this.http.post<AthleteCard | null>('athlete', '/internal/athletes/find', { phone, userId: user?.id }).catch(() => null);
    const userId = athlete?.userId ?? user?.id ?? null;
    if (!userId) return null;
    await this.prisma.waConversation.update({ where: { id: conversationId }, data: { userId } });
    await this.event(conversationId, 'linked', `Matched to ${athlete?.fullName ?? 'an athlete account'}`, null, { userId });
    return athlete;
  }

  // ------------------------------------------------------------------ reading

  private where(q: Omit<InboxQuery, 'skip' | 'pageSize'>, u: AuthUser): Prisma.WaConversationWhereInput {
    const text = (q.q ?? '').trim();
    const digits = text.replace(/\D/g, '');
    const and: Prisma.WaConversationWhereInput[] = [];
    if (text)
      and.push({
        OR: [
          { profileName: { contains: text, mode: 'insensitive' } },
          { lastMessagePreview: { contains: text, mode: 'insensitive' } },
          ...(digits.length >= 3 ? [{ phone: { contains: digits } }] : []),
        ],
      });
    if (q.status === 'active') and.push({ status: { not: 'RESOLVED' } });
    else if ((INBOX_STATUSES as readonly string[]).includes(q.status ?? '')) and.push({ status: q.status });
    if (q.assignee === 'me') and.push({ assigneeId: u.id });
    else if (q.assignee === 'none') and.push({ assigneeId: null });
    else if (q.assignee && /^[0-9a-f-]{36}$/i.test(q.assignee)) and.push({ assigneeId: q.assignee });
    const tag = normalizeTags([q.tag])[0];
    if (tag) and.push({ tags: { has: tag } });
    if (q.unanswered) and.push(UNANSWERED);
    return and.length ? { AND: and } : {};
  }

  /** Chats with messages this person has neither read nor seen answered, and how many. */
  private async unreadFor(u: AuthUser): Promise<Map<string, number>> {
    const rows = await this.prisma.$queryRaw<{ id: string; n: bigint }[]>`
      SELECT c."id", count(*) AS n FROM wa_conversations c
      JOIN wa_messages m ON m."conversationId" = c."id" AND m."direction" = 'IN' AND m."kind" <> ALL(${[...SILENT_KINDS]})
      LEFT JOIN wa_reads r ON r."conversationId" = c."id" AND r."userId" = ${u.id}::uuid
      WHERE c."unreadCount" > 0 AND m."receivedAt" > GREATEST(COALESCE(c."clearedAt", 'epoch'), COALESCE(r."readAt", 'epoch'))
      GROUP BY c."id"`;
    return new Map(rows.map((r) => [r.id, Number(r.n)]));
  }

  /** Chats with unread messages first (newest first), then the rest by last message. */
  async list(q: InboxQuery, u: AuthUser) {
    const mine = await this.unreadFor(u);
    const ids = [...mine.keys()];
    const where = this.where(q, u);
    const isUnread = { AND: [where, { id: { in: ids } }] };
    const isRead = { AND: [where, { id: { notIn: ids } }] };
    const [unread, items, total, unreadTotal] = await Promise.all([
      q.skip === 0 ? this.prisma.waConversation.findMany({ where: isUnread, orderBy: { lastMessageAt: 'desc' }, take: 200 }) : [],
      q.unread ? [] : this.prisma.waConversation.findMany({ where: isRead, orderBy: { lastMessageAt: 'desc' }, skip: q.skip, take: q.pageSize }),
      q.unread ? 0 : this.prisma.waConversation.count({ where: isRead }),
      this.prisma.waConversation.count({ where: isUnread }),
    ]);
    const now = new Date();
    const row = (c: WaConversation) => ({ ...c, unreadCount: mine.get(c.id) ?? 0, unanswered: c.unreadCount, windowOpen: windowOpen(c.lastInboundAt, now) });
    return { unread: unread.map(row), items: items.map(row), total, unreadTotal };
  }

  /** Numbers for the filter chips. */
  async counts(u: AuthUser) {
    const [byStatus, mine, unassigned, unread, unanswered, needsReply, tags] = await Promise.all([
      this.prisma.waConversation.groupBy({ by: ['status'], _count: { _all: true } }),
      this.prisma.waConversation.count({ where: { assigneeId: u.id, status: { not: 'RESOLVED' } } }),
      this.prisma.waConversation.count({ where: { assigneeId: null, status: { not: 'RESOLVED' } } }),
      this.unreadFor(u).then((m) => m.size),
      this.prisma.waConversation.count({ where: UNANSWERED }),
      this.prisma.waConversation.count({ where: { tags: { has: NEEDS_REPLY_TAG }, status: { not: 'RESOLVED' } } }),
      this.prisma.$queryRawUnsafe<{ tag: string; n: bigint }[]>(`SELECT unnest(tags) AS tag, count(*) AS n FROM wa_conversations GROUP BY 1 ORDER BY 2 DESC, 1 LIMIT 100`),
    ]);
    const status = Object.fromEntries(INBOX_STATUSES.map((s) => [s, byStatus.find((b) => b.status === s)?._count._all ?? 0]));
    return { status, mine, unassigned, unread, unanswered, needsReply, tags: tags.map((t) => ({ value: t.tag, count: Number(t.n) })) };
  }

  private async conversation(id: string) {
    const c = await this.prisma.waConversation.findUnique({ where: { id } });
    if (!c) throw new NotFoundException('Chat not found');
    return c;
  }

  async get(id: string, u: AuthUser) {
    const c = await this.conversation(id);
    const [contact, optOut, bot] = await Promise.all([
      this.prisma.waContact.findUnique({ where: { phone: c.phone } }),
      this.prisma.waOptOut.findUnique({ where: { phone: c.phone } }),
      this.prisma.waBotSettings.findUnique({ where: { id: 'default' }, select: { enabled: true } }),
    ]);
    const closes = windowClosesAt(c.lastInboundAt);
    const unreadCount = (await this.unreadFor(u)).get(id) ?? 0;
    return { ...c, unreadCount, windowOpen: !!closes, windowClosesAt: closes, contact, optedOut: !!optOut, provider: this.whatsapp.name, botEnabled: bot?.enabled ?? true };
  }

  /**
   * The chat as one timeline: messages both ways, the platform's own WhatsApp notifications to this number (login
   * codes are left out), and the chat's history (notes, status changes, assignments).
   */
  async timeline(id: string) {
    const c = await this.conversation(id);
    const [messages, system, events] = await Promise.all([
      this.prisma.waMessage.findMany({ where: { conversationId: id }, orderBy: { createdAt: 'desc' }, take: TIMELINE }),
      this.prisma.notificationLog.findMany({
        where: { channel: 'WHATSAPP', recipient: c.phone, templateKey: { not: 'otp' } },
        orderBy: { createdAt: 'desc' },
        take: 50,
        select: { id: true, templateKey: true, subject: true, body: true, status: true, deliveryStatus: true, deliveryError: true, createdAt: true, campaignId: true, automationId: true },
      }),
      this.prisma.waConversationEvent.findMany({ where: { conversationId: id }, orderBy: { createdAt: 'desc' }, take: 200 }),
    ]);
    const items = [
      ...messages.map((m) => ({ type: 'message' as const, at: m.createdAt, ...m })),
      ...system.map((s) => ({ type: 'system' as const, at: s.createdAt, ...s })),
      ...events.filter((e) => e.kind !== 'created').map((e) => ({ type: 'event' as const, at: e.createdAt, ...e })),
    ].sort((a, b) => a.at.getTime() - b.at.getTime());
    return { items, truncated: messages.length === TIMELINE };
  }

  /**
   * This person has read the chat up to `messageId` (or everything). Colleagues still see it as unread, and it stays on
   * the list of unanswered chats until somebody replies. The person gets blue ticks.
   */
  async seen(id: string, u: AuthUser, messageId?: string) {
    await this.conversation(id);
    const last = await this.prisma.waMessage.findFirst({ where: { conversationId: id, ...(messageId ? { id: messageId } : { direction: 'IN' }) }, orderBy: { receivedAt: 'desc' } });
    if (!last) return { ok: true };
    const key = { conversationId: id, userId: u.id };
    const before = await this.prisma.waRead.findUnique({ where: { conversationId_userId: key } });
    if (before && before.readAt >= last.receivedAt) return { ok: true };
    await this.prisma.waRead.upsert({ where: { conversationId_userId: key }, create: { ...key, readAt: last.receivedAt }, update: { readAt: last.receivedAt } });
    const read = await this.prisma.waMessage.findFirst({ where: { conversationId: id, direction: 'IN', providerMessageId: { not: null }, receivedAt: { lte: last.receivedAt } }, orderBy: { receivedAt: 'desc' } });
    if (read?.providerMessageId && this.whatsapp.markRead && !read.providerMessageId.startsWith('test.'))
      await this.whatsapp.markRead(read.providerMessageId).catch((err) => this.logger.warn(`mark read failed: ${(err as Error).message}`));
    return { ok: true };
  }

  /** The athlete's card beside the chat. Support agents get the basics only: no email, birth date or gender. */
  async athlete(id: string, u: AuthUser): Promise<Partial<AthleteCard> | null> {
    const c = await this.conversation(id);
    const found = await this.http.post<AthleteCard | null>('athlete', '/internal/athletes/find', { phone: c.phone, userId: c.userId ?? undefined }).catch((err) => {
      this.logger.warn(`athlete lookup failed: ${(err as Error).message}`);
      return null;
    });
    if (found && found.userId !== c.userId) {
      await this.prisma.waConversation.update({ where: { id }, data: { userId: found.userId } });
      await this.event(id, 'linked', `Matched to ${found.fullName ?? 'an athlete account'}`, null, { userId: found.userId });
    }
    if (!found) return null;
    const { profileId, userId, athleteCode, fullName, city, state, primarySport, status, stage, stepsCompleted, stepsTotal, submittedAt, updatedAt } = found;
    const card = { profileId, userId, athleteCode, fullName, city, state, primarySport, status, stage, stepsCompleted, stepsTotal, submittedAt, updatedAt };
    return can(u, 'athletes.profile') ? { ...card, age: found.age, gender: found.gender, email: found.email } : card;
  }

  templates() {
    return this.campaigns.templates(false);
  }

  async staff() {
    return this.http.get<{ id: string; fullName: string | null; phone: string; role: string; email: string | null }[]>('auth', '/internal/users/staff');
  }

  // ------------------------------------------------------------------ replying

  private async staffName(u: AuthUser): Promise<string> {
    if (u.name) return u.name;
    const cached = this.names.get(u.id);
    if (cached) return cached;
    const user = await this.http.get<{ fullName?: string | null }>('auth', `/internal/users/${u.id}`).catch(() => null);
    const name = user?.fullName || `Staff …${u.phone.slice(-4)}`;
    this.names.set(u.id, name);
    return name;
  }

  /** The message this phone or browser already sent with the same id, if it is retrying. */
  private async sentBefore(id: string, guard: SendGuard, u: AuthUser): Promise<WaMessage | null> {
    if (!guard.clientId) return null;
    const m = await this.prisma.waMessage.findUnique({ where: { clientId: guard.clientId } });
    if (m && (m.conversationId !== id || m.sentById !== u.id)) throw new BadRequestException('Send it again');
    return m;
  }

  /**
   * Makes the sender the one who has this chat, before anything is sent. Refused when a colleague has it, or answered
   * after the last message the sender had on screen.
   */
  private async claim(c: WaConversation, guard: SendGuard, u: AuthUser, name: string) {
    const { count } = await this.prisma.waConversation.updateMany({ where: { id: c.id, OR: [{ assigneeId: null }, { assigneeId: u.id }] }, data: { assigneeId: u.id, assigneeName: name } });
    if (!count) {
      const who = (await this.conversation(c.id)).assigneeName ?? 'A colleague';
      throw new ConflictException({ message: `${who} is answering this chat. Take it over first if you want to answer.`, code: 'CHAT_TAKEN' });
    }
    if (c.assigneeId !== u.id) await this.event(c.id, 'assign', `Assigned to ${name}`, u, { from: c.assigneeId, to: u.id, auto: true }, name);
    const seen = guard.seenId ? await this.prisma.waMessage.findFirst({ where: { id: guard.seenId, conversationId: c.id } }) : null;
    if (!seen) return;
    const newer = await this.prisma.waMessage.findFirst({ where: { conversationId: c.id, direction: 'OUT', auto: false, status: { not: 'failed' }, sentById: { not: u.id }, receivedAt: { gt: seen.receivedAt } } });
    if (newer) throw new ConflictException({ message: `${newer.sentByName ?? 'A colleague'} has just answered. Read it before you send yours.`, code: 'CHAT_CHANGED' });
  }

  /** Stores the outgoing message; null when the same one was stored by a parallel retry. */
  private async store(data: Prisma.WaMessageUncheckedCreateInput): Promise<WaMessage | null> {
    try {
      return await this.prisma.waMessage.create({ data });
    } catch (err) {
      if ((err as { code?: string }).code === 'P2002' && data.clientId) return null;
      throw err;
    }
  }

  /**
   * After staff answer: what the sender had on screen counts as answered, messages that arrived while they typed do
   * not. The auto-reply menu stays quiet in the chat until it is resolved.
   */
  private async afterReply(c: WaConversation, text: string, guard: SendGuard, u: AuthUser, name: string) {
    const seen = guard.seenId ? await this.prisma.waMessage.findFirst({ where: { id: guard.seenId, conversationId: c.id } }) : null;
    const clearedAt = new Date(Math.max(seen?.receivedAt.getTime() ?? Date.now(), c.clearedAt?.getTime() ?? 0));
    const open = await this.prisma.waMessage.count({ where: { conversationId: c.id, ...fromPerson, receivedAt: { gt: clearedAt } } });
    const status = open ? 'OPEN' : 'WAITING';
    await this.prisma.waConversation.update({
      where: { id: c.id },
      data: {
        botMode: 'HUMAN',
        tags: c.tags.filter((t) => t !== NEEDS_REPLY_TAG),
        lastMessageAt: new Date(),
        lastMessagePreview: preview(text),
        lastDirection: 'OUT',
        unreadCount: open,
        clearedAt,
        status,
        resolvedAt: null,
      },
    });
    if (c.status !== status) await this.event(c.id, 'status', STATUS_TEXT[status], u, { from: c.status, to: status, auto: true }, name);
  }

  /** A free-form reply. Only allowed within 24 hours of the person's last message (WhatsApp's rule). */
  async reply(id: string, body: string, replyTo: string | undefined, u: AuthUser, guard: SendGuard = {}) {
    const text = String(body ?? '').trim();
    if (!text) throw new BadRequestException('Type a message');
    if (text.length > MAX_TEXT) throw new BadRequestException(`A WhatsApp message can be at most ${MAX_TEXT} characters`);
    const again = await this.sentBefore(id, guard, u);
    if (again) return again;
    const c = await this.conversation(id);
    if (!windowOpen(c.lastInboundAt))
      throw new BadRequestException('More than 24 hours have passed since their last message. WhatsApp only allows an approved template now.');
    if (!this.whatsapp.sendText) throw new BadRequestException(`The WhatsApp provider (${this.whatsapp.name}) cannot send replies`);
    const name = await this.staffName(u);
    await this.claim(c, guard, u, name);
    const quoted = replyTo ? await this.prisma.waMessage.findFirst({ where: { id: replyTo, conversationId: id } }) : null;
    const msg = await this.store({ conversationId: id, direction: 'OUT', kind: 'text', body: text, status: 'queued', sentById: u.id, sentByName: name, replyToProviderId: quoted?.providerMessageId ?? null, clientId: guard.clientId });
    if (!msg) return this.sentBefore(id, guard, u);
    const sent = await this.deliver(msg.id, () => this.whatsapp.sendText!(c.phone, text, { replyTo: quoted?.providerMessageId ?? undefined }));
    if (sent.status !== 'failed') await this.afterReply(c, text, guard, u, name);
    await this.audit.log(u, { action: 'whatsapp.inbox.reply', entityType: 'WaConversation', entityId: id, after: { to: maskPhone(c.phone), status: sent.status } });
    return sent;
  }

  /** An approved template: the only way to write first, or after the 24-hour window has closed. */
  async replyTemplate(id: string, input: TemplateReply, u: AuthUser, guard: SendGuard = {}) {
    const again = await this.sentBefore(id, guard, u);
    if (again) return again;
    const c = await this.conversation(id);
    const t = await this.campaigns.template(String(input?.templateName ?? ''));
    if (t.localSample && this.onMeta) throw new BadRequestException('Pick a template approved by Meta');
    if (t.category === 'MARKETING' && (await this.prisma.waOptOut.findUnique({ where: { phone: c.phone } })))
      throw new BadRequestException('This number opted out of marketing messages. Use a utility template.');
    const p: CampaignParams = {
      body: (input.body ?? []).map((text) => ({ kind: 'fixed' as const, text: String(text ?? '') })),
      buttons: (input.buttons ?? []).map((b) => ({ index: Number(b.index), value: String(b.value ?? ''), utm: false })),
      ...(t.header?.format === 'TEXT' && t.header.params.length ? { header: { kind: 'text' as const, value: { kind: 'fixed' as const, text: String(input.header ?? '') } } } : {}),
      ...(t.header && ['IMAGE', 'VIDEO', 'DOCUMENT'].includes(t.header.format) ? { header: { kind: 'media' as const, link: String(input.headerLink ?? '') } } : {}),
    };
    const errs = checkParams(t, p);
    if (errs.length) throw new BadRequestException(errs.join('. '));
    const r = { phone: c.phone };
    const components = buildComponents(t, p, r, 'inbox');
    const text = renderText(t, p, r, 'inbox');
    const name = await this.staffName(u);
    await this.claim(c, guard, u, name);
    const msg = await this.store({ conversationId: id, direction: 'OUT', kind: 'template', body: text, templateName: t.name, status: 'queued', sentById: u.id, sentByName: name, clientId: guard.clientId });
    if (!msg) return this.sentBefore(id, guard, u);
    const sent = await this.deliver(msg.id, () =>
      this.whatsapp.sendTemplate ? this.whatsapp.sendTemplate(c.phone, t.name, components) : this.whatsapp.send(c.phone, text, { template: t.name, params: input.body }),
    );
    if (sent.status !== 'failed') await this.afterReply(c, text, guard, u, name);
    await this.audit.log(u, { action: 'whatsapp.inbox.template', entityType: 'WaConversation', entityId: id, after: { to: maskPhone(c.phone), template: t.name, status: sent.status } });
    return sent;
  }

  private async deliver(messageId: string, send: () => Promise<{ provider: string; messageId?: string }>) {
    try {
      const res = await send();
      return await this.prisma.waMessage.update({ where: { id: messageId }, data: { status: 'sent', providerMessageId: res.messageId ?? null, error: null } });
    } catch (err) {
      const error = (err as Error).message.slice(0, 500);
      this.logger.warn(`inbox send failed: ${error}`);
      return this.prisma.waMessage.update({ where: { id: messageId }, data: { status: 'failed', error } });
    }
  }

  /** Staff start a chat with a number (it opens with a template, since the person has not written). */
  async start(rawPhone: string, u: AuthUser) {
    const phone = normalizePhone(rawPhone ?? '');
    if (!phone) throw new BadRequestException('Enter a valid mobile number');
    const existing = await this.prisma.waConversation.findUnique({ where: { phone } });
    if (existing) return existing;
    const contact = await this.prisma.waContact.findUnique({ where: { phone } });
    const c = await this.prisma.waConversation.create({ data: { phone, profileName: contact?.name ?? null, source: 'staff', status: 'OPEN', lastMessageAt: new Date() } });
    await this.event(c.id, 'created', 'Chat started by staff', u);
    await this.link(c.id, phone).catch(() => null);
    return c;
  }

  // ------------------------------------------------------------------ workflow

  private async event(conversationId: string, kind: string, body: string | null, u: AuthUser | null, data?: object, actorName?: string) {
    await this.prisma.waConversationEvent.create({
      data: { conversationId, kind, body, data: (data ?? undefined) as Prisma.InputJsonValue | undefined, actorId: u?.id ?? null, actorName: u ? (actorName ?? (await this.staffName(u))) : null },
    });
  }

  async setStatus(id: string, status: string, u: AuthUser) {
    if (!(INBOX_STATUSES as readonly string[]).includes(status)) throw new BadRequestException('Unknown status');
    const c = await this.conversation(id);
    if (c.status === status) return this.get(id, u);
    // Resolving a chat gives it back to the auto-reply menu (it greets the person's next message afresh)
    const resolved = status === 'RESOLVED' ? { unreadCount: 0, clearedAt: new Date(), botMode: 'BOT', botMisses: 0, botLastAt: null, tags: c.tags.filter((t) => t !== NEEDS_REPLY_TAG) } : {};
    await this.prisma.waConversation.update({ where: { id }, data: { status, resolvedAt: status === 'RESOLVED' ? new Date() : null, ...resolved } });
    await this.event(id, 'status', STATUS_TEXT[status as InboxStatus], u, { from: c.status, to: status });
    // The enquiry is closed: if the person writes again, that is a new enquiry with a new email thread
    if (status === 'RESOLVED') await this.routing.onResolved(id);
    await this.audit.log(u, { action: 'whatsapp.inbox.status', entityType: 'WaConversation', entityId: id, before: { status: c.status }, after: { status } });
    return this.get(id, u);
  }

  async assign(id: string, assigneeId: string | null, u: AuthUser) {
    const c = await this.conversation(id);
    let name: string | null = null;
    if (assigneeId) {
      const staff = (await this.staff()).find((s) => s.id === assigneeId);
      if (!staff) throw new BadRequestException('Choose someone who can use the WhatsApp inbox');
      name = staff.fullName || `Staff …${staff.phone.slice(-4)}`;
    }
    if (c.assigneeId === assigneeId) return this.get(id, u);
    const { count } = await this.prisma.waConversation.updateMany({
      where: { id, assigneeId: c.assigneeId },
      data: { assigneeId, assigneeName: name, ...(c.status === 'NEW' && assigneeId ? { status: 'OPEN' } : {}), ...(assigneeId ? { botMode: 'HUMAN' } : {}) },
    });
    if (!count) throw new ConflictException({ message: 'Somebody else changed this chat a moment ago. Look again.', code: 'CHAT_CHANGED' });
    await this.event(id, 'assign', assigneeId ? `Assigned to ${name}` : 'Unassigned', u, { from: c.assigneeId, to: assigneeId });
    // With enquiry routing on, the new assignee gets the enquiry's email thread
    await this.routing.onAssigned(c, assigneeId, name, u, await this.staffName(u));
    await this.audit.log(u, { action: 'whatsapp.inbox.assign', entityType: 'WaConversation', entityId: id, before: { assigneeId: c.assigneeId }, after: { assigneeId } });
    return this.get(id, u);
  }

  /** Sets the chat's tags; they are copied onto the WhatsApp contact so campaigns and automations can use them. */
  async setTags(id: string, raw: string[], u: AuthUser) {
    const c = await this.conversation(id);
    const tags = normalizeTags(raw);
    const added = tags.filter((t) => !c.tags.includes(t));
    const removed = c.tags.filter((t) => !tags.includes(t));
    if (!added.length && !removed.length) return this.get(id, u);
    await this.prisma.waConversation.update({ where: { id }, data: { tags } });
    const contact = await this.prisma.waContact.findUnique({ where: { phone: c.phone } });
    if (contact) await this.prisma.waContact.update({ where: { phone: c.phone }, data: { tags: [...new Set([...contact.tags.filter((t) => !removed.includes(t)), ...added])] } });
    else if (added.length) await this.prisma.waContact.create({ data: { phone: c.phone, name: c.profileName, source: 'reply', tags: added, userId: c.userId, lastInboundAt: c.lastInboundAt } }).catch(() => null);
    const parts = [added.length ? `added ${added.join(', ')}` : '', removed.length ? `removed ${removed.join(', ')}` : ''].filter(Boolean).join('; ');
    await this.event(id, 'tags', `Tags ${parts}`, u, { added, removed });
    return this.get(id, u);
  }

  /** An internal note: seen by staff only, never sent on WhatsApp. */
  async note(id: string, body: string, u: AuthUser) {
    const text = String(body ?? '').trim();
    if (!text) throw new BadRequestException('Write a note');
    if (text.length > 2000) throw new BadRequestException('Keep notes under 2,000 characters');
    await this.conversation(id);
    await this.event(id, 'note', text, u);
    return { ok: true };
  }

  /** Staff pause the auto-reply menu in this chat (they answer), or hand the chat back to it. */
  async setBot(id: string, on: boolean, u: AuthUser) {
    const c = await this.conversation(id);
    if ((c.botMode === 'BOT') === on) return this.get(id, u);
    await this.prisma.waConversation.update({
      where: { id },
      data: on ? { botMode: 'BOT', botMisses: 0, botLastAt: null, tags: c.tags.filter((t) => t !== NEEDS_REPLY_TAG) } : { botMode: 'HUMAN' },
    });
    await this.event(id, 'bot', on ? 'Handed back to the auto-reply menu' : 'Auto-reply paused in this chat', u, { on });
    await this.audit.log(u, { action: 'whatsapp.inbox.bot', entityType: 'WaConversation', entityId: id, after: { on } });
    return this.get(id, u);
  }

  async history(id: string) {
    await this.conversation(id);
    return this.prisma.waConversationEvent.findMany({ where: { conversationId: id }, orderBy: { createdAt: 'desc' }, take: 500 });
  }

  /** An attachment the person sent, fetched from Meta on demand. */
  async media(id: string, messageId: string, u: AuthUser) {
    const m = await this.prisma.waMessage.findFirst({ where: { id: messageId, conversationId: id } });
    if (!m?.mediaId) throw new NotFoundException('No attachment');
    if (!this.whatsapp.downloadMedia) throw new BadRequestException('Attachments can only be opened when the server is connected to Meta');
    const file = await this.whatsapp.downloadMedia(m.mediaId);
    await this.audit.log(u, { action: 'whatsapp.inbox.attachment', entityType: 'WaMessage', entityId: messageId, after: { conversationId: id, kind: m.kind } });
    return { ...file, fileName: m.fileName ?? `whatsapp-${m.kind}` };
  }

  // ------------------------------------------------------------------ quick replies

  quickReplies() {
    return this.prisma.waQuickReply.findMany({ orderBy: { title: 'asc' } });
  }

  async saveQuickReply(id: string | null, input: { title: string; shortcut: string; body: string }, u: AuthUser) {
    const shortcut = normalizeShortcut(input?.shortcut);
    const title = String(input?.title ?? '').trim().slice(0, 80);
    const body = String(input?.body ?? '').trim();
    if (!title || !shortcut || !body) throw new BadRequestException('Give the quick reply a title, a shortcut and a message');
    if (body.length > MAX_TEXT) throw new BadRequestException(`At most ${MAX_TEXT} characters`);
    const clash = await this.prisma.waQuickReply.findUnique({ where: { shortcut } });
    if (clash && clash.id !== id) throw new BadRequestException(`/${shortcut} is already used by "${clash.title}"`);
    const row = id
      ? await this.prisma.waQuickReply.update({ where: { id }, data: { title, shortcut, body } })
      : await this.prisma.waQuickReply.create({ data: { title, shortcut, body, createdById: u.id } });
    await this.audit.log(u, { action: id ? 'whatsapp.quick_reply.update' : 'whatsapp.quick_reply.create', entityType: 'WaQuickReply', entityId: row.id, after: { shortcut } });
    return row;
  }

  async deleteQuickReply(id: string, u: AuthUser) {
    await this.prisma.waQuickReply.deleteMany({ where: { id } });
    await this.audit.log(u, { action: 'whatsapp.quick_reply.delete', entityType: 'WaQuickReply', entityId: id });
    return { ok: true };
  }
}

const STATUS_TEXT: Record<InboxStatus, string> = {
  NEW: 'Marked as new',
  OPEN: 'Marked as open',
  WAITING: 'Waiting on the athlete',
  RESOLVED: 'Resolved',
};
