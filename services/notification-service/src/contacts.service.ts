import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { normalizePhone } from '@aci/contracts';
import { AuditService, type AuthUser } from '@aci/nest-common';
import { PrismaService } from './prisma.service';
import { AudienceService, type CampaignAudience } from './audience.service';
import { normalizeTag, normalizeTags } from './campaign-templates';
import type { Prisma } from './generated/prisma';

export interface ContactInput {
  phone: string;
  name?: string | null;
  sport?: string | null;
  city?: string | null;
  state?: string | null;
  note?: string | null;
  tags?: string[];
}

export interface ContactQuery {
  q?: string;
  tag?: string;
  /** yes | no */
  signedUp?: string;
  skip: number;
  pageSize: number;
}

const MAX_IMPORT = 20_000;
const clean = (v: unknown, max = 120) => {
  const s = String(v ?? '').trim().replace(/\s+/g, ' ');
  return s ? s.slice(0, max) : null;
};

/** The WhatsApp address book: leads, tagged athletes and people who wrote to us, with tags for targeting. */
@Injectable()
export class ContactsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly audience: AudienceService,
  ) {}

  private where(q: Pick<ContactQuery, 'q' | 'tag' | 'signedUp'>): Prisma.WaContactWhereInput {
    const text = (q.q ?? '').trim();
    const digits = text.replace(/[^\d]/g, '');
    const tag = normalizeTag(q.tag);
    return {
      ...(text ? { OR: [{ name: { contains: text, mode: 'insensitive' } }, ...(digits.length >= 3 ? [{ phone: { contains: digits } }] : [])] } : {}),
      ...(tag ? { tags: { has: tag } } : {}),
      ...(q.signedUp === 'yes' ? { userId: { not: null } } : q.signedUp === 'no' ? { userId: null } : {}),
    };
  }

  async list(q: ContactQuery) {
    const where = this.where(q);
    const [items, total] = await Promise.all([
      this.prisma.waContact.findMany({ where, orderBy: { createdAt: 'desc' }, skip: q.skip, take: q.pageSize }),
      this.prisma.waContact.count({ where }),
    ]);
    const opted = new Set((await this.prisma.waOptOut.findMany({ where: { phone: { in: items.map((i) => i.phone) } }, select: { phone: true } })).map((o) => o.phone));
    return { items: items.map((c) => ({ ...c, optedOut: opted.has(c.phone) })), total };
  }

  async create(input: ContactInput, u: AuthUser) {
    const phone = normalizePhone(input?.phone ?? '');
    if (!phone) throw new BadRequestException('Enter a valid mobile number');
    if (await this.prisma.waContact.findUnique({ where: { phone } })) throw new BadRequestException('This number is already a contact');
    const c = await this.prisma.waContact.create({
      data: { phone, name: clean(input.name), sport: clean(input.sport, 60), city: clean(input.city, 80), state: clean(input.state, 80), note: clean(input.note, 500), tags: normalizeTags(input.tags), source: 'manual', createdById: u.id },
    });
    await this.audience.linkSignedUp({ phone });
    await this.audit.log(u, { action: 'whatsapp.contact.create', entityType: 'WaContact', entityId: phone });
    return this.prisma.waContact.findUnique({ where: { phone: c.phone } });
  }

  async update(rawPhone: string, input: Omit<ContactInput, 'phone'>, u: AuthUser) {
    const phone = normalizePhone(rawPhone) ?? rawPhone;
    const before = await this.prisma.waContact.findUnique({ where: { phone } });
    if (!before) throw new NotFoundException('Contact not found');
    const c = await this.prisma.waContact.update({
      where: { phone },
      data: { name: clean(input.name), sport: clean(input.sport, 60), city: clean(input.city, 80), state: clean(input.state, 80), note: clean(input.note, 500), tags: normalizeTags(input.tags) },
    });
    await this.audit.log(u, { action: 'whatsapp.contact.update', entityType: 'WaContact', entityId: phone, before: { tags: before.tags }, after: { tags: c.tags } });
    return c;
  }

  async remove(rawPhone: string, u: AuthUser) {
    const phone = normalizePhone(rawPhone) ?? rawPhone;
    await this.prisma.waContact.deleteMany({ where: { phone } });
    await this.audit.log(u, { action: 'whatsapp.contact.delete', entityType: 'WaContact', entityId: phone });
    return { ok: true };
  }

  /**
   * Adds many contacts at once (from a CSV or a pasted list). Numbers already saved keep their details where the import
   * has none, and get the import's tags added.
   */
  async import(rows: Omit<ContactInput, 'tags' | 'note'>[], tags: string[], u: AuthUser) {
    if (!Array.isArray(rows) || !rows.length) throw new BadRequestException('Nothing to import');
    if (rows.length > MAX_IMPORT) throw new BadRequestException(`Import at most ${MAX_IMPORT.toLocaleString('en-IN')} contacts at a time`);
    const extra = normalizeTags(tags);
    const byPhone = new Map<string, { phone: string; name: string | null; sport: string | null; city: string | null; state: string | null }>();
    let invalid = 0;
    let duplicate = 0;
    for (const r of rows) {
      const phone = normalizePhone(String(r?.phone ?? ''));
      if (!phone) {
        invalid++;
        continue;
      }
      const row = { phone, name: clean(r.name), sport: clean(r.sport, 60), city: clean(r.city, 80), state: clean(r.state, 80) };
      const first = byPhone.get(phone);
      if (first) {
        // The same number again: the first row wins, later rows only fill its blanks.
        duplicate++;
        byPhone.set(phone, { phone, name: first.name ?? row.name, sport: first.sport ?? row.sport, city: first.city ?? row.city, state: first.state ?? row.state });
      } else byPhone.set(phone, row);
    }
    const phones = [...byPhone.keys()];
    const existing = new Map<string, { phone: string; name: string | null; sport: string | null; city: string | null; state: string | null; tags: string[] }>();
    for (let i = 0; i < phones.length; i += 5000) {
      for (const c of await this.prisma.waContact.findMany({ where: { phone: { in: phones.slice(i, i + 5000) } } })) existing.set(c.phone, c);
    }
    const fresh = [...byPhone.values()].filter((r) => !existing.has(r.phone));
    for (let i = 0; i < fresh.length; i += 1000) {
      await this.prisma.waContact.createMany({ data: fresh.slice(i, i + 1000).map((r) => ({ ...r, tags: extra, source: 'import', createdById: u.id })), skipDuplicates: true });
    }
    let updated = 0;
    for (const [phone, old] of existing) {
      const r = byPhone.get(phone)!;
      const data = {
        name: old.name ?? r.name,
        sport: old.sport ?? r.sport,
        city: old.city ?? r.city,
        state: old.state ?? r.state,
        tags: [...new Set([...old.tags, ...extra])],
      };
      if (data.name !== old.name || data.sport !== old.sport || data.city !== old.city || data.state !== old.state || data.tags.length !== old.tags.length) {
        await this.prisma.waContact.update({ where: { phone }, data });
        updated++;
      }
    }
    const linked = fresh.length ? await this.audience.linkSignedUp({ phone: { in: fresh.map((r) => r.phone) }, userId: null }).catch(() => 0) : 0;
    const result = { added: fresh.length, updated, unchanged: existing.size - updated, invalid, duplicate, alreadySignedUp: linked };
    await this.audit.log(u, { action: 'whatsapp.contacts.import', entityType: 'WaContact', entityId: 'import', after: { ...result, tags: extra } });
    return result;
  }

  /** Adds or removes tags on the chosen contacts (by number, or everyone matching a search). */
  async bulkTag(body: { phones?: string[]; filter?: Pick<ContactQuery, 'q' | 'tag' | 'signedUp'>; add?: string[]; remove?: string[] }, u: AuthUser) {
    const add = normalizeTags(body?.add);
    const remove = normalizeTags(body?.remove);
    if (!add.length && !remove.length) throw new BadRequestException('Choose a tag to add or remove');
    const where: Prisma.WaContactWhereInput = Array.isArray(body?.phones)
      ? { phone: { in: body.phones.map((p) => normalizePhone(p) ?? p).slice(0, 50_000) } }
      : body?.filter
        ? this.where(body.filter)
        : (() => {
            throw new BadRequestException('Choose the contacts to tag');
          })();
    const rows = await this.prisma.waContact.findMany({ where, select: { phone: true, tags: true }, take: 100_000 });
    let changed = 0;
    for (const r of rows) {
      const next = [...new Set([...r.tags.filter((t) => !remove.includes(t)), ...add])];
      if (next.length !== r.tags.length || next.some((t) => !r.tags.includes(t))) {
        await this.prisma.waContact.update({ where: { phone: r.phone }, data: { tags: next } });
        changed++;
      }
    }
    await this.audit.log(u, { action: 'whatsapp.contacts.tag', entityType: 'WaContact', entityId: 'bulk', after: { add, remove, matched: rows.length, changed } });
    return { matched: rows.length, changed };
  }

  /** Saves the athletes matching a filter as contacts with these tags (so campaigns and automations can target the tag). */
  async tagAthletes(body: { athletes: NonNullable<CampaignAudience['athletes']>; add: string[] }, u: AuthUser) {
    const add = normalizeTags(body?.add);
    if (!add.length) throw new BadRequestException('Choose a tag to add');
    const r = await this.audience.resolve({ athletes: { ...(body?.athletes ?? {}), enabled: true } });
    // Opted-out numbers are left out of resolve(); tagging them is harmless, but there is nothing to send them anyway.
    let added = 0;
    let updated = 0;
    for (const a of r.recipients) {
      const old = await this.prisma.waContact.findUnique({ where: { phone: a.phone } });
      if (!old) {
        await this.prisma.waContact.create({
          data: { phone: a.phone, name: a.fullName ?? null, sport: a.sport ?? null, city: a.city ?? null, state: a.state ?? null, userId: a.userId ?? null, source: 'athlete', tags: add, createdById: u.id },
        });
        added++;
      } else {
        const tags = [...new Set([...old.tags, ...add])];
        await this.prisma.waContact.update({
          where: { phone: a.phone },
          data: { tags, userId: old.userId ?? a.userId ?? null, name: old.name ?? a.fullName ?? null, sport: old.sport ?? a.sport ?? null, city: old.city ?? a.city ?? null, state: old.state ?? a.state ?? null },
        });
        updated++;
      }
    }
    await this.audit.log(u, { action: 'whatsapp.contacts.tag_athletes', entityType: 'WaContact', entityId: 'athletes', after: { add, athletes: r.recipients.length } });
    return { athletes: r.recipients.length, added, updated };
  }

  /** Someone wrote to our WhatsApp number: keep them as a contact tagged "replied". */
  async inbound(phone: string, name: string | null) {
    const p = normalizePhone(phone);
    if (!p) return;
    const old = await this.prisma.waContact.findUnique({ where: { phone: p } });
    if (!old) {
      await this.prisma.waContact.create({ data: { phone: p, name: clean(name), source: 'reply', tags: ['replied'], lastInboundAt: new Date() } });
      await this.audience.linkSignedUp({ phone: p }).catch(() => 0);
    } else {
      await this.prisma.waContact.update({
        where: { phone: p },
        data: { lastInboundAt: new Date(), name: old.name ?? clean(name), tags: old.tags.includes('replied') ? old.tags : [...old.tags, 'replied'] },
      });
    }
  }
}
