import { Body, Controller, Delete, Get, HttpCode, Param, ParseUUIDPipe, Post, Put, Query } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { IsArray, IsBoolean, IsInt, IsObject, IsOptional, IsString, Max, MaxLength, Min } from 'class-validator';
import { Role } from '@aci/contracts';
import { API, CurrentUser, PageQuery, Roles, toPage, type AuthUser } from '@aci/nest-common';
import { AutomationsService } from './automations.service';
import { ContactsService } from './contacts.service';
import type { CampaignAudience } from './audience.service';
import type { CampaignParams } from './campaign-templates';
import { PrismaService } from './prisma.service';

class AutomationDto {
  @IsString()
  @MaxLength(120)
  name: string;
  @IsOptional()
  @IsString()
  @MaxLength(60)
  recipe?: string;
  @IsString()
  @MaxLength(512)
  templateName: string;
  @IsObject()
  params: CampaignParams;
  @IsObject()
  audience: CampaignAudience;
  @IsInt()
  @Min(0)
  @Max(365)
  waitDays: number;
  @IsInt()
  @Min(0)
  @Max(365)
  repeatEveryDays: number;
  @IsInt()
  @Min(1)
  @Max(20)
  maxSends: number;
  @IsBoolean()
  onlyWithMatches: boolean;
  @IsInt()
  @Min(1)
  @Max(100_000)
  dailyLimit: number;
}

class PreviewDto {
  @IsObject()
  params: CampaignParams;
  @IsObject()
  audience: CampaignAudience;
  @IsInt()
  waitDays: number;
  @IsInt()
  repeatEveryDays: number;
  @IsInt()
  maxSends: number;
  @IsBoolean()
  onlyWithMatches: boolean;
  @IsInt()
  dailyLimit: number;
  /** The saved automation being edited, so people it already messaged are counted */
  @IsOptional()
  @IsString()
  id?: string;
}

class EnabledDto {
  @IsBoolean()
  enabled: boolean;
}

/** WhatsApp automations (super admin): templates sent by themselves to athletes at a profile stage or to contacts. */
@ApiTags('notifications')
@Roles(Role.SUPER_ADMIN)
@Controller(`${API}/notifications/whatsapp/automations`)
export class AutomationsController {
  constructor(
    private readonly automations: AutomationsService,
    private readonly prisma: PrismaService,
  ) {}

  @Get()
  list() {
    return this.automations.list();
  }

  @Get('recipes')
  recipes() {
    return this.automations.recipes();
  }

  @Post('preview')
  @HttpCode(200)
  preview(@Body() dto: PreviewDto) {
    return this.automations.preview(dto, dto.id);
  }

  @Post()
  create(@Body() dto: AutomationDto, @CurrentUser() u: AuthUser) {
    return this.automations.create(dto, u);
  }

  @Get(':id')
  get(@Param('id', ParseUUIDPipe) id: string) {
    return this.automations.get(id);
  }

  @Put(':id')
  update(@Param('id', ParseUUIDPipe) id: string, @Body() dto: AutomationDto, @CurrentUser() u: AuthUser) {
    return this.automations.update(id, dto, u);
  }

  @Post(':id/enabled')
  @HttpCode(200)
  enabled(@Param('id', ParseUUIDPipe) id: string, @Body() dto: EnabledDto, @CurrentUser() u: AuthUser) {
    return this.automations.setEnabled(id, dto.enabled, u);
  }

  /** Runs it now, outside the hourly schedule and daytime window. */
  @Post(':id/run')
  @HttpCode(200)
  run(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() u: AuthUser) {
    return this.automations.run(id, true, u);
  }

  /** People whose message failed may get it again at the next check, if they still match. */
  @Post(':id/retry')
  @HttpCode(200)
  retry(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() u: AuthUser) {
    return this.automations.retryFailed(id, u);
  }

  @Delete(':id')
  remove(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() u: AuthUser) {
    return this.automations.remove(id, u);
  }

  /** Messages this automation sent, newest first. */
  @Get(':id/messages')
  async messages(@Param('id', ParseUUIDPipe) id: string, @Query() q: PageQuery) {
    const where = { automationId: id };
    const [items, total] = await Promise.all([
      this.prisma.notificationLog.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip: q.skip,
        take: q.pageSize,
        select: { id: true, userId: true, recipient: true, status: true, error: true, deliveryStatus: true, deliveryError: true, sentAt: true, deliveredAt: true, readAt: true, createdAt: true },
      }),
      this.prisma.notificationLog.count({ where }),
    ]);
    return toPage(items, total, q);
  }
}

class ContactDto {
  @IsString()
  @MaxLength(20)
  phone: string;
  @IsOptional()
  @IsString()
  @MaxLength(120)
  name?: string;
  @IsOptional()
  @IsString()
  @MaxLength(60)
  sport?: string;
  @IsOptional()
  @IsString()
  @MaxLength(80)
  city?: string;
  @IsOptional()
  @IsString()
  @MaxLength(80)
  state?: string;
  @IsOptional()
  @IsString()
  @MaxLength(500)
  note?: string;
  @IsOptional()
  @IsArray()
  tags?: string[];
}

class ContactUpdateDto {
  @IsOptional()
  @IsString()
  @MaxLength(120)
  name?: string;
  @IsOptional()
  @IsString()
  @MaxLength(60)
  sport?: string;
  @IsOptional()
  @IsString()
  @MaxLength(80)
  city?: string;
  @IsOptional()
  @IsString()
  @MaxLength(80)
  state?: string;
  @IsOptional()
  @IsString()
  @MaxLength(500)
  note?: string;
  @IsOptional()
  @IsArray()
  tags?: string[];
}

class ImportDto {
  @IsArray()
  rows: { phone: string; name?: string; sport?: string; city?: string; state?: string }[];
  @IsOptional()
  @IsArray()
  tags?: string[];
}

class BulkTagDto {
  @IsOptional()
  @IsArray()
  phones?: string[];
  @IsOptional()
  @IsObject()
  filter?: { q?: string; tag?: string; signedUp?: string };
  @IsOptional()
  @IsArray()
  add?: string[];
  @IsOptional()
  @IsArray()
  remove?: string[];
}

class TagAthletesDto {
  @IsObject()
  athletes: NonNullable<CampaignAudience['athletes']>;
  @IsArray()
  add: string[];
}

class ContactQuery extends PageQuery {
  @IsOptional()
  @IsString()
  tag?: string;
  @IsOptional()
  @IsString()
  signedUp?: string;
}

/** The WhatsApp address book (super admin): contacts and their tags. */
@ApiTags('notifications')
@Roles(Role.SUPER_ADMIN)
@Controller(`${API}/notifications/whatsapp/contacts`)
export class ContactsController {
  constructor(private readonly contacts: ContactsService) {}

  @Get()
  async list(@Query() q: ContactQuery) {
    const r = await this.contacts.list({ q: q.q, tag: q.tag, signedUp: q.signedUp, skip: q.skip, pageSize: q.pageSize });
    return toPage(r.items, r.total, q);
  }

  @Post()
  create(@Body() dto: ContactDto, @CurrentUser() u: AuthUser) {
    return this.contacts.create(dto, u);
  }

  @Post('import')
  @HttpCode(200)
  import(@Body() dto: ImportDto, @CurrentUser() u: AuthUser) {
    return this.contacts.import(dto.rows, dto.tags ?? [], u);
  }

  @Post('tags')
  @HttpCode(200)
  tag(@Body() dto: BulkTagDto, @CurrentUser() u: AuthUser) {
    return this.contacts.bulkTag(dto, u);
  }

  @Post('tag-athletes')
  @HttpCode(200)
  tagAthletes(@Body() dto: TagAthletesDto, @CurrentUser() u: AuthUser) {
    return this.contacts.tagAthletes(dto, u);
  }

  @Put(':phone')
  update(@Param('phone') phone: string, @Body() dto: ContactUpdateDto, @CurrentUser() u: AuthUser) {
    return this.contacts.update(decodeURIComponent(phone), dto, u);
  }

  @Delete(':phone')
  remove(@Param('phone') phone: string, @CurrentUser() u: AuthUser) {
    return this.contacts.remove(decodeURIComponent(phone), u);
  }
}
