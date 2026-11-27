import { ForbiddenException } from '@nestjs/common';
import { Role } from '@aci/contracts';
import type { AuthUser } from '../auth/decorators';
import type { InternalHttpClient } from './internal-http.client';

/**
 * What a university rep may see outside application-service: athletes whose application reached their
 * university, plus that university's awards and award years. Owned by application-service.
 */
export interface UniversityScope {
  universityId: string;
  athleteUserIds: string[];
  awardIds: string[];
  awardYearIds: string[];
}

export const isUniversityRep = (u: AuthUser | undefined): boolean => u?.role === Role.UNIVERSITY_REP;

export async function fetchUniversityScope(http: InternalHttpClient, u: AuthUser): Promise<UniversityScope> {
  if (!u.universityId) {
    throw new ForbiddenException({ message: 'Your account is not linked to a university', code: 'NO_UNIVERSITY' });
  }
  return http.get<UniversityScope>('application', `/internal/universities/${u.universityId}/scope`);
}
