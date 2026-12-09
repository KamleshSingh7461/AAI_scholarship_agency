import { BadRequestException, ForbiddenException } from '@nestjs/common';
import type { AuthUser } from './decorators';

/**
 * "Manage as this university": while a university has no point of contact of its own, ACI runs its account. A super
 * admin's request carrying this header is handled exactly as that university's rep would be (same filters and checks
 * in every service), but keeps the super admin's own user id and session, and is recorded as theirs in audit logs.
 */
export const ACT_AS_UNIVERSITY_HEADER = 'x-aci-act-as-university';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Returns the user the request runs as: unchanged without the header, the university's rep view with it. */
export function applyActAsUniversity(user: AuthUser, header: string | string[] | undefined): AuthUser {
  const raw = Array.isArray(header) ? header[0] : header;
  if (raw === undefined || raw === '') return user;
  if (user.role !== 'SUPER_ADMIN') {
    throw new ForbiddenException({ message: 'Only a super admin can manage a university account on its behalf', code: 'ACT_AS_FORBIDDEN' });
  }
  const universityId = raw.trim();
  if (!UUID.test(universityId)) throw new BadRequestException({ message: 'Invalid university', code: 'ACT_AS_INVALID' });
  return { ...user, role: 'UNIVERSITY_REP', universityId, actingFor: { universityId, realRole: user.role } };
}

/**
 * The role written next to the actor id in audit logs and status histories. A super admin managing a university
 * reads as `SUPER_ADMIN@UNIVERSITY:<id>`, so the trail shows both who did it and for which university.
 */
export function actorRoleOf(user: AuthUser | undefined, fallback = 'SYSTEM'): string {
  if (!user) return fallback;
  return user.actingFor ? `${user.actingFor.realRole}@UNIVERSITY:${user.actingFor.universityId}` : user.role;
}
