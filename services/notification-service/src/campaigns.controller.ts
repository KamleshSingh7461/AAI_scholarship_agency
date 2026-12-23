import { Body, Controller, Delete, Get, HttpCode, Param, ParseUUIDPipe, Post, Put, Query } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { IsIn, IsInt, IsISO8601, IsObject, IsOptional, IsString, IsUUID, Max, MaxLength, Min } from 'class-validator';
import { Type } from 'class-transformer';
import { Role } from '@aci/contracts';
import { API, CurrentUser, PageQuery, Roles, toPage, type AuthUser } from '@aci/nest-common';
import { CampaignsService, type CampaignAudience } from './campaigns.service';
import type { CampaignParams } from './campaign-templates';
import { PrismaService } from './prisma.service';
import { WaLimitService } from './wa-limit.service';

class CampaignDto {
  @IsString()
  @MaxLength(120)
  name: string;
  @IsString()
  @MaxLength(512)
  templateName: string;
  @IsObject()
  params: CampaignParams;
  @IsObject()
  audience: CampaignAudience;
  /** At most this many people a day; null or 0 = everyone at once */
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  @Max(100_000)
  dailyLimit?: number | null;
}

class ResumeDto {
  /** People per day from now on; null or 0 for no limit. Leave out to keep the campaign's own limit */
  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(100_000)
  dailyLimit?: number | null;
}

class AudienceDto {
  @IsObject()
  audience: CampaignAudience;
}

class SendDto {
  /** Leave out to send now */
  @IsOptional()
  @IsISO8601()
  scheduledAt?: string;
}

class PhoneDto {
  @IsString()
  @MaxLength(20)
  phone: string;
  @IsOptional()
  @IsString()
  @MaxLength(200)
  note?: string;
}

class RecipientQuery extends PageQuery {
  @IsOptional()
  @IsIn(['queued', 'accepted', 'failed', 'cancelled', 'delivered', 'read', 'notDelivered'])
  filter?: string;
}

/** WhatsApp broadcast campaigns (super admin): approved template + audience, send now or schedule, and results. */
class RetryDto {
  @IsOptional()
  @IsUUID()
  messageId?: string;
}

@ApiTags('notifications')
@Roles(Role.SUPER_ADMIN)
@Controller(`${API}/notifications/whatsapp/campaigns`)
export class CampaignsController {
  constructor(
    private readonly campaigns: CampaignsService,
    private readonly prisma: PrismaService,
    private readonly limit: WaLimitService,
  ) {}

  @Get()
  list() {
    return this.campaigns.list();
  }

  /** People messaged in the last 24 hours against the limit Meta gives our number. */
  @Get('usage')
  usage() {
    return this.limit.usage();
  }

  @Get('templates')
  templates(@Query('fresh') fresh?: string) {
    return this.campaigns.templates(fresh === '1');
  }

  @Get('audience/options')
  options() {
    return this.campaigns.audienceOptions();
  }

  @Post('audience/preview')
  @HttpCode(200)
  preview(@Body() dto: AudienceDto) {
    return this.campaigns.preview(dto.audience);
  }

  @Post()
  create(@Body() dto: CampaignDto, @CurrentUser() u: AuthUser) {
    return this.campaigns.create(dto, u);
  }

  @Get(':id')
  get(@Param('id', ParseUUIDPipe) id: string) {
    return this.campaigns.get(id);
  }

  @Put(':id')
  update(@Param('id', ParseUUIDPipe) id: string, @Body() dto: CampaignDto, @CurrentUser() u: AuthUser) {
    return this.campaigns.update(id, dto, u);
  }

  @Delete(':id')
  remove(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() u: AuthUser) {
    return this.campaigns.remove(id, u);
  }

  @Post(':id/test')
  @HttpCode(200)
  test(@Param('id', ParseUUIDPipe) id: string, @Body() dto: PhoneDto, @CurrentUser() u: AuthUser) {
    return this.campaigns.test(id, dto.phone, u);
  }

  @Post(':id/send')
  @HttpCode(200)
  send(@Param('id', ParseUUIDPipe) id: string, @Body() dto: SendDto, @CurrentUser() u: AuthUser) {
    return this.campaigns.send(id, dto.scheduledAt, u);
  }

  @Post(':id/cancel')
  @HttpCode(200)
  cancel(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() u: AuthUser) {
    return this.campaigns.cancel(id, u);
  }

  @Post(':id/pause')
  @HttpCode(200)
  pause(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() u: AuthUser) {
    return this.campaigns.pause(id, u);
  }

  @Post(':id/resume')
  @HttpCode(200)
  resume(@Param('id', ParseUUIDPipe) id: string, @Body() dto: ResumeDto, @CurrentUser() u: AuthUser) {
    return this.campaigns.resume(id, u, dto?.dailyLimit);
  }

  /** Sends the failed messages again, or only the one given. */
  @Post(':id/retry')
  @HttpCode(200)
  retry(@Param('id', ParseUUIDPipe) id: string, @Body() dto: RetryDto, @CurrentUser() u: AuthUser) {
    return this.campaigns.retryFailed(id, u, dto?.messageId);
  }

  @Post(':id/reopen')
  @HttpCode(200)
  reopen(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() u: AuthUser) {
    return this.campaigns.reopen(id, u);
  }

  /** Each message of the campaign with its delivery state, newest first. */
  @Get(':id/recipients')
  async recipients(@Param('id', ParseUUIDPipe) id: string, @Query() q: RecipientQuery) {
    const f = q.filter;
    const where = {
      campaignId: id,
      // A message Meta held back and that was sent again shows as its newer try.
      retriedAt: null,
      ...(f === 'queued' ? { status: { in: ['QUEUED', 'SENDING', 'PAUSED'] } } : {}),
      ...(f === 'accepted' ? { status: 'SENT' } : {}),
      ...(f === 'failed' ? { status: 'FAILED' } : {}),
      ...(f === 'cancelled' ? { status: 'SKIPPED' } : {}),
      ...(f === 'delivered' ? { deliveryStatus: { in: ['delivered', 'read'] } } : {}),
      ...(f === 'read' ? { deliveryStatus: 'read' } : {}),
      ...(f === 'notDelivered' ? { deliveryStatus: 'failed' } : {}),
      ...(q.q ? { recipient: { contains: q.q.replace(/[^\d+]/g, '') } } : {}),
    };
    const [items, total] = await Promise.all([
      this.prisma.notificationLog.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip: q.skip,
        take: q.pageSize,
        select: { id: true, userId: true, recipient: true, status: true, error: true, deliveryStatus: true, deliveryError: true, sentAt: true, deliveredAt: true, readAt: true, createdAt: true, nextAttemptAt: true, retryCount: true },
      }),
      this.prisma.notificationLog.count({ where }),
    ]);
    return toPage(items, total, q);
  }
}

/** Numbers that do not get broadcasts. */
@ApiTags('notifications')
@Roles(Role.SUPER_ADMIN)
@Controller(`${API}/notifications/whatsapp/opt-outs`)
export class OptOutsController {
  constructor(private readonly campaigns: CampaignsService) {}

  @Get()
  list(@Query('q') q?: string) {
    return this.campaigns.optOuts(q);
  }

  @Post()
  add(@Body() dto: PhoneDto, @CurrentUser() u: AuthUser) {
    return this.campaigns.addOptOut(dto.phone, dto.note, u);
  }

  @Delete(':phone')
  remove(@Param('phone') phone: string, @CurrentUser() u: AuthUser) {
    return this.campaigns.removeOptOut(decodeURIComponent(phone), u);
  }
}
