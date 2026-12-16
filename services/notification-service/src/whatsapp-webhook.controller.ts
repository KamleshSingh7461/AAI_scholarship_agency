import { Controller, ForbiddenException, Get, HttpCode, Inject, Logger, Post, Query, Req, Res, ServiceUnavailableException, type RawBodyRequest } from '@nestjs/common';
import { ApiExcludeController } from '@nestjs/swagger';
import type { Request, Response } from 'express';
import { createHmac, timingSafeEqual } from 'node:crypto';
import { API, APP_CONFIG, Public } from '@aci/nest-common';
import type { NotificationConfig } from './config';
import { normalizePhone } from '@aci/contracts';
import { PrismaService } from './prisma.service';
import { optWord } from './campaign-templates';
import { ContactsService } from './contacts.service';
import { InboxService } from './inbox.service';
import { BotService } from './bot.service';
import { RoutingService } from './routing.service';
import type { MetaInboundMessage } from './inbox.util';

interface MetaStatus {
  id: string;
  status: 'sent' | 'delivered' | 'read' | 'failed' | string;
  timestamp?: string;
  recipient_id?: string;
  errors?: { code: number; title?: string; message?: string; error_data?: { details?: string } }[];
}

type MetaInbound = MetaInboundMessage & { from: string; type: string };

const RANK: Record<string, number> = { sent: 1, delivered: 2, read: 3, failed: 4 };

/**
 * Meta WhatsApp Cloud API webhook: stores messages people send us in the staff inbox, and records delivery receipts (sent / delivered / read / failed, with Meta's error
 * code) against the notification log, so undelivered messages are visible instead of silently "SENT".
 * GET is Meta's one-time subscription check; every POST is verified with the app secret (X-Hub-Signature-256).
 */
@ApiExcludeController()
@Controller(`${API}/notifications/whatsapp/webhook`)
@Public()
export class WhatsAppWebhookController {
  private readonly logger = new Logger(WhatsAppWebhookController.name);

  constructor(
    @Inject(APP_CONFIG) private readonly config: NotificationConfig,
    private readonly prisma: PrismaService,
    private readonly contacts: ContactsService,
    private readonly inbox: InboxService,
    private readonly bot: BotService,
    private readonly routing: RoutingService,
  ) {}

  @Get()
  verify(@Query('hub.mode') mode: string, @Query('hub.verify_token') token: string, @Query('hub.challenge') challenge: string, @Res() res: Response) {
    const expected = this.config.env.META_WA_WEBHOOK_VERIFY_TOKEN;
    if (!expected || mode !== 'subscribe' || !token || !safeEqual(token, expected)) throw new ForbiddenException('Verification failed');
    res.type('text/plain').send(String(challenge ?? ''));
  }

  @Post()
  @HttpCode(200)
  async receive(@Req() req: RawBodyRequest<Request>) {
    const secret = this.config.env.META_APP_SECRET;
    if (!secret) throw new ServiceUnavailableException('Webhook not configured');
    const raw = req.rawBody ?? Buffer.from('');
    const sig = String(req.headers['x-hub-signature-256'] ?? '');
    const expected = `sha256=${createHmac('sha256', secret).update(raw).digest('hex')}`;
    if (!sig || !safeEqual(sig, expected)) throw new ForbiddenException('Bad signature');

    const body = JSON.parse(raw.toString('utf8') || '{}');
    const statuses: MetaStatus[] = [];
    const inbound: MetaInbound[] = [];
    const names = new Map<string, string>();
    const fields: string[] = [];
    for (const entry of body.entry ?? []) {
      for (const change of entry.changes ?? []) {
        fields.push(`${change.field}${change.value?.messages ? '+inbound' : ''}${change.value?.errors ? '+errors' : ''}`);
        statuses.push(...(change.value?.statuses ?? []));
        inbound.push(...(change.value?.messages ?? []));
        for (const c of change.value?.contacts ?? []) if (c?.wa_id && c.profile?.name) names.set(String(c.wa_id), String(c.profile.name));
        // Account-level errors (no per-message status), e.g. a problem with the business account itself
        for (const err of change.value?.errors ?? []) this.logger.warn(`WhatsApp webhook error ${err.code}: ${err.title ?? err.message ?? ''}`);
      }
    }
    let matched = 0;
    for (const s of statuses) {
      if (await this.apply(s)) matched++;
      // Replies sent from the staff inbox
      else if (await this.inbox.receipt(s).catch((err) => void this.logger.warn(`inbox receipt failed: ${(err as Error).message}`))) matched++;
    }
    for (const m of inbound) {
      await this.optInOut(m);
      // Keep whoever writes to us as a contact (tagged "replied") so they can be followed up
      // Into the staff inbox (one chat per number). A failure here must not lose the rest of the webhook call.
      const name = names.get(String(m.from)) ?? null;
      const ingested = await this.inbox.ingest(m, name).catch((err) => void this.logger.warn(`inbox ingest failed: ${(err as Error).message}`));
      // The auto-reply menu answers (or hands the chat to the team); it never throws
      await this.bot.handle(m, name, ingested ?? null);
      // While staff have the enquiry, the assignee gets a follow-up email (or, with the auto-reply off, it is routed now)
      await this.routing.onInbound(ingested?.conversationId, m);
      await this.contacts.inbound(`+${String(m.from ?? '').replace(/\D/g, '')}`, names.get(String(m.from)) ?? null).catch((err) => this.logger.warn(`contact from inbound failed: ${(err as Error).message}`));
    }
    this.logger.log(
      `WhatsApp webhook: ${fields.join(', ') || body.object || 'empty'}; statuses ${statuses.map((s) => `${s.status}${s.errors?.length ? `(${s.errors[0].code})` : ''}`).join(',') || 'none'}; matched ${matched}/${statuses.length}`,
    );
    return { ok: true };
  }

  private async apply(s: MetaStatus): Promise<boolean> {
    const log = await this.prisma.notificationLog.findFirst({ where: { providerMessageId: s.id } });
    if (!log) return false;
    // Receipts can arrive out of order: never move backwards (e.g. "delivered" after "read").
    if ((RANK[log.deliveryStatus ?? ''] ?? 0) > (RANK[s.status] ?? 0) && s.status !== 'failed') return true;
    const at = s.timestamp ? new Date(Number(s.timestamp) * 1000) : new Date();
    const err = s.errors?.[0];
    const deliveryError = err ? `${err.code} ${err.title ?? err.message ?? ''}${err.error_data?.details ? ` — ${err.error_data.details}` : ''}`.slice(0, 500) : null;
    await this.prisma.notificationLog.update({
      where: { id: log.id },
      data: {
        deliveryStatus: s.status,
        ...(s.status === 'delivered' ? { deliveredAt: at } : {}),
        ...(s.status === 'read' ? { readAt: at, deliveredAt: log.deliveredAt ?? at } : {}),
        ...(s.status === 'failed' ? { deliveryError } : {}),
      },
    });
    // 131050: the person has stopped marketing messages from businesses; leave them out of future broadcasts.
    if (s.status === 'failed' && err?.code === 131050 && log.campaignId)
      await this.prisma.waOptOut.upsert({ where: { phone: log.recipient }, create: { phone: log.recipient, source: 'meta', note: 'Stopped marketing messages (Meta 131050)' }, update: {} });
    if (s.status === 'failed') this.logger.warn(`WhatsApp ${log.templateKey} to …${log.recipient.slice(-4)} failed: ${deliveryError}`);
    return true;
  }

  /** A reply of STOP (or Meta's "Stop promotions" button) leaves the number out of broadcasts; START brings it back. */
  private async optInOut(m: MetaInbound) {
    const word = optWord(m.text?.body ?? m.button?.text ?? m.interactive?.button_reply?.title);
    if (!word) return;
    const phone = normalizePhone(`+${String(m.from ?? '').replace(/\D/g, '')}`);
    if (!phone) return;
    if (word === 'stop') await this.prisma.waOptOut.upsert({ where: { phone }, create: { phone, source: 'reply', note: 'Replied STOP' }, update: {} });
    else await this.prisma.waOptOut.deleteMany({ where: { phone } });
    this.logger.log(`WhatsApp ${word === 'stop' ? 'opt-out' : 'opt-in'} from …${phone.slice(-4)}`);
  }
}

function safeEqual(a: string, b: string) {
  const x = Buffer.from(a);
  const y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
}
