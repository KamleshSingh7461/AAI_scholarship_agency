import { BadRequestException, Injectable, Logger } from '@nestjs/common';
import { normalizePhone } from '@aci/contracts';
import { InternalHttpClient } from '@aci/nest-common';
import { PrismaService } from './prisma.service';
import { matchPrograms, normalizeTags, splitNumbers, type OpenProgram, type Recipient } from './campaign-templates';

/** Who a campaign or automation goes to. Every part is optional; people are counted once by number. */
export interface CampaignAudience {
  /** Athletes on the platform matching filters */
  athletes?: {
    enabled: boolean;
    sports?: string[];
    /** Indian states */
    states?: string[];
    genders?: string[];
    /** Raw review statuses (older campaigns); `stages` is the usual filter */
    statuses?: string[];
    /** NOT_STARTED | IN_PROGRESS | READY | SUBMITTED | CHANGES_REQUESTED | VERIFIED | REJECTED */
    stages?: string[];
    /** Profile unchanged for at least this many days */
    idleDays?: number;
    joinedFrom?: string;
    joinedTo?: string;
    adultsOnly?: boolean;
    /** Only athletes without a paid membership now */
    notMembers?: boolean;
    /** Only athletes with an application to a university or scholarship */
    applied?: boolean;
  };
  /** Saved WhatsApp contacts */
  contacts?: {
    enabled: boolean;
    /** Any of these tags; empty = every contact */
    tags?: string[];
    /** Only contacts who have not signed up yet */
    notSignedUp?: boolean;
    /** Only contacts added at least this many days ago */
    addedDaysAgo?: number;
  };
  /** Leave out anyone whose contact has one of these tags */
  excludeTags?: string[];
  /** Raw numbers, one per line or comma separated */
  numbers?: string;
}

export interface Resolved {
  recipients: Recipient[];
  athletes: number;
  contacts: number;
  numbers: number;
  invalid: number;
  duplicate: number;
  optedOut: number;
  excluded: number;
}

interface AthleteRow {
  userId: string;
  firstName: string | null;
  fullName: string | null;
  whatsapp: string;
  sport: string | null;
  city: string | null;
  state: string | null;
  gender?: string | null;
  dateOfBirth?: string | null;
  stage?: string | null;
  stepsLeft?: number | null;
}

const MAX_NUMBERS = 10_000;
const MAX_CONTACTS = 50_000;

export const hasAudience = (a: CampaignAudience | undefined) => !!(a?.athletes?.enabled || a?.contacts?.enabled || (a?.numbers ?? '').trim());

/** Turns an audience into the people it reaches now: deduplicated, opted-out and excluded numbers left out. */
@Injectable()
export class AudienceService {
  private readonly logger = new Logger(AudienceService.name);
  private programs: { at: number; list: OpenProgram[] } | null = null;

  constructor(
    private readonly prisma: PrismaService,
    private readonly http: InternalHttpClient,
  ) {}

  async options() {
    const [athletes, tags, contacts] = await Promise.all([this.http.get<Record<string, unknown>>('athlete', '/internal/athletes/audience/options'), this.tags(), this.prisma.waContact.count()]);
    return { ...athletes, tags, contacts };
  }

  /** Every tag in use, with how many contacts have it. */
  async tags(): Promise<{ value: string; count: number }[]> {
    const rows: { tag: string; n: bigint }[] = await this.prisma.$queryRawUnsafe(`SELECT unnest(tags) AS tag, count(*) AS n FROM wa_contacts GROUP BY 1 ORDER BY 2 DESC, 1 LIMIT 500`);
    return rows.map((r) => ({ value: r.tag, count: Number(r.n) }));
  }

  /** Open scholarship programmes, cached for 10 minutes. */
  async openPrograms(): Promise<OpenProgram[]> {
    if (this.programs && Date.now() - this.programs.at < 600_000) return this.programs.list;
    const list = await this.http.get<OpenProgram[]>('university', '/internal/programs/open');
    this.programs = { at: Date.now(), list };
    return list;
  }

  async resolve(a: CampaignAudience, opts: { matches?: boolean } = {}): Promise<Resolved> {
    const byPhone = new Map<string, Recipient>();
    let invalid = 0;
    let duplicate = 0;
    let athletes = 0;
    let contacts = 0;
    const add = (raw: string | null | undefined, r: Omit<Recipient, 'phone'>) => {
      const phone = normalizePhone(raw ?? '');
      if (!phone) return void invalid++;
      const had = byPhone.get(phone);
      if (had) {
        duplicate++;
        // Keep what we know from either source (an athlete's profile wins over a contact's details)
        for (const [k, v] of Object.entries(r)) if (v != null && (had as any)[k] == null) (had as any)[k] = v;
      } else byPhone.set(phone, { phone, ...r });
    };

    if (a?.athletes?.enabled) {
      const { enabled: _e, notMembers, applied, ...filter } = a.athletes;
      const res = await this.http.post<{ rows: AthleteRow[] }>('athlete', '/internal/athletes/audience', filter, { timeoutMs: 60_000 });
      let rows = res.rows;
      // If either list cannot be read nothing is sent: better late than asking a member to buy a membership.
      if (notMembers) {
        const members = new Set(await this.http.get<string[]>('marketing', '/internal/membership/active'));
        rows = rows.filter((r) => !members.has(r.userId));
      }
      if (applied && rows.length) {
        const who = new Set(await this.http.post<string[]>('application', '/internal/university-requests/applicants', { userIds: rows.map((r) => r.userId) }, { timeoutMs: 60_000 }));
        rows = rows.filter((r) => who.has(r.userId));
      }
      athletes = rows.length;
      for (const r of rows) {
        const { whatsapp, ...rest } = r;
        add(whatsapp, rest);
      }
    }

    if (a?.contacts?.enabled) {
      const tags = normalizeTags(a.contacts.tags);
      const days = Number(a.contacts.addedDaysAgo);
      const where = {
        ...(tags.length ? { tags: { hasSome: tags } } : {}),
        ...(Number.isFinite(days) && days > 0 ? { createdAt: { lte: new Date(Date.now() - days * 86_400_000) } } : {}),
      };
      if (a.contacts.notSignedUp) await this.linkSignedUp({ ...where, userId: null });
      const rows = await this.prisma.waContact.findMany({
        where: { ...where, ...(a.contacts.notSignedUp ? { userId: null } : {}) },
        orderBy: { createdAt: 'asc' },
        take: MAX_CONTACTS,
      });
      contacts = rows.length;
      for (const c of rows) add(c.phone, { userId: c.userId, firstName: c.name?.split(' ')[0] ?? null, fullName: c.name, sport: c.sport, city: c.city, state: c.state });
    }

    const raw = splitNumbers(a?.numbers);
    if (raw.length > MAX_NUMBERS) throw new BadRequestException(`Paste at most ${MAX_NUMBERS.toLocaleString('en-IN')} numbers`);
    for (const n of raw) add(n, {});

    const phones = [...byPhone.keys()];
    const exclude = normalizeTags(a?.excludeTags);
    const [opted, excludedRows] = await Promise.all([
      this.inChunks(phones, (chunk) => this.prisma.waOptOut.findMany({ where: { phone: { in: chunk } }, select: { phone: true } })),
      exclude.length ? this.inChunks(phones, (chunk) => this.prisma.waContact.findMany({ where: { phone: { in: chunk }, tags: { hasSome: exclude } }, select: { phone: true } })) : [],
    ]);
    const optedOut = new Set(opted.map((o) => o.phone));
    const excluded = new Set(excludedRows.map((o) => o.phone).filter((p) => !optedOut.has(p)));
    const recipients = [...byPhone.values()].filter((r) => !optedOut.has(r.phone) && !excluded.has(r.phone));

    if (opts.matches && recipients.length) {
      const programs = await this.openPrograms().catch((err) => {
        this.logger.warn(`Could not read open scholarships: ${(err as Error).message}`);
        return null;
      });
      if (!programs) throw new BadRequestException('Could not read the open scholarships right now. Try again in a minute.');
      for (const r of recipients) {
        const m = matchPrograms(r, programs);
        r.scholarshipCount = m.count || null;
        r.topScholarship = m.top;
      }
    }
    return { recipients, athletes, contacts, numbers: raw.length, invalid, duplicate, optedOut: optedOut.size, excluded: excluded.size };
  }

  /** Marks contacts whose number now belongs to a signed-up user (in case the sign-up event was missed). */
  async linkSignedUp(where: object = { userId: null }) {
    const rows = await this.prisma.waContact.findMany({ where, select: { phone: true }, take: MAX_CONTACTS });
    let linked = 0;
    for (let i = 0; i < rows.length; i += 1000) {
      const phones = rows.slice(i, i + 1000).map((r) => r.phone);
      const users = await this.http.post<{ id: string; phone: string; createdAt: string }[]>('auth', '/internal/users/by-phones', { phones });
      for (const u of users) {
        const r = await this.prisma.waContact.updateMany({ where: { phone: u.phone, userId: null }, data: { userId: u.id, signedUpAt: new Date(u.createdAt) } });
        linked += r.count;
      }
    }
    return linked;
  }

  private async inChunks<T>(items: string[], fn: (chunk: string[]) => Promise<T[]>): Promise<T[]> {
    const out: T[] = [];
    for (let i = 0; i < items.length; i += 5000) out.push(...(await fn(items.slice(i, i + 5000))));
    return out;
  }
}
