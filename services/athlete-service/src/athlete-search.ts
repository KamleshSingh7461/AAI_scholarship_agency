import type { Prisma } from './generated/prisma';

const MAX_WORDS = 6;

/**
 * Every word has to be found somewhere, so "Riya Sharma" and "98765 43210" work although first name, last name and the
 * number are separate fields or have no space.
 */
export function searchAthletes(q: string | undefined): Prisma.AthleteProfileWhereInput {
  const words = (q ?? '').trim().split(/\s+/).filter(Boolean).slice(0, MAX_WORDS);
  if (!words.length) return {};
  return {
    AND: words.map((w) => ({
      OR: [
        { firstName: { contains: w, mode: 'insensitive' as const } },
        { lastName: { contains: w, mode: 'insensitive' as const } },
        { athleteCode: { contains: w, mode: 'insensitive' as const } },
        { phone: { contains: w } },
        { email: { contains: w, mode: 'insensitive' as const } },
      ],
    })),
  };
}
