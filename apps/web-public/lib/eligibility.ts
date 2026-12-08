import type { CatalogProgram } from './api';

/** The few programme fields the eligibility check needs (kept small: this list is sent to the browser). */
export interface EligibilityProgram {
  slug: string;
  name: string;
  university: string | null;
  sports: string[];
  minAge: number | null;
  maxAge: number | null;
  /** ANY | MALE | FEMALE */
  gender: string;
  tuitionPct: number;
}

export function eligibilityList(programs: CatalogProgram[]): EligibilityProgram[] {
  return programs
    .filter((p) => p.isOpen)
    .map((p) => ({
      slug: p.slug,
      name: p.name,
      university: p.university?.shortName ?? p.university?.name ?? null,
      sports: p.eligibleSports,
      minAge: p.minAge,
      maxAge: p.maxAge,
      gender: p.genderEligibility,
      tuitionPct: Math.round(p.tuitionCoverageBps / 100),
    }));
}

/** Open programmes this athlete fits: sport (an empty list means any sport), age range and, when known, gender. */
export function matchPrograms(programs: EligibilityProgram[], sport: string, age: number, gender?: 'MALE' | 'FEMALE'): EligibilityProgram[] {
  return programs.filter(
    (p) =>
      (p.sports.length === 0 || p.sports.includes(sport)) &&
      (p.minAge == null || age >= p.minAge) &&
      (p.maxAge == null || age <= p.maxAge) &&
      (!gender || !p.gender || p.gender === 'ANY' || p.gender === gender),
  );
}
