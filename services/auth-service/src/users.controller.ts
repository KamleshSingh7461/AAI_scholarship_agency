import { BadRequestException, Body, ConflictException, Controller, ForbiddenException, Get, HttpCode, Logger, Param, ParseUUIDPipe, Patch, Post, Query } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { IsIn, IsOptional, IsUUID } from 'class-validator';
import { normalizePhone, Role } from '@aci/contracts';
import { API, AuditService, ClientIp, CurrentUser, Internal, InternalHttpClient, PageQuery, Roles, toPage, type AuthUser } from '@aci/nest-common';
import { CreateStaffDto, EnsureAthleteDto, UpdateUserDto } from './dto';
import { PrismaService } from './prisma.service';
import { TokenService } from './token.service';
import { publicUser } from './auth.controller';
import type { Prisma } from './generated/prisma';
import { sendUniversityAccess } from './university-poc.controller';

class UserQuery extends PageQuery {
  @IsOptional()
  @IsIn(Object.values(Role))
  role?: Role;

  /** University logins for one university */
  @IsOptional()
  @IsUUID()
  universityId?: string;
}

/** Roles each staff role may create/assign. SUPER_ADMIN may assign anything (enforced by the guard bypass). */
const ASSIGNABLE: Partial<Record<Role, Role[]>> = {
  [Role.ADMIN]: [Role.REVIEWER, Role.FINANCE, Role.UNIVERSITY_REP],
};

/** How a role reads in the staff-access WhatsApp ("...staff portal with the role *Reviewer*"). */
const ROLE_NAMES: Partial<Record<Role, string>> = {
  [Role.SUPER_ADMIN]: 'Super admin',
  [Role.ADMIN]: 'Admin',
  [Role.FINANCE]: 'Finance',
  [Role.REVIEWER]: 'Reviewer',
  [Role.UNIVERSITY_REP]: 'University representative',
};

@ApiTags('users (staff)')
@Controller(`${API}/auth/users`)
@Roles(Role.ADMIN)
export class UsersController {
  private readonly logger = new Logger(UsersController.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly tokens: TokenService,
    private readonly audit: AuditService,
    private readonly http: InternalHttpClient,
  ) {}

  /**
   * Tells the person on WhatsApp that they have staff-portal access and with which role. Best effort: the account
   * change has happened either way, and a failed message shows in WhatsApp & messages → delivery logs.
   */
  private async notifyAccess(user: { id: string; phone: string | null; email: string | null; fullName: string | null; role: string; universityId: string | null }) {
    // A university login gets the university-portal message (sign-in address and university name), not the staff one.
    if (user.role === Role.UNIVERSITY_REP && user.universityId) {
      const uni = await this.http.get<{ name: string }>('university', `/internal/universities/${user.universityId}`).catch(() => null);
      if (uni) await sendUniversityAccess(this.http, user, uni.name, this.logger);
      return;
    }
    const role = ROLE_NAMES[user.role as Role];
    if (!role || !user.phone) return;
    try {
      await this.http.post('notification', '/internal/notify', {
        templateKey: 'staff_invite',
        channels: ['WHATSAPP'],
        userId: user.id,
        to: { whatsapp: user.phone, phone: user.phone },
        data: { name: user.fullName ?? 'there', role },
      });
    } catch {
      /* best effort */
    }
  }

  private assertCanAssign(actor: AuthUser, role: Role) {
    if (actor.role === Role.SUPER_ADMIN) return;
    if (!ASSIGNABLE[actor.role]?.includes(role)) {
      throw new ForbiddenException({ message: `You cannot assign the ${role} role`, code: 'FORBIDDEN_ROLE' });
    }
  }

  @Get()
  async list(@Query() q: UserQuery) {
    const where: Prisma.UserWhereInput = {
      ...(q.role ? { role: q.role } : {}),
      ...(q.universityId ? { universityId: q.universityId } : {}),
      ...(q.q
        ? { OR: [{ phone: { contains: q.q } }, { fullName: { contains: q.q, mode: 'insensitive' } }, { email: { contains: q.q, mode: 'insensitive' } }] }
        : {}),
    };
    const [items, total] = await Promise.all([
      this.prisma.user.findMany({ where, orderBy: { createdAt: 'desc' }, skip: q.skip, take: q.pageSize }),
      this.prisma.user.count({ where }),
    ]);
    return toPage(items.map(publicUser), total, q);
  }

  @Post()
  async create(@Body() dto: CreateStaffDto, @CurrentUser() actor: AuthUser, @ClientIp() ip: string) {
    this.assertCanAssign(actor, dto.role);
    const phone = normalizePhone(dto.phone);
    if (!phone) throw new BadRequestException({ message: 'Invalid phone number', code: 'INVALID_PHONE' });
    if (dto.role === Role.UNIVERSITY_REP && !dto.universityId) {
      throw new BadRequestException({ message: 'University reps must be linked to a university', code: 'UNIVERSITY_REQUIRED' });
    }
    const existing = await this.prisma.user.findUnique({ where: { phone } });
    const email = dto.email?.trim().toLowerCase() || undefined;
    // An employee (referral-code login) can be given a staff role too: the referral code stays linked to the same account.
    if (existing?.role === Role.EMPLOYEE && dto.role !== Role.EMPLOYEE) {
      await this.assertEmailFree(email, existing.id);
      const user = await this.prisma.user.update({
        where: { id: existing.id },
        data: { fullName: dto.fullName, email: email ?? existing.email, role: dto.role, universityId: dto.universityId, status: 'ACTIVE' },
      });
      await this.tokens.revokeAllForUser(user.id, 'ADMIN_CHANGE');
      await this.audit.log(actor, { action: 'user.update', entityType: 'User', entityId: user.id, before: publicUser(existing), after: publicUser(user), ip });
      await this.notifyAccess(user);
      return publicUser(user);
    }
    if (existing) throw new ConflictException({ message: 'A user with this phone already exists', code: 'DUPLICATE' });
    await this.assertEmailFree(email);
    const user = await this.prisma.user.create({
      data: { phone, fullName: dto.fullName, email, role: dto.role, universityId: dto.universityId, createdById: actor.id },
    });
    await this.audit.log(actor, { action: 'user.create', entityType: 'User', entityId: user.id, after: publicUser(user), ip });
    await this.notifyAccess(user);
    return publicUser(user);
  }

  @Patch(':id')
  async update(@Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdateUserDto, @CurrentUser() actor: AuthUser, @ClientIp() ip: string) {
    const before = await this.prisma.user.findUniqueOrThrow({ where: { id } });
    if (before.role === Role.SUPER_ADMIN && actor.role !== Role.SUPER_ADMIN) {
      throw new ForbiddenException({ message: 'Only a super admin can modify a super admin', code: 'FORBIDDEN' });
    }
    if (dto.role) this.assertCanAssign(actor, dto.role);
    if (id === actor.id && (dto.status === 'DISABLED' || (dto.role && dto.role !== before.role))) {
      throw new ForbiddenException({ message: 'You cannot disable yourself or change your own role', code: 'SELF_LOCKOUT' });
    }
    if ((dto.role ?? before.role) === Role.UNIVERSITY_REP && !(dto.universityId ?? before.universityId)) {
      throw new BadRequestException({ message: 'University reps must be linked to a university', code: 'UNIVERSITY_REQUIRED' });
    }
    if (dto.email !== undefined) {
      dto.email = dto.email.trim().toLowerCase();
      await this.assertEmailFree(dto.email, id);
    }
    const user = await this.prisma.user.update({ where: { id }, data: dto });
    if (dto.status === 'DISABLED' || (dto.role && dto.role !== before.role)) {
      await this.tokens.revokeAllForUser(id, 'ADMIN_CHANGE');
    }
    await this.audit.log(actor, { action: 'user.update', entityType: 'User', entityId: id, before: publicUser(before), after: publicUser(user), ip });
    if (user.status === 'ACTIVE' && (user.role !== before.role || before.status !== 'ACTIVE')) await this.notifyAccess(user);
    return publicUser(user);
  }

  /** Emails double as a login for the staff & university portal, so one email belongs to one account. */
  private async assertEmailFree(email: string | undefined, exceptId?: string) {
    if (!email) return;
    const taken = await this.prisma.user.findFirst({ where: { email: { equals: email, mode: 'insensitive' }, ...(exceptId ? { id: { not: exceptId } } : {}) } });
    if (taken) throw new ConflictException({ message: 'Another account already uses this email', code: 'DUPLICATE_EMAIL' });
  }

  @Post(':id/sessions/revoke')
  @HttpCode(200)
  async revoke(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() actor: AuthUser, @ClientIp() ip: string) {
    const revoked = await this.tokens.revokeAllForUser(id, 'ADMIN_REVOKED');
    await this.audit.log(actor, { action: 'user.sessions.revoke', entityType: 'User', entityId: id, ip });
    return { revoked };
  }
}

@Controller('internal/users')
@Internal()
export class InternalUsersController {
  constructor(private readonly prisma: PrismaService) {}

  /** Active staff who can be assigned WhatsApp inbox chats (super admins and admins), with the email new enquiries are sent to. */
  @Get('staff')
  async staff() {
    const rows = await this.prisma.user.findMany({
      where: { role: { in: ['SUPER_ADMIN', 'ADMIN'] }, status: 'ACTIVE' },
      select: { id: true, fullName: true, phone: true, role: true, email: true },
      orderBy: { fullName: 'asc' },
    });
    return rows;
  }

  @Get(':id')
  async get(@Param('id', ParseUUIDPipe) id: string) {
    return publicUser(await this.prisma.user.findUniqueOrThrow({ where: { id } }));
  }

  @Post('lookup')
  @HttpCode(200)
  async lookup(@Body() body: { ids: string[] }) {
    const ids = Array.isArray(body?.ids) ? body.ids.slice(0, 500) : [];
    const users = await this.prisma.user.findMany({ where: { id: { in: ids } } });
    return users.map(publicUser);
  }

  /** Which of these phone numbers (E.164) belong to a signed-up user. Used to link WhatsApp contacts to athletes. */
  @Post('by-phones')
  @HttpCode(200)
  async byPhones(@Body() body: { phones: string[] }) {
    const phones = Array.isArray(body?.phones) ? body.phones.filter((p) => typeof p === 'string').slice(0, 2000) : [];
    if (!phones.length) return [];
    const users = await this.prisma.user.findMany({ where: { phone: { in: phones } }, select: { id: true, phone: true, role: true, createdAt: true } });
    return users;
  }

  /**
   * Staff-portal login for an employee who owns a referral code (Employee role: sees only their own referrals).
   * A number that already has an account keeps it as it is, so a reviewer/finance/admin stays in that role and also
   * gets My referrals; the caller decides what to do with an athlete's number.
   */
  @Post('ensure-employee')
  @HttpCode(200)
  async ensureEmployee(@Body() dto: EnsureAthleteDto) {
    const phone = normalizePhone(dto.phone);
    if (!phone) throw new BadRequestException({ message: 'Invalid phone number', code: 'INVALID_PHONE' });
    const user = await this.prisma.user.upsert({
      where: { phone },
      update: {},
      create: { phone, fullName: dto.fullName, role: Role.EMPLOYEE },
    });
    return publicUser(user);
  }

  /** Used when staff invite an athlete who has not signed up yet. */
  @Post('ensure-athlete')
  @HttpCode(200)
  async ensureAthlete(@Body() dto: EnsureAthleteDto) {
    const phone = normalizePhone(dto.phone);
    if (!phone) throw new BadRequestException({ message: 'Invalid phone number', code: 'INVALID_PHONE' });
    const user = await this.prisma.user.upsert({
      where: { phone },
      update: {},
      create: { phone, fullName: dto.fullName, role: Role.ATHLETE },
    });
    return publicUser(user);
  }
}
