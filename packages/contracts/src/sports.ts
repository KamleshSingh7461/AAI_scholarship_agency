// One sport list for the whole platform: athlete profile pickers (web + mobile), the admin programme form
// and the eligibility check all use these names, so an athlete's primary sport can match a programme's
// eligible sports. Names follow the university catalogue (LPU's sports quota list) plus a few sports that
// athletes already picked before this list existed.

export const SPORTS = [
  'Aquatics (Swimming, Diving and Water Polo)',
  'Archery',
  'Athletics',
  'Badminton',
  'Baseball',
  'Basketball',
  'Boxing',
  'Canoeing & Kayaking',
  'Chess',
  'Cricket',
  'Cycling',
  'Fencing',
  'Football',
  'Gymnastics',
  'Handball',
  'Hockey',
  'Judo',
  'Kabaddi',
  'Karate',
  'Kho Kho',
  'Kickboxing',
  'Netball',
  'Rowing',
  'Rugby',
  'Shooting',
  'Soft Tennis',
  'Squash',
  'Table Tennis',
  'Taekwondo',
  'Tennis',
  'Volleyball',
  'Weightlifting',
  'Wrestling',
  'Wushu',
] as const;

export type Sport = (typeof SPORTS)[number];

/** Shown last in athlete pickers. Never a programme sport. */
export const SPORT_OTHER = 'Other';

/** What athletes pick from: every canonical sport, then "Other". */
export const ATHLETE_SPORT_OPTIONS: readonly string[] = [...SPORTS, SPORT_OTHER];

/** Lower case, "&" → "and", any run of punctuation/space → one space. "Kho-Kho" and "Kho Kho" share a key. */
export function normaliseSportName(name: string): string {
  return name
    .toLowerCase()
    .replace(/&/g, ' and ')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

const AQUATICS: Sport = 'Aquatics (Swimming, Diving and Water Polo)';
const CANOE: Sport = 'Canoeing & Kayaking';

/** Older or informal names (by normalised key) → canonical sport. */
export const SPORT_ALIASES: Readonly<Record<string, Sport>> = {
  swimming: AQUATICS,
  swim: AQUATICS,
  diving: AQUATICS,
  'water polo': AQUATICS,
  waterpolo: AQUATICS,
  aquatics: AQUATICS,
  khokho: 'Kho Kho',
  canoeing: CANOE,
  kayaking: CANOE,
  canoe: CANOE,
  kayak: CANOE,
  'canoe kayak': CANOE,
  'canoeing kayaking': CANOE,
  'canoe and kayak': CANOE,
  'track and field': 'Athletics',
  'weight lifting': 'Weightlifting',
  tt: 'Table Tennis',
  'ping pong': 'Table Tennis',
  'field hockey': 'Hockey',
  soccer: 'Football',
  'taekwon do': 'Taekwondo',
  'kick boxing': 'Kickboxing',
  'lawn tennis': 'Tennis',
  softtennis: 'Soft Tennis',
  'squash rackets': 'Squash',
  'squash racquets': 'Squash',
  'rifle shooting': 'Shooting',
  'pistol shooting': 'Shooting',
  gymnastic: 'Gymnastics',
};

const BY_KEY = new Map<string, Sport>([
  ...SPORTS.map((s) => [normaliseSportName(s), s] as [string, Sport]),
  ...Object.entries(SPORT_ALIASES),
]);

/** The canonical sport for a name, or undefined when it is not one we know (e.g. "Other", "Surfing"). */
export function findSport(name: string | null | undefined): Sport | undefined {
  if (!name) return undefined;
  return BY_KEY.get(normaliseSportName(name));
}

/** Canonical name when known; otherwise the input trimmed, with inner spaces collapsed. */
export function canonicalSport(name: string): string {
  return findSport(name) ?? name.trim().replace(/\s+/g, ' ');
}

/** Comparison key: two names that mean the same sport get the same key. */
export function sportKey(name: string | null | undefined): string {
  if (!name) return '';
  const s = findSport(name);
  return s ? normaliseSportName(s) : normaliseSportName(name);
}

/**
 * The eligibility rule: a programme with no eligible sports is open to every sport; otherwise the athlete's
 * primary sport must be one of them. Old profile names ("Swimming", "Kho-Kho") count as their canonical sport.
 */
export function sportEligible(primarySport: string | null | undefined, eligibleSports: readonly string[]): boolean {
  if (!eligibleSports.length) return true;
  const key = sportKey(primarySport);
  return key !== '' && eligibleSports.some((s) => sportKey(s) === key);
}
