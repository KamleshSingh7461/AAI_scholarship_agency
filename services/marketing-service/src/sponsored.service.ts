import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { SPONSORED_MAX_CARDS, type SponsoredFeed, type SponsoredItem, type SponsoredKind, type SponsoredSurface, type SponsoredTarget } from '@aci/contracts';
import { AuditService, InternalHttpClient, RedisService, type AuthUser } from '@aci/nest-common';
import type { Prisma, SponsoredPlacement } from './generated/prisma';
import { PrismaService } from './prisma.service';
import { istDay, matchesSport, placementState } from './sponsored';

export { istDay, matchesSport, placementState } from './sponsored';

/** An application to the same university within this many days of a click is credited to the card. */
const CREDIT_DAYS = 30;
const FEED_TTL_MS = 30_000;

export interface PlacementInput {
  kind: SponsoredKind;
  universityId?: string | null;
  headline: string;
  subline?: string | null;
  ctaLabel: string;
  target: SponsoredTarget;
  targetId?: string | null;
  logoUrl?: string | null;
  imageUrl?: string | null;
  surfaces: SponsoredSurface[];
  sports: string[];
  startsAt: string;
  endsAt: string;
  active?: boolean;
  priority?: number;
  priceInr?: number | null;
  invoiceStatus?: string;
  invoiceRef?: string | null;
}

interface UniversityRow {
  id: string;
  name: string;
  slug: string;
  logoUrl: string | null;
  coverImageUrl: string | null;
}

@Injectable()
export class SponsoredService {
  private live: { at: number; rows: SponsoredPlacement[] } | null = null;

  constructor(
    private readonly prisma: PrismaService,
    private readonly http: InternalHttpClient,
    private readonly audit: AuditService,
    private readonly redis: RedisService,
  ) {}

  // ------------------------------------------------------------------ public feed

  private async liveRows() {
    if (this.live && Date.now() - this.live.at < FEED_TTL_MS) return this.live.rows;
    const now = new Date();
    const rows = await this.prisma.sponsoredPlacement.findMany({
      where: { active: true, startsAt: { lte: now }, endsAt: { gt: now } },
      orderBy: [{ priority: 'desc' }, { createdAt: 'asc' }],
    });
    this.live = { at: Date.now(), rows };
    return rows;
  }

  private present(p: SponsoredPlacement): SponsoredItem {
    return {
      id: p.id,
      kind: p.kind as SponsoredKind,
      sponsored: !!p.universityId,
      universityName: p.universityName,
      headline: p.headline,
      subline: p.subline,
      sports: p.sports,
      ctaLabel: p.ctaLabel,
      target: p.target as SponsoredTarget,
      universitySlug: p.universitySlug,
      targetId: p.targetId,
      logoUrl: p.logoUrl,
      imageUrl: p.imageUrl,
    };
  }

  /**
   * What one athlete sees: up to four cards and one pop-up for that surface and sport. A paid university pop-up wins
   * over our own offers; among several, the one with the highest priority.
   */
  async feed(surface: SponsoredSurface, sport: string | undefined): Promise<SponsoredFeed> {
    const now = new Date();
    const rows = (await this.liveRows()).filter((p) => p.startsAt <= now && p.endsAt > now && p.surfaces.includes(surface) && matchesSport(p.sports, sport));
    const cards = rows.filter((p) => p.kind === 'CARD').slice(0, SPONSORED_MAX_CARDS);
    const popups = rows.filter((p) => p.kind === 'POPUP');
    const popup = popups.find((p) => p.universityId) ?? popups[0] ?? null;
    return { cards: cards.map((p) => this.present(p)), popup: popup ? this.present(popup) : null };
  }

  /**
   * A view or a click from the app or the portal. Unknown or finished placements are ignored. One view per device a
   * day and one click per device every 10 minutes count, and one IP can add at most 300 events an hour, so a reload
   * loop or a script cannot inflate what the university is shown.
   */
  async record(id: string, event: 'view' | 'click', viewer: string, ip: string, user: AuthUser | undefined) {
    const p = (await this.liveRows()).find((r) => r.id === id);
    if (!p) return { ok: true };
    const once = await this.redis.hit(`sp:${event}:${id}:${viewer}`, 1, event === 'view' ? 86_400 : 600).catch(() => null);
    if (once?.limited) return { ok: true };
    const perIp = await this.redis.hit(`sp:ip:${ip}`, 300, 3_600).catch(() => null);
    if (perIp?.limited) return { ok: true };
    const day = istDay();
    await this.prisma.sponsoredDaily.upsert({
      where: { placementId_day: { placementId: id, day } },
      update: event === 'view' ? { views: { increment: 1 } } : { clicks: { increment: 1 } },
      create: { placementId: id, day, views: event === 'view' ? 1 : 0, clicks: event === 'click' ? 1 : 0 },
    });
    // Only signed-in athletes' clicks can lead to an application we can credit.
    if (event === 'click' && user?.role === 'ATHLETE' && p.universityId) {
      await this.prisma.sponsoredClick.create({ data: { placementId: id, userId: user.id } });
    }
    return { ok: true };
  }

  /** application.submitted: credit the latest card or pop-up of that university the athlete clicked in the last 30 days. */
  async creditApplication(tx: Prisma.TransactionClient, e: { applicationId: string; athleteUserId: string; universityId?: string }, occurredAt: Date) {
    if (!e.universityId) return;
    const since = new Date(occurredAt.getTime() - CREDIT_DAYS * 86_400_000);
    const clicks = await tx.sponsoredClick.findMany({ where: { userId: e.athleteUserId, clickedAt: { gte: since, lte: occurredAt } }, orderBy: { clickedAt: 'desc' }, take: 50 });
    if (!clicks.length) return;
    const placements = await tx.sponsoredPlacement.findMany({ where: { id: { in: [...new Set(clicks.map((c) => c.placementId))] }, universityId: e.universityId }, select: { id: true } });
    const ids = new Set(placements.map((p) => p.id));
    const hit = clicks.find((c) => ids.has(c.placementId));
    if (!hit) return;
    await tx.sponsoredApplication.upsert({
      where: { applicationId: e.applicationId },
      update: {},
      create: { applicationId: e.applicationId, placementId: hit.placementId, userId: e.athleteUserId, occurredAt },
    });
  }

  // ------------------------------------------------------------------ staff

  private async totals(ids: string[]) {
    if (!ids.length) return new Map<string, { views: number; clicks: number; applications: number }>();
    const [daily, apps] = await Promise.all([
      this.prisma.sponsoredDaily.groupBy({ by: ['placementId'], where: { placementId: { in: ids } }, _sum: { views: true, clicks: true } }),
      this.prisma.sponsoredApplication.groupBy({ by: ['placementId'], where: { placementId: { in: ids } }, _count: { _all: true } }),
    ]);
    const m = new Map(ids.map((id) => [id, { views: 0, clicks: 0, applications: 0 }]));
    for (const d of daily) Object.assign(m.get(d.placementId)!, { views: d._sum.views ?? 0, clicks: d._sum.clicks ?? 0 });
    for (const a of apps) m.get(a.placementId)!.applications = a._count._all;
    return m;
  }

  private staffView(p: SponsoredPlacement, t?: { views: number; clicks: number; applications: number }) {
    return {
      ...p,
      priceInr: p.priceMinor === null ? null : Number(p.priceMinor) / 100,
      priceMinor: undefined,
      state: placementState(p),
      views: t?.views ?? 0,
      clicks: t?.clicks ?? 0,
      applications: t?.applications ?? 0,
    };
  }

  async list(kind: SponsoredKind) {
    const rows = await this.prisma.sponsoredPlacement.findMany({ where: { kind }, orderBy: [{ endsAt: 'desc' }, { createdAt: 'desc' }], take: 200 });
    const t = await this.totals(rows.map((r) => r.id));
    const order = { LIVE: 0, SCHEDULED: 1, PAUSED: 2, ENDED: 3 } as const;
    return rows.map((r) => this.staffView(r, t.get(r.id))).sort((a, b) => order[a.state] - order[b.state]);
  }

  async counts() {
    const g = await this.prisma.sponsoredPlacement.groupBy({ by: ['kind'], where: { endsAt: { gt: new Date() } }, _count: { _all: true } });
    return { CARD: g.find((x) => x.kind === 'CARD')?._count._all ?? 0, POPUP: g.find((x) => x.kind === 'POPUP')?._count._all ?? 0 };
  }

  async get(id: string) {
    const p = await this.prisma.sponsoredPlacement.findUnique({ where: { id } });
    if (!p) throw new NotFoundException({ message: 'Not found', code: 'NOT_FOUND' });
    const t = await this.totals([id]);
    return this.staffView(p, t.get(id));
  }

  /** Day-by-day numbers for the university's report. */
  async report(id: string) {
    const p = await this.get(id);
    const [daily, apps] = await Promise.all([
      this.prisma.sponsoredDaily.findMany({ where: { placementId: id }, orderBy: { day: 'asc' } }),
      this.prisma.sponsoredApplication.findMany({ where: { placementId: id }, select: { occurredAt: true } }),
    ]);
    const byDay = new Map<string, { day: string; views: number; clicks: number; applications: number }>();
    for (const d of daily) byDay.set(d.day.toISOString().slice(0, 10), { day: d.day.toISOString().slice(0, 10), views: d.views, clicks: d.clicks, applications: 0 });
    for (const a of apps) {
      const k = istDay(a.occurredAt).toISOString().slice(0, 10);
      const row = byDay.get(k) ?? { day: k, views: 0, clicks: 0, applications: 0 };
      row.applications++;
      byDay.set(k, row);
    }
    return { placement: p, days: [...byDay.values()].sort((a, b) => a.day.localeCompare(b.day)) };
  }

  private async university(id: string) {
    try {
      return await this.http.get<UniversityRow>('university', `/internal/universities/${id}`);
    } catch {
      throw new BadRequestException({ message: 'University not found', code: 'UNIVERSITY_NOT_FOUND' });
    }
  }

  private async data(dto: PlacementInput): Promise<Omit<Prisma.SponsoredPlacementUncheckedCreateInput, 'id'>> {
    const startsAt = new Date(dto.startsAt);
    const endsAt = new Date(dto.endsAt);
    if (Number.isNaN(startsAt.getTime()) || Number.isNaN(endsAt.getTime()) || endsAt <= startsAt) {
      throw new BadRequestException({ message: 'The end date must be after the start date', code: 'BAD_DATES' });
    }
    if (!dto.surfaces.length) throw new BadRequestException({ message: 'Pick where it shows: the app, the website or both', code: 'NO_SURFACE' });
    if (dto.kind === 'CARD' && !dto.universityId) throw new BadRequestException({ message: 'A sponsored card needs a university', code: 'NO_UNIVERSITY' });
    if ((dto.target === 'UNIVERSITY' || dto.target === 'PROGRAMME') && !dto.universityId) {
      throw new BadRequestException({ message: 'Pick a university for a university or programme link', code: 'NO_UNIVERSITY' });
    }
    let uni: UniversityRow | null = null;
    if (dto.universityId) uni = await this.university(dto.universityId);
    let targetId: string | null = null;
    if (dto.target === 'PROGRAMME') {
      if (!dto.targetId) throw new BadRequestException({ message: 'Pick the programme it opens', code: 'NO_PROGRAMME' });
      const prog = await this.http.get<{ id: string; universityId: string }>('university', `/internal/programs/${dto.targetId}`).catch(() => null);
      if (!prog || prog.universityId !== uni?.id) throw new BadRequestException({ message: 'That programme is not at this university', code: 'BAD_PROGRAMME' });
      targetId = prog.id;
    }
    return {
      kind: dto.kind,
      universityId: uni?.id ?? null,
      universityName: uni?.name ?? null,
      universitySlug: uni?.slug ?? null,
      headline: dto.headline.trim(),
      subline: dto.subline?.trim() || null,
      ctaLabel: dto.ctaLabel.trim(),
      target: dto.target,
      targetId,
      // The university's own logo and cover unless a different picture was uploaded for this slot.
      logoUrl: dto.logoUrl ?? uni?.logoUrl ?? null,
      imageUrl: dto.imageUrl ?? uni?.coverImageUrl ?? null,
      surfaces: [...new Set(dto.surfaces)],
      sports: [...new Set(dto.sports.map((s) => s.trim()).filter(Boolean))],
      startsAt,
      endsAt,
      active: dto.active ?? true,
      priority: dto.priority ?? 0,
      priceMinor: dto.priceInr === null || dto.priceInr === undefined ? null : BigInt(Math.round(dto.priceInr * 100)),
      invoiceStatus: dto.invoiceStatus ?? 'NOT_INVOICED',
      invoiceRef: dto.invoiceRef?.trim() || null,
    };
  }

  async create(dto: PlacementInput, user: AuthUser, ip: string) {
    const data = await this.data(dto);
    const p = await this.prisma.$transaction(async (tx) => {
      const row = await tx.sponsoredPlacement.create({ data: { ...data, createdById: user.id } });
      await this.audit.log(user, { action: 'sponsored.create', entityType: 'SponsoredPlacement', entityId: row.id, after: { ...row, priceMinor: row.priceMinor?.toString() ?? null }, ip }, tx);
      return row;
    });
    this.live = null;
    return this.get(p.id);
  }

  async update(id: string, dto: PlacementInput, user: AuthUser, ip: string) {
    const before = await this.prisma.sponsoredPlacement.findUnique({ where: { id } });
    if (!before) throw new NotFoundException({ message: 'Not found', code: 'NOT_FOUND' });
    const data = await this.data({ ...dto, kind: before.kind as SponsoredKind });
    await this.prisma.$transaction(async (tx) => {
      const row = await tx.sponsoredPlacement.update({ where: { id }, data });
      await this.audit.log(
        user,
        { action: 'sponsored.update', entityType: 'SponsoredPlacement', entityId: id, before: { ...before, priceMinor: before.priceMinor?.toString() ?? null }, after: { ...row, priceMinor: row.priceMinor?.toString() ?? null }, ip },
        tx,
      );
    });
    this.live = null;
    return this.get(id);
  }

  /** Pause or resume without opening the form. */
  async setActive(id: string, active: boolean, user: AuthUser, ip: string) {
    const before = await this.prisma.sponsoredPlacement.findUnique({ where: { id } });
    if (!before) throw new NotFoundException({ message: 'Not found', code: 'NOT_FOUND' });
    await this.prisma.$transaction(async (tx) => {
      await tx.sponsoredPlacement.update({ where: { id }, data: { active } });
      await this.audit.log(user, { action: active ? 'sponsored.resume' : 'sponsored.pause', entityType: 'SponsoredPlacement', entityId: id, ip }, tx);
    });
    this.live = null;
    return this.get(id);
  }
}
