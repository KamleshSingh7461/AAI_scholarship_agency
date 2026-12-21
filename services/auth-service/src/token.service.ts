import { Inject, Injectable, Logger, UnauthorizedException } from '@nestjs/common';
import { createHash, createPublicKey, randomBytes, randomUUID } from 'node:crypto';
import { Role } from '@aci/contracts';
import { exportJWK, importPKCS8, SignJWT, type JWK, type KeyLike } from 'jose';
import { APP_CONFIG, RedisService, revokedSessionKey, revokedUserKey } from '@aci/nest-common';
import type { AuthConfig } from './config';
import { PrismaService } from './prisma.service';
import type { Session, User } from './generated/prisma';
import type { Audience } from './dto';

export interface IssuedTokens {
  accessToken: string;
  accessTokenExpiresIn: number;
  refreshToken: string;
  refreshTokenExpiresAt: Date;
  sessionId: string;
}

/** How long an old refresh token still works when the answer with the new one never reached the phone or browser */
const GRACE_MS = 60_000;

const sha256 = (s: string) => createHash('sha256').update(s).digest('hex');

@Injectable()
export class TokenService {
  private readonly logger = new Logger(TokenService.name);
  private readonly keyPromise: Promise<KeyLike>;
  readonly kid: string;

  constructor(
    @Inject(APP_CONFIG) private readonly config: AuthConfig,
    private readonly prisma: PrismaService,
    private readonly redis: RedisService,
  ) {
    this.keyPromise = importPKCS8(config.jwtPrivateKey, 'RS256');
    this.kid = sha256(config.jwtPublicKey).slice(0, 16);
  }

  async jwks(): Promise<{ keys: JWK[] }> {
    const jwk = await exportJWK(createPublicKey(this.config.jwtPublicKey));
    return { keys: [{ ...jwk, kid: this.kid, alg: 'RS256', use: 'sig' }] };
  }

  private async signAccess(user: User, session: Pick<Session, 'id' | 'family' | 'client'>): Promise<string> {
    // Staff on a phone: ID checks only once an admin approved that phone. A phone that did not register is not approved.
    // A university sees only athletes who were sent to it, and its head decides who has a login: no approval of ours.
    const phoneOk =
      session.client === 'APP' && user.role !== Role.ATHLETE
        ? user.role === Role.UNIVERSITY_REP || (await this.prisma.staffPhone.count({ where: { userId: user.id, sessionFamily: session.family, idChecks: 'APPROVED' } })) > 0
        : undefined;
    return new SignJWT({
      role: user.role,
      roles: [user.role, ...user.extraRoles],
      phone: user.phone,
      sid: session.id,
      phoneOk,
      uni: user.universityId ?? undefined,
      uniAccess: user.role === 'UNIVERSITY_REP' ? user.universityAccess : undefined,
      name: user.fullName ?? undefined,
      typ: 'access',
    })
      .setProtectedHeader({ alg: 'RS256', kid: this.kid })
      .setSubject(user.id)
      .setIssuer(this.config.jwtIssuer)
      .setAudience(this.config.jwtAudience)
      .setIssuedAt()
      .setJti(randomUUID())
      .setExpirationTime(`${this.config.env.AUTH_ACCESS_TOKEN_TTL_SECONDS}s`)
      .sign(await this.keyPromise);
  }

  private lifetimeMs(user: Pick<User, 'role'>): number {
    const { AUTH_REFRESH_TOKEN_TTL_DAYS, AUTH_STAFF_SESSION_DAYS } = this.config.env;
    return (user.role === Role.ATHLETE ? AUTH_REFRESH_TOKEN_TTL_DAYS : Math.min(AUTH_STAFF_SESSION_DAYS, AUTH_REFRESH_TOKEN_TTL_DAYS)) * 86400_000;
  }

  async createSession(user: User, audience: Audience, meta: { ip?: string; userAgent?: string; client: 'WEB' | 'APP' }): Promise<IssuedTokens> {
    const refreshToken = randomBytes(48).toString('base64url');
    const expiresAt = new Date(Date.now() + this.lifetimeMs(user));
    const session = await this.prisma.session.create({
      data: {
        userId: user.id,
        refreshTokenHash: sha256(refreshToken),
        family: randomUUID(),
        audience,
        client: meta.client,
        ip: meta.ip,
        userAgent: meta.userAgent?.slice(0, 300),
        expiresAt,
      },
    });
    return {
      accessToken: await this.signAccess(user, session),
      accessTokenExpiresIn: this.config.env.AUTH_ACCESS_TOKEN_TTL_SECONDS,
      refreshToken,
      refreshTokenExpiresAt: expiresAt,
      sessionId: session.id,
    };
  }

  /**
   * The user a refresh token belongs to, read only: nothing is rotated or revoked, and an old (already rotated) token
   * is simply not accepted, so this never sets off reuse detection. Used for the photo on the public homepage card.
   */
  async peek(refreshToken: string, audience: string): Promise<string | null> {
    const session = await this.prisma.session.findUnique({ where: { refreshTokenHash: sha256(refreshToken) }, include: { user: true } });
    if (!session || session.revokedAt || session.expiresAt < new Date() || session.audience !== audience || session.user.status !== 'ACTIVE') return null;
    return session.userId;
  }

  /**
   * Refresh-token rotation. Each refresh token is single-use; presenting an already-rotated token means it was stolen, so
   * the entire session family is revoked. One exception: within a minute, when the answer got lost on the way, the old
   * token continues the session once more. The token it replaces ends, so if both were in use, the other one is found out.
   */
  async rotate(refreshToken: string, meta: { ip?: string; userAgent?: string }): Promise<IssuedTokens & { user: User }> {
    const hash = sha256(refreshToken);
    let session = await this.prisma.session.findUnique({ where: { refreshTokenHash: hash }, include: { user: true } });
    if (session?.revokedReason === 'ROTATED' && session.replacedById && Date.now() - session.revokedAt!.getTime() < GRACE_MS) {
      const next = await this.prisma.session.findUnique({ where: { id: session.replacedById }, include: { user: true } });
      if (next && !next.revokedAt) session = next;
    }
    if (!session) throw new UnauthorizedException({ message: 'Session expired, please log in again', code: 'SESSION_INVALID' });

    if (session.revokedAt) {
      if (session.revokedReason === 'ROTATED') {
        this.logger.warn(`Refresh token reuse detected for user ${session.userId}; revoking family ${session.family}`);
        const live = await this.prisma.session.findMany({ where: { family: session.family, revokedAt: null }, select: { id: true } });
        await this.prisma.session.updateMany({
          where: { family: session.family, revokedAt: null },
          data: { revokedAt: new Date(), revokedReason: 'REUSE_DETECTED' },
        });
        await this.endAccessTokens(live.map((s) => s.id));
      }
      throw new UnauthorizedException({ message: 'Session expired, please log in again', code: 'SESSION_INVALID' });
    }
    if (session.expiresAt < new Date() || session.user.status !== 'ACTIVE') {
      throw new UnauthorizedException({ message: 'Session expired, please log in again', code: 'SESSION_INVALID' });
    }

    const newToken = randomBytes(48).toString('base64url');
    const next = await this.prisma.$transaction(async (tx) => {
      const created = await tx.session.create({
        data: {
          userId: session.userId,
          refreshTokenHash: sha256(newToken),
          family: session.family,
          audience: session.audience,
          client: session.client,
          ip: meta.ip,
          userAgent: meta.userAgent?.slice(0, 300),
          // The absolute lifetime does not extend on rotation; a session from before a shorter limit is cut to it
          expiresAt: new Date(Math.min(session.expiresAt.getTime(), Date.now() + this.lifetimeMs(session.user))),
          lastUsedAt: new Date(),
        },
      });
      // Conditional update guards against two concurrent refreshes with the same token.
      const res = await tx.session.updateMany({
        where: { id: session.id, revokedAt: null },
        data: { revokedAt: new Date(), revokedReason: 'ROTATED', replacedById: created.id },
      });
      if (res.count !== 1) throw new UnauthorizedException({ message: 'Session already refreshed', code: 'SESSION_RACE' });
      return created;
    });

    return {
      user: session.user,
      accessToken: await this.signAccess(session.user, next),
      accessTokenExpiresIn: this.config.env.AUTH_ACCESS_TOKEN_TTL_SECONDS,
      refreshToken: newToken,
      refreshTokenExpiresAt: next.expiresAt,
      sessionId: next.id,
    };
  }

  /** Access tokens of these sessions stop working now, not when they expire (checked by every service's AuthGuard). */
  private async endAccessTokens(sessionIds: string[]): Promise<void> {
    if (!sessionIds.length) return;
    const ttl = this.config.env.AUTH_ACCESS_TOKEN_TTL_SECONDS + 60;
    const m = this.redis.client.multi();
    for (const id of sessionIds) m.set(revokedSessionKey(id), '1', 'EX', ttl);
    await m.exec().catch((e: Error) => this.logger.warn(`Could not end access tokens: ${e.message}`));
  }

  async revokeByToken(refreshToken: string): Promise<void> {
    const live = await this.prisma.session.findMany({ where: { refreshTokenHash: sha256(refreshToken), revokedAt: null }, select: { id: true } });
    await this.endAccessTokens(live.map((s) => s.id));
    await this.prisma.session.updateMany({
      where: { refreshTokenHash: sha256(refreshToken), revokedAt: null },
      data: { revokedAt: new Date(), revokedReason: 'LOGOUT' },
    });
  }

  /** One phone: its refresh token and access tokens stop working now. */
  async revokeFamily(family: string, reason: string): Promise<void> {
    await this.refreshAccess(family);
    await this.prisma.session.updateMany({ where: { family, revokedAt: null }, data: { revokedAt: new Date(), revokedReason: reason } });
  }

  /** Access tokens stop working now but the session goes on: the app fetches a new one, with what it may do today. */
  async refreshAccess(family: string): Promise<void> {
    const live = await this.prisma.session.findMany({ where: { family, revokedAt: null }, select: { id: true } });
    await this.endAccessTokens(live.map((s) => s.id));
  }

  async revokeAllForUser(userId: string, reason: string): Promise<number> {
    const r = await this.prisma.session.updateMany({
      where: { userId, revokedAt: null },
      data: { revokedAt: new Date(), revokedReason: reason },
    });
    // A phone that comes back after this has to be approved for ID checks again.
    await this.prisma.staffPhone.updateMany({ where: { userId }, data: { idChecks: 'NONE', idChecksById: null, idChecksAt: null } });
    // Every access token issued up to now stops working at once (sign out everywhere, staff disabled, role changed).
    await this.redis.client
      .set(revokedUserKey(userId), String(Math.floor(Date.now() / 1000)), 'EX', this.config.env.AUTH_ACCESS_TOKEN_TTL_SECONDS + 60)
      .catch((e: Error) => this.logger.warn(`Could not end access tokens for ${userId}: ${e.message}`));
    return r.count;
  }
}
