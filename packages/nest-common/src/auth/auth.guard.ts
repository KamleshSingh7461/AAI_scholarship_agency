import { CanActivate, ExecutionContext, ForbiddenException, Inject, Injectable, UnauthorizedException } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { timingSafeEqual } from 'node:crypto';
import { can, hasRole, Role, type Permission } from '@aci/contracts';
import { APP_CONFIG } from '../tokens';
import type { BaseConfig } from '../config';
import { RedisService } from '../redis/redis.service';
import { IS_INTERNAL, IS_PUBLIC, PERMISSION, ROLES, type AuthUser } from './decorators';
import { revokedSessionKey, revokedUserKey } from './revocation';
import { JwtVerifier } from './jwt-verifier';

function safeEqual(a: string, b: string): boolean {
  const ab = Buffer.from(a);
  const bb = Buffer.from(b);
  return ab.length === bb.length && timingSafeEqual(ab, bb);
}

/**
 * Global guard. Every route is authenticated by default (zero-trust: services verify the
 * JWT themselves rather than trusting the gateway). Opt out with @Public() or @Internal().
 */
@Injectable()
export class AuthGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly verifier: JwtVerifier,
    @Inject(APP_CONFIG) private readonly config: BaseConfig,
    private readonly redis: RedisService,
  ) {}

  /**
   * Logged out, signed out everywhere, or disabled since this token was issued (see revocation.ts). If Redis cannot
   * answer quickly the token's own short expiry still applies, so a Redis outage does not lock everyone out.
   */
  private async revoked(u: AuthUser): Promise<boolean> {
    let timer: NodeJS.Timeout | undefined;
    try {
      const [sid, user] = await Promise.race([
        this.redis.client.mget(revokedSessionKey(u.sessionId), revokedUserKey(u.id)),
        new Promise<never>((_, reject) => (timer = setTimeout(() => reject(new Error('timeout')), 500))),
      ]);
      return !!sid || (!!user && (u.issuedAt ?? 0) <= Number(user));
    } catch {
      return false;
    } finally {
      clearTimeout(timer);
    }
  }

  async canActivate(ctx: ExecutionContext): Promise<boolean> {
    if (ctx.getType() !== 'http') return true;
    const targets = [ctx.getHandler(), ctx.getClass()];
    const req = ctx.switchToHttp().getRequest();

    if (this.reflector.getAllAndOverride<boolean>(IS_INTERNAL, targets)) {
      const token = req.headers['x-internal-token'];
      if (typeof token !== 'string' || !safeEqual(token, this.config.internalApiToken)) {
        throw new UnauthorizedException({ message: 'Internal endpoint', code: 'INTERNAL_ONLY' });
      }
      return true;
    }

    const header: string | undefined = req.headers.authorization;
    const bearer = header?.startsWith('Bearer ') ? header.slice(7).trim() : undefined;
    const isPublic = this.reflector.getAllAndOverride<boolean>(IS_PUBLIC, targets);

    if (isPublic) {
      if (bearer) {
        const u = await this.verifier.verify(bearer).catch(() => undefined);
        req.user = u && !(await this.revoked(u)) ? u : undefined;
      }
      return true;
    }
    if (!bearer) throw new UnauthorizedException({ message: 'Authentication required', code: 'AUTH_REQUIRED' });
    req.user = await this.verifier.verify(bearer);
    if (await this.revoked(req.user)) {
      throw new UnauthorizedException({ message: 'Your session has ended. Please log in again.', code: 'SESSION_REVOKED' });
    }
    // A rep's data is filtered by universityId everywhere; without one those filters would match everything.
    if (req.user.role === Role.UNIVERSITY_REP && !req.user.universityId) {
      throw new ForbiddenException({ message: 'Your account is not linked to a university', code: 'NO_UNIVERSITY' });
    }

    // The rule nearest the endpoint decides: one on the method replaces the class's, whichever kind either is.
    for (const target of targets) {
      const roles = this.reflector.get<Role[]>(ROLES, target);
      const any = this.reflector.get<Permission[]>(PERMISSION, target);
      if (!roles?.length && !any?.length) continue;
      if (roles?.length && !hasRole(req.user, Role.SUPER_ADMIN, ...roles)) this.refuse();
      if (any?.length && !can(req.user, ...any)) {
        if (can({ roles: req.user.roles }, ...any)) {
          throw new ForbiddenException({ message: 'An admin has to approve this phone for ID checks first', code: 'PHONE_NOT_APPROVED' });
        }
        this.refuse();
      }
      break;
    }
    return true;
  }

  private refuse(): never {
    throw new ForbiddenException({ message: 'You do not have access to this resource', code: 'FORBIDDEN' });
  }
}
