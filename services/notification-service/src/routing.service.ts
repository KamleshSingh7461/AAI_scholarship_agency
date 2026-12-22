import { BadRequestException, Inject, Injectable, Logger, type OnApplicationBootstrap, type OnApplicationShutdown } from '@nestjs/common';
import { Events, type StaffAccessEndedEvent } from '@aci/contracts';
import { APP_CONFIG, AuditService, InternalHttpClient, OnEvent, type AuthUser } from '@aci/nest-common';
import type { NotificationConfig } from './config';
import { PrismaService } from './prisma.service';
import { EMAIL_PROVIDER, type EmailProvider } from './providers/provider.types';
import { LOGO_CID, renderEmailHtml } from './email-layout';
import { LOGO_PNG_BASE64 } from './brand-logo';
import { parseInbound, SILENT_KINDS, type MetaInboundMessage } from './inbox.util';
import { SUPPORT, supportOpen } from './bot-menu';
import { REPLY_TARGET_MIN, workingMinutes } from './chat-kpis';
import { StaffPushService } from './staff-push.service';
import {
  enquiryEmailText,
  type EnquiryEmailInput,
  enquiryRef,
  enquirySubject,
  keepAssignee,
  mailDomain,
  MAX_CC,
  parseEmails,
  pickNext,
  threadMessageId,
  type EnquiryEmailKind,
} from './routing';
import type { WaAgent, WaConversation } from './generated/prisma';

const LOGO = Buffer.from(LOGO_PNG_BASE64, 'base64');
const STAFF_CACHE_MS = 60_000;
/** A follow-up email waits this long, so several quick messages arrive as one email */
const FOLLOWUP_DELAY_MS = 90_000;
const TICK_MS = 30_000;
const HOUR = 3_600_000;
const ROUTER = 'Enquiry rotation';

export interface StaffMember {
  id: string;
  fullName: string | null;
  phone: string;
  role: string;
  email: string | null;
}

export interface RoutingSettingsInput {
  enabled?: boolean;
  ccEmails?: string[] | string;
  members?: { userId: string; inRotation?: boolean; available?: boolean }[];
}

const staffName = (s: Pick<StaffMember, 'fullName' | 'phone'>) => s.fullName || `Staff …${s.phone.slice(-4)}`;

/**
 * Who handles WhatsApp enquiries. When the auto-reply hands a chat to the team (or, with the auto-reply off, someone
 * new writes), the chat is assigned round robin to the next available staff member in the rotation, and they get an
 * email. Everything after that about the enquiry (the person writing again, reassignment) goes into the same email
 * thread. Switched on, and the rotation chosen, by a super admin in Admin → WhatsApp → Enquiry routing; each staff
 * member can mark themselves Away in the inbox.
 */
@Injectable()
export class RoutingService implements OnApplicationBootstrap, OnApplicationShutdown {
  private readonly logger = new Logger(RoutingService.name);
  private staffCache: { at: number; value: StaffMember[] } | null = null;
  private timer?: NodeJS.Timeout;
  private ticking = false;

  constructor(
    @Inject(APP_CONFIG) private readonly config: NotificationConfig,
    @Inject(EMAIL_PROVIDER) private readonly email: EmailProvider,
    private readonly prisma: PrismaService,
    private readonly http: InternalHttpClient,
    private readonly audit: AuditService,
    private readonly push: StaffPushService,
  ) {}

  onApplicationBootstrap() {
    this.timer = setInterval(() => void this.tick(), TICK_MS);
  }
  onApplicationShutdown() {
    if (this.timer) clearInterval(this.timer);
  }

  // ------------------------------------------------------------------ settings

  private async staff(fresh = false): Promise<StaffMember[]> {
    if (!fresh && this.staffCache && Date.now() - this.staffCache.at < STAFF_CACHE_MS) return this.staffCache.value;
    const value = await this.http.get<StaffMember[]>('auth', '/internal/users/staff');
    this.staffCache = { at: Date.now(), value };
    return value;
  }

  private async routing() {
    return (await this.prisma.waRoutingSettings.findUnique({ where: { id: 'default' } })) ?? { id: 'default', enabled: false, ccEmails: [] as string[], updatedById: null, updatedByName: null, updatedAt: null };
  }

  /** The settings page: on/off, copies, and every admin with their place in the rotation and open chats. */
  async settings() {
    const [s, staff, agents, open] = await Promise.all([
      this.routing(),
      this.staff(true),
      this.prisma.waAgent.findMany(),
      this.prisma.waConversation.groupBy({ by: ['assigneeId'], where: { status: { not: 'RESOLVED' }, assigneeId: { not: null } }, _count: { _all: true } }),
    ]);
    const since = new Date(Date.now() - 7 * 86_400_000);
    const recent = await this.prisma.waConversationEvent.findMany({ where: { kind: 'assign', actorName: ROUTER, createdAt: { gte: since } }, select: { data: true } });
    const week = new Map<string, number>();
    for (const r of recent) {
      const to = (r.data as { to?: string } | null)?.to;
      if (to) week.set(to, (week.get(to) ?? 0) + 1);
    }
    const members = staff.map((u) => {
      const a = agents.find((x) => x.userId === u.id);
      return {
        userId: u.id,
        name: staffName(u),
        role: u.role,
        email: u.email,
        inRotation: a?.inRotation ?? false,
        available: a?.available ?? true,
        lastAssignedAt: a?.lastAssignedAt ?? null,
        assignedCount: a?.assignedCount ?? 0,
        assignedThisWeek: week.get(u.id) ?? 0,
        openChats: open.find((o) => o.assigneeId === u.id)?._count._all ?? 0,
      };
    });
    const next = pickNext(members.map((m) => ({ ...m })));
    return {
      enabled: s.enabled,
      ccEmails: s.ccEmails,
      fallbackEmail: this.config.env.COMPANY_EMAIL,
      emailProvider: this.email.name,
      updatedByName: s.updatedByName,
      updatedAt: s.updatedAt,
      members,
      nextUserId: next?.userId ?? null,
    };
  }

  async save(input: RoutingSettingsInput, u: AuthUser) {
    const before = await this.routing();
    const staff = await this.staff(true);
    let ccEmails = before.ccEmails;
    if (input.ccEmails !== undefined) {
      const { emails, invalid } = parseEmails(input.ccEmails);
      if (invalid.length) throw new BadRequestException(`Not an email address: ${invalid.slice(0, 3).join(', ')}`);
      if (emails.length > MAX_CC) throw new BadRequestException(`At most ${MAX_CC} addresses in copy`);
      ccEmails = emails;
    }
    for (const m of input.members ?? []) {
      const s = staff.find((x) => x.id === m.userId);
      if (!s) throw new BadRequestException('That staff member is not an active admin');
      if (m.inRotation && !s.email) throw new BadRequestException(`Add an email address for ${staffName(s)} in Settings → Staff & roles first`);
      await this.prisma.waAgent.upsert({
        where: { userId: s.id },
        create: { userId: s.id, name: staffName(s), inRotation: m.inRotation ?? false, available: m.available ?? true },
        update: { name: staffName(s), ...(m.inRotation !== undefined ? { inRotation: m.inRotation } : {}), ...(m.available !== undefined ? { available: m.available } : {}) },
      });
    }
    const enabled = input.enabled ?? before.enabled;
    if (enabled && !(await this.prisma.waAgent.count({ where: { inRotation: true } })))
      throw new BadRequestException('Add at least one person to the rotation before switching it on');
    const data = { enabled, ccEmails, updatedById: u.id, updatedByName: u.name ?? null };
    await this.prisma.waRoutingSettings.upsert({ where: { id: 'default' }, create: { id: 'default', ...data }, update: data });
    await this.audit.log(u, {
      action: 'whatsapp.routing.update',
      entityType: 'WaRoutingSettings',
      entityId: 'default',
      before: { enabled: before.enabled, cc: before.ccEmails.length },
      after: { enabled, cc: ccEmails.length, members: input.members?.map((m) => ({ userId: m.userId, inRotation: m.inRotation, available: m.available })) },
    });
    return this.settings();
  }

  /** The signed-in staff member's own Available / Away switch (shown in the inbox). */
  async mine(u: AuthUser) {
    const [s, a] = await Promise.all([this.routing(), this.prisma.waAgent.findUnique({ where: { userId: u.id } })]);
    return { routingEnabled: s.enabled, inRotation: a?.inRotation ?? false, available: a?.available ?? true };
  }

  async setAvailable(u: AuthUser, available: boolean) {
    const a = await this.prisma.waAgent.findUnique({ where: { userId: u.id } });
    if (!a?.inRotation) throw new BadRequestException('You are not in the enquiry rotation. A super admin can add you in WhatsApp → Enquiry routing.');
    if (a.available !== available) {
      await this.prisma.waAgent.update({ where: { userId: u.id }, data: { available } });
      await this.audit.log(u, { action: 'whatsapp.routing.availability', entityType: 'WaAgent', entityId: u.id, after: { available } });
    }
    return this.mine(u);
  }

  // ------------------------------------------------------------------ routing

  /** The auto-reply handed the chat to the team. Never throws. */
  async onHandover(conversationId: string, reason: string, now = new Date()): Promise<void> {
    try {
      await this.route(conversationId, reason, now);
    } catch (err) {
      this.logger.warn(`enquiry routing failed: ${(err as Error).message}`);
    }
    await this.tell(conversationId, 'CHAT_GIVEN', 'CHAT_WAITING');
  }

  /** Push to whoever has the chat, else to everyone who answers chats. Never throws. */
  private async tell(conversationId: string, given: 'CHAT_GIVEN' | 'CHAT_CLOSING' | 'CHAT_LATE', waiting: 'CHAT_WAITING' | 'CHAT_CLOSING' | 'CHAT_LATE') {
    try {
      const c = await this.prisma.waConversation.findUnique({ where: { id: conversationId }, select: { assigneeId: true } });
      if (c?.assigneeId) await this.push.push(given, [c.assigneeId]);
      else if (c) await this.push.push(waiting, (await this.staff()).map((s) => s.id));
    } catch (err) {
      this.logger.warn(`chat push failed: ${(err as Error).message}`);
    }
  }

  /** Messages from the person that this staff member has neither read nor seen answered. */
  private async unreadBy(c: WaConversation, userId: string) {
    const read = await this.prisma.waRead.findUnique({ where: { conversationId_userId: { conversationId: c.id, userId } } });
    const since = new Date(Math.max(read?.readAt.getTime() ?? 0, c.clearedAt?.getTime() ?? 0));
    return this.prisma.waMessage.count({ where: { conversationId: c.id, direction: 'IN', kind: { notIn: [...SILENT_KINDS] }, receivedAt: { gt: since } } });
  }

  /** Somebody left or no longer answers chats: their open chats go back to the queue. */
  @OnEvent(Events.StaffAccessEnded)
  async onAccessEnded({ userId }: StaffAccessEndedEvent) {
    this.staffCache = null;
    await this.prisma.waAgent.updateMany({ where: { userId }, data: { inRotation: false } });
    const open = await this.prisma.waConversation.findMany({ where: { assigneeId: userId, status: { not: 'RESOLVED' } }, select: { id: true, assigneeName: true } });
    for (const c of open) {
      const { count } = await this.prisma.waConversation.updateMany({ where: { id: c.id, assigneeId: userId }, data: { assigneeId: null, assigneeName: null } });
      if (count)
        await this.prisma.waConversationEvent.create({
          data: { conversationId: c.id, kind: 'assign', body: `Back in the queue: ${c.assigneeName ?? 'the person who had it'} no longer answers chats`, data: { from: userId, to: null, auto: true }, actorName: ROUTER },
        });
    }
    if (open.length) await this.push.push('CHAT_WAITING', (await this.staff(true)).map((s) => s.id));
  }

  /**
   * After a message from the person was stored (and the auto-reply ran). While an enquiry is with staff, the
   * assignee gets a follow-up email shortly (in the same thread). With the auto-reply switched off there is no
   * handover, so a new message in an unassigned chat is routed here. Never throws.
   */
  async onInbound(conversationId: string | null | undefined, m: MetaInboundMessage, now = new Date()): Promise<void> {
    if (!conversationId) return;
    try {
      const p = parseInbound(m, now);
      if (SILENT_KINDS.has(p.kind)) return;
      const conv = await this.prisma.waConversation.findUnique({ where: { id: conversationId } });
      if (!conv || conv.status === 'RESOLVED') return;
      // Only the first message they have not read. A chat handed over just now was announced already.
      const justHanded = !!conv.botHandoverAt && now.getTime() - conv.botHandoverAt.getTime() < 5000;
      if (conv.assigneeId && conv.botMode === 'HUMAN' && !justHanded && (await this.unreadBy(conv, conv.assigneeId)) === 1) await this.push.push('CHAT_REPLY', [conv.assigneeId]);
      const s = await this.routing();
      if (!s.enabled) return;
      if (conv.emailThreadId) {
        // Already in the email that was just sent (the message that handed the chat over)
        if (conv.emailLastAt && p.at <= conv.emailLastAt) return;
        await this.prisma.waConversation.updateMany({ where: { id: conv.id, emailPendingAt: null }, data: { emailPendingAt: now } });
        return;
      }
      const bot = await this.prisma.waBotSettings.findUnique({ where: { id: 'default' }, select: { enabled: true } });
      if (!(bot?.enabled ?? true) && !conv.assigneeId) await this.route(conv.id, 'they wrote and the auto-reply is switched off', now);
    } catch (err) {
      this.logger.warn(`enquiry follow-up failed: ${(err as Error).message}`);
    }
  }

  /** Assigns the chat if needed (round robin) and emails whoever has it. */
  private async route(conversationId: string, reason: string, now: Date) {
    const s = await this.routing();
    if (!s.enabled) return;
    let conv = await this.prisma.waConversation.findUnique({ where: { id: conversationId } });
    if (!conv) return;
    const staff = await this.staff();
    const outsideHours = !supportOpen(now);

    if (conv.assigneeId) {
      const member = await this.prisma.waAgent.findUnique({ where: { userId: conv.assigneeId } });
      const person = staff.find((x) => x.id === conv!.assigneeId);
      if (person?.email && keepAssignee(member)) {
        await this.send(conv, 'new', person.email, { assigneeName: conv.assigneeName ?? staffName(person), reason, outsideHours, cc: s.ccEmails, now });
        return;
      }
      // The assignee is away (or has left / has no email): the enquiry goes round to the next person
    }

    const picked = await this.claimNext(staff, now);
    if (!picked) {
      await this.send(conv, 'unassigned', this.config.env.COMPANY_EMAIL, { assigneeName: null, reason, outsideHours, cc: s.ccEmails, now });
      this.logger.warn(`WhatsApp enquiry ${enquiryRef(conv.refNo)}: nobody in the rotation is available`);
      return;
    }
    const from = conv.assigneeId;
    const done = await this.prisma.waConversation.updateMany({
      where: { id: conv.id, assigneeId: from },
      data: { assigneeId: picked.userId, assigneeName: picked.name },
    });
    if (!done.count) return; // someone assigned it meanwhile: they have it
    await this.prisma.waConversationEvent.create({
      data: { conversationId: conv.id, kind: 'assign', body: `Assigned to ${picked.name}`, data: { from, to: picked.userId, auto: true, rotation: true }, actorName: ROUTER },
    });
    conv = { ...conv, assigneeId: picked.userId, assigneeName: picked.name };
    this.logger.log(`WhatsApp enquiry ${enquiryRef(conv.refNo)} assigned to ${picked.name}`);
    await this.send(conv, 'new', picked.email, { assigneeName: picked.name, reason, outsideHours, cc: s.ccEmails, now });
  }

  /** Takes the next person in the rotation (safe when two enquiries arrive at once). */
  private async claimNext(staff: StaffMember[], now: Date): Promise<(WaAgent & { email: string }) | null> {
    for (let attempt = 0; attempt < 5; attempt++) {
      const agents = await this.prisma.waAgent.findMany({ where: { inRotation: true, available: true } });
      const members = agents.map((a) => ({ ...a, email: staff.find((x) => x.id === a.userId)?.email ?? null }));
      const next = pickNext(members);
      if (!next) return null;
      const claimed = await this.prisma.waAgent.updateMany({
        where: { userId: next.userId, lastAssignedAt: next.lastAssignedAt },
        data: { lastAssignedAt: now, assignedCount: { increment: 1 } },
      });
      if (claimed.count) return { ...next, email: next.email! };
    }
    return null;
  }

  /** Staff changed the assignee in the inbox: the new person gets the thread, the previous one a short note. */
  async onAssigned(conv: WaConversation, toId: string | null, toName: string | null, by: AuthUser, byName: string): Promise<void> {
    try {
      if (toId && toId !== by.id) await this.push.push('CHAT_GIVEN', [toId]);
      const s = await this.routing();
      if (!s.enabled) return;
      const staff = await this.staff();
      const now = new Date();
      const prev = conv.assigneeId ? staff.find((x) => x.id === conv.assigneeId) : null;
      const next = toId ? staff.find((x) => x.id === toId) : null;
      const updated = { ...conv, assigneeId: toId, assigneeName: toName };
      // Taking a chat yourself needs no email
      if (next?.email && toId !== by.id) await this.send(updated, 'reassigned', next.email, { assigneeName: toName, byName, now });
      if (prev?.email && prev.id !== by.id && conv.emailThreadId) {
        const fresh = await this.prisma.waConversation.findUnique({ where: { id: conv.id } });
        if (fresh) await this.send(fresh, 'moved', prev.email, { assigneeName: toName ?? 'nobody (unassigned)', byName, now, keepRecipient: true });
      }
    } catch (err) {
      this.logger.warn(`reassignment email failed: ${(err as Error).message}`);
    }
  }

  /** The chat was resolved: the next enquiry starts a new email thread. */
  async onResolved(conversationId: string) {
    await this.prisma.waConversation.update({ where: { id: conversationId }, data: { emailThreadId: null, emailThreadTo: null, emailPendingAt: null } });
  }

  // ------------------------------------------------------------------ follow-ups

  private async tick() {
    if (this.ticking) return;
    this.ticking = true;
    try {
      const due = await this.prisma.waConversation.findMany({ where: { emailPendingAt: { lte: new Date(Date.now() - FOLLOWUP_DELAY_MS) } }, take: 50 });
      for (const c of due) await this.followUp(c).catch((err) => this.logger.warn(`follow-up email failed: ${(err as Error).message}`));
      await this.warnClosing();
      await this.warnLate();
    } catch (err) {
      this.logger.warn(`routing tick failed: ${(err as Error).message}`);
    } finally {
      this.ticking = false;
    }
  }

  /** Unanswered for 22 hours: in 2 hours WhatsApp stops free replies. Told once per message from the person. */
  private async warnClosing(now = Date.now()) {
    const due = await this.prisma.waConversation.findMany({
      where: { botMode: 'HUMAN', status: { not: 'RESOLVED' }, unreadCount: { gt: 0 }, lastInboundAt: { gt: new Date(now - 24 * HOUR), lte: new Date(now - 22 * HOUR) } },
      select: { id: true, lastInboundAt: true, windowWarnedAt: true },
      take: 200,
    });
    for (const c of due) {
      if (c.windowWarnedAt && c.windowWarnedAt > c.lastInboundAt!) continue;
      const { count } = await this.prisma.waConversation.updateMany({ where: { id: c.id, windowWarnedAt: c.windowWarnedAt }, data: { windowWarnedAt: new Date(now) } });
      if (count) await this.tell(c.id, 'CHAT_CLOSING', 'CHAT_CLOSING');
    }
  }

  /** Waiting longer than the reply target. Told once per wait, in support hours; older than a day is left to the lists. */
  private async warnLate(now = new Date()) {
    if (!supportOpen(now)) return;
    const waiting = await this.prisma.$queryRaw<{ id: string; since: Date; warned: Date | null }[]>`
      SELECT c."id", min(m."receivedAt") AS since, c."lateWarnedAt" AS warned FROM wa_conversations c
      JOIN wa_messages m ON m."conversationId" = c."id" AND m."direction" = 'IN' AND m."kind" <> ALL(${[...SILENT_KINDS]}) AND m."receivedAt" > COALESCE(c."clearedAt", 'epoch')
      WHERE c."botMode" = 'HUMAN' AND c."status" <> 'RESOLVED' AND c."unreadCount" > 0 AND c."lastInboundAt" > ${new Date(now.getTime() - 24 * HOUR)}
      GROUP BY c."id" LIMIT 500`;
    for (const c of waiting) {
      if ((c.warned && c.warned > c.since) || workingMinutes(c.since, now, SUPPORT) < REPLY_TARGET_MIN) continue;
      const { count } = await this.prisma.waConversation.updateMany({ where: { id: c.id, lateWarnedAt: c.warned }, data: { lateWarnedAt: now } });
      if (count) await this.tell(c.id, 'CHAT_LATE', 'CHAT_LATE');
    }
  }

  private async followUp(c: WaConversation) {
    const cleared = await this.prisma.waConversation.updateMany({ where: { id: c.id, emailPendingAt: c.emailPendingAt }, data: { emailPendingAt: null } });
    if (!cleared.count) return;
    // Resolved, the thread ended, or staff have already read it in the inbox: no email needed
    if (c.status === 'RESOLVED' || !c.emailThreadId || c.unreadCount === 0 || (c.assigneeId && !(await this.unreadBy(c, c.assigneeId)))) return;
    const s = await this.routing();
    if (!s.enabled) return;
    const assignee = c.assigneeId ? (await this.staff()).find((x) => x.id === c.assigneeId) : null;
    const to = assignee?.email ?? c.emailThreadTo;
    if (!to) return;
    const since = c.emailLastAt ?? new Date(0);
    const count = await this.prisma.waMessage.count({ where: { conversationId: c.id, direction: 'IN', createdAt: { gt: since } } });
    if (!count) return;
    await this.send(c, 'followup', to, { assigneeName: c.assigneeName, now: new Date(), since });
  }

  // ------------------------------------------------------------------ email

  private async send(
    conv: WaConversation,
    kind: EnquiryEmailKind,
    to: string,
    o: { assigneeName: string | null; reason?: string; byName?: string; outsideHours?: boolean; cc?: string[]; now: Date; since?: Date; keepRecipient?: boolean },
  ) {
    const messages = await this.prisma.waMessage.findMany({
      where: { conversationId: conv.id, ...(o.since ? { direction: 'IN', createdAt: { gt: o.since } } : {}) },
      orderBy: { createdAt: 'desc' },
      take: 12,
    });
    const link = `${this.config.adminWebUrl.replace(/\/$/, '')}/inbox?c=${conv.id}`;
    const enquiry: EnquiryEmailInput = {
      kind,
      refNo: conv.refNo,
      name: conv.profileName,
      phone: conv.phone,
      assigneeName: o.assigneeName,
      reason: o.reason,
      byName: o.byName,
      outsideHours: o.outsideHours,
      messages: messages.reverse().map((m) => ({ at: m.createdAt, body: m.body, direction: m.direction, auto: m.auto, sentByName: m.sentByName })),
      link,
    };
    const text = enquiryEmailText(enquiry);
    const domain = mailDomain(this.config.env.EMAIL_FROM);
    const messageId = threadMessageId(conv.id, domain, o.now);
    const first = !conv.emailThreadId;
    const subject = `${first ? '' : 'Re: '}${enquirySubject(conv.refNo, conv.profileName, conv.phone)}`;
    const cc = first && o.cc?.length ? o.cc.filter((x) => x !== to) : [];
    const html = renderEmailHtml({
      key: 'wa_enquiry',
      subject: enquirySubject(conv.refNo, conv.profileName, conv.phone),
      text,
      enquiry,
      vars: {},
      company: this.company(),
      footerNote: 'You are receiving this email because you are in the WhatsApp enquiry rotation of the Alumni Connect India team.',
    });
    try {
      const res = await this.email.send(to, subject, text, html, [{ filename: 'logo.png', content: LOGO, contentType: 'image/png', cid: LOGO_CID }], {
        messageId,
        ...(first ? {} : { inReplyTo: conv.emailThreadId!, references: [conv.emailThreadId!] }),
        cc,
      });
      await this.prisma.waConversation.update({
        where: { id: conv.id },
        data: { emailThreadId: conv.emailThreadId ?? messageId, emailLastAt: o.now, ...(o.keepRecipient ? {} : { emailThreadTo: to }) },
      });
      await this.prisma.notificationLog.create({
        data: { templateKey: 'wa_enquiry', channel: 'EMAIL', recipient: to, subject, body: text.slice(0, 8000), status: 'SENT', provider: res.provider, providerMessageId: res.messageId ?? messageId, attempts: 1, sentAt: new Date(), meta: { conversationId: conv.id, kind, cc } },
      });
    } catch (err) {
      const error = (err as Error).message.slice(0, 500);
      this.logger.warn(`enquiry email ${enquiryRef(conv.refNo)} to ${to} failed: ${error}`);
      await this.prisma.notificationLog.create({
        data: { templateKey: 'wa_enquiry', channel: 'EMAIL', recipient: to, subject, body: text.slice(0, 8000), status: 'FAILED', error, attempts: 1, meta: { conversationId: conv.id, kind } },
      });
    }
  }

  private company() {
    const e = this.config.env;
    return {
      legalName: e.COMPANY_LEGAL_NAME,
      address: e.COMPANY_ADDRESS,
      cin: e.COMPANY_CIN,
      gstin: e.COMPANY_GSTIN,
      supportEmail: e.COMPANY_EMAIL,
      studentPortalUrl: this.config.studentWebUrl.replace(/\/$/, ''),
      adminPortalUrl: this.config.adminWebUrl.replace(/\/$/, ''),
      publicSiteUrl: this.config.publicWebUrl.replace(/\/$/, ''),
    };
  }
}
