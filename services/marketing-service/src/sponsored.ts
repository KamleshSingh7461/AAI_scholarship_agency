// Pure rules for sponsored cards and pop-ups (unit-tested in test/sponsored.test.ts).
import { sportKey } from '@aci/contracts';

/** "Today" in India, as the DATE the daily counters are kept under. */
export function istDay(d = new Date()): Date {
  const ist = new Date(d.getTime() + 5.5 * 3_600_000);
  return new Date(Date.UTC(ist.getUTCFullYear(), ist.getUTCMonth(), ist.getUTCDate()));
}

/** LIVE | SCHEDULED | ENDED | PAUSED, from the dates and the pause switch. */
export type PlacementState = 'LIVE' | 'SCHEDULED' | 'ENDED' | 'PAUSED';
export function placementState(p: { active: boolean; startsAt: Date; endsAt: Date }, now = new Date()): PlacementState {
  if (now >= p.endsAt) return 'ENDED';
  if (!p.active) return 'PAUSED';
  if (now < p.startsAt) return 'SCHEDULED';
  return 'LIVE';
}

/** Is this placement aimed at an athlete of that sport? No sport known = only placements aimed at everyone. */
export function matchesSport(sports: string[], sport: string | undefined) {
  if (!sports.length) return true;
  const key = sportKey(sport);
  return key !== '' && sports.some((s) => sportKey(s) === key);
}
