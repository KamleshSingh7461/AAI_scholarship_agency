/** Closed without an award: the athlete may apply to the same program again. */
export const DEAD: string[] = ['REJECTED', 'UNIVERSITY_REJECTED', 'WITHDRAWN', 'EXPIRED'];
export const TERMINAL: string[] = ['AWARDED', ...DEAD];
/** University requests still open. One that became an application counts as that application instead. */
export const REQUEST_ACTIVE: string[] = ['NEW', 'IN_REVIEW', 'SENT', 'INTERESTED'];

export interface FreeLimits {
  nonMemberUniversities: number | null;
  nonMemberOpenApplications: number | null;
}

/**
 * Whether an athlete without a membership may apply to (or ask for) one more university.
 * Scholarship applications and university requests share the same allowance. A request for a university the athlete
 * also has an open application at, or is applying to now, is the same approach and is not counted twice.
 */
export function freeLimitReached(
  limits: FreeLimits,
  applications: { universityId: string; status: string }[],
  requests: { universityId: string; status: string }[],
  targetUniversityId: string,
): { limit: 'applications' | 'universities'; max: number } | null {
  const openApps = applications.filter((a) => !TERMINAL.includes(a.status));
  const active = requests.filter((r) => REQUEST_ACTIVE.includes(r.status));
  const covered = new Set([targetUniversityId, ...openApps.map((a) => a.universityId)]);
  const open = openApps.length + active.filter((r) => !covered.has(r.universityId)).length;
  const { nonMemberOpenApplications: maxOpen, nonMemberUniversities: maxUnis } = limits;
  if (maxOpen !== null && open >= maxOpen) return { limit: 'applications', max: maxOpen };
  const unis = new Set([...applications.filter((a) => !DEAD.includes(a.status)), ...active].map((x) => x.universityId));
  if (maxUnis !== null && !unis.has(targetUniversityId) && unis.size >= maxUnis) return { limit: 'universities', max: maxUnis };
  return null;
}

export function limitMessage(hit: { limit: 'applications' | 'universities'; max: number }): string {
  return hit.limit === 'applications'
    ? `Without a membership you can have ${hit.max} open application${hit.max === 1 ? '' : 's'} at a time. Become a member to apply to more.`
    : `Without a membership your profile can go to ${hit.max} universit${hit.max === 1 ? 'y' : 'ies'}. Become a member to reach unlimited universities.`;
}
