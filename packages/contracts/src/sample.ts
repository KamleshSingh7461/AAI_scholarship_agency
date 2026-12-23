/**
 * The invented university behind the store reviewers' login (scripts/store-sample). It is never published and never
 * awards anything, and staff lists and figures leave it out unless somebody picks it.
 */
export const SAMPLE_UNIVERSITY_ID = '5a3b1e00-0000-4000-8000-000000000001';

/** Rows of the chosen university, or of all real ones when none is chosen. */
export const ofUniversity = (universityId?: string | null) => ({ universityId: universityId ? universityId : { not: SAMPLE_UNIVERSITY_ID } });
