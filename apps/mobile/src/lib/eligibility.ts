import type { CatalogProgram, MeResponse } from './types';

export type Eligibility =
  /** Not logged in, or the profile lacks date of birth / gender / sport. */
  | { state: 'unknown'; reasons: string[] }
  | { state: 'eligible'; reasons: [] }
  | { state: 'not'; reasons: string[] };

function ageToday(dob: string): number {
  const d = new Date(dob);
  const now = new Date();
  let a = now.getFullYear() - d.getFullYear();
  if (now.getMonth() < d.getMonth() || (now.getMonth() === d.getMonth() && now.getDate() < d.getDate())) a--;
  return a;
}

/**
 * The same rules the server applies when an application is submitted
 * (services/application-service/src/application.service.ts, checkEligibility): age range, gender and an exact match
 * of the primary sport. The profile status rule is left to the apply screen, which explains it.
 */
export function eligibilityFor(me: MeResponse | undefined, p: CatalogProgram): Eligibility {
  if (!me) return { state: 'unknown', reasons: ['Log in to check'] };
  const prof = me.profile;
  const missing = [!prof.dateOfBirth && 'date of birth', !prof.gender && 'gender', !prof.sports?.primarySport && 'primary sport'].filter(Boolean) as string[];
  if (missing.length) return { state: 'unknown', reasons: [`Add your ${missing.join(', ')} to check`] };

  const problems: string[] = [];
  const age = ageToday(prof.dateOfBirth!);
  if (p.minAge && age < p.minAge) problems.push(`Minimum age is ${p.minAge}`);
  if (p.maxAge && age > p.maxAge) problems.push(`Maximum age is ${p.maxAge}`);
  if (p.genderEligibility && p.genderEligibility !== 'ANY' && prof.gender !== p.genderEligibility) problems.push(`Open to ${p.genderEligibility.toLowerCase()} athletes only`);
  if (p.eligibleSports.length) {
    const sport = prof.sports!.primarySport.toLowerCase();
    if (!p.eligibleSports.some((s) => s.toLowerCase() === sport)) problems.push(`Not open to ${prof.sports!.primarySport}`);
  }
  return problems.length ? { state: 'not', reasons: problems } : { state: 'eligible', reasons: [] };
}
