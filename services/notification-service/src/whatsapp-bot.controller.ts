import { BadRequestException, Body, Controller, Get, HttpCode, Inject, Post, Put, ServiceUnavailableException } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { IsBoolean, IsInt, IsObject, IsOptional, IsString, Max, MaxLength, Min } from 'class-validator';
import { Role } from '@aci/contracts';
import { API, APP_CONFIG, CurrentUser, Roles, type AuthUser } from '@aci/nest-common';
import type { NotificationConfig } from './config';
import { BotService } from './bot.service';
import { BOT_COMMANDS, BOT_DEFAULTS, BOT_FIELDS, conversationalAutomation } from './bot-menu';
import { metaGraphFromEnv } from './meta-graph';
import { WHATSAPP_PROVIDER, type WhatsAppProvider } from './providers/provider.types';

class BotSettingsDto {
  @IsOptional()
  @IsBoolean()
  enabled?: boolean;
  /** Edited texts by key (see BOT_FIELDS); blank or default values fall back to the default */
  @IsOptional()
  @IsObject()
  texts?: Record<string, string>;
}

class SimulateDto {
  @IsOptional()
  @IsString()
  @MaxLength(1000)
  text?: string;
  @IsOptional()
  @IsString()
  @MaxLength(100)
  replyId?: string;
  @IsOptional()
  @IsBoolean()
  first?: boolean;
  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(5)
  misses?: number;
}

/**
 * The WhatsApp auto-reply menu for super admins: switch it on or off, edit its texts (defaults in bot-menu.ts),
 * preview and try it, and push the ice breakers and commands to Meta. Routes under /notifications/whatsapp/bot.
 */
@ApiTags('notifications')
@Roles(Role.SUPER_ADMIN)
@Controller(`${API}/notifications/whatsapp/bot`)
export class WhatsAppBotController {
  constructor(
    @Inject(APP_CONFIG) private readonly config: NotificationConfig,
    @Inject(WHATSAPP_PROVIDER) private readonly whatsapp: WhatsAppProvider,
    private readonly bot: BotService,
  ) {}

  private get meta() {
    return metaGraphFromEnv(this.config);
  }

  private get onMeta() {
    return this.config.env.WHATSAPP_PROVIDER === 'meta' && !!this.config.env.META_WA_ACCESS_TOKEN && !!this.config.env.META_WA_PHONE_NUMBER_ID;
  }

  @Get()
  async get() {
    const s = await this.bot.settings(true);
    const [previews, stats] = await Promise.all([this.bot.previews(s.texts), this.bot.stats()]);
    return {
      enabled: s.enabled,
      texts: s.texts,
      saved: s.saved,
      defaults: BOT_DEFAULTS,
      fields: BOT_FIELDS,
      commands: BOT_COMMANDS,
      pushedAt: s.pushedAt,
      updatedByName: s.updatedByName,
      updatedAt: s.updatedAt,
      provider: this.whatsapp.name,
      onMeta: this.onMeta,
      previews,
      stats,
    };
  }

  @Put()
  async save(@Body() dto: BotSettingsDto, @CurrentUser() u: AuthUser) {
    if (dto.texts && Object.values(dto.texts).some((v) => typeof v !== 'string')) throw new BadRequestException('Texts must be text');
    await this.bot.save(dto, u);
    return this.get();
  }

  /** What the bot would answer to a message; nothing is sent. */
  @Post('simulate')
  @HttpCode(200)
  simulate(@Body() dto: SimulateDto) {
    return this.bot.simulate(dto);
  }

  /** The ice breakers and commands Meta shows for the number now. */
  @Get('components')
  async components() {
    if (!this.onMeta) throw new ServiceUnavailableException('WhatsApp is not connected to Meta on this server (WHATSAPP_PROVIDER, META_WA_ACCESS_TOKEN, META_WA_PHONE_NUMBER_ID).');
    const s = await this.bot.settings();
    return { onMeta: await this.meta.conversationalAutomation(), ours: conversationalAutomation(s.texts) };
  }

  /** Sends our ice breakers, commands and the welcome-message setting to Meta. */
  @Post('components')
  @HttpCode(200)
  async push(@CurrentUser() u: AuthUser) {
    if (!this.onMeta) throw new ServiceUnavailableException('WhatsApp is not connected to Meta on this server (WHATSAPP_PROVIDER, META_WA_ACCESS_TOKEN, META_WA_PHONE_NUMBER_ID).');
    const s = await this.bot.settings(true);
    const body = conversationalAutomation(s.texts);
    try {
      await this.meta.setConversationalAutomation(body);
    } catch (err) {
      throw new BadRequestException(`Meta did not accept the ice breakers: ${(err as Error).message}`);
    }
    await this.bot.markPushed();
    await this.bot.logPush(u, body);
    return { ok: true, pushed: body, onMeta: await this.meta.conversationalAutomation().catch(() => null) };
  }
}
