import { Injectable } from '@nestjs/common';
import { Prisma } from './generated/prisma';
import { PrismaService } from './prisma.service';
import { buildReport, NONE, type ConversionType, type GroupBy, type ReportRow } from './attribution';

export type Model = 'first' | 'last';

export interface Range {
  from: Date;
  /** exclusive */
  to: Date;
}

export interface DimFilter {
  source?: string;
  medium?: string;
  campaign?: string;
}

const IST_OFFSET = '+05:30';

/** Inclusive calendar-day range in India time → [from, to) instants. Defaults to the last 30 days. */
export function parseRange(from?: string, to?: string): Range {
  const day = (s: string) => new Date(`${s}T00:00:00${IST_OFFSET}`);
  const todayIst = new Date(Date.now() + 5.5 * 3_600_000).toISOString().slice(0, 10);
  const end = day(to ?? todayIst);
  end.setUTCDate(end.getUTCDate() + 1);
  const start = from ? day(from) : new Date(end.getTime() - 30 * 86_400_000);
  return { from: start, to: end };
}

const n = (v: unknown) => Number(v ?? 0);

export type NamedRow = ReportRow & { campaignName: string | null };

@Injectable()
export class ReportsService {
  constructor(private readonly prisma: PrismaService) {}

  /** Friendly names super admins gave to raw campaign values, keyed by the raw value. */
  async campaignNameMap(): Promise<Map<string, string>> {
    const rows = await this.prisma.campaignName.findMany({ select: { campaign: true, name: true } });
    return new Map(rows.map((r) => [r.campaign, r.name]));
  }

  /** Every campaign value seen in visits, conversions or our own links, with its name if one is set. */
  async campaignList() {
    const [seen, names] = await Promise.all([
      this.prisma.$queryRaw<{ campaign: string; sources: string[]; arrivals: bigint; visitors: bigint; first_seen: Date | null; last_seen: Date | null }[]>`
        SELECT campaign, array_agg(DISTINCT source) AS sources, count(*) AS arrivals, count(DISTINCT visitor_id) AS visitors,
               min(occurred_at) AS first_seen, max(occurred_at) AS last_seen
        FROM touches WHERE campaign IS NOT NULL GROUP BY 1
        UNION ALL
        SELECT v.campaign, ARRAY[]::text[], 0, 0, NULL, NULL FROM (
          SELECT utm_campaign AS campaign FROM campaign_links
          UNION SELECT ft_campaign FROM conversions WHERE ft_campaign IS NOT NULL
          UNION SELECT lt_campaign FROM conversions WHERE lt_campaign IS NOT NULL
        ) v WHERE NOT EXISTS (SELECT 1 FROM touches t WHERE t.campaign = v.campaign)`,
      this.prisma.campaignName.findMany(),
    ]);
    const nameBy = new Map(names.map((x) => [x.campaign, x]));
    const items = seen.map((r) => {
      const nm = nameBy.get(r.campaign);
      return {
        campaign: r.campaign,
        name: nm?.name ?? null,
        updatedByName: nm?.updatedByName ?? null,
        updatedAt: nm?.updatedAt ?? null,
        sources: r.sources.filter(Boolean).sort(),
        arrivals: n(r.arrivals),
        visitors: n(r.visitors),
        firstSeen: r.first_seen,
        lastSeen: r.last_seen,
      };
    });
    // Names whose campaign has not been seen yet (set ahead of an ad going live).
    for (const nm of names) {
      if (!items.some((i) => i.campaign === nm.campaign)) {
        items.push({ campaign: nm.campaign, name: nm.name, updatedByName: nm.updatedByName, updatedAt: nm.updatedAt, sources: [], arrivals: 0, visitors: 0, firstSeen: null, lastSeen: null });
      }
    }
    return items.sort((a, b) => b.arrivals - a.arrivals || a.campaign.localeCompare(b.campaign));
  }

  private prefix(model: Model) {
    return model === 'first' ? 'ft' : 'lt';
  }

  /** SQL condition for one dimension; '(none)' matches empty values. */
  private dimCond(column: string, value: string | undefined): Prisma.Sql {
    if (value === undefined || value === '' || value === '*') return Prisma.sql`TRUE`;
    const col = Prisma.raw(column);
    return value === NONE ? Prisma.sql`${col} IS NULL` : Prisma.sql`${col} = ${value}`;
  }

  private convFilter(model: Model, f: DimFilter): Prisma.Sql {
    const p = this.prefix(model);
    return Prisma.sql`${this.dimCond(`${p}_source`, f.source)} AND ${this.dimCond(`${p}_medium`, f.medium)} AND ${this.dimCond(`${p}_campaign`, f.campaign)}`;
  }

  private touchFilter(f: DimFilter): Prisma.Sql {
    return Prisma.sql`${this.dimCond('source', f.source)} AND ${this.dimCond('medium', f.medium)} AND ${this.dimCond('campaign', f.campaign)}`;
  }

  async campaigns(range: Range, model: Model, groupBy: GroupBy): Promise<{ rows: NamedRow[]; totals: NamedRow }> {
    const p = Prisma.raw(this.prefix(model));
    const [clicks, touches, conversions, names] = await Promise.all([
      this.prisma.$queryRaw<{ source: string; medium: string; campaign: string; n: bigint }[]>`
        SELECT l.utm_source AS source, l.utm_medium AS medium, l.utm_campaign AS campaign, count(*) AS n
        FROM link_clicks c JOIN campaign_links l ON l.id = c.link_id
        WHERE NOT c.is_bot AND c.occurred_at >= ${range.from} AND c.occurred_at < ${range.to}
        GROUP BY 1, 2, 3`,
      this.prisma.$queryRaw<{ source: string; medium: string; campaign: string | null; landings: bigint; visitor_ids: string[] }[]>`
        SELECT source, medium, campaign, count(*) AS landings, array_agg(DISTINCT visitor_id::text) AS visitor_ids
        FROM touches WHERE occurred_at >= ${range.from} AND occurred_at < ${range.to}
        GROUP BY 1, 2, 3`,
      this.prisma.$queryRaw<{ source: string | null; medium: string | null; campaign: string | null; type: ConversionType; n: bigint; value: bigint | null }[]>`
        SELECT ${p}_source AS source, ${p}_medium AS medium, ${p}_campaign AS campaign, type, count(*) AS n, sum(value_minor) AS value
        FROM conversions WHERE occurred_at >= ${range.from} AND occurred_at < ${range.to}
        GROUP BY 1, 2, 3, 4`,
      this.campaignNameMap(),
    ]);
    const input = {
      clicks: clicks.map((r) => ({ ...r, n: n(r.n) })),
      touches: touches.map((r) => ({ source: r.source, medium: r.medium, campaign: r.campaign, landings: n(r.landings), visitorIds: r.visitor_ids ?? [] })),
      conversions: conversions.map((r) => ({ source: r.source, medium: r.medium, campaign: r.campaign, type: r.type, n: n(r.n), valueMinor: n(r.value) })),
    };
    const rows = buildReport(input, groupBy).map((r) => ({ ...r, campaignName: names.get(r.campaign) ?? null }));
    const all = buildReport(
      {
        clicks: input.clicks.map((c) => ({ ...c, source: '*', medium: '*', campaign: '*' })),
        touches: input.touches.map((t) => ({ ...t, source: '*', medium: '*', campaign: '*' })),
        conversions: input.conversions.map((c) => ({ ...c, source: '*', medium: '*', campaign: '*' })),
      },
      'source_medium_campaign',
    );
    const empty: ReportRow = { source: '*', medium: '*', campaign: '*', clicks: 0, landings: 0, visitors: 0, signups: 0, profiles: 0, applications: 0, feesPaid: 0, feeValueMinor: 0, conversionRate: null };
    return { rows, totals: { ...(all[0] ?? empty), campaignName: null } };
  }

  /**
   * Visit → signup → profile → application → admin fee, counted within the date range (not a cohort).
   * With a campaign filter, visitors are those who arrived through it and conversions are those credited to it.
   */
  async funnel(range: Range, model: Model, f: DimFilter) {
    const filtered = !!(f.source || f.medium || f.campaign);
    const [visitors] = filtered
      ? await this.prisma.$queryRaw<{ n: bigint }[]>`
          SELECT count(DISTINCT visitor_id) AS n FROM touches
          WHERE occurred_at >= ${range.from} AND occurred_at < ${range.to} AND ${this.touchFilter(f)}`
      : await this.prisma.$queryRaw<{ n: bigint }[]>`
          SELECT count(DISTINCT visitor_id) AS n FROM web_events
          WHERE type = 'page_view' AND occurred_at >= ${range.from} AND occurred_at < ${range.to}`;
    const conv = await this.prisma.$queryRaw<{ type: ConversionType; n: bigint; web: bigint; value: bigint | null }[]>`
      SELECT type, count(*) AS n, count(*) FILTER (WHERE attributed_at IS NOT NULL) AS web, sum(value_minor) AS value
      FROM conversions
      WHERE occurred_at >= ${range.from} AND occurred_at < ${range.to} AND ${this.convFilter(model, f)}
      GROUP BY type`;
    const by = Object.fromEntries(conv.map((c) => [c.type, c]));
    const step = (key: string, label: string, t?: ConversionType) => {
      const c = t ? by[t] : undefined;
      return {
        key,
        label,
        count: t ? n(c?.n) : n(visitors?.n),
        fromWebsite: t ? n(c?.web) : n(visitors?.n),
        ...(t === 'ADMIN_FEE_PAID' ? { valueMinor: n(c?.value) } : {}),
      };
    };
    const steps = [
      step('visitors', 'Website visitors'),
      step('signups', 'Signed up', 'SIGNUP'),
      step('profiles', 'Profile completed', 'PROFILE_COMPLETED'),
      step('applications', 'Application submitted', 'APPLICATION_SUBMITTED'),
      step('fees', 'Admin fee paid', 'ADMIN_FEE_PAID'),
    ];
    return {
      steps: steps.map((s, i) => ({
        ...s,
        rateFromPrevious: i === 0 ? null : steps[i - 1].count ? s.count / steps[i - 1].count : null,
      })),
    };
  }

  async recentConversions(range: Range, type?: ConversionType, limit = 50) {
    const where: Prisma.ConversionWhereInput = { occurredAt: { gte: range.from, lt: range.to }, ...(type ? { type } : {}) };
    const [items, total] = await Promise.all([
      this.prisma.conversion.findMany({ where, orderBy: { occurredAt: 'desc' }, take: Math.min(Math.max(limit, 1), 200) }),
      this.prisma.conversion.count({ where }),
    ]);
    const names = await this.prisma.athleteName.findMany({ where: { userId: { in: [...new Set(items.map((i) => i.userId))] } } });
    const nameBy = new Map(names.map((x) => [x.userId, x]));
    const campaignNames = await this.campaignNameMap();
    const cn = (c: string | null) => (c ? (campaignNames.get(c) ?? null) : null);
    return {
      total,
      items: items.map((c) => ({
        id: c.id,
        type: c.type,
        occurredAt: c.occurredAt,
        userId: c.userId,
        athleteName: nameBy.get(c.userId)?.fullName ?? null,
        athleteCode: nameBy.get(c.userId)?.athleteCode ?? null,
        valueMinor: c.valueMinor != null ? Number(c.valueMinor) : null,
        currency: c.currency,
        attributed: !!c.attributedAt,
        firstTouch: c.ftSource ? { channel: c.ftChannel, source: c.ftSource, medium: c.ftMedium, campaign: c.ftCampaign, campaignName: cn(c.ftCampaign), content: c.ftContent, linkCode: c.ftLinkCode, at: c.ftAt } : null,
        lastTouch: c.ltSource ? { channel: c.ltChannel, source: c.ltSource, medium: c.ltMedium, campaign: c.ltCampaign, campaignName: cn(c.ltCampaign), content: c.ltContent, linkCode: c.ltLinkCode, at: c.ltAt } : null,
      })),
    };
  }

  /**
   * Referral codes with what their athletes went on to do. Cohort view: athletes who registered with the code in the
   * range, and how many of them have since completed a profile, applied and paid the admin fee (whenever that was).
   */
  async referralStats(range: Range) {
    const [codes, regs, steps, unmatched] = await Promise.all([
      // Employee codes only; athletes' own codes are in Membership & rewards.
      this.prisma.referralCode.findMany({ where: { ownerType: 'EMPLOYEE' }, orderBy: [{ active: 'desc' }, { createdAt: 'desc' }] }),
      this.prisma.$queryRaw<{ code_id: string; n: bigint; last_at: Date }[]>`
        SELECT code_id, count(*) AS n, max(created_at) AS last_at FROM referrals
        WHERE code_id IS NOT NULL AND created_at >= ${range.from} AND created_at < ${range.to} GROUP BY 1`,
      this.prisma.$queryRaw<{ code_id: string; type: string; users: bigint; n: bigint; value: bigint | null }[]>`
        SELECT r.code_id, c.type, count(DISTINCT c.user_id) AS users, count(*) AS n, sum(c.value_minor) AS value
        FROM referrals r JOIN conversions c ON c.user_id = r.user_id
        WHERE r.code_id IS NOT NULL AND r.created_at >= ${range.from} AND r.created_at < ${range.to} AND c.type <> 'SIGNUP'
        GROUP BY 1, 2`,
      this.prisma.$queryRaw<{ raw_code: string; n: bigint }[]>`
        SELECT raw_code, count(*) AS n FROM referrals
        WHERE code_id IS NULL AND created_at >= ${range.from} AND created_at < ${range.to} GROUP BY 1 ORDER BY 2 DESC LIMIT 50`,
    ]);
    const regBy = new Map(regs.map((r) => [r.code_id, r]));
    const stepBy = new Map<string, Record<string, { users: number; n: number; value: number }>>();
    for (const r of steps) {
      const m = stepBy.get(r.code_id) ?? {};
      m[r.type] = { users: n(r.users), n: n(r.n), value: n(r.value) };
      stepBy.set(r.code_id, m);
    }
    const items = codes.map((c) => {
      const st = stepBy.get(c.id) ?? {};
      return {
        ...c,
        registrations: n(regBy.get(c.id)?.n),
        lastRegistrationAt: regBy.get(c.id)?.last_at ?? null,
        profiles: st.PROFILE_COMPLETED?.users ?? 0,
        applicants: st.APPLICATION_SUBMITTED?.users ?? 0,
        applications: st.APPLICATION_SUBMITTED?.n ?? 0,
        feesPaid: st.ADMIN_FEE_PAID?.n ?? 0,
        feeValueMinor: st.ADMIN_FEE_PAID?.value ?? 0,
      };
    });
    const sum = (k: 'registrations' | 'profiles' | 'applicants' | 'applications' | 'feesPaid' | 'feeValueMinor') => items.reduce((t, i) => t + i[k], 0);
    return {
      items,
      totals: {
        registrations: sum('registrations'),
        profiles: sum('profiles'),
        applicants: sum('applicants'),
        applications: sum('applications'),
        feesPaid: sum('feesPaid'),
        feeValueMinor: sum('feeValueMinor'),
      },
      unmatched: unmatched.map((u) => ({ code: u.raw_code, registrations: n(u.n) })),
    };
  }

  /** Athletes who registered with one code (or, with `raw`, with an unrecognised code), newest first. */
  async referredAthletes(range: Range, f: { codeId?: string; raw?: string }, limit = 200) {
    const where: Prisma.ReferralWhereInput = {
      createdAt: { gte: range.from, lt: range.to },
      ...(f.codeId ? { codeId: f.codeId } : f.raw ? { codeId: null, rawCode: f.raw.toUpperCase() } : {}),
    };
    const [rows, total] = await Promise.all([
      this.prisma.referral.findMany({ where, orderBy: { createdAt: 'desc' }, take: Math.min(Math.max(limit, 1), 500), include: { code: true } }),
      this.prisma.referral.count({ where }),
    ]);
    const ids = rows.map((r) => r.userId);
    const [names, conv] = await Promise.all([
      this.prisma.athleteName.findMany({ where: { userId: { in: ids } } }),
      this.prisma.conversion.findMany({ where: { userId: { in: ids } }, select: { userId: true, type: true, occurredAt: true } }),
    ]);
    const nameBy = new Map(names.map((x) => [x.userId, x]));
    return {
      total,
      items: rows.map((r) => {
        const mine = conv.filter((c) => c.userId === r.userId);
        const has = (t: string) => mine.some((c) => c.type === t);
        return {
          userId: r.userId,
          registeredAt: r.createdAt,
          code: r.code?.code ?? r.rawCode,
          ownerName: r.code?.ownerName ?? null,
          matched: !!r.codeId,
          athleteName: nameBy.get(r.userId)?.fullName ?? null,
          athleteCode: nameBy.get(r.userId)?.athleteCode ?? null,
          profileCompleted: has('PROFILE_COMPLETED'),
          applications: mine.filter((c) => c.type === 'APPLICATION_SUBMITTED').length,
          feePaid: has('ADMIN_FEE_PAID'),
        };
      }),
    };
  }

  /** Per short-link conversions (credited by link code) for the links list. */
  async linkConversions(model: Model): Promise<Map<string, Record<string, number>>> {
    const p = Prisma.raw(this.prefix(model));
    const rows = await this.prisma.$queryRaw<{ code: string; type: string; n: bigint }[]>`
      SELECT ${p}_link_code AS code, type, count(*) AS n FROM conversions WHERE ${p}_link_code IS NOT NULL GROUP BY 1, 2`;
    const out = new Map<string, Record<string, number>>();
    for (const r of rows) {
      const m = out.get(r.code) ?? {};
      m[r.type] = n(r.n);
      out.set(r.code, m);
    }
    return out;
  }
}
