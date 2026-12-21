import { BadRequestException, Body, ConflictException, Controller, ForbiddenException, Get, HttpCode, Param, ParseUUIDPipe, Patch, Post, Query } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { IsIn, IsOptional, IsUUID } from 'class-validator';
import { can, COMBINABLE_ROLES, Events, normalizePhone, Role, ROLE_PERMISSIONS, type Permission, type StaffAccessEndedEvent } from '@aci/contracts';
import { API, AuditService, Can, ClientIp, CurrentUser, Internal, InternalHttpClient, OutboxService, PageQuery, toPage, type AuthUser } from '@aci/nest-common';
import { CreateStaffDto, EnsureAthleteDto, UpdateUserDto } from './dto';
import { PrismaService } from './prisma.service';
import { TokenService } from './token.service';
import { publicUser } from './auth.controller';
import type { Prisma, User } from './generated/prisma';

class UserQuery extends PageQuery {
  @IsOptional()
  @IsIn(Object.values(Role))
  role?: Role;

  /** `staff`: everyone who can sign in to the staff portal, i.e. all accounts except athletes */
  @IsOptional()
  @IsIn(['staff'])
  kind?: 'staff';

  /** University logins for one university */
  @IsOptional()
  @IsUUID()
  universityId?: string;
}

/** Roles each staff role may create/assign. SUPER_ADMIN may assign anything (enforced by the guard bypass). */
const ASSIGNABLE: Partial<Record<Role, Role[]>> = {
  [Role.ADMIN]: [Role.REVIEWER, Role.FINANCE, Role.UNIVERSITY_REP, Role.SUPPORT, Role.CATALOGUE_EDITOR, Role.EMPLOYEE],
};

/** How a role reads in the staff-access WhatsApp ("...staff portal with the role *Verifier*"). */
const ROLE_NAMES: Partial<Record<Role, string>> = {
  [Role.SUPER_ADMIN]: 'Super admin',
  [Role.ADMIN]: 'Admin',
  [Role.FINANCE]: 'Finance',
  [Role.REVIEWER]: 'Verifier',
  [Role.SUPPORT]: 'Support agent',
  [Role.CATALOGUE_EDITOR]: 'Catalogue editor',
  [Role.UNIVERSITY_REP]: 'University representative',
};

const rolesOfUser = (u: Pick<User, 'role' | 'extraRoles'>) => [u.role, ...u.extraRoles] as Role[];
export const isAdmin = (u: Pick<User, 'role'>) => u.role === Role.SUPER_ADMIN || u.role === Role.ADMIN;

/** The roles asked for, main one first. Only COMBINABLE_ROLES may be held together. */
function requestedRoles(dto: { role?: Role; roles?: Role[] }): Role[] | undefined {
  const roles = dto.roles ?? (dto.role ? [dto.role] : undefined);
  if (!roles || roles.length < 2) return roles;
  const alone = roles.find((r) => !COMBINABLE_ROLES.includes(r));
  if (alone) throw new BadRequestException({ message: `The role ${ROLE_NAMES[alone] ?? 'Employee'} cannot be combined with another role`, code: 'ROLE_NOT_COMBINABLE' });
  return COMBINABLE_ROLES.filter((r) => roles.includes(r));
}

/** Admins manage the people below them. Admins and super admins are managed by a super admin only. */
export function assertCanManage(actor: AuthUser, target: Pick<User, 'role'>) {
  if (isAdmin(target) && actor.role !== Role.SUPER_ADMIN) {
    throw new ForbiddenException({ message: 'Only a super admin can change an admin', code: 'FORBIDDEN' });
  }
}

@ApiTags('users (staff)')
@Controller(`${API}/auth/users`)
@Can('staff.manage')
export class UsersController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly tokens: TokenService,
    private readonly audit: AuditService,
    private readonly http: InternalHttpClient,
    private readonly outbox: OutboxService,
  ) {}

  /**
   * Tells the person on WhatsApp that they have staff-portal access and with which role. Best effort: the account
   * change has happened either way, and a failed message shows in WhatsApp & messages → delivery logs.
   */
  private async notifyAccess(user: { id: string; phone: string; fullName: string | null; role: string; extraRoles: string[] }) {
    const role = rolesOfUser(user).map((r) => ROLE_NAMES[r]).filter(Boolean).join(', ');
    if (!role) return;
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

  private assertCanAssign(actor: AuthUser, roles: Role[]) {
    if (actor.role === Role.SUPER_ADMIN) return;
    const refused = roles.find((r) => !ASSIGNABLE[actor.role]?.includes(r));
    if (refused) throw new ForbiddenException({ message: `You cannot assign the ${ROLE_NAMES[refused] ?? refused} role`, code: 'FORBIDDEN_ROLE' });
  }


  @Get()
  async list(@Query() q: UserQuery) {
    const where: Prisma.UserWhereInput = {
      AND: [
        q.role ? { OR: [{ role: q.role }, { extraRoles: { has: q.role } }] } : {},
        q.kind === 'staff' ? { role: { not: Role.ATHLETE } } : {},
      ],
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
    const [role, ...extraRoles] = requestedRoles(dto)!;
    this.assertCanAssign(actor, [role, ...extraRoles]);
    const phone = normalizePhone(dto.phone);
    if (!phone) throw new BadRequestException({ message: 'Invalid phone number', code: 'INVALID_PHONE' });
    if (role === Role.UNIVERSITY_REP && !dto.universityId) {
      throw new BadRequestException({ message: 'University reps must be linked to a university', code: 'UNIVERSITY_REQUIRED' });
    }
    const existing = await this.prisma.user.findUnique({ where: { phone } });
    const email = dto.email?.trim().toLowerCase() || undefined;
    // An employee (referral-code login) can be given a staff role too: the referral code stays linked to the same account.
    if (existing?.role === Role.EMPLOYEE && role !== Role.EMPLOYEE) {
      await this.assertEmailFree(email, existing.id);
      const user = await this.prisma.user.update({
        where: { id: existing.id },
        data: {
          fullName: dto.fullName,
          role,
          extraRoles,
          universityId: dto.universityId,
          status: 'ACTIVE',
          ...(email && email !== existing.email ? { email, emailVerifiedAt: null } : {}),
        },
      });
      await this.tokens.revokeAllForUser(user.id, 'ADMIN_CHANGE');
      await this.audit.log(actor, { action: 'user.update', entityType: 'User', entityId: user.id, before: publicUser(existing), after: publicUser(user), ip });
      await this.notifyAccess(user);
      return publicUser(user);
    }
    if (existing) throw new ConflictException({ message: 'A user with this phone already exists', code: 'DUPLICATE' });
    await this.assertEmailFree(email);
    const user = await this.prisma.user.create({
      data: { phone, fullName: dto.fullName, email, emailVerifiedAt: email ? new Date() : null, role, extraRoles, universityId: dto.universityId, createdById: actor.id },
    });
    await this.audit.log(actor, { action: 'user.create', entityType: 'User', entityId: user.id, after: publicUser(user), ip });
    await this.notifyAccess(user);
    return publicUser(user);
  }

  @Patch(':id')
  async update(@Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdateUserDto, @CurrentUser() actor: AuthUser, @ClientIp() ip: string) {
    const before = await this.prisma.user.findUniqueOrThrow({ where: { id } });
    assertCanManage(actor, before);
    const roles = requestedRoles(dto);
    const was = rolesOfUser(before);
    const roleChanged = !!roles && (roles.length !== was.length || roles.some((r) => !was.includes(r)));
    if (roleChanged) {
      if (before.role === Role.ATHLETE) {
        throw new ConflictException({ message: 'This is an athlete account. Staff need their own account with another number.', code: 'ATHLETE_ACCOUNT' });
      }
      this.assertCanAssign(actor, roles);
    }
    const role = roles?.[0] ?? (before.role as Role);
    if (id === actor.id && (dto.status === 'DISABLED' || roleChanged)) {
      throw new ForbiddenException({ message: 'You cannot disable yourself or change your own role', code: 'SELF_LOCKOUT' });
    }
    if (role === Role.UNIVERSITY_REP && !(dto.universityId ?? before.universityId)) {
      throw new BadRequestException({ message: 'University reps must be linked to a university', code: 'UNIVERSITY_REQUIRED' });
    }
    const email = dto.email?.trim().toLowerCase();
    const emailChanged = email !== undefined && email !== before.email;
    if (emailChanged) await this.assertEmailFree(email, id);
    const user = await this.prisma.user.update({
      where: { id },
      data: {
        fullName: dto.fullName,
        status: dto.status,
        universityId: dto.universityId,
        ...(roleChanged ? { role, extraRoles: roles.slice(1) } : {}),
        // Not a login until the person, signed in with their phone, confirms it. Otherwise whoever sets it could log in as them.
        ...(emailChanged ? { email, emailVerifiedAt: null } : {}),
      },
    });
    const universityChanged = dto.universityId !== undefined && dto.universityId !== before.universityId;
    if (dto.status === 'DISABLED' || roleChanged || universityChanged || (emailChanged && before.role !== Role.ATHLETE)) {
      await this.tokens.revokeAllForUser(id, 'ADMIN_CHANGE');
    }
    // Their open WhatsApp chats go back to the queue
    if (can({ roles: was }, 'inbox.use') && (user.status === 'DISABLED' || !can({ roles: rolesOfUser(user) }, 'inbox.use'))) {
      await this.prisma.$transaction((tx) => this.outbox.add<StaffAccessEndedEvent>(tx, Events.StaffAccessEnded, { userId: id }));
    }
    await this.audit.log(actor, { action: 'user.update', entityType: 'User', entityId: id, before: publicUser(before), after: publicUser(user), ip });
    if (user.status === 'ACTIVE' && (roleChanged || before.status !== 'ACTIVE')) await this.notifyAccess(user);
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
    assertCanManage(actor, await this.prisma.user.findUniqueOrThrow({ where: { id } }));
    const revoked = await this.tokens.revokeAllForUser(id, 'ADMIN_REVOKED');
    await this.audit.log(actor, { action: 'user.sessions.revoke', entityType: 'User', entityId: id, ip });
    return { revoked };
  }
}

@Controller('internal/users')
@Internal()
export class InternalUsersController {
  constructor(private readonly prisma: PrismaService) {}

  /** Active staff who may do something; without `can`, those who can be assigned WhatsApp inbox chats. */
  @Get('staff')
  async staff(@Query('can') permission: Permission = 'inbox.use') {
    const inbox = Object.values(Role).filter((r) => ROLE_PERMISSIONS[r].includes(permission));
    const rows = await this.prisma.user.findMany({
      where: { OR: [{ role: { in: inbox } }, { extraRoles: { hasSome: inbox } }], status: 'ACTIVE' },
      select: { id: true, fullName: true, phone: true, role: true, extraRoles: true, email: true },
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
