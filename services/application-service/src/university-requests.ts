import { Body, ConflictException, Controller, Get, HttpCode, Injectable, NotFoundException, Param, ParseUUIDPipe, Patch, Post, Query, ServiceUnavailableException } from '@nestjs/common';
import { ApiProperty, ApiPropertyOptional, ApiTags } from '@nestjs/swagger';
import { IsIn, IsOptional, IsString, IsUUID, MaxLength } from 'class-validator';
import { Role } from '@aci/contracts';
import { API, AuditService, CurrentUser, PageQuery, RedisService, Roles, toPage, type AuthUser } from '@aci/nest-common';
import { Clients } from './clients';
import { DEAD, REQUEST_ACTIVE, freeLimitReached, limitMessage } from './free-limits';
import { PrismaService } from './prisma.service';
import type { Prisma, UniversityRequest } from './generated/prisma';

const STATUSES = ['NEW', 'IN_REVIEW', 'CLOSED', 'WITHDRAWN'];

class RequestUniversityDto {
  @ApiProperty() @IsUUID() universityId: string;
}

class RequestQuery extends PageQuery {
  @ApiPropertyOptional({ enum: STATUSES }) @IsOptional() @IsIn(STATUSES) status?: string;
  @ApiPropertyOptional() @IsOptional() @IsUUID() athleteUserId?: string;
}

class UpdateRequestDto {
  @ApiPropertyOptional({ enum: ['NEW', 'IN_REVIEW', 'CLOSED'] }) @IsOptional() @IsIn(['NEW', 'IN_REVIEW', 'CLOSED']) status?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(2000) staffNote?: string;
}

/** What the athlete may see: no staff notes or staff ids. */
const athleteView = (r: UniversityRequest) => ({ id: r.id, universityId: r.universityId, universityName: r.universityName, status: r.status, requestedAt: r.requestedAt });

@Injectable()
export class UniversityRequestService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly clients: Clients,
    private readonly redis: RedisService,
    private readonly audit: AuditService,
  ) {}

  async mine(userId: string) {
    const rows = await this.prisma.universityRequest.findMany({ where: { athleteUserId: userId }, orderBy: { requestedAt: 'desc' } });
    return { items: rows.map(athleteView) };
  }

  /** The athlete asks to be put forward to a university. Same free limits and the same lock as a scholarship application. */
  async create(user: AuthUser, universityId: string) {
    const [athlete, university] = await Promise.all([this.clients.athleteByUser(user.id), this.clients.university(universityId)]);
    if (university.status !== 'ACTIVE') throw new NotFoundException({ message: 'University not found', code: 'NOT_FOUND' });

    const saved = await this.redis.withLock(`apply:${user.id}`, 30_000, async () => {
      const [existing, applications, requests, ms] = await Promise.all([
        this.prisma.universityRequest.findUnique({ where: { athleteUserId_universityId: { athleteUserId: user.id, universityId } } }),
        this.prisma.application.findMany({ where: { athleteUserId: user.id, status: { notIn: DEAD } }, select: { universityId: true, status: true } }),
        this.prisma.universityRequest.findMany({ where: { athleteUserId: user.id, status: { in: REQUEST_ACTIVE } }, select: { universityId: true, status: true } }),
        this.clients.membership(user.id),
      ]);
      // A second tap is not an error: the first one already did it.
      if (existing && REQUEST_ACTIVE.includes(existing.status)) return existing;
      if (!ms) throw new ServiceUnavailableException({ message: 'We could not check your membership just now. Please try again in a minute.', code: 'MEMBERSHIP_CHECK_UNAVAILABLE' });
      if (!ms.member) {
        const hit = freeLimitReached(ms.limits, applications, requests, universityId);
        if (hit) throw new ConflictException({ message: limitMessage(hit), code: 'MEMBERSHIP_REQUIRED', limit: hit.limit });
      }
      const data = {
        athleteProfileId: athlete.profileId,
        athleteCode: athlete.athleteCode,
        athleteName: athlete.fullName ?? 'Athlete',
        athletePhone: athlete.phone,
        athleteEmail: athlete.email,
        sport: athlete.primarySport,
        universityName: university.name,
        memberUntil: ms.member && ms.endsAt ? new Date(ms.endsAt) : null,
        status: 'NEW',
        requestedAt: new Date(),
      };
      return existing
        ? this.prisma.universityRequest.update({ where: { id: existing.id }, data: { ...data, handledById: null, handledAt: null } })
        : this.prisma.universityRequest.create({ data: { ...data, athleteUserId: user.id, universityId } });
    });
    if (!saved) throw new ConflictException({ message: 'Another application is being submitted. Please wait a moment and try again.', code: 'APPLY_IN_PROGRESS' });
    return athleteView(saved);
  }

  async withdraw(id: string, user: AuthUser) {
    const r = await this.prisma.universityRequest.findUnique({ where: { id } });
    if (!r || r.athleteUserId !== user.id) throw new NotFoundException({ message: 'Application not found', code: 'NOT_FOUND' });
    if (!REQUEST_ACTIVE.includes(r.status)) return athleteView(r);
    return athleteView(await this.prisma.universityRequest.update({ where: { id }, data: { status: 'WITHDRAWN' } }));
  }

  async list(q: RequestQuery) {
    const where: Prisma.UniversityRequestWhereInput = {
      ...(q.status ? { status: q.status } : {}),
      ...(q.athleteUserId ? { athleteUserId: q.athleteUserId } : {}),
      ...(q.q
        ? {
            OR: [
              { athleteName: { contains: q.q, mode: 'insensitive' } },
              { athleteCode: { contains: q.q, mode: 'insensitive' } },
              { athletePhone: { contains: q.q } },
              { universityName: { contains: q.q, mode: 'insensitive' } },
            ],
          }
        : {}),
    };
    const [items, total, counts] = await Promise.all([
      // Members first (membership perk), then whoever has waited longest.
      this.prisma.universityRequest.findMany({ where, orderBy: [{ memberUntil: { sort: 'desc', nulls: 'last' } }, { requestedAt: 'asc' }], skip: q.skip, take: q.pageSize }),
      this.prisma.universityRequest.count({ where }),
      this.prisma.universityRequest.groupBy({ by: ['status'], _count: { _all: true } }),
    ]);
    return { ...toPage(items, total, q), statusCounts: Object.fromEntries(counts.map((c) => [c.status, c._count._all])) };
  }

  async update(id: string, dto: UpdateRequestDto, actor: AuthUser) {
    const before = await this.prisma.universityRequest.findUnique({ where: { id } });
    if (!before) throw new NotFoundException({ message: 'Request not found', code: 'NOT_FOUND' });
    if (dto.status && before.status === 'WITHDRAWN') throw new ConflictException({ message: 'The athlete has withdrawn this request', code: 'WITHDRAWN' });
    return this.prisma.$transaction(async (tx) => {
      const after = await tx.universityRequest.update({
        where: { id },
        data: { ...(dto.status ? { status: dto.status, handledById: actor.id, handledAt: new Date() } : {}), ...(dto.staffNote !== undefined ? { staffNote: dto.staffNote.trim() || null } : {}) },
      });
      await this.audit.log(actor, { action: 'university_request.update', entityType: 'UniversityRequest', entityId: id, before: { status: before.status, staffNote: before.staffNote }, after: { status: after.status, staffNote: after.staffNote } }, tx);
      return after;
    });
  }
}

@ApiTags('applications (athlete)')
@Controller(`${API}/applications/mine/university-requests`)
@Roles(Role.ATHLETE)
export class MyUniversityRequestsController {
  constructor(private readonly svc: UniversityRequestService) {}

  @Get()
  list(@CurrentUser() u: AuthUser) {
    return this.svc.mine(u.id);
  }

  @Post()
  create(@CurrentUser() u: AuthUser, @Body() dto: RequestUniversityDto) {
    return this.svc.create(u, dto.universityId);
  }

  @Post(':id/withdraw')
  @HttpCode(200)
  withdraw(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() u: AuthUser) {
    return this.svc.withdraw(id, u);
  }
}

@ApiTags('applications (staff)')
@Controller(`${API}/applications/university-requests`)
@Roles(Role.ADMIN, Role.REVIEWER)
export class StaffUniversityRequestsController {
  constructor(private readonly svc: UniversityRequestService) {}

  @Get()
  list(@Query() q: RequestQuery) {
    return this.svc.list(q);
  }

  @Patch(':id')
  update(@Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdateRequestDto, @CurrentUser() u: AuthUser) {
    return this.svc.update(id, dto, u);
  }
}
