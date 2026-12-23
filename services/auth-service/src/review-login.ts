import { Role } from '@aci/contracts';

interface ReviewConfig {
  reviewPhone: string | null;
  reviewUniversityPhone: string | null;
  env: { AUTH_REVIEW_CODE?: string; AUTH_REVIEW_UNIVERSITY_CODE?: string };
}

/**
 * The fixed code for the people at Google and Apple who check our apps, or null for everybody else. One athlete number,
 * and one university number that must be an active university login: no staff account ever gets a fixed code.
 */
export function reviewCodeFor(c: ReviewConfig, audience: 'student' | 'staff', phone: string | null, user: { role: string; status: string } | null): string | null {
  if (!phone) return null;
  if (audience === 'student') return phone === c.reviewPhone ? (c.env.AUTH_REVIEW_CODE ?? null) : null;
  if (phone !== c.reviewUniversityPhone || user?.role !== Role.UNIVERSITY_REP || user.status !== 'ACTIVE') return null;
  return c.env.AUTH_REVIEW_UNIVERSITY_CODE ?? null;
}
