export function ageOn(dob: Date, on = new Date()): number {
  let age = on.getUTCFullYear() - dob.getUTCFullYear();
  const m = on.getUTCMonth() - dob.getUTCMonth();
  if (m < 0 || (m === 0 && on.getUTCDate() < dob.getUTCDate())) age--;
  return age;
}

/** The short form an athlete fills in before applying. ID documents and a reference come after applying. */
export interface ApplyProfile {
  status: string;
  firstName: string | null;
  lastName: string | null;
  dateOfBirth: Date | null;
  city: string | null;
  currentClass: string | null;
  profilePhotoDocumentId: string | null;
  guardianName: string | null;
  guardianPhone: string | null;
  sports?: { primarySport: string; rankingLevel: string | null } | null;
  identity?: { status: string } | null;
}

/**
 * What is still missing before this athlete can apply. A submitted or verified profile passed the longer check (some from
 * before class and level were asked) and is locked, so it is never asked for more. A rejected profile cannot apply.
 */
export function applyReadiness(p: ApplyProfile): { ready: boolean; remaining: { key: string; label: string }[] } {
  if (p.status === 'SUBMITTED' || p.status === 'VERIFIED') return { ready: true, remaining: [] };
  const minor = !!p.dateOfBirth && ageOn(p.dateOfBirth) < 18;
  const todo: [string, string, boolean][] = [
    // Some people have one name only: complete when Aadhaar confirmed it.
    ['name', 'Your name', !!p.firstName && (!!p.lastName || p.identity?.status === 'VERIFIED')],
    ['dateOfBirth', 'Date of birth', !!p.dateOfBirth],
    ['sport', 'Your sport', !!p.sports?.primarySport],
    ['level', 'Highest level played', !!p.sports?.rankingLevel],
    ['class', 'Your class', !!p.currentClass],
    ['city', 'Your city', !!p.city],
    ['PROFILE_PHOTO', 'Your photo', !!p.profilePhotoDocumentId],
    ...(minor ? ([['guardian', 'Parent or guardian', !!(p.guardianName && p.guardianPhone)]] as [string, string, boolean][]) : []),
  ];
  const remaining = todo.filter(([, , ok]) => !ok).map(([key, label]) => ({ key, label }));
  return { ready: p.status !== 'REJECTED' && remaining.length === 0, remaining };
}
