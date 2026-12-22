import { BadRequestException, Inject, Injectable, Logger } from '@nestjs/common';
import { APP_CONFIG, AuditService, InternalHttpClient, type AuthUser } from '@aci/nest-common';
import type { NotificationConfig } from './config';
import { PrismaService } from './prisma.service';
import { optWord } from './campaign-templates';
import { parseInbound, preview, replyIdOf, SILENT_KINDS, windowOpen, type MetaInboundMessage } from './inbox.util';
import type { Ingested } from './inbox.service';
import { WHATSAPP_PROVIDER, type WhatsAppProvider } from './providers/provider.types';
import {
  ANSWER_BUTTONS,
  BOT_DEFAULTS,
  BOT_NAME,
  MAX_BOT_MESSAGES_PER_HOUR,
  NEEDS_REPLY_TAG,
  asText,
  buttonsMessage,
  classify,
  cleanTexts,
  fill,
  firstName,
  mergeTexts,
  nextOpening,
  openAnswer,
  supportOpen,
  welcomeMessage,
  type AnswerTopic,
  type BotAction,
  type BotTexts,
  type InteractiveMessage,
  type OpenProgram,
} from './bot-menu';
import type { WaConversation } from './generated/prisma';
import { RoutingService } from './routing.service';

export interface BotSettings {
  enabled: boolean;
  texts: BotTexts;
  saved: BotTexts;
  pushedAt: Date | null;
  updatedByName: string | null;
  updatedAt: Date | null;
}

/** One reply: an interactive message (list / buttons) or plain text. */
export type BotReply = { interactive: InteractiveMessage; text?: undefined } | { text: string; interactive?: undefined };

const CACHE_MS = 30_000;

/**
 * The WhatsApp auto-reply menu. Answers people who write to our number with a welcome and a list of topics (all
 * answers from bot-menu.ts, editable by super admins), and hands the chat to the staff inbox when they ask for the
 * team. It only ever answers a message the person just sent (inside WhatsApp's 24-hour window), stays quiet in chats
 * staff are handling, and can be switched off in Admin → WhatsApp → Auto-reply.
 */
@Injectable()
export class BotService {
  private readonly logger = new Logger(BotService.name);
  private cache: { at: number; value: BotSettings } | null = null;

  constructor(
    @Inject(APP_CONFIG) private readonly config: NotificationConfig,
    @Inject(WHATSAPP_PROVIDER) private readonly whatsapp: WhatsAppProvider,
    private readonly prisma: PrismaService,
    private readonly http: InternalHttpClient,
    private readonly audit: AuditService,
    private readonly routing: RoutingService,
  ) {}

  // ------------------------------------------------------------------ settings

  async settings(fresh = false): Promise<BotSettings> {
    if (!fresh && this.cache && Date.now() - this.cache.at < CACHE_MS) return this.cache.value;
    const row = await this.prisma.waBotSettings.findUnique({ where: { id: 'default' } });
    const saved = mergeTexts(row?.texts);
    const value: BotSettings = {
      enabled: row?.enabled ?? true,
      texts: saved,
      saved: Object.fromEntries(Object.entries(saved).filter(([k, v]) => v !== BOT_DEFAULTS[k])),
      pushedAt: row?.pushedAt ?? null,
      updatedByName: row?.updatedByName ?? null,
      updatedAt: row?.updatedAt ?? null,
    };
    this.cache = { at: Date.now(), value };
    return value;
  }

  async save(input: { enabled?: boolean; texts?: Record<string, string> }, u: AuthUser): Promise<BotSettings> {
    const before = await this.settings(true);
    const { texts, errors } = input.texts ? cleanTexts(input.texts) : { texts: before.saved, errors: [] };
    if (errors.length) throw new BadRequestException(errors.join('. '));
    const enabled = input.enabled ?? before.enabled;
    const data = { enabled, texts, updatedById: u.id, updatedByName: u.name ?? null };
    await this.prisma.waBotSettings.upsert({ where: { id: 'default' }, create: { id: 'default', ...data }, update: data });
    this.cache = null;
    await this.audit.log(u, {
      action: 'whatsapp.bot.update',
      entityType: 'WaBotSettings',
      entityId: 'default',
      before: { enabled: before.enabled, changed: Object.keys(before.saved) },
      after: { enabled, changed: Object.keys(texts) },
    });
    return this.settings(true);
  }

  async markPushed() {
    await this.prisma.waBotSettings.upsert({ where: { id: 'default' }, create: { id: 'default', pushedAt: new Date() }, update: { pushedAt: new Date() } });
    this.cache = null;
  }

  /** Links and words the texts fill in. */
  vars(profileName: string | null | undefined, texts: BotTexts): Record<string, string> {
    const site = this.config.publicWebUrl.replace(/\/$/, '');
    const student = this.config.studentWebUrl.replace(/\/$/, '');
    return { name: firstName(profileName), site, signup: `${student}/login?signup=1`, login: `${student}/login`, intake: texts.intake, hours: texts.hours };
  }

  // ------------------------------------------------------------------ building replies

  private async openPrograms(): Promise<OpenProgram[] | null> {
    return this.http.get<OpenProgram[]>('university', '/internal/programs/open').catch((err) => {
      this.logger.warn(`open programmes lookup failed: ${(err as Error).message}`);
      return null;
    });
  }

  /** The reply for an action (no sending). `programs` is the live catalogue for "Open scholarships". */
  async reply(action: BotAction, texts: BotTexts, vars: Record<string, string>, now = new Date()): Promise<BotReply | null> {
    switch (action.kind) {
      case 'welcome':
        return { interactive: welcomeMessage(texts, vars) };
      case 'answer':
        return { interactive: buttonsMessage(await this.answerText(action.topic, texts, vars), ANSWER_BUTTONS[action.topic], texts) };
      case 'fallback':
        return { interactive: buttonsMessage(fill(texts.fallback, vars), ANSWER_BUTTONS.fallback, texts) };
      case 'handover':
        return { text: fill(texts[supportOpen(now) ? 'handover.open' : 'handover.closed'], { ...vars, next: nextOpening(now) }) };
      default:
        return null;
    }
  }

  private async answerText(topic: AnswerTopic, texts: BotTexts, vars: Record<string, string>): Promise<string> {
    if (topic !== 'open') return fill(texts[topic], vars);
    const programs = await this.openPrograms();
    // Never claim "none open" when the catalogue could not be read
    if (!programs) return fill('*Open scholarships* 🎓\nSee every scholarship open now, what it covers and who can apply: {site}/scholarships', vars);
    return openAnswer(programs, texts, vars);
  }

  // ------------------------------------------------------------------ the webhook side

  /** Called by the webhook after the inbox stored the person's message. Never throws. */
  async handle(m: MetaInboundMessage, profileName: string | null, ingested: Ingested | null): Promise<void> {
    try {
      await this.run(m, profileName, ingested);
    } catch (err) {
      this.logger.warn(`auto-reply failed: ${(err as Error).message}`);
    }
  }

  private async run(m: MetaInboundMessage, profileName: string | null, ingested: Ingested | null, now = new Date()) {
    if (!ingested) return; // a retried webhook call: answered the first time
    if (!this.whatsapp.sendText && !this.whatsapp.sendInteractive) return;
    const s = await this.settings();
    if (!s.enabled) return;
    const p = parseInbound(m, now);
    // Only answer what was just sent: late webhook deliveries after the 24-hour window must not be answered
    if (!windowOpen(p.at, now)) return;
    const conv = await this.prisma.waConversation.findUnique({ where: { id: ingested.conversationId } });
    if (!conv) return;
    const vars = this.vars(profileName ?? conv.profileName, s.texts);

    // STOP / START (also Meta's "Stop promotions" button): the webhook already recorded it; confirm it
    const word = optWord(m.text?.body ?? m.button?.text ?? m.interactive?.button_reply?.title);
    if (word) {
      if (await this.guard(conv, now)) await this.send(conv, { text: fill(s.texts[word], vars) }, p);
      return;
    }

    // Staff are handling the chat (handed over, answered or assigned to someone): stay quiet until it is resolved
    if (conv.botMode !== 'BOT') return;

    const action = classify(
      {
        kind: p.kind,
        body: p.body,
        replyId: replyIdOf(m),
        first: !conv.botLastAt,
        idleHours: conv.botLastAt ? (now.getTime() - conv.botLastAt.getTime()) / 3_600_000 : Infinity,
        misses: conv.botMisses,
      },
      s.texts,
    );
    if (action.kind === 'none') {
      if (!SILENT_KINDS.has(p.kind)) await this.handled(conv);
      return;
    }
    if (!(await this.guard(conv, now))) return;
    const reply = await this.reply(action, s.texts, vars, now);
    if (!reply) return;
    const sent = await this.send(conv, reply, p);
    if (action.kind === 'handover') await this.handover(conv, action.reason, now);
    else if (sent) await this.prisma.waConversation.update({ where: { id: conv.id }, data: { botMisses: action.kind === 'fallback' ? { increment: 1 } : 0 } });
  }

  /** Loop guard: at most MAX_BOT_MESSAGES_PER_HOUR auto-replies per chat per hour (e.g. another bot writing to us). */
  private async guard(conv: WaConversation, now: Date): Promise<boolean> {
    const n = await this.prisma.waMessage.count({ where: { conversationId: conv.id, auto: true, createdAt: { gte: new Date(now.getTime() - 3_600_000) } } });
    if (n < MAX_BOT_MESSAGES_PER_HOUR) return true;
    this.logger.warn(`auto-reply paused for …${conv.phone.slice(-4)}: ${n} auto-replies in the last hour`);
    return false;
  }

  /** The bot answered the message, so it is not waiting for staff. */
  private async handled(conv: WaConversation) {
    await this.prisma.waConversation.updateMany({ where: { id: conv.id, unreadCount: { gt: 0 } }, data: { unreadCount: { decrement: 1 }, clearedAt: new Date() } });
  }

  /** Sends one auto-reply and keeps it in the inbox chat. */
  private async send(conv: WaConversation, reply: BotReply, inbound: { kind: string; providerMessageId: string | null }): Promise<boolean> {
    const body = reply.interactive ? asText(reply.interactive) : reply.text;
    const msg = await this.prisma.waMessage.create({
      data: { conversationId: conv.id, direction: 'OUT', kind: reply.interactive ? 'interactive' : 'text', body, status: 'queued', sentByName: BOT_NAME, auto: true },
    });
    try {
      const res =
        reply.interactive && this.whatsapp.sendInteractive
          ? await this.whatsapp.sendInteractive(conv.phone, reply.interactive)
          : await this.whatsapp.sendText!(conv.phone, body);
      await this.prisma.waMessage.update({ where: { id: msg.id }, data: { status: 'sent', providerMessageId: res.messageId ?? null } });
    } catch (err) {
      const error = (err as Error).message.slice(0, 500);
      this.logger.warn(`auto-reply to …${conv.phone.slice(-4)} failed: ${error}`);
      await this.prisma.waMessage.update({ where: { id: msg.id }, data: { status: 'failed', error } });
      return false;
    }
    const now = new Date();
    await this.prisma.waConversation.update({ where: { id: conv.id }, data: { lastMessageAt: now, lastMessagePreview: preview(body), lastDirection: 'OUT', botLastAt: now } });
    if (!SILENT_KINDS.has(inbound.kind)) await this.handled(conv);
    // Blue ticks for the person: their message was answered
    if (inbound.providerMessageId && this.whatsapp.markRead && !inbound.providerMessageId.startsWith('test.'))
      await this.whatsapp.markRead(inbound.providerMessageId).catch(() => null);
    return true;
  }

  /** The person asked for the team: the chat lands in the inbox as needing a reply and the bot stays quiet in it. */
  private async handover(conv: WaConversation, reason: string, now: Date) {
    const [fresh, last] = await Promise.all([
      this.prisma.waConversation.findUniqueOrThrow({ where: { id: conv.id } }),
      this.prisma.waMessage.findFirst({ where: { conversationId: conv.id, direction: 'IN' }, orderBy: { receivedAt: 'desc' }, select: { receivedAt: true } }),
    ]);
    await this.prisma.waConversation.update({
      where: { id: conv.id },
      data: {
        botMode: 'HUMAN',
        botHandoverAt: now,
        botMisses: 0,
        status: fresh.status === 'RESOLVED' || fresh.status === 'WAITING' ? 'NEW' : fresh.status,
        resolvedAt: null,
        tags: fresh.tags.includes(NEEDS_REPLY_TAG) ? fresh.tags : [...fresh.tags, NEEDS_REPLY_TAG],
        unreadCount: Math.max(fresh.unreadCount, 1),
        // The auto-reply only said that the team will answer: their message is still open
        ...(last && fresh.clearedAt && fresh.clearedAt >= last.receivedAt ? { clearedAt: new Date(last.receivedAt.getTime() - 1) } : {}),
      },
    });
    const outside = !supportOpen(now);
    await this.prisma.waConversationEvent.create({
      data: { conversationId: conv.id, kind: 'handover', body: `Needs a reply: ${reason}${outside ? ' (outside support hours)' : ''}`, data: { reason, outsideHours: outside }, actorName: BOT_NAME },
    });
    this.logger.log(`WhatsApp chat …${conv.phone.slice(-4)} handed to the team (${reason})`);
    // Round robin to the next available person in the enquiry rotation, who gets an email (when routing is on)
    await this.routing.onHandover(conv.id, reason, now);
  }

  // ------------------------------------------------------------------ admin

  /** Every reply with the current texts, for the admin preview (sample name, live catalogue). */
  async previews(texts: BotTexts, now = new Date()) {
    const vars = this.vars('Aarav Sharma', texts);
    const r = async (a: BotAction) => (await this.reply(a, texts, vars, now))!;
    const programs = await this.openPrograms();
    return {
      welcome: await r({ kind: 'welcome' }),
      how: await r({ kind: 'answer', topic: 'how' }),
      open: { interactive: buttonsMessage(programs ? openAnswer(programs, texts, vars) : fill(texts['open.none'], vars), ANSWER_BUTTONS.open, texts) },
      ...(programs?.some((p) => p.seatsLeft > 0) ? { openNone: { interactive: buttonsMessage(fill(texts['open.none'], vars), ANSWER_BUTTONS.open, texts) } } : {}),
      register: await r({ kind: 'answer', topic: 'register' }),
      fees: await r({ kind: 'answer', topic: 'fees' }),
      docs: await r({ kind: 'answer', topic: 'docs' }),
      status: await r({ kind: 'answer', topic: 'status' }),
      handoverOpen: { text: fill(texts['handover.open'], vars) },
      handoverClosed: { text: fill(texts['handover.closed'], { ...vars, next: nextOpening(now) }) },
      fallback: await r({ kind: 'fallback' }),
      stop: { text: fill(texts.stop, vars) },
      start: { text: fill(texts.start, vars) },
    };
  }

  /** What the bot would answer to a message (nothing is sent): the admin's "Try it" box. */
  async simulate(input: { text?: string; replyId?: string; first?: boolean; misses?: number }) {
    const s = await this.settings();
    const word = optWord(input.text);
    const vars = this.vars('Aarav Sharma', s.texts);
    if (word) return { action: { kind: 'opt', word }, reply: { text: fill(s.texts[word], vars) } };
    const action = classify({ kind: 'text', body: input.text ?? '', replyId: input.replyId ?? null, first: input.first ?? false, idleHours: 0, misses: input.misses ?? 0 }, s.texts);
    return { action, reply: await this.reply(action, s.texts, vars) };
  }

  /** Numbers for the settings page: auto-replies and handovers in the last 7 days. */
  async stats() {
    const since = new Date(Date.now() - 7 * 86_400_000);
    const [replies, chats, handovers, waiting] = await Promise.all([
      this.prisma.waMessage.count({ where: { auto: true, createdAt: { gte: since } } }),
      this.prisma.waMessage.groupBy({ by: ['conversationId'], where: { auto: true, createdAt: { gte: since } } }).then((r) => r.length),
      this.prisma.waConversationEvent.count({ where: { kind: 'handover', createdAt: { gte: since } } }),
      this.prisma.waConversation.count({ where: { tags: { has: NEEDS_REPLY_TAG }, status: { not: 'RESOLVED' } } }),
    ]);
    return { replies, chats, handovers, waiting };
  }

  logPush(u: AuthUser, result: unknown) {
    return this.audit.log(u, { action: 'whatsapp.bot.push', entityType: 'WaBotSettings', entityId: 'default', after: result as object });
  }
}
