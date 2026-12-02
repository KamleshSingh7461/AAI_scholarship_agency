import { Injectable } from '@nestjs/common';
import type { Prisma } from './generated/prisma';
import { PrismaService } from './prisma.service';
import { attribute, attributionColumns, type ConversionType, type TimedTouch } from './attribution';

type Db = PrismaService | Prisma.TransactionClient;

/**
 * Writes conversions and (re)computes which campaign gets the credit, from the touches of every
 * visitor linked to the athlete. Pure picking rules live in ./attribution.ts.
 */
@Injectable()
export class AttributionService {
  constructor(private readonly prisma: PrismaService) {}

  /** Idempotent: one conversion per (type, referenceId); a repeat keeps the first occurrence. */
  async recordConversion(
    db: Db,
    c: { type: ConversionType; referenceId: string; userId: string; occurredAt: Date; valueMinor?: number | null; currency?: string | null },
  ): Promise<void> {
    const existing = await db.conversion.findUnique({ where: { type_referenceId: { type: c.type, referenceId: c.referenceId } } });
    if (existing) return;
    const conv = await db.conversion.create({
      data: {
        type: c.type,
        referenceId: c.referenceId,
        userId: c.userId,
        occurredAt: c.occurredAt,
        valueMinor: c.valueMinor != null ? BigInt(c.valueMinor) : null,
        currency: c.currency ?? null,
      },
    });
    await this.attributeOne(db, conv.id, conv.userId, conv.occurredAt);
  }

  /** Re-runs attribution for all of a user's conversions (after a new visitor was linked to them). */
  async reattributeUser(db: Db, userId: string): Promise<number> {
    const convs = await db.conversion.findMany({ where: { userId }, select: { id: true, occurredAt: true } });
    if (!convs.length) return 0;
    const touches = await this.touchesForUser(db, userId);
    for (const c of convs) await this.apply(db, c.id, touches, c.occurredAt, true);
    return convs.length;
  }

  private async attributeOne(db: Db, conversionId: string, userId: string, at: Date) {
    const linked = await db.visitorIdentity.count({ where: { userId } });
    if (!linked) return; // stays unattributed until the athlete signs in on the website
    const touches = await this.touchesForUser(db, userId);
    await this.apply(db, conversionId, touches, at, true);
  }

  private async apply(db: Db, conversionId: string, touches: TimedTouch[], at: Date, attributed: boolean) {
    const result = attribute(touches, at);
    await db.conversion.update({ where: { id: conversionId }, data: attributionColumns(result, attributed) as Prisma.ConversionUpdateInput });
  }

  private async touchesForUser(db: Db, userId: string): Promise<TimedTouch[]> {
    const ids = await db.visitorIdentity.findMany({ where: { userId }, select: { visitorId: true } });
    if (!ids.length) return [];
    const rows = await db.touch.findMany({ where: { visitorId: { in: ids.map((i) => i.visitorId) } }, orderBy: { occurredAt: 'asc' } });
    return rows.map((t) => ({
      occurredAt: t.occurredAt,
      channel: t.channel as TimedTouch['channel'],
      source: t.source,
      medium: t.medium,
      campaign: t.campaign,
      content: t.content,
      term: t.term,
      gclid: t.gclid,
      fbclid: t.fbclid,
      referrerHost: t.referrerHost,
      landingPath: t.landingPath,
      linkCode: t.linkCode,
    }));
  }
}
