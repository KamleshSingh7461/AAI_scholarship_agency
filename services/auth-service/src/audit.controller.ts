import { Controller, Get, Logger, Query } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { API, AuditQuery, Can, InternalHttpClient, type AuditLine, type ServiceName } from '@aci/nest-common';
import { PrismaService } from './prisma.service';

const SERVICES: ServiceName[] = ['auth', 'athlete', 'document', 'university', 'application', 'payment', 'finance', 'esign', 'notification', 'marketing'];

/** Who did what, from the audit logs of all services together. */
@ApiTags('audit')
@Controller(`${API}/auth/audit`)
@Can('audit.read')
export class AuditController {
  private readonly logger = new Logger(AuditController.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly http: InternalHttpClient,
  ) {}

  @Get()
  async list(@Query() q: AuditQuery) {
    const take = q.take ?? 50;
    const missing: string[] = [];
    const rows = (
      await Promise.all(
        SERVICES.map((s) =>
          this.http.get<AuditLine[]>(s, '/internal/audit', { query: { ...q, take } as Record<string, string | number>, timeoutMs: 5000 }).catch((e: Error) => {
            this.logger.warn(`No activity from ${s}: ${e.message}`);
            missing.push(s);
            return [];
          }),
        ),
      )
    )
      .flat()
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    const items = rows.slice(0, take);
    const people = await this.prisma.user.findMany({ where: { id: { in: [...new Set(items.map((i) => i.actorId!))] } }, select: { id: true, fullName: true, phone: true } });
    const names = new Map(people.map((p) => [p.id, p.fullName?.trim() || p.phone]));
    return {
      items: items.map((i) => ({ ...i, actorName: names.get(i.actorId!) ?? null })),
      /** Ask again with `before` = this for older ones */
      next: rows.length > take ? items[items.length - 1].createdAt : null,
      /** Parts of the platform that did not answer: their activity is not in this list */
      missing,
    };
  }
}
