import { createParamDecorator, ExecutionContext, SetMetadata } from '@nestjs/common';
import type { Permission, Role } from '@aci/contracts';

export const IS_PUBLIC = 'aci:is_public';
export const IS_INTERNAL = 'aci:is_internal';
export const ROLES = 'aci:roles';
export const PERMISSION = 'aci:permission';

/** No authentication required (a valid token is still parsed and attached if present). */
export const Public = () => SetMetadata(IS_PUBLIC, true);

/** Service-to-service only: requires the shared x-internal-token header, never reachable via the gateway. */
export const Internal = () => SetMetadata(IS_INTERNAL, true);

/** Restrict to the given roles. SUPER_ADMIN always passes. */
export const Roles = (...roles: Role[]) => SetMetadata(ROLES, roles);

/** Staff actions: needs at least one of these permissions (see permissions.ts in @aci/contracts). */
export const Can = (...any: Permission[]) => SetMetadata(PERMISSION, any);

export interface AuthUser {
  id: string;
  /** Main role. For access decisions use @Can / can() / hasRole(), which look at every role the person holds. */
  role: Role;
  roles: Role[];
  phone: string;
  sessionId: string;
  /** Signed in with the staff app on a phone not (yet) approved for ID checks. can() and @Can then refuse those actions. */
  phoneNotApproved?: boolean;
  /** Signed in with the staff app by somebody who checks IDs, approved phone or not */
  staffApp?: boolean;
  universityId?: string;
  /** For a university login: UNIVERSITY_DUTIES. can() and @Can look at it. */
  universityAccess?: string[];
  name?: string;
  /** When the access token was issued (seconds since epoch); used to refuse tokens issued before a sign-out everywhere. */
  issuedAt?: number;
}

export const CurrentUser = createParamDecorator((_: unknown, ctx: ExecutionContext): AuthUser | undefined => {
  return ctx.switchToHttp().getRequest().user;
});

export const ClientIp = createParamDecorator((_: unknown, ctx: ExecutionContext): string => {
  const req = ctx.switchToHttp().getRequest();
  return req.ip ?? req.socket?.remoteAddress ?? 'unknown';
});
