import { Controller, Get, Inject, Query } from '@nestjs/common';
import { Type } from 'class-transformer';
import { IsDateString, IsInt, IsOptional, IsString, Max, MaxLength, Min } from 'class-validator';
import { Internal } from './auth/decorators';
import { PRISMA } from './tokens';

export class AuditQuery {
  @IsOptional() @IsString() @MaxLength(60) actorId?: string;
  @IsOptional() @IsString() @MaxLength(60) entityId?: string;
  /** Beginnings of action names, separated by commas: "document.,profile." */
  @IsOptional() @IsString() @MaxLength(300) actions?: string;
  /** Only older than this */
  @IsOptional() @IsDateString() before?: string;
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(100) take?: number;
}

export interface AuditLine {
  id: string;
  actorId: string | null;
  actorRole: string | null;
  action: string;
  entityType: string;
  entityId: string;
  details: Record<string, string | number | boolean>;
  createdAt: string;
}

/** What may leave the service. The saved rows hold whole records, with personal details of athletes, so all else stays inside. */
const SHOWN = ['status', 'verificationStatus', 'decision', 'remarks', 'note', 'reason', 'approvedAlone', 'noAllocationReason', 'amount', 'refundNo'];
export function auditDetails(after: unknown): AuditLine['details'] {
  if (!after || typeof after !== 'object') return {};
  return Object.fromEntries(Object.entries(after).filter(([k, v]) => SHOWN.includes(k) && v !== '' && ['string', 'number', 'boolean'].includes(typeof v))) as AuditLine['details'];
}

/** Every service answers for its own audit log; the auth service puts them together for admins. */
@Controller('internal/audit')
@Internal()
export class InternalAuditController {
  constructor(@Inject(PRISMA) private readonly prisma: any) {}

  @Get()
  async list(@Query() q: AuditQuery): Promise<AuditLine[]> {
    if (!this.prisma.auditLog) return [];
    const starts = q.actions?.split(',').filter(Boolean);
    const rows = await this.prisma.auditLog.findMany({
      where: {
        // What the system did by itself is not somebody's activity
        actorId: q.actorId ?? { not: null },
        ...(q.entityId ? { entityId: q.entityId } : {}),
        ...(starts?.length ? { OR: starts.map((s) => ({ action: { startsWith: s } })) } : {}),
        ...(q.before ? { createdAt: { lt: new Date(q.before) } } : {}),
      },
      orderBy: { createdAt: 'desc' },
      take: q.take ?? 50,
    });
    return rows.map((r: any) => ({ id: r.id, actorId: r.actorId, actorRole: r.actorRole, action: r.action, entityType: r.entityType, entityId: r.entityId, details: auditDetails(r.after), createdAt: r.createdAt }));
  }
}
