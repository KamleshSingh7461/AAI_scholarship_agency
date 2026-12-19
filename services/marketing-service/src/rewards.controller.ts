import { BadRequestException, Body, Controller, Get, HttpCode, Inject, NotFoundException, Param, ParseUUIDPipe, Post, Put, Query } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsIn, IsInt, IsObject, IsOptional, IsString, IsUUID, Matches, Max, MaxLength, Min, MinLength, NotEquals } from 'class-validator';
import { normalizePhone, Role } from '@aci/contracts';
import { API, APP_CONFIG, AuditService, ClientIp, CurrentUser, Internal, InternalHttpClient, Roles, type AuthUser } from '@aci/nest-common';
import type { MarketingConfig } from './config';
import { MembershipService } from './membership.service';
import { PrismaService } from './prisma.service';
import { nextReferralReward, randomCode, referralCoinsTotal } from './rewards';
import { COIN, PAID_MEMBERSHIP, RewardsService } from './rewards.service';

// ---------------------------------------------------------------- helpers

const IST_MS = 5.5 * 3_600_000;

/** 'YYYY-MM' (India time) → [start, end) as UTC instants. */
function monthRange(month?: string): { from: Date; to: Date } | null {
  if (!month) return null;
  const m = /^(\d{4})-(\d{2})$/.exec(month);
  if (!m) throw new BadRequestException({ message: 'Month must look like 2026-12', code: 'BAD_MONTH' });
  const y = Number(m[1]);
  const mo = Number(m[2]) - 1;
  return { from: new Date(Date.UTC(y, mo, 1) - IST_MS), to: new Date(Date.UTC(y, mo + 1, 1) - IST_MS) };
}

/** 'YYYY-MM' of an instant in India time. */
const monthOf = (d: Date) => new Date(d.getTime() + IST_MS).toISOString().slice(0, 7);

const inRange = (d: Date | null | undefined, r: { from: Date; to: Date } | null) => !!d && (!r || (d >= r.from && d < r.to));

/** "Riya V." — what an athlete sees about the athletes they invited. */
function shortName(full?: string | null) {
  const parts = (full ?? '').trim().split(/\s+/).filter(Boolean);
  if (!parts.length) return null;
  return parts.length === 1 ? parts[0] : `${parts[0]} ${parts[parts.length - 1][0]}.`;
}

const maskPhone = (p?: string | null) => (p ? `${p.slice(0, 3)} ••••• ${p.slice(-4)}` : null);

class PageQ {
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) page = 1;
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(200) pageSize = 25;
}

class MonthQ {
  @IsOptional() @Matches(/^\d{4}-\d{2}$/) month?: string;
}

/** Name for the receipt and GST invoice, asked before paying when the profile has none yet. */
class MembershipCheckoutDto {
  @IsOptional() @IsString() @MinLength(1) @MaxLength(60) firstName?: string;
  @IsOptional() @IsString() @MinLength(1) @MaxLength(60) lastName?: string;
}

// ---------------------------------------------------------------- athlete: membership & my rewards

@ApiTags('membership & rewards')
@Controller(`${API}/marketing`)
@Roles(Role.ATHLETE)
export class AthleteRewardsController {
  constructor(
    @Inject(APP_CONFIG) private readonly config: MarketingConfig,
    private readonly prisma: PrismaService,
    private readonly rewards: RewardsService,
    private readonly membership: MembershipService,
    private readonly http: InternalHttpClient,
  ) {}

  @Get('membership')
  async membershipView(@CurrentUser() u: AuthUser) {
    const [v, s, coins] = await Promise.all([this.membership.view(u.id), this.rewards.settings(), this.rewards.balance(u.id)]);
    const [completed, elite] = await Promise.all([
      this.prisma.profileCompletion.findUnique({ where: { userId: u.id } }),
      this.prisma.athletePerk.findFirst({ where: { userId: u.id, kind: 'ELITE_BADGE', status: 'DELIVERED' }, select: { id: true } }),
    ]);
    return { ...v, welcomeCoins: s.membership.welcomeCoins, profileComplete: !!completed, coins: coins.balance, limits: s.limits, elite: !!elite };
  }

  @Post('membership/checkout')
  @HttpCode(200)
  checkout(@CurrentUser() u: AuthUser, @Body() body: MembershipCheckoutDto) {
    return this.membership.checkout(u, body);
  }

  /** The athlete's own referral code, created on first visit. */
  private async myCode(u: AuthUser) {
    const existing = await this.rewards.athleteCode(this.prisma, u.id);
    if (existing) return existing;
    const a = await this.http.get<{ firstName?: string | null }>('athlete', `/internal/athletes/by-user/${u.id}`).catch(() => null);
    const base = ((a?.firstName ?? '').toUpperCase().replace(/[^A-Z]/g, '').slice(0, 6) || 'ATH');
    for (let i = 0; i < 10; i++) {
      const code = `${base}${randomCode(4)}`;
      try {
        return await this.prisma.referralCode.create({ data: { code, ownerName: a?.firstName ?? 'Athlete', ownerType: 'ATHLETE', ownerUserId: u.id, team: 'Athletes' } });
      } catch (err) {
        if ((err as { code?: string }).code !== 'P2002') throw err;
        const again = await this.rewards.athleteCode(this.prisma, u.id);
        if (again) return again;
      }
    }
    throw new BadRequestException({ message: 'Could not create your referral code, try again', code: 'CODE_TAKEN' });
  }

  @Get('rewards/me')
  async mine(@CurrentUser() u: AuthUser) {
    const s = await this.rewards.settings();
    const code = await this.myCode(u);
    const enc = encodeURIComponent(code.code);
    const [coins, referrals, completedSelf, earned] = await Promise.all([
      this.rewards.balance(u.id),
      this.prisma.referral.findMany({ where: { codeId: code.id }, orderBy: { createdAt: 'desc' }, take: 500 }),
      this.prisma.profileCompletion.findUnique({ where: { userId: u.id } }),
      this.prisma.coinEntry.groupBy({ by: ['kind'], where: { userId: u.id, amount: { gt: 0 } }, _sum: { amount: true } }),
    ]);
    // Boost coins taken back (a referred member was refunded) don't count as earned.
    const boostBack = (await this.prisma.coinEntry.aggregate({ where: { userId: u.id, kind: COIN.REVERSAL, dedupeKey: { startsWith: `reverse:boost:${u.id}:` } }, _sum: { amount: true } }))._sum.amount ?? 0;
    const ids = referrals.map((r) => r.userId);
    const [done, people] = await Promise.all([
      ids.length ? this.prisma.profileCompletion.findMany({ where: { userId: { in: ids } } }) : [],
      ids.length ? this.http.post<{ userId: string; fullName: string | null }[]>('athlete', '/internal/athletes/lookup', { userIds: ids }).catch(() => []) : [],
    ]);
    const doneAt = new Map(done.map((d) => [d.userId, d.completedAt]));
    const name = new Map(people.map((p) => [p.userId, p.fullName]));
    const countedIds = referrals.filter((r) => r.review === 'OK' && doneAt.has(r.userId)).map((r) => r.userId);
    const counted = countedIds.length;
    const [paid, perks] = await Promise.all([
      ids.length ? this.prisma.membership.findMany({ where: { userId: { in: ids }, status: { in: PAID_MEMBERSHIP } }, distinct: ['userId'], select: { userId: true } }) : [],
      this.prisma.athletePerk.findMany({ where: { userId: u.id, status: { not: 'REVOKED' } }, orderBy: [{ milestone: 'asc' }, { kind: 'asc' }] }),
    ]);
    const isMember = new Set(paid.map((p) => p.userId));
    const members = countedIds.filter((id) => isMember.has(id)).length;
    const ar = s.athleteReferral;
    const stepCoins = (step: number) => (step > 0 ? (ar.tiers.find((t) => t.at === step)?.coins ?? 0) : ar.afterLastTier);
    const sum = (k: string) => earned.find((e) => e.kind === k)?._sum.amount ?? 0;
    return {
      code: code.code,
      signupLink: `${this.config.studentWebUrl.replace(/\/$/, '')}/login?signup=1&ref=${enc}`,
      websiteLink: `${this.config.publicWebUrl.replace(/\/$/, '')}/?ref=${enc}`,
      programme: { enabled: s.athleteReferral.enabled, tiers: s.athleteReferral.tiers, afterLastTier: s.athleteReferral.afterLastTier, parentBonusPct: s.athleteReferral.parentBonusPct, expiryDays: s.coins.expiryDays },
      profileComplete: !!completedSelf,
      coins: coins.balance,
      nextExpiry: coins.nextExpiry,
      earned: { welcome: sum(COIN.WELCOME), referrals: sum(COIN.REFERRAL), bonus: sum(COIN.BONUS), boost: sum(COIN.BOOST) + boostBack, other: sum(COIN.ADMIN_CREDIT) },
      memberReferrals: members,
      boosts: ar.memberBoosts.map((b) => ({
        members: b.members,
        step: b.step,
        multiplier: b.multiplier,
        perks: b.perks,
        /** What the step pays with the boost (e.g. 1,000 → 3,000), per referral for step 0. */
        coins: stepCoins(b.step) * b.multiplier,
        normalCoins: stepCoins(b.step),
        reached: members >= b.members,
      })),
      perks: perks.map((p) => ({ id: p.id, kind: p.kind, milestone: p.milestone, couponCode: p.couponCode, status: p.status, unlockedAt: p.unlockedAt, deliveredAt: p.deliveredAt, note: p.note })),
      elite: perks.some((p) => p.kind === 'ELITE_BADGE' && p.status === 'DELIVERED'),
      counts: { invited: referrals.length, completed: counted, pending: referrals.length - counted },
      referralCoinsSoFar: referralCoinsTotal(counted, s.athleteReferral),
      next: nextReferralReward(counted, s.athleteReferral),
      invited: referrals.map((r) => ({
        name: shortName(name.get(r.userId)) ?? 'New athlete',
        joinedAt: r.createdAt,
        profileCompletedAt: doneAt.get(r.userId) ?? null,
        member: isMember.has(r.userId),
        status: r.review !== 'OK' ? 'UNDER_REVIEW' : doneAt.has(r.userId) ? 'COUNTED' : 'SIGNED_UP',
      })),
    };
  }

  @Get('rewards/me/history')
  async history(@CurrentUser() u: AuthUser, @Query() q: PageQ) {
    const where = { userId: u.id };
    const [items, total] = await Promise.all([
      this.prisma.coinEntry.findMany({ where, orderBy: { createdAt: 'desc' }, skip: (q.page - 1) * q.pageSize, take: q.pageSize, select: { id: true, kind: true, amount: true, remaining: true, expiresAt: true, note: true, createdAt: true } }),
      this.prisma.coinEntry.count({ where }),
    ]);
    return { items, total, page: q.page, pageSize: q.pageSize };
  }
}

// ---------------------------------------------------------------- employee: my referrals & points

interface ReferredRow {
  userId: string;
  name: string | null;
  /** Who signed up: from the athlete profile, or the login account before the profile is started. */
  athleteCode: string | null;
  /** NOT_STARTED when there is no profile yet, else the profile status (DRAFT, SUBMITTED, APPROVED, ...). */
  profileStatus: string;
  sport: string | null;
  city: string | null;
  state: string | null;
  gender: string | null;
  age: number | null;
  phone: string | null;
  email: string | null;
  code: string;
  signedUpAt: Date;
  profileCompletedAt: Date | null;
  membershipAt: Date | null;
  adminFeeAt: Date | null;
  membershipPoints: number;
  adminFeePoints: number;
  review: string;
}

interface AthleteSummary {
  userId: string;
  fullName: string | null;
  athleteCode: string | null;
  status: string;
  primarySport: string | null;
  city: string | null;
  state: string | null;
  gender: string | null;
  age: number | null;
  phone: string | null;
  email: string | null;
}

/** Referral history and points of employee codes (shared by the employee's own page and the admin view). */
async function employeeReport(prisma: PrismaService, http: InternalHttpClient, codeIds: string[], month: { from: Date; to: Date } | null) {
  const [codes, referrals, points] = await Promise.all([
    prisma.referralCode.findMany({ where: { id: { in: codeIds } }, select: { id: true, code: true, ownerName: true, team: true, active: true } }),
    prisma.referral.findMany({ where: { codeId: { in: codeIds } }, orderBy: { createdAt: 'desc' } }),
    prisma.employeePoints.findMany({ where: { codeId: { in: codeIds }, reversedAt: null } }),
  ]);
  const ids = referrals.map((r) => r.userId);
  const [done, members, fees, people] = await Promise.all([
    ids.length ? prisma.profileCompletion.findMany({ where: { userId: { in: ids } } }) : [],
    ids.length ? prisma.membership.findMany({ where: { userId: { in: ids }, status: { in: PAID_MEMBERSHIP } }, orderBy: { paidAt: 'asc' } }) : [],
    ids.length ? prisma.conversion.findMany({ where: { userId: { in: ids }, type: 'ADMIN_FEE_PAID' }, orderBy: { occurredAt: 'asc' } }) : [],
    ids.length ? http.post<AthleteSummary[]>('athlete', '/internal/athletes/lookup', { userIds: ids }).catch(() => [] as AthleteSummary[]) : ([] as AthleteSummary[]),
  ]);
  // Login accounts, for the phone of athletes who have not started a profile yet.
  const accounts = ids.length
    ? await http.post<{ id: string; phone: string; email: string | null }[]>('auth', '/internal/users/lookup', { ids: ids.slice(0, 500) }).catch(() => [])
    : [];
  const account = new Map(accounts.map((a) => [a.id, a]));
  const profile = new Map(people.map((p) => [p.userId, p]));
  const codeOf = new Map(codes.map((c) => [c.id, c]));
  const doneAt = new Map(done.map((d) => [d.userId, d.completedAt]));
  const memberAt = new Map<string, Date>();
  for (const m of members) if (m.paidAt && !memberAt.has(m.userId)) memberAt.set(m.userId, m.paidAt);
  const feeAt = new Map<string, Date>();
  for (const f of fees) if (!feeAt.has(f.userId)) feeAt.set(f.userId, f.occurredAt);
  const pts = (uid: string, kind: string) => points.find((p) => p.athleteUserId === uid && p.kind === kind)?.points ?? 0;

  const rows: ReferredRow[] = referrals.map((r) => {
    const p = profile.get(r.userId);
    const a = account.get(r.userId);
    return {
      userId: r.userId,
      name: p?.fullName ?? null,
      athleteCode: p?.athleteCode ?? null,
      profileStatus: p?.status ?? 'NOT_STARTED',
      sport: p?.primarySport ?? null,
      city: p?.city ?? null,
      state: p?.state ?? null,
      gender: p?.gender ?? null,
      age: p?.age ?? null,
      phone: p?.phone ?? a?.phone ?? null,
      email: p?.email ?? a?.email ?? null,
      code: codeOf.get(r.codeId!)?.code ?? r.rawCode,
      signedUpAt: r.createdAt,
      profileCompletedAt: doneAt.get(r.userId) ?? null,
      membershipAt: memberAt.get(r.userId) ?? null,
      adminFeeAt: feeAt.get(r.userId) ?? null,
      membershipPoints: pts(r.userId, 'MEMBERSHIP'),
      adminFeePoints: pts(r.userId, 'ADMIN_FEE'),
      review: r.review,
    };
  });

  const summarize = (range: { from: Date; to: Date } | null) => {
    const p = points.filter((x) => inRange(x.earnedAt, range));
    return {
      referrals: rows.filter((r) => inRange(r.signedUpAt, range)).length,
      profilesCompleted: rows.filter((r) => inRange(r.profileCompletedAt, range)).length,
      memberships: p.filter((x) => x.kind === 'MEMBERSHIP').length,
      adminFees: p.filter((x) => x.kind === 'ADMIN_FEE').length,
      membershipPoints: p.filter((x) => x.kind === 'MEMBERSHIP').reduce((a, x) => a + x.points, 0),
      adminFeePoints: p.filter((x) => x.kind === 'ADMIN_FEE').reduce((a, x) => a + x.points, 0),
      totalPoints: p.reduce((a, x) => a + x.points, 0),
    };
  };

  // Last 12 months, newest first.
  const months: string[] = [];
  const now = new Date(Date.now() + IST_MS);
  for (let i = 0; i < 12; i++) months.push(new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - i, 1)).toISOString().slice(0, 7));
  const monthly = months.map((m) => ({ month: m, ...summarize(monthRange(m)) }));

  // History rows that had activity in the chosen month (or all).
  const history = month
    ? rows.filter((r) => [r.signedUpAt, r.profileCompletedAt, r.membershipAt, r.adminFeeAt].some((d) => inRange(d, month)))
    : rows;

  return { codes, allTime: summarize(null), period: summarize(month), monthly, history, monthOf };
}

@ApiTags('membership & rewards')
@Controller(`${API}/marketing/my-referrals`)
@Roles(Role.EMPLOYEE, Role.ADMIN, Role.FINANCE, Role.REVIEWER)
export class EmployeeReferralsController {
  constructor(
    @Inject(APP_CONFIG) private readonly config: MarketingConfig,
    private readonly prisma: PrismaService,
    private readonly http: InternalHttpClient,
  ) {}

  /** Whether this login owns an employee referral code: staff of any role can also be an employee. */
  @Get('has')
  async has(@CurrentUser() u: AuthUser) {
    const n = await this.prisma.referralCode.count({ where: { ownerType: 'EMPLOYEE', ownerUserId: u.id } });
    return { has: n > 0 };
  }

  @Get()
  async mine(@CurrentUser() u: AuthUser, @Query() q: MonthQ) {
    const codes = await this.prisma.referralCode.findMany({ where: { ownerType: 'EMPLOYEE', ownerUserId: u.id }, orderBy: { createdAt: 'asc' } });
    if (!codes.length) return { codes: [], allTime: null, period: null, monthly: [], history: [], links: [], me: null };
    const first = codes[0];
    // The employee's own profile, as the super admin keeps it in Membership & rewards → Employees.
    const me = {
      name: first.ownerName,
      designation: first.designation,
      employeeId: first.employeeId,
      team: first.team,
      city: first.city,
      joinedOn: first.joinedOn,
      phone: first.ownerPhone,
      email: first.ownerEmail,
      addedBy: first.createdByName,
      addedOn: first.createdAt,
      lastInviteAt: first.lastSentAt,
    };
    const r = await employeeReport(this.prisma, this.http, codes.map((c) => c.id), monthRange(q.month));
    const base = this.config.studentWebUrl.replace(/\/$/, '');
    const site = this.config.publicWebUrl.replace(/\/$/, '');
    return {
      ...r,
      monthOf: undefined,
      links: r.codes.map((c) => ({ code: c.code, active: c.active, signupLink: `${base}/login?signup=1&ref=${encodeURIComponent(c.code)}`, websiteLink: `${site}/?ref=${encodeURIComponent(c.code)}` })),
      me,
      // Employees see who signed up (name, athlete code, sport, place, stage) with a masked phone and no email.
      history: r.history.map(({ userId: _u, email: _e, phone, ...rest }) => ({ ...rest, phone: maskPhone(phone) })),
    };
  }
}

// ---------------------------------------------------------------- admin

class AdjustDto {
  @IsUUID() userId: string;
  /** Positive adds coins, negative takes them away. */
  @Type(() => Number) @IsInt() @NotEquals(0) @Min(-1_000_000) @Max(1_000_000) amount: number;
  @IsString() @MinLength(3) @MaxLength(300) reason: string;
}

class ReviewDto {
  @IsIn(['OK', 'HELD', 'REJECTED']) review: 'OK' | 'HELD' | 'REJECTED';
  @IsOptional() @IsString() @MaxLength(300) note?: string;
}

class MembersQ extends PageQ {
  @IsOptional() @IsIn(['ACTIVE', 'EXPIRED', 'REFUNDED', 'PENDING', 'CANCELLED']) status?: string;
}

class ReferralsQ extends PageQ {
  @IsOptional() @IsIn(['OK', 'HELD', 'REJECTED']) review?: string;
}

class EmployeeQ extends MonthQ {
  @IsOptional() @IsUUID() codeId?: string;
}

class LookupQ {
  @IsString() @MaxLength(20) phone: string;
}

class RangeQ {
  @IsOptional() @Matches(/^\d{4}-\d{2}-\d{2}$/) from?: string;
  @IsOptional() @Matches(/^\d{4}-\d{2}-\d{2}$/) to?: string;
}

class PerksQ extends PageQ {
  @IsOptional() @IsIn(['UNLOCKED', 'DELIVERED', 'REVOKED']) status?: string;
  @IsOptional() @IsIn(['MASTERCLASS', 'GOODIE_BAG', 'ELITE_BADGE']) kind?: string;
}

class DeliverDto {
  @IsOptional() @IsString() @MaxLength(300) note?: string;
}

class SettingsDto {
  @IsObject() settings: Record<string, unknown>;
}

@ApiTags('membership & rewards')
@Controller(`${API}/marketing/rewards`)
@Roles(Role.SUPER_ADMIN)
export class RewardsAdminController {
  constructor(
    @Inject(APP_CONFIG) private readonly config: MarketingConfig,
    private readonly prisma: PrismaService,
    private readonly rewards: RewardsService,
    private readonly audit: AuditService,
    private readonly http: InternalHttpClient,
  ) {}

  private names(ids: string[]) {
    return ids.length
      ? this.http.post<{ userId: string; fullName: string | null; athleteCode: string | null; phone: string | null; email: string | null }[]>('athlete', '/internal/athletes/lookup', { userIds: [...new Set(ids)] }).catch(() => [])
      : Promise.resolve([]);
  }

  @Get('settings')
  settings() {
    return this.rewards.settings();
  }

  @Put('settings')
  saveSettings(@Body() dto: SettingsDto, @CurrentUser() u: AuthUser, @ClientIp() ip: string) {
    return this.rewards.saveSettings(dto.settings, u, ip);
  }

  /** Headline numbers for the Membership & rewards page. */
  @Get('overview')
  async overview(@Query() q: RangeQ) {
    const from = q.from ? new Date(`${q.from}T00:00:00+05:30`) : new Date(Date.now() - 30 * 86_400_000);
    const to = q.to ? new Date(new Date(`${q.to}T00:00:00+05:30`).getTime() + 86_400_000) : new Date();
    const now = new Date();
    const [active, sold, revenue, coinsByKind, outstanding, points] = await Promise.all([
      this.prisma.membership.count({ where: { status: 'ACTIVE', startsAt: { lte: now }, endsAt: { gt: now } } }),
      this.prisma.membership.count({ where: { paidAt: { gte: from, lt: to }, status: { in: [...PAID_MEMBERSHIP, 'REFUNDED'] } } }),
      this.prisma.membership.aggregate({ where: { paidAt: { gte: from, lt: to }, status: { in: PAID_MEMBERSHIP } }, _sum: { amountMinor: true, taxMinor: true } }),
      this.prisma.coinEntry.groupBy({ by: ['kind'], where: { createdAt: { gte: from, lt: to } }, _sum: { amount: true }, _count: true }),
      this.prisma.coinEntry.aggregate({ where: { remaining: { gt: 0 }, OR: [{ expiresAt: null }, { expiresAt: { gt: now } }] }, _sum: { remaining: true } }),
      this.prisma.employeePoints.groupBy({ by: ['kind'], where: { earnedAt: { gte: from, lt: to }, reversedAt: null }, _sum: { points: true }, _count: true }),
    ]);
    return {
      from,
      to,
      members: { active, sold, revenueInr: Number(revenue._sum.amountMinor ?? 0n) / 100, gstInr: Number(revenue._sum.taxMinor ?? 0n) / 100 },
      coins: { outstanding: outstanding._sum.remaining ?? 0, byKind: coinsByKind.map((k) => ({ kind: k.kind, coins: k._sum.amount ?? 0, entries: k._count })) },
      employeePoints: points.map((p) => ({ kind: p.kind, points: p._sum.points ?? 0, conversions: p._count })),
    };
  }

  // ---------- members & FGSN coupons

  @Get('members')
  async members(@Query() q: MembersQ) {
    const where = q.status ? { status: q.status } : { status: { not: 'PENDING' } };
    const [items, total] = await Promise.all([
      this.prisma.membership.findMany({ where, orderBy: { createdAt: 'desc' }, skip: (q.page - 1) * q.pageSize, take: q.pageSize }),
      this.prisma.membership.count({ where }),
    ]);
    const who = new Map((await this.names(items.map((m) => m.userId))).map((p) => [p.userId, p]));
    return {
      items: items.map((m) => ({
        ...m,
        amountInr: Number(m.amountMinor) / 100,
        taxInr: Number(m.taxMinor) / 100,
        amountMinor: undefined,
        taxMinor: undefined,
        name: who.get(m.userId)?.fullName ?? null,
        athleteCode: who.get(m.userId)?.athleteCode ?? null,
      })),
      total,
      page: q.page,
      pageSize: q.pageSize,
    };
  }

  /** Every coupon issued, for sending to FGSN Learn (they set the discount). */
  @Get('coupons')
  async coupons(@CurrentUser() u: AuthUser, @ClientIp() ip: string) {
    const rows = await this.prisma.membership.findMany({ where: { couponCode: { not: null } }, orderBy: { paidAt: 'asc' } });
    const who = new Map((await this.names(rows.map((m) => m.userId))).map((p) => [p.userId, p]));
    await this.audit.log(u, { action: 'rewards.coupons.export', entityType: 'Membership', entityId: 'coupons', after: { count: rows.length }, ip });
    return rows.map((m) => ({
      couponCode: m.couponCode,
      membershipNo: m.membershipNo,
      status: m.status,
      name: who.get(m.userId)?.fullName ?? null,
      athleteCode: who.get(m.userId)?.athleteCode ?? null,
      email: who.get(m.userId)?.email ?? null,
      phone: who.get(m.userId)?.phone ?? null,
      startsAt: m.startsAt,
      endsAt: m.endsAt,
    }));
  }

  // ---------- ACI Coins wallets

  @Get('coins/lookup')
  async lookup(@Query() q: LookupQ) {
    const phone = normalizePhone(q.phone);
    if (!phone) throw new BadRequestException({ message: 'Enter a valid mobile number', code: 'BAD_PHONE' });
    const [user] = await this.http.post<{ id: string; role: string }[]>('auth', '/internal/users/by-phones', { phones: [phone] });
    if (!user) throw new NotFoundException({ message: 'No account with that number', code: 'NOT_FOUND' });
    if (user.role !== 'ATHLETE') throw new BadRequestException({ message: 'That number is not an athlete account', code: 'NOT_ATHLETE' });
    return { userId: user.id };
  }

  @Get('coins/wallet/:userId')
  async wallet(@Param('userId', ParseUUIDPipe) userId: string, @Query() q: PageQ) {
    const [b, items, total, who, code, ref, completed] = await Promise.all([
      this.rewards.balance(userId),
      this.prisma.coinEntry.findMany({ where: { userId }, orderBy: { createdAt: 'desc' }, skip: (q.page - 1) * q.pageSize, take: q.pageSize }),
      this.prisma.coinEntry.count({ where: { userId } }),
      this.names([userId]),
      this.rewards.athleteCode(this.prisma, userId),
      this.rewards.referrerOf(this.prisma, userId),
      this.prisma.profileCompletion.findUnique({ where: { userId } }),
    ]);
    const membership = await this.prisma.membership.findFirst({ where: { userId, status: { not: 'PENDING' } }, orderBy: { createdAt: 'desc' } });
    return {
      userId,
      name: who[0]?.fullName ?? null,
      athleteCode: who[0]?.athleteCode ?? null,
      phone: maskPhone(who[0]?.phone),
      profileCompletedAt: completed?.completedAt ?? null,
      membership: membership ? { membershipNo: membership.membershipNo, status: membership.status, endsAt: membership.endsAt, couponCode: membership.couponCode } : null,
      referralCode: code?.code ?? null,
      referredBy: ref ? { code: ref.code.code, type: ref.code.ownerType, owner: ref.code.ownerName } : null,
      ...b,
      items,
      total,
      page: q.page,
      pageSize: q.pageSize,
    };
  }

  @Post('coins/adjust')
  @HttpCode(200)
  async adjust(@Body() dto: AdjustDto, @CurrentUser() u: AuthUser, @ClientIp() ip: string) {
    const key = `admin:${dto.userId}:${Date.now()}:${randomCode(6)}`;
    await this.prisma.$transaction(async (tx) => {
      if (dto.amount > 0) {
        await this.rewards.credit(tx, { userId: dto.userId, kind: COIN.ADMIN_CREDIT, amount: dto.amount, dedupeKey: key, note: dto.reason, by: u });
      } else {
        await this.rewards.debit(tx, { userId: dto.userId, kind: COIN.ADMIN_DEBIT, amount: -dto.amount, dedupeKey: key, note: dto.reason, by: u });
      }
      await this.audit.log(u, { action: dto.amount > 0 ? 'rewards.coins.credit' : 'rewards.coins.debit', entityType: 'CoinWallet', entityId: dto.userId, after: { amount: dto.amount, reason: dto.reason }, ip }, tx);
    });
    return this.rewards.balance(dto.userId);
  }

  /** Re-runs the reward rules for one athlete (after a fix or a review). Never pays twice. */
  @Post('settle/:userId')
  @HttpCode(200)
  async settle(@Param('userId', ParseUUIDPipe) userId: string) {
    await this.rewards.settleNow(userId);
    return this.rewards.balance(userId);
  }

  // ---------- athlete referrals

  /** Athletes who refer others: counts and coins, plus every athlete-to-athlete referral for review. */
  @Get('athlete-referrals')
  async athleteReferrals(@Query() q: ReferralsQ) {
    const codes = await this.prisma.referralCode.findMany({ where: { ownerType: 'ATHLETE' }, select: { id: true, code: true, ownerUserId: true } });
    const codeIds = codes.map((c) => c.id);
    const where = { codeId: { in: codeIds }, ...(q.review ? { review: q.review } : {}) };
    const [items, total, all] = await Promise.all([
      this.prisma.referral.findMany({ where, orderBy: { createdAt: 'desc' }, skip: (q.page - 1) * q.pageSize, take: q.pageSize }),
      this.prisma.referral.count({ where }),
      this.prisma.referral.findMany({ where: { codeId: { in: codeIds } }, select: { userId: true, codeId: true, review: true, createdAt: true } }),
    ]);
    const codeOf = new Map(codes.map((c) => [c.id, c]));
    const done = new Set((await this.prisma.profileCompletion.findMany({ where: { userId: { in: all.map((r) => r.userId) } }, select: { userId: true } })).map((d) => d.userId));

    // Per referrer: invited / counted / coins, and a flag for bursts (5+ sign-ups within a day).
    const by = new Map<string, { invited: number; counted: number; held: number; times: number[] }>();
    for (const r of all) {
      const b = by.get(r.codeId!) ?? { invited: 0, counted: 0, held: 0, times: [] };
      b.invited++;
      if (r.review === 'OK' && done.has(r.userId)) b.counted++;
      if (r.review !== 'OK') b.held++;
      b.times.push(r.createdAt.getTime());
      by.set(r.codeId!, b);
    }
    const burst = (t: number[]) => {
      const s = [...t].sort((a, b) => a - b);
      for (let i = 0; i + 4 < s.length; i++) if (s[i + 4] - s[i] < 86_400_000) return true;
      return false;
    };
    const ownerIds = [...by.keys()].map((id) => codeOf.get(id)?.ownerUserId).filter((x): x is string => !!x);
    const coins = ownerIds.length
      ? await this.prisma.coinEntry.groupBy({ by: ['userId'], where: { userId: { in: ownerIds }, kind: { in: [COIN.REFERRAL, COIN.BONUS] } }, _sum: { amount: true } })
      : [];
    const who = new Map((await this.names([...ownerIds, ...items.map((i) => i.userId)])).map((p) => [p.userId, p]));
    const coinsOf = new Map(coins.map((c) => [c.userId, c._sum.amount ?? 0]));

    const leaders = [...by.entries()]
      .map(([codeId, b]) => {
        const c = codeOf.get(codeId)!;
        return { code: c.code, userId: c.ownerUserId, name: who.get(c.ownerUserId ?? '')?.fullName ?? null, invited: b.invited, counted: b.counted, held: b.held, coins: coinsOf.get(c.ownerUserId ?? '') ?? 0, burst: burst(b.times) };
      })
      .sort((a, b) => b.counted - a.counted || b.invited - a.invited)
      .slice(0, 100);

    return {
      leaders,
      items: items.map((r) => {
        const c = codeOf.get(r.codeId!);
        return {
          userId: r.userId,
          name: who.get(r.userId)?.fullName ?? null,
          athleteCode: who.get(r.userId)?.athleteCode ?? null,
          referrerUserId: c?.ownerUserId ?? null,
          referrerName: who.get(c?.ownerUserId ?? '')?.fullName ?? null,
          code: c?.code ?? r.rawCode,
          signedUpAt: r.createdAt,
          profileComplete: done.has(r.userId),
          review: r.review,
          reviewNote: r.reviewNote,
        };
      }),
      total,
      page: q.page,
      pageSize: q.pageSize,
    };
  }

  /** Hold or reject a referral (not counted), or put it back. Held/rejected referrals stop earning from then on. */
  @Post('athlete-referrals/:userId/review')
  @HttpCode(200)
  async review(@Param('userId', ParseUUIDPipe) userId: string, @Body() dto: ReviewDto, @CurrentUser() u: AuthUser, @ClientIp() ip: string) {
    const before = await this.prisma.referral.findUnique({ where: { userId }, include: { code: true } });
    if (!before) throw new NotFoundException({ message: 'Referral not found', code: 'NOT_FOUND' });
    await this.prisma.$transaction(async (tx) => {
      await tx.referral.update({ where: { userId }, data: { review: dto.review, reviewNote: dto.note?.trim() || null } });
      await this.audit.log(u, { action: 'rewards.referral.review', entityType: 'Referral', entityId: userId, before: { review: before.review }, after: dto, ip }, tx);
    });
    // OK may pay what was waiting; HELD/REJECTED may take back member-referral rewards that depended on it.
    await this.rewards.settleNow(userId);
    return { ok: true };
  }

  // ---------- member-referral perks (masterclass coupons, goodie bags, Elite badges)

  @Get('perks')
  async perks(@Query() q: PerksQ) {
    const where = { ...(q.status ? { status: q.status } : { status: { not: 'REVOKED' } }), ...(q.kind ? { kind: q.kind } : {}) };
    const [items, total, waiting] = await Promise.all([
      this.prisma.athletePerk.findMany({ where, orderBy: [{ status: 'desc' }, { unlockedAt: 'asc' }], skip: (q.page - 1) * q.pageSize, take: q.pageSize }),
      this.prisma.athletePerk.count({ where }),
      this.prisma.athletePerk.count({ where: { status: 'UNLOCKED', kind: 'GOODIE_BAG' } }),
    ]);
    const who = new Map((await this.names(items.map((p) => p.userId))).map((p) => [p.userId, p as typeof p & { addressLine?: string | null; city?: string | null; state?: string | null; zipCode?: string | null }]));
    return {
      items: items.map((p) => {
        const a = who.get(p.userId);
        return {
          ...p,
          name: a?.fullName ?? null,
          athleteCode: a?.athleteCode ?? null,
          phone: a?.phone ?? null,
          email: a?.email ?? null,
          address: a ? [a.addressLine, a.city, a.state, a.zipCode].filter(Boolean).join(', ') || null : null,
        };
      }),
      total,
      goodieBagsToSend: waiting,
      page: q.page,
      pageSize: q.pageSize,
    };
  }

  /** Goodie bag sent, or masterclass coupon used. */
  @Post('perks/:id/deliver')
  @HttpCode(200)
  async deliver(@Param('id', ParseUUIDPipe) id: string, @Body() dto: DeliverDto, @CurrentUser() u: AuthUser, @ClientIp() ip: string) {
    const p = await this.prisma.athletePerk.findUnique({ where: { id } });
    if (!p) throw new NotFoundException({ message: 'Perk not found', code: 'NOT_FOUND' });
    if (p.status !== 'UNLOCKED') throw new BadRequestException({ message: `This perk is ${p.status.toLowerCase()}`, code: 'PERK_NOT_OPEN' });
    await this.prisma.$transaction(async (tx) => {
      await tx.athletePerk.update({ where: { id }, data: { status: 'DELIVERED', deliveredAt: new Date(), deliveredByName: u.name ?? null, note: dto.note?.trim() || null } });
      await this.audit.log(u, { action: 'rewards.perk.deliver', entityType: 'AthletePerk', entityId: id, before: { status: p.status }, after: { status: 'DELIVERED', note: dto.note }, ip }, tx);
    });
    return { ok: true };
  }

  // ---------- employee points

  @Get('employee-points')
  async employeePoints(@Query() q: EmployeeQ) {
    const codes = await this.prisma.referralCode.findMany({ where: { ownerType: 'EMPLOYEE', ...(q.codeId ? { id: q.codeId } : {}) }, orderBy: { ownerName: 'asc' } });
    const month = monthRange(q.month);
    const report = await employeeReport(this.prisma, this.http, codes.map((c) => c.id), month);
    // One row per employee code for the chosen month (or all time).
    const perCode = await Promise.all(
      codes.map(async (c) => {
        const one = await employeeReport(this.prisma, this.http, [c.id], month);
        return {
          codeId: c.id,
          code: c.code,
          ownerName: c.ownerName,
          team: c.team,
          employeeId: c.employeeId,
          designation: c.designation,
          city: c.city,
          joinedOn: c.joinedOn,
          notes: c.notes,
          createdByName: c.createdByName,
          active: c.active,
          portalAccess: !!c.ownerUserId,
          ownerPhone: c.ownerPhone,
          ownerEmail: c.ownerEmail,
          lastSentAt: c.lastSentAt,
          createdAt: c.createdAt,
          ...one.period,
        };
      }),
    );
    return {
      totals: report.period,
      allTime: report.allTime,
      monthly: report.monthly,
      employees: perCode.sort((a, b) => b.totalPoints - a.totalPoints),
      history: q.codeId ? report.history : [],
      profile: q.codeId && codes[0] ? await this.employeeProfile(codes[0], report.history) : null,
    };
  }

  /** One employee's profile: links, dashboard login, and where their referrals stand (all time). */
  private async employeeProfile(c: { code: string; ownerUserId: string | null; lastSentAt: Date | null }, history: ReferredRow[]) {
    const enc = encodeURIComponent(c.code);
    const login = c.ownerUserId
      ? await this.http.get<{ status: string; lastLoginAt: string | null; role: string }>('auth', `/internal/users/${c.ownerUserId}`).catch(() => null)
      : null;
    const signups = history.map((h) => h.signedUpAt.getTime());
    return {
      signupLink: `${this.config.studentWebUrl.replace(/\/$/, '')}/login?signup=1&ref=${enc}`,
      websiteLink: `${this.config.publicWebUrl.replace(/\/$/, '')}/?ref=${enc}`,
      dashboard: login ? { status: login.status, role: login.role, lastLoginAt: login.lastLoginAt } : null,
      firstReferralAt: signups.length ? new Date(Math.min(...signups)) : null,
      lastReferralAt: signups.length ? new Date(Math.max(...signups)) : null,
      review: {
        ok: history.filter((h) => h.review === 'OK').length,
        held: history.filter((h) => h.review === 'HELD').length,
        rejected: history.filter((h) => h.review === 'REJECTED').length,
      },
    };
  }
}

// ---------------------------------------------------------------- internal (other services)

@Controller('internal/membership')
@Internal()
export class InternalMembershipController {
  constructor(
    private readonly membership: MembershipService,
    private readonly rewards: RewardsService,
    private readonly prisma: PrismaService,
  ) {}

  /** User ids of everyone who is a member now (notification-service leaves them out of membership messages). */
  @Get('active')
  async active() {
    const rows = await this.prisma.membership.findMany({ where: { status: 'ACTIVE', OR: [{ endsAt: null }, { endsAt: { gt: new Date() } }] }, select: { userId: true }, distinct: ['userId'] });
    return rows.map((r) => r.userId);
  }

  /** Is this athlete a member now, and what may non-members do (application-service checks this). */
  @Get(':userId')
  async get(@Param('userId', ParseUUIDPipe) userId: string) {
    const [m, s] = await Promise.all([this.membership.activeAt(this.prisma, userId), this.rewards.settings()]);
    const until = m ? await this.prisma.membership.findFirst({ where: { userId, status: 'ACTIVE' }, orderBy: { endsAt: 'desc' }, select: { endsAt: true } }) : null;
    return { member: !!m, endsAt: until?.endsAt ?? null, limits: s.limits };
  }
}
