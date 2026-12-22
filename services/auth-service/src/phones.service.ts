import { BadRequestException, ConflictException, ForbiddenException, Inject, Injectable, NotFoundException } from '@nestjs/common';
import { createHash } from 'node:crypto';
import { APPROVED_PHONE_PERMISSIONS, can, Events, Role, type StaffPushKind, type StaffPushRequestedEvent } from '@aci/contracts';
import { APP_CONFIG, AuditService, OutboxService, type AuthUser } from '@aci/nest-common';
import type { AuthConfig } from './config';
import type { RegisterPhoneDto } from './dto';
import type { Prisma, StaffPhone, User } from './generated/prisma';
import { PrismaService } from './prisma.service';
import { TokenService } from './token.service';
import { assertCanManage, isAdmin } from './users.controller';
import { olderThan } from './versions';

const PERSON = { select: { id: true, fullName: true, role: true, extraRoles: true, status: true } } as const;
type WithPerson = StaffPhone & { user: Pick<User, 'id' | 'fullName' | 'role' | 'extraRoles' | 'status'> };

const rolesOfUser = (u: Pick<User, 'role' | 'extraRoles'>) => [u.role, ...u.extraRoles] as Role[];
/** Would these roles check IDs at all, on an approved phone? University logins need no approval (see TokenService). */
const checksIds = (roles: Role[]) => !roles.includes(Role.UNIVERSITY_REP) && can({ roles }, ...APPROVED_PHONE_PERMISSIONS);

const view = (p: StaffPhone, current = false) => ({
  id: p.id,
  name: p.name,
  platform: p.platform,
  osVersion: p.osVersion,
  appVersion: p.appVersion,
  idChecks: p.idChecks,
  idChecksAt: p.idChecksAt,
  lastSeenAt: p.lastSeenAt,
  createdAt: p.createdAt,
  current,
});

/** Phones with the staff or university app: which are signed in, which may be used for ID checks, and where push messages go. */
@Injectable()
export class PhonesService {
  constructor(
    @Inject(APP_CONFIG) private readonly config: AuthConfig,
    private readonly prisma: PrismaService,
    private readonly tokens: TokenService,
    private readonly outbox: OutboxService,
    private readonly audit: AuditService,
  ) {}

  /** The session family behind this access token; only the staff app has a phone. */
  private async family(u: AuthUser): Promise<string> {
    const s = await this.prisma.session.findUnique({ where: { id: u.sessionId } });
    if (!s || s.client !== 'APP' || u.role === Role.ATHLETE) throw new BadRequestException({ message: 'Only the staff app has a phone to register', code: 'NOT_STAFF_APP' });
    return s.family;
  }

  /** Families that can still be refreshed, i.e. phones that are signed in. */
  private async live(families: (string | null)[]): Promise<Set<string>> {
    const ids = families.filter((f): f is string => !!f);
    if (!ids.length) return new Set();
    const rows = await this.prisma.session.findMany({ where: { family: { in: ids }, revokedAt: null, expiresAt: { gt: new Date() } }, select: { family: true } });
    return new Set(rows.map((r) => r.family));
  }

  private push(tx: Prisma.TransactionClient, kind: StaffPushKind, userIds: string[]) {
    return this.outbox.add<StaffPushRequestedEvent>(tx, Events.StaffPushRequested, { kind, userIds });
  }

  /** Sent by the app after every sign-in and each time it is opened. */
  async register(u: AuthUser, dto: RegisterPhoneDto, ip: string) {
    const family = await this.family(u);
    const installHash = createHash('sha256').update(dto.installId).digest('hex');
    const where = { userId_installHash: { userId: u.id, installHash } };
    const before = await this.prisma.staffPhone.findUnique({ where });
    const data = { name: dto.name, platform: dto.platform, osVersion: dto.osVersion, appVersion: dto.appVersion, pushToken: dto.pushToken ?? null, sessionFamily: family, lastSeenAt: new Date() };
    const phone = await this.prisma.$transaction(async (tx) => {
      // A phone handed to a colleague: its messages must stop going to the person who had it before.
      if (dto.pushToken) await tx.staffPhone.updateMany({ where: { pushToken: dto.pushToken, NOT: { userId: u.id, installHash } }, data: { pushToken: null } });
      const p = await tx.staffPhone.upsert({ where, create: { ...data, userId: u.id, installHash }, update: data });
      if (!before) await this.audit.log(u, { action: 'phone.added', entityType: 'StaffPhone', entityId: p.id, after: { name: p.name, platform: p.platform }, ip }, tx);
      return p;
    });
    return {
      phone: view(phone, true),
      /** Their role checks IDs, so it makes sense to ask for approval. */
      mayCheckIds: checksIds(u.roles),
      /** The access token was issued before the approval changed: fetch a new one. */
      refreshNeeded: u.role !== Role.UNIVERSITY_REP && (phone.idChecks === 'APPROVED') === !!u.phoneNotApproved,
      updateRequired: olderThan(dto.appVersion, u.role === Role.UNIVERSITY_REP ? this.config.env.AUTH_UNIVERSITY_APP_MIN_VERSION : this.config.env.AUTH_STAFF_APP_MIN_VERSION),
    };
  }

  async mine(u: AuthUser) {
    const phones = await this.prisma.staffPhone.findMany({ where: { userId: u.id }, orderBy: { lastSeenAt: 'desc' } });
    const [live, session] = await Promise.all([this.live(phones.map((p) => p.sessionFamily)), this.prisma.session.findUnique({ where: { id: u.sessionId } })]);
    return phones.filter((p) => p.sessionFamily && live.has(p.sessionFamily)).map((p) => view(p, p.sessionFamily === session?.family));
  }

  /** "Let me check IDs on this phone": tells the people who may approve it. */
  async askIdChecks(u: AuthUser, ip: string) {
    const family = await this.family(u);
    if (!checksIds(u.roles)) throw new ForbiddenException({ message: 'Your role does not check IDs', code: 'FORBIDDEN' });
    const phone = await this.prisma.staffPhone.findFirst({ where: { userId: u.id, sessionFamily: family } });
    if (!phone) throw new ConflictException({ message: 'Close the app, open it again and retry', code: 'PHONE_NOT_REGISTERED' });
    return this.prisma.$transaction(async (tx) => {
      const { count } = await tx.staffPhone.updateMany({ where: { id: phone.id, idChecks: 'NONE' }, data: { idChecks: 'ASKED' } });
      if (count) {
        const admins = await tx.user.findMany({
          where: { status: 'ACTIVE', id: { not: u.id }, role: { in: isAdmin(u) ? [Role.SUPER_ADMIN] : [Role.SUPER_ADMIN, Role.ADMIN] } },
          select: { id: true },
        });
        await this.push(tx, 'PHONE_APPROVAL_ASKED', admins.map((a) => a.id));
        await this.audit.log(u, { action: 'phone.id_checks_asked', entityType: 'StaffPhone', entityId: phone.id, ip }, tx);
      }
      return view(await tx.staffPhone.findUniqueOrThrow({ where: { id: phone.id } }), true);
    });
  }

  async testPush(u: AuthUser) {
    await this.family(u);
    await this.prisma.$transaction((tx) => this.push(tx, 'TEST', [u.id]));
    return { ok: true };
  }

  async signOutMine(u: AuthUser, id: string, ip: string) {
    const p = await this.prisma.staffPhone.findFirst({ where: { id, userId: u.id } });
    if (!p) throw new NotFoundException({ message: 'Phone not found', code: 'NOT_FOUND' });
    return this.signOut(u, p, 'USER_REVOKED', ip);
  }

  // ---- admins ----

  /** Signed-in phones of the staff this person manages, those waiting for approval first. */
  async list(actor: AuthUser, userId?: string) {
    const phones = await this.prisma.staffPhone.findMany({
      where: { userId, user: actor.role === Role.SUPER_ADMIN ? {} : { role: { notIn: [Role.SUPER_ADMIN, Role.ADMIN] } } },
      include: { user: PERSON },
      orderBy: { lastSeenAt: 'desc' },
    });
    const live = await this.live(phones.map((p) => p.sessionFamily));
    const rows = phones
      .filter((p) => p.sessionFamily && live.has(p.sessionFamily))
      .map((p) => ({ ...view(p), user: { id: p.user.id, fullName: p.user.fullName, roles: rolesOfUser(p.user) }, mayCheckIds: checksIds(rolesOfUser(p.user)) }));
    return [...rows.filter((r) => r.idChecks === 'ASKED'), ...rows.filter((r) => r.idChecks !== 'ASKED')];
  }

  private async managed(actor: AuthUser, id: string): Promise<WithPerson> {
    const p = await this.prisma.staffPhone.findUnique({ where: { id }, include: { user: PERSON } });
    if (!p) throw new NotFoundException({ message: 'Phone not found', code: 'NOT_FOUND' });
    assertCanManage(actor, p.user);
    return p;
  }

  async setIdChecks(actor: AuthUser, id: string, allow: boolean, ip: string) {
    const p = await this.managed(actor, id);
    if (allow) {
      if (p.user.status !== 'ACTIVE' || !checksIds(rolesOfUser(p.user))) throw new ConflictException({ message: 'This person does not check IDs', code: 'NOT_A_VERIFIER' });
      if (!(await this.live([p.sessionFamily])).size) throw new ConflictException({ message: 'This phone is no longer signed in', code: 'PHONE_SIGNED_OUT' });
    }
    const after = await this.prisma.$transaction(async (tx) => {
      const r = await tx.staffPhone.update({
        where: { id },
        data: allow ? { idChecks: 'APPROVED', idChecksById: actor.id, idChecksAt: new Date() } : { idChecks: 'NONE', idChecksById: null, idChecksAt: null },
      });
      if (allow && p.idChecks !== 'APPROVED') await this.push(tx, 'PHONE_APPROVED', [p.userId]);
      await this.audit.log(
        actor,
        { action: allow ? 'phone.id_checks_approved' : 'phone.id_checks_removed', entityType: 'StaffPhone', entityId: id, before: { idChecks: p.idChecks }, after: { userId: p.userId, idChecks: r.idChecks }, ip },
        tx,
      );
      return r;
    });
    // The new answer is in the next access token, so the current one ends now.
    if (p.sessionFamily) await this.tokens.refreshAccess(p.sessionFamily);
    return view(after);
  }

  async signOutManaged(actor: AuthUser, id: string, ip: string) {
    return this.signOut(actor, await this.managed(actor, id), 'ADMIN_REVOKED', ip);
  }

  private async signOut(actor: AuthUser, p: StaffPhone, reason: string, ip: string) {
    if (p.sessionFamily) await this.tokens.revokeFamily(p.sessionFamily, reason);
    await this.prisma.staffPhone.update({ where: { id: p.id }, data: { idChecks: 'NONE', idChecksById: null, idChecksAt: null, pushToken: null } });
    await this.audit.log(actor, { action: 'phone.signed_out', entityType: 'StaffPhone', entityId: p.id, after: { userId: p.userId }, ip });
    return { ok: true };
  }

  // ---- push (notification-service) ----

  /** Push addresses of these people's signed-in phones. Disabled people and signed-out phones never get a message. */
  async pushTokens(userIds: string[]) {
    const phones = await this.prisma.staffPhone.findMany({ where: { userId: { in: userIds }, pushToken: { not: null }, user: { status: 'ACTIVE' } } });
    const live = await this.live(phones.map((p) => p.sessionFamily));
    return phones.filter((p) => p.sessionFamily && live.has(p.sessionFamily)).map((p) => p.pushToken!);
  }

  async forgetPushTokens(tokens: string[]) {
    const r = await this.prisma.staffPhone.updateMany({ where: { pushToken: { in: tokens } }, data: { pushToken: null } });
    return { removed: r.count };
  }
}
