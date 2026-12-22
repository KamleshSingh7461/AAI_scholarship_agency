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
  /**
   * Athletes whose scholarship at this university is awarded: approved, both agreements signed and our admin fee
   * settled. Only for them may the university see phone, email, address, guardian and reference contacts, and the
   * files that carry them. Before that it contacts the athlete through us.
   */
  contactUserIds: string[];
  awardIds: string[];
  awardYearIds: string[];
  /** Files that belong to this university's own applications and awards: decision letters, scholarship agreements, renewal proof */
  documentIds: string[];
}

/** Award states in which the scholarship has been activated (fee settled, agreements signed) */
export const AWARDED_STATUSES = ['ACTIVE', 'RENEWAL_DUE', 'SUSPENDED', 'COMPLETED'];
/** Athlete files that carry an address or other contact details: the university gets them once the scholarship is awarded */
export const CONTACT_DOCUMENT_TYPES = ['GOVT_ID', 'ADDRESS_PROOF'];

export const isUniversityRep = (u: AuthUser | undefined): boolean => u?.role === Role.UNIVERSITY_REP;

/**
 * Everything that hangs on one university, for our own staff filtering a list by it. Unlike UniversityScope it also has
 * what has not reached the university yet, so it must never decide what a university login may see.
 */
export interface UniversityLinks {
  /** Athletes who applied to it, asked for it, or have its scholarship */
  athleteUserIds: string[];
  applicationIds: string[];
  awardIds: string[];
  awardYearIds: string[];
}

export const fetchUniversityLinks = (http: InternalHttpClient, universityId: string) => http.get<UniversityLinks>('application', `/internal/universities/${universityId}/links`);

export async function fetchUniversityScope(http: InternalHttpClient, u: AuthUser): Promise<UniversityScope> {
  if (!u.universityId) {
    throw new ForbiddenException({ message: 'Your account is not linked to a university', code: 'NO_UNIVERSITY' });
  }
  return http.get<UniversityScope>('application', `/internal/universities/${u.universityId}/scope`);
}
