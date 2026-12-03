import { BadRequestException, Body, ConflictException, Controller, Get, Put, Headers, HttpCode, Inject, NotFoundException, Param, ParseUUIDPipe, Patch, Post, Query, Res } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsArray, IsBoolean, IsIn, IsInt, IsObject, IsOptional, IsString, IsUUID, Matches, Max, MaxLength, Min, MinLength, ValidateNested } from 'class-validator';
import type { Response } from 'express';
import { randomBytes } from 'node:crypto';
import { normalizePhone, Role } from '@aci/contracts';
import { API, APP_CONFIG, AuditService, ClientIp, CurrentUser, InternalHttpClient, Public, Roles, type AuthUser } from '@aci/nest-common';
import type { MarketingConfig } from './config';
import { PrismaService } from './prisma.service';
import { TrackingService } from './tracking.service';
import { parseRange, ReportsService, type Model } from './reports.service';
import { buildCampaignUrl, hostOf, isOwnHost, LINK_CODE_RE, slugify, type CampaignParams, type ConversionType, type GroupBy } from './attribution';

// ---------------------------------------------------------------- website collection (public)

class ParamsDto implements CampaignParams {
  @IsOptional() @IsString() @MaxLength(300) utm_source?: string;
  @IsOptional() @IsString() @MaxLength(300) utm_medium?: string;
  @IsOptional() @IsString() @MaxLength(300) utm_campaign?: string;
  @IsOptional() @IsString() @MaxLength(300) utm_content?: string;
  @IsOptional() @IsString() @MaxLength(300) utm_term?: string;
  @IsOptional() @IsString() @MaxLength(300) gclid?: string;
  @IsOptional() @IsString() @MaxLength(300) fbclid?: string;
  @IsOptional() @IsString() @MaxLength(60) aci_link?: string;
}

class IngestDto {
  @IsUUID() visitorId: string;
  @IsIn(['page_view', 'click']) type: 'page_view' | 'click';
  @IsIn(['public', 'portal']) site: 'public' | 'portal';
  @IsString() @MaxLength(500) path: string;
  @IsOptional() @IsString() @MaxLength(1000) referrer?: string;
  @IsOptional() @IsObject() @ValidateNested() @Type(() => ParamsDto) params?: ParamsDto;
  @IsOptional() @IsString() @MaxLength(1000) href?: string;
  @IsOptional() @IsString() @MaxLength(200) label?: string;
}

class IdentifyDto {
  @IsUUID() visitorId: string;
}

@ApiTags('marketing')
@Controller(`${API}/marketing`)
export class TrackingController {
  constructor(
    private readonly tracking: TrackingService,
    private readonly prisma: PrismaService,
  ) {}

  /** Sign-up form check: is this referral code live? Only says yes or no (never whose code it is). */
  @Public()
  @Get('referral/:code')
  async checkReferral(@Param('code') code: string) {
    const c = code.trim().toUpperCase();
    if (!REFERRAL_RE.test(c)) return { valid: false };
    const found = await this.prisma.referralCode.findUnique({ where: { code: c }, select: { active: true } });
    return { valid: !!found?.active, code: c };
  }

  /** Page views and tracked clicks from the website. No IP is stored; bots are dropped. */
  @Public()
  @Post('ingest')
  @HttpCode(204)
  async ingest(@Body() dto: IngestDto, @Headers('user-agent') ua?: string): Promise<void> {
    const path = dto.path.split('#')[0].split('?')[0] || '/';
    await this.tracking.ingest({ ...dto, path }, ua);
  }

  /** Links the browser's anonymous visitor id to the signed-in athlete. */
  @Post('identify')
  @HttpCode(200)
  async identify(@Body() dto: IdentifyDto, @CurrentUser() user: AuthUser) {
    if (user.role !== Role.ATHLETE) return { linked: false };
    return this.tracking.identify(dto.visitorId, user.id);
  }

  /** Short campaign link: counts the click and redirects to the page with its UTM parameters. */
  @Public()
  @Get('r/:code')
  async redirect(@Param('code') code: string, @Res() res: Response, @Headers('user-agent') ua?: string, @Headers('referer') referer?: string) {
    const target = /^[a-z0-9-]{1,40}$/i.test(code) ? await this.tracking.resolveShortLink(code, ua, referer) : this.tracking.shortLinkBase;
    res.setHeader('cache-control', 'no-store');
    res.setHeader('x-robots-tag', 'noindex');
    res.redirect(302, target);
  }
}

// ---------------------------------------------------------------- campaign links (super admin)

/** UTM values: lower-case, trimmed, spaces → underscores (reports group case-insensitively). */
const UTM_RE = /^[a-z0-9][a-z0-9._+\-]{0,99}$/;
/** Referral codes: upper-case letters, digits, dash, underscore; 2–40 long. */
const REFERRAL_RE = /^[A-Z0-9_-]{2,40}$/;
const normUtm = (v?: string | null) => (v ? v.trim().toLowerCase().replace(/\s+/g, '_') : '');

class CreateLinkDto {
  @IsString() @MinLength(2) @MaxLength(120) name: string;
  @IsString() @MaxLength(500) destinationUrl: string;
  @IsString() @MinLength(1) @MaxLength(100) utmSource: string;
  @IsString() @MinLength(1) @MaxLength(100) utmMedium: string;
  @IsString() @MinLength(1) @MaxLength(100) utmCampaign: string;
  @IsOptional() @IsString() @MaxLength(100) utmContent?: string;
  @IsOptional() @IsString() @MaxLength(100) utmTerm?: string;
  @IsOptional() @IsString() @Matches(LINK_CODE_RE, { message: 'code: 3–40 lower-case letters, digits or dashes' }) code?: string;
  @IsOptional() @IsString() @MaxLength(1000) notes?: string;
}

class UpdateLinkDto {
  @IsOptional() @IsString() @MinLength(2) @MaxLength(120) name?: string;
  @IsOptional() @IsString() @MaxLength(1000) notes?: string;
  @IsOptional() @IsBoolean() archived?: boolean;
}

class LinksQuery {
  @IsOptional() @IsIn(['true', 'false']) archived?: string;
  @IsOptional() @IsIn(['first', 'last']) model?: Model;
}

@ApiTags('marketing')
@Controller(`${API}/marketing/links`)
@Roles(Role.SUPER_ADMIN)
export class LinksController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly tracking: TrackingService,
    private readonly reports: ReportsService,
    private readonly audit: AuditService,
    @Inject(APP_CONFIG) private readonly config: MarketingConfig,
  ) {}

  private siteHosts() {
    return [this.config.publicWebUrl, this.config.studentWebUrl].map((u) => hostOf(u)).filter((h): h is string => !!h);
  }

  private view(l: { code: string; destinationUrl: string; utmSource: string; utmMedium: string; utmCampaign: string; utmContent: string | null; utmTerm: string | null }) {
    return { fullUrl: buildCampaignUrl(l), shortUrl: `${this.tracking.shortLinkBase}/${l.code}` };
  }

  /** Pages a link can point to. Any other page on the same sites can be typed in. */
  @Get('destinations')
  destinations() {
    const pub = this.config.publicWebUrl.replace(/\/$/, '');
    const portal = this.config.studentWebUrl.replace(/\/$/, '');
    return {
      sites: [pub, portal],
      pages: [
        { label: 'Home', url: `${pub}/` },
        { label: 'Scholarships', url: `${pub}/scholarships` },
        { label: 'Universities', url: `${pub}/universities` },
        { label: 'Pricing', url: `${pub}/pricing` },
        { label: 'About', url: `${pub}/about` },
        { label: 'Guides', url: `${pub}/guides` },
        { label: 'Contact', url: `${pub}/contact` },
        { label: 'Athlete sign-up / sign-in (portal)', url: `${portal}/login` },
      ],
    };
  }

  @Get()
  async list(@Query() q: LinksQuery) {
    const items = await this.prisma.campaignLink.findMany({
      where: q.archived === 'true' ? { archivedAt: { not: null } } : { archivedAt: null },
      orderBy: { createdAt: 'desc' },
      take: 500,
    });
    const conv = await this.reports.linkConversions(q.model ?? 'last');
    return items.map((l) => ({ ...l, ...this.view(l), conversions: conv.get(l.code) ?? {} }));
  }

  @Post()
  async create(@Body() dto: CreateLinkDto, @CurrentUser() user: AuthUser, @ClientIp() ip: string) {
    let url: URL;
    try {
      url = new URL(dto.destinationUrl.trim());
    } catch {
      throw new BadRequestException({ message: 'Destination must be a full URL on our website', code: 'BAD_DESTINATION' });
    }
    if (!['http:', 'https:'].includes(url.protocol) || !isOwnHost(url.hostname.toLowerCase().replace(/^www\./, ''), this.siteHosts())) {
      throw new BadRequestException({ message: 'Destination must be a page on the public site or the athlete portal', code: 'BAD_DESTINATION' });
    }
    for (const k of [...url.searchParams.keys()]) if (k.startsWith('utm_') || k === 'aci_link') url.searchParams.delete(k);
    url.hash = '';

    const utm = {
      utmSource: normUtm(dto.utmSource),
      utmMedium: normUtm(dto.utmMedium),
      utmCampaign: normUtm(dto.utmCampaign),
      utmContent: normUtm(dto.utmContent) || null,
      utmTerm: normUtm(dto.utmTerm) || null,
    };
    for (const [k, v] of Object.entries(utm)) {
      if (v && !UTM_RE.test(v)) throw new BadRequestException({ message: `${k}: use letters, digits, dot, dash, underscore or plus`, code: 'BAD_UTM' });
    }

    let code = dto.code?.toLowerCase();
    if (code) {
      if (await this.prisma.campaignLink.findUnique({ where: { code } })) throw new ConflictException({ message: 'That short code is taken', code: 'CODE_TAKEN' });
    } else {
      const base = slugify(utm.utmCampaign, 28) || 'link';
      for (let i = 0; i < 5 && !code; i++) {
        const candidate = `${base}-${randomBytes(3).toString('hex').slice(0, 4)}`;
        if (!(await this.prisma.campaignLink.findUnique({ where: { code: candidate } }))) code = candidate;
      }
      if (!code) throw new ConflictException({ message: 'Could not pick a short code, try again', code: 'CODE_TAKEN' });
    }

    const link = await this.prisma.$transaction(async (tx) => {
      const l = await tx.campaignLink.create({
        data: { ...utm, code: code!, name: dto.name.trim(), destinationUrl: url.toString(), notes: dto.notes?.trim() || null, createdById: user.id, createdByName: user.name ?? null },
      });
      await this.audit.log(user, { action: 'marketing.link.create', entityType: 'CampaignLink', entityId: l.id, after: l, ip }, tx);
      return l;
    });
    return { ...link, ...this.view(link), conversions: {} };
  }

  @Patch(':id')
  async update(@Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdateLinkDto, @CurrentUser() user: AuthUser, @ClientIp() ip: string) {
    const before = await this.prisma.campaignLink.findUnique({ where: { id } });
    if (!before) throw new NotFoundException({ message: 'Link not found', code: 'NOT_FOUND' });
    const link = await this.prisma.$transaction(async (tx) => {
      const l = await tx.campaignLink.update({
        where: { id },
        data: {
          ...(dto.name !== undefined ? { name: dto.name.trim() } : {}),
          ...(dto.notes !== undefined ? { notes: dto.notes.trim() || null } : {}),
          ...(dto.archived !== undefined ? { archivedAt: dto.archived ? (before.archivedAt ?? new Date()) : null } : {}),
        },
      });
      await this.audit.log(user, { action: 'marketing.link.update', entityType: 'CampaignLink', entityId: id, before, after: l, ip }, tx);
      return l;
    });
    return { ...link, ...this.view(link) };
  }
}

// ---------------------------------------------------------------- reports (super admin)

const DATE = /^\d{4}-\d{2}-\d{2}$/;

class RangeQuery {
  @IsOptional() @Matches(DATE) from?: string;
  @IsOptional() @Matches(DATE) to?: string;
  @IsOptional() @IsIn(['first', 'last']) model?: Model;
}

class CampaignQuery extends RangeQuery {
  @IsOptional() @IsIn(['campaign', 'source', 'medium', 'source_medium', 'source_medium_campaign']) groupBy?: GroupBy;
}

class FunnelQuery extends RangeQuery {
  @IsOptional() @IsString() @MaxLength(100) source?: string;
  @IsOptional() @IsString() @MaxLength(100) medium?: string;
  @IsOptional() @IsString() @MaxLength(100) campaign?: string;
}

class ConversionsQuery extends RangeQuery {
  @IsOptional() @IsIn(['SIGNUP', 'PROFILE_COMPLETED', 'APPLICATION_SUBMITTED', 'ADMIN_FEE_PAID']) type?: ConversionType;
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(200) limit?: number;
}

@ApiTags('marketing')
@Controller(`${API}/marketing/reports`)
@Roles(Role.SUPER_ADMIN)
export class MarketingReportsController {
  constructor(private readonly reports: ReportsService) {}

  @Get('campaigns')
  campaigns(@Query() q: CampaignQuery) {
    return this.reports.campaigns(parseRange(q.from, q.to), q.model ?? 'last', q.groupBy ?? 'source_medium_campaign');
  }

  @Get('funnel')
  funnel(@Query() q: FunnelQuery) {
    return this.reports.funnel(parseRange(q.from, q.to), q.model ?? 'last', { source: q.source, medium: q.medium, campaign: q.campaign });
  }

  @Get('conversions')
  conversions(@Query() q: ConversionsQuery) {
    return this.reports.recentConversions(parseRange(q.from, q.to), q.type, q.limit ?? 50);
  }
}

// ---------------------------------------------------------------- campaign names (super admin)

class CampaignNameDto {
  /** The raw utm_campaign value exactly as tracked, e.g. a Meta campaign id. */
  @IsString() @MinLength(1) @MaxLength(300) campaign: string;
  /** Empty removes the name. */
  @IsString() @MaxLength(120) name: string;
}

@ApiTags('marketing')
@Controller(`${API}/marketing/campaign-names`)
@Roles(Role.SUPER_ADMIN)
export class CampaignNamesController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly reports: ReportsService,
    private readonly audit: AuditService,
  ) {}

  @Get()
  list() {
    return this.reports.campaignList();
  }

  /** Sets (or with an empty name, removes) the friendly name for one campaign value. Tracked data is not changed. */
  @Put()
  async set(@Body() dto: CampaignNameDto, @CurrentUser() user: AuthUser, @ClientIp() ip: string) {
    const campaign = dto.campaign;
    const name = dto.name.trim().replace(/\s+/g, ' ');
    const before = await this.prisma.campaignName.findUnique({ where: { campaign } });
    return this.prisma.$transaction(async (tx) => {
      if (!name) {
        if (before) {
          await tx.campaignName.delete({ where: { campaign } });
          await this.audit.log(user, { action: 'marketing.campaign_name.delete', entityType: 'CampaignName', entityId: campaign, before, ip }, tx);
        }
        return { campaign, name: null };
      }
      const after = await tx.campaignName.upsert({
        where: { campaign },
        create: { campaign, name, updatedById: user.id, updatedByName: user.name ?? null },
        update: { name, updatedById: user.id, updatedByName: user.name ?? null },
      });
      await this.audit.log(user, { action: 'marketing.campaign_name.set', entityType: 'CampaignName', entityId: campaign, before, after, ip }, tx);
      return { campaign, name: after.name };
    });
  }
}

// ---------------------------------------------------------------- referral codes (super admin)

class CreateReferralDto {
  /** Employee (or partner) the code belongs to. */
  @IsString() @MinLength(2) @MaxLength(120) ownerName: string;
  /** Leave empty to make one from the name. */
  @IsOptional() @IsString() @MaxLength(40) code?: string;
  @IsOptional() @IsString() @MaxLength(80) team?: string;
  @IsOptional() @IsString() @MaxLength(500) notes?: string;
  /** Employee profile. Empty string clears a field on update. */
  @IsOptional() @IsString() @MaxLength(40) employeeId?: string;
  @IsOptional() @IsString() @MaxLength(80) designation?: string;
  @IsOptional() @IsString() @MaxLength(80) city?: string;
  /** YYYY-MM-DD, or empty to clear. */
  @IsOptional() @Matches(/^(\d{4}-\d{2}-\d{2})?$/, { message: 'Joining date: YYYY-MM-DD' }) joinedOn?: string;
  /** Employee's WhatsApp number and email, to send them the code. */
  @IsOptional() @IsString() @MaxLength(20) ownerPhone?: string;
  @IsOptional() @IsString() @MaxLength(200) ownerEmail?: string;
  /** Send the code to the employee straight away. */
  @IsOptional() @IsBoolean() send?: boolean;
}

class UpdateReferralDto {
  @IsOptional() @IsString() @MinLength(2) @MaxLength(120) ownerName?: string;
  @IsOptional() @IsString() @MaxLength(80) team?: string;
  @IsOptional() @IsString() @MaxLength(500) notes?: string;
  @IsOptional() @IsBoolean() active?: boolean;
  /** Employee profile. Empty string clears a field on update. */
  @IsOptional() @IsString() @MaxLength(40) employeeId?: string;
  @IsOptional() @IsString() @MaxLength(80) designation?: string;
  @IsOptional() @IsString() @MaxLength(80) city?: string;
  /** YYYY-MM-DD, or empty to clear. */
  @IsOptional() @Matches(/^(\d{4}-\d{2}-\d{2})?$/, { message: 'Joining date: YYYY-MM-DD' }) joinedOn?: string;
  /** Empty string clears it. */
  @IsOptional() @IsString() @MaxLength(20) ownerPhone?: string;
  @IsOptional() @IsString() @MaxLength(200) ownerEmail?: string;
}

class SendReferralDto {
  @IsOptional() @IsArray() @IsIn(['WHATSAPP', 'EMAIL'], { each: true }) channels?: ('WHATSAPP' | 'EMAIL')[];
}

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** Employee profile fields: undefined = unchanged, empty = cleared. */
function profileFields(dto: { employeeId?: string; designation?: string; city?: string; joinedOn?: string }) {
  const out: { employeeId?: string | null; designation?: string | null; city?: string | null; joinedOn?: Date | null } = {};
  for (const k of ['employeeId', 'designation', 'city'] as const) if (dto[k] !== undefined) out[k] = dto[k]!.trim().replace(/\s+/g, ' ') || null;
  if (dto.joinedOn !== undefined) {
    const d = dto.joinedOn ? new Date(`${dto.joinedOn}T00:00:00Z`) : null;
    if (d && (Number.isNaN(d.getTime()) || d.getTime() > Date.now() + 86_400_000)) throw new BadRequestException({ message: 'Enter a valid joining date', code: 'BAD_DATE' });
    out.joinedOn = d;
  }
  return out;
}

/** Validated contact fields: undefined = unchanged, null = cleared. */
function contactFields(dto: { ownerPhone?: string; ownerEmail?: string }) {
  const out: { ownerPhone?: string | null; ownerEmail?: string | null } = {};
  if (dto.ownerPhone !== undefined) {
    const raw = dto.ownerPhone.trim();
    if (!raw) out.ownerPhone = null;
    else {
      const phone = normalizePhone(raw);
      if (!phone) throw new BadRequestException({ message: 'Enter a valid mobile number for the employee', code: 'BAD_PHONE' });
      out.ownerPhone = phone;
    }
  }
  if (dto.ownerEmail !== undefined) {
    const email = dto.ownerEmail.trim().toLowerCase();
    if (email && !EMAIL_RE.test(email)) throw new BadRequestException({ message: 'Enter a valid email for the employee', code: 'BAD_EMAIL' });
    out.ownerEmail = email || null;
  }
  return out;
}

class ReferredQuery extends RangeQuery {
  @IsOptional() @IsUUID() codeId?: string;
  @IsOptional() @IsString() @MaxLength(40) raw?: string;
}

@ApiTags('marketing')
@Controller(`${API}/marketing/referral-codes`)
@Roles(Role.SUPER_ADMIN)
export class ReferralCodesController {
  constructor(
    @Inject(APP_CONFIG) private readonly config: MarketingConfig,
    private readonly prisma: PrismaService,
    private readonly reports: ReportsService,
    private readonly audit: AuditService,
    private readonly http: InternalHttpClient,
  ) {}

  private links(code: string) {
    const enc = encodeURIComponent(code);
    return {
      signupLink: `${this.config.studentWebUrl.replace(/\/$/, '')}/login?signup=1&ref=${enc}`,
      websiteLink: `${this.config.publicWebUrl.replace(/\/$/, '')}/?ref=${enc}`,
    };
  }

  /**
   * Sends the code and links to the employee by WhatsApp and/or email (whichever contact is on the code).
   * With `dashboard` (they have a staff-portal login on their mobile number) the email also carries the
   * dashboard address and WhatsApp gets the staff-portal access message, so they know where to see their points.
   */
  private async deliver(
    r: { id: string; code: string; ownerName: string; team: string | null; ownerPhone: string | null; ownerEmail: string | null },
    channels?: ('WHATSAPP' | 'EMAIL')[],
    dashboard = false,
  ) {
    const asked: ('WHATSAPP' | 'EMAIL')[] = channels?.length ? channels : ['WHATSAPP', 'EMAIL'];
    const want = asked.filter((c) => (c === 'WHATSAPP' ? !!r.ownerPhone : !!r.ownerEmail));
    if (!want.length) throw new BadRequestException({ message: 'Add the employee’s WhatsApp number or email first', code: 'NO_CONTACT' });
    const { queued } = await this.http.post<{ queued: number }>('notification', '/internal/notify', {
      templateKey: 'referral_code',
      channels: want,
      to: { ...(r.ownerPhone ? { whatsapp: r.ownerPhone, phone: r.ownerPhone } : {}), ...(r.ownerEmail ? { email: r.ownerEmail } : {}) },
      data: {
        name: r.ownerName,
        code: r.code,
        team: r.team ?? '',
        ...this.links(r.code),
        dashboardUrl: dashboard ? this.dashboardUrl() : '',
        // Plain-text email line (the HTML email shows dashboardUrl as a row).
        dashboardLine: dashboard ? `\nYour dashboard (sign in with your mobile number): ${this.dashboardUrl()}` : '',
      },
    });
    if (!queued) throw new BadRequestException({ message: 'The referral code message is switched off in Settings → Message templates', code: 'TEMPLATE_OFF' });
    let dashboardSent = false;
    if (dashboard && r.ownerPhone && want.includes('WHATSAPP')) {
      // Best effort: the code itself has gone out already.
      try {
        const res = await this.http.post<{ queued: number }>('notification', '/internal/notify', {
          templateKey: 'staff_invite',
          channels: ['WHATSAPP'],
          to: { whatsapp: r.ownerPhone, phone: r.ownerPhone },
          data: { role: 'Employee (my referrals and points)' },
        });
        dashboardSent = res.queued > 0;
      } catch {
        /* reported as dashboardSent: false */
      }
    }
    await this.prisma.referralCode.update({ where: { id: r.id }, data: { lastSentAt: new Date() } });
    return { queued, channels: want, dashboard, dashboardSent };
  }

  /** Where an employee signs in; the portal sends the Employee role straight to My referrals. */
  private dashboardUrl() {
    return `${this.config.adminWebUrl.replace(/\/$/, '')}/login`;
  }

  /**
   * Gives the employee a staff-portal login (Employee role: only "My referrals") on the code's mobile number.
   * A number that already has a staff login is linked to it; an athlete's number is not (they would lose their portal).
   */
  private async portalAccess(r: { id: string; ownerName: string; ownerPhone: string | null; ownerUserId: string | null }): Promise<string | null> {
    if (!r.ownerPhone) {
      if (r.ownerUserId) await this.prisma.referralCode.update({ where: { id: r.id }, data: { ownerUserId: null } });
      return null;
    }
    try {
      const u = await this.http.post<{ id: string; role: string }>('auth', '/internal/users/ensure-employee', { phone: r.ownerPhone, fullName: r.ownerName });
      if (u.role === 'ATHLETE') {
        if (r.ownerUserId) await this.prisma.referralCode.update({ where: { id: r.id }, data: { ownerUserId: null } });
        return 'This number belongs to an athlete account, so it cannot also open the employee referral dashboard. Use another number.';
      }
      if (u.id !== r.ownerUserId) await this.prisma.referralCode.update({ where: { id: r.id }, data: { ownerUserId: u.id } });
      return null;
    } catch (err) {
      return `Dashboard login not set up: ${(err as Error).message}`;
    }
  }

  @Get()
  list(@Query() q: RangeQuery) {
    return this.reports.referralStats(parseRange(q.from, q.to));
  }

  @Get('athletes')
  athletes(@Query() q: ReferredQuery) {
    return this.reports.referredAthletes(parseRange(q.from, q.to), { codeId: q.codeId, raw: q.raw });
  }

  @Post()
  async create(@Body() dto: CreateReferralDto, @CurrentUser() user: AuthUser, @ClientIp() ip: string) {
    const ownerName = dto.ownerName.trim().replace(/\s+/g, ' ');
    let code = dto.code?.trim().toUpperCase();
    if (code) {
      if (!REFERRAL_RE.test(code)) throw new BadRequestException({ message: 'Code: 2–40 letters, digits, dash or underscore', code: 'BAD_CODE' });
      if (await this.prisma.referralCode.findUnique({ where: { code } })) throw new ConflictException({ message: 'That code is already taken', code: 'CODE_TAKEN' });
    } else {
      const base = (slugify(ownerName.split(' ')[0] ?? '', 12) || 'ACI').toUpperCase().replace(/-/g, '');
      for (let i = 0; i < 8 && !code; i++) {
        const candidate = `${base}${100 + Math.floor(Math.random() * 900)}`;
        if (!(await this.prisma.referralCode.findUnique({ where: { code: candidate } }))) code = candidate;
      }
      if (!code) throw new ConflictException({ message: 'Could not pick a code, try again or type one', code: 'CODE_TAKEN' });
    }
    const contact = contactFields(dto);
    const created = await this.prisma.$transaction(async (tx) => {
      const r = await tx.referralCode.create({
        data: {
          code: code!,
          ownerName,
          team: dto.team?.trim() || null,
          notes: dto.notes?.trim() || null,
          ...profileFields(dto),
          ...contact,
          createdById: user.id,
          createdByName: user.name ?? null,
        },
      });
      await this.audit.log(user, { action: 'marketing.referral_code.create', entityType: 'ReferralCode', entityId: r.id, after: r, ip }, tx);
      return r;
    });
    const accessWarning = await this.portalAccess(created);
    if (!dto.send) return { ...created, sent: null, accessWarning };
    // The code exists either way; a failed send is reported, not rolled back.
    try {
      const sent = await this.deliver(created, undefined, !!created.ownerPhone && !accessWarning);
      await this.audit.log(user, { action: 'marketing.referral_code.send', entityType: 'ReferralCode', entityId: created.id, after: sent, ip });
      return { ...created, sent, accessWarning };
    } catch (err) {
      return { ...created, sent: null, sendError: (err as Error).message, accessWarning };
    }
  }

  @Post(':id/send')
  @HttpCode(200)
  async send(@Param('id', ParseUUIDPipe) id: string, @Body() dto: SendReferralDto, @CurrentUser() user: AuthUser, @ClientIp() ip: string) {
    const r = await this.prisma.referralCode.findUnique({ where: { id } });
    if (!r) throw new NotFoundException({ message: 'Referral code not found', code: 'NOT_FOUND' });
    if (!r.active) throw new BadRequestException({ message: 'Switch the code on before sending it', code: 'INACTIVE' });
    const accessWarning = r.ownerType === 'EMPLOYEE' ? await this.portalAccess(r) : 'Not an employee code';
    const sent = await this.deliver(r, dto.channels, !!r.ownerPhone && !accessWarning);
    await this.audit.log(user, { action: 'marketing.referral_code.send', entityType: 'ReferralCode', entityId: id, after: sent, ip });
    return { ...sent, accessWarning: r.ownerType === 'EMPLOYEE' ? accessWarning : null };
  }

  @Patch(':id')
  async update(@Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdateReferralDto, @CurrentUser() user: AuthUser, @ClientIp() ip: string) {
    const before = await this.prisma.referralCode.findUnique({ where: { id } });
    if (!before) throw new NotFoundException({ message: 'Referral code not found', code: 'NOT_FOUND' });
    const updated = await this.prisma.$transaction(async (tx) => {
      const r = await tx.referralCode.update({
        where: { id },
        data: {
          ...(dto.ownerName !== undefined ? { ownerName: dto.ownerName.trim().replace(/\s+/g, ' ') } : {}),
          ...(dto.team !== undefined ? { team: dto.team.trim() || null } : {}),
          ...(dto.notes !== undefined ? { notes: dto.notes.trim() || null } : {}),
          ...(dto.active !== undefined ? { active: dto.active } : {}),
          ...profileFields(dto),
          ...contactFields(dto),
        },
      });
      await this.audit.log(user, { action: 'marketing.referral_code.update', entityType: 'ReferralCode', entityId: id, before, after: r, ip }, tx);
      return r;
    });
    const accessWarning = before.ownerType === 'EMPLOYEE' ? await this.portalAccess(updated) : null;
    return { ...updated, accessWarning };
  }
}
