import { BadRequestException, Body, Controller, Get, Headers, HttpCode, Param, ParseUUIDPipe, Patch, Post, Query } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { ArrayMaxSize, IsArray, IsBoolean, IsDateString, IsIn, IsInt, IsNumber, IsOptional, IsString, IsUUID, Max, MaxLength, Min, MinLength, ValidateIf } from 'class-validator';
import { Role, SPONSORED_HEADLINE_MAX, SPONSORED_SUBLINE_MAX, SponsoredKind, SponsoredSurface, SponsoredTarget } from '@aci/contracts';
import { API, ClientIp, CurrentUser, Public, Roles, type AuthUser } from '@aci/nest-common';
import { isBot } from './attribution';
import { SponsoredService, type PlacementInput } from './sponsored.service';

const KINDS = Object.values(SponsoredKind);
const SURFACES = Object.values(SponsoredSurface);
const TARGETS = Object.values(SponsoredTarget);
const INVOICE = ['NOT_INVOICED', 'INVOICE_SENT', 'PAID'];
/** Our own uploads (/api/v1/media/<id>) or a full https URL. */
const IMAGE_RE = /^(\/api\/v1\/media\/[0-9a-f-]{36}|https:\/\/\S+)$/i;

class FeedQ {
  @IsIn(SURFACES) surface: SponsoredSurface;
  @IsOptional() @IsString() @MaxLength(80) sport?: string;
}

class EventDto {
  @IsIn(['view', 'click']) event: 'view' | 'click';
  /** Random id the app or browser keeps for itself (no personal data), so one device counts once. */
  @IsUUID() viewer: string;
}

class PlacementDto implements PlacementInput {
  @IsIn(KINDS) kind: SponsoredKind;
  @IsOptional() @ValidateIf((_, v) => v !== null) @IsUUID() universityId?: string | null;
  @IsString() @MinLength(3) @MaxLength(SPONSORED_HEADLINE_MAX) headline: string;
  @IsOptional() @ValidateIf((_, v) => v !== null) @IsString() @MaxLength(SPONSORED_SUBLINE_MAX) subline?: string | null;
  @IsString() @MinLength(2) @MaxLength(24) ctaLabel: string;
  @IsIn(TARGETS) target: SponsoredTarget;
  @IsOptional() @ValidateIf((_, v) => v !== null) @IsUUID() targetId?: string | null;
  @IsOptional() @ValidateIf((_, v) => v !== null) @IsString() @MaxLength(500) logoUrl?: string | null;
  @IsOptional() @ValidateIf((_, v) => v !== null) @IsString() @MaxLength(500) imageUrl?: string | null;
  @IsArray() @IsIn(SURFACES, { each: true }) surfaces: SponsoredSurface[];
  @IsArray() @ArrayMaxSize(40) @IsString({ each: true }) @MaxLength(80, { each: true }) sports: string[];
  @IsDateString() startsAt: string;
  @IsDateString() endsAt: string;
  @IsOptional() @IsBoolean() active?: boolean;
  @IsOptional() @IsInt() @Min(0) @Max(100) priority?: number;
  @IsOptional() @ValidateIf((_, v) => v !== null) @IsNumber({ maxDecimalPlaces: 2 }) @Min(0) @Max(100_000_000) priceInr?: number | null;
  @IsOptional() @IsIn(INVOICE) invoiceStatus?: string;
  @IsOptional() @ValidateIf((_, v) => v !== null) @IsString() @MaxLength(120) invoiceRef?: string | null;
}

class ActiveDto {
  @IsBoolean() active: boolean;
}

class KindQ {
  @IsIn(KINDS) kind: SponsoredKind;
}

function checkImages(dto: PlacementDto) {
  for (const u of [dto.logoUrl, dto.imageUrl]) {
    if (u && !IMAGE_RE.test(u)) throw new BadRequestException({ message: 'Upload the picture here (or use an https link)', code: 'BAD_IMAGE' });
  }
}

/** What the app and the athlete portal load, and where they count views and clicks. */
@ApiTags('sponsored')
@Controller(`${API}/marketing/sponsored`)
export class SponsoredController {
  constructor(private readonly sponsored: SponsoredService) {}

  @Public()
  @Get('feed')
  feed(@Query() q: FeedQ) {
    return this.sponsored.feed(q.surface, q.sport);
  }

  @Public()
  @Post(':id/event')
  @HttpCode(200)
  async event(@Param('id', ParseUUIDPipe) id: string, @Body() dto: EventDto, @ClientIp() ip: string, @Headers('user-agent') ua: string | undefined, @CurrentUser() user?: AuthUser) {
    // Crawlers are not people; the app's own HTTP stack (okhttp, CFNetwork) is.
    if (ua && isBot(ua) && !/okhttp|CFNetwork|Expo|Dalvik/i.test(ua)) return { ok: true };
    return this.sponsored.record(id, dto.event, dto.viewer, ip, user);
  }
}

/** Staff portal → Growth → Sponsored. */
@ApiTags('sponsored')
@Controller(`${API}/marketing/sponsored-admin`)
@Roles(Role.SUPER_ADMIN)
export class SponsoredAdminController {
  constructor(private readonly sponsored: SponsoredService) {}

  @Get()
  list(@Query() q: KindQ) {
    return this.sponsored.list(q.kind);
  }

  @Get('counts')
  counts() {
    return this.sponsored.counts();
  }

  @Get(':id')
  get(@Param('id', ParseUUIDPipe) id: string) {
    return this.sponsored.get(id);
  }

  @Get(':id/report')
  report(@Param('id', ParseUUIDPipe) id: string) {
    return this.sponsored.report(id);
  }

  @Post()
  create(@Body() dto: PlacementDto, @CurrentUser() u: AuthUser, @ClientIp() ip: string) {
    checkImages(dto);
    return this.sponsored.create(dto, u, ip);
  }

  @Patch(':id')
  update(@Param('id', ParseUUIDPipe) id: string, @Body() dto: PlacementDto, @CurrentUser() u: AuthUser, @ClientIp() ip: string) {
    checkImages(dto);
    return this.sponsored.update(id, dto, u, ip);
  }

  @Post(':id/active')
  @HttpCode(200)
  setActive(@Param('id', ParseUUIDPipe) id: string, @Body() dto: ActiveDto, @CurrentUser() u: AuthUser, @ClientIp() ip: string) {
    return this.sponsored.setActive(id, dto.active, u, ip);
  }
}
