/**
 * Sponsored university cards ("Featured universities" carousel / portal tiles) and the small corner pop-up.
 * Staff set them up in the staff portal (Growth → Sponsored); marketing-service serves and counts them.
 */

export const SponsoredKind = { CARD: 'CARD', POPUP: 'POPUP' } as const;
export type SponsoredKind = (typeof SponsoredKind)[keyof typeof SponsoredKind];

/** APP = the athlete app and the portal on phones (same screens); WEB = the athlete portal on a computer. */
export const SponsoredSurface = { APP: 'APP', WEB: 'WEB' } as const;
export type SponsoredSurface = (typeof SponsoredSurface)[keyof typeof SponsoredSurface];

/** Where a tap goes. MEMBERSHIP and REWARDS are for our own pop-up offers. */
export const SponsoredTarget = { UNIVERSITY: 'UNIVERSITY', PROGRAMME: 'PROGRAMME', MEMBERSHIP: 'MEMBERSHIP', REWARDS: 'REWARDS' } as const;
export type SponsoredTarget = (typeof SponsoredTarget)[keyof typeof SponsoredTarget];

export const SPONSORED_CTA_LABELS = ['Apply now', 'See trials', 'Book a slot', 'Learn more', 'See plans', 'Invite now'] as const;
export const SPONSORED_HEADLINE_MAX = 40;
export const SPONSORED_SUBLINE_MAX = 60;
/** At most this many cards in the carousel at once. */
export const SPONSORED_MAX_CARDS = 4;
/** A closed pop-up stays hidden this long on that phone or browser. */
export const SPONSORED_POPUP_SNOOZE_DAYS = 3;

/** One card or pop-up as the app and the portal receive it. */
export interface SponsoredItem {
  id: string;
  kind: SponsoredKind;
  /** True when a university paid for it: show the "Sponsored" tag. */
  sponsored: boolean;
  universityName: string | null;
  headline: string;
  subline: string | null;
  /** Sports it is aimed at (empty = everyone), for the small sport line on the card. */
  sports: string[];
  ctaLabel: string;
  target: SponsoredTarget;
  universitySlug: string | null;
  targetId: string | null;
  /** Relative (/api/v1/media/…) or absolute image URLs. */
  logoUrl: string | null;
  imageUrl: string | null;
}

export interface SponsoredFeed {
  cards: SponsoredItem[];
  popup: SponsoredItem | null;
}

/** App route for a tap (expo-router paths). */
export function sponsoredAppPath(i: Pick<SponsoredItem, 'target' | 'universitySlug' | 'targetId'>): string | null {
  switch (i.target) {
    case 'UNIVERSITY':
      return i.universitySlug ? `/university/${i.universitySlug}` : null;
    case 'PROGRAMME':
      return i.targetId ? `/programme/${i.targetId}` : null;
    case 'MEMBERSHIP':
      return '/membership';
    case 'REWARDS':
      return '/rewards';
    default:
      return null;
  }
}

/** Athlete portal route for a tap. */
export function sponsoredPortalPath(i: Pick<SponsoredItem, 'target' | 'universitySlug' | 'targetId'>): string | null {
  switch (i.target) {
    case 'UNIVERSITY':
      return i.universitySlug ? `/universities/${i.universitySlug}` : null;
    case 'PROGRAMME':
      return i.targetId ? `/programs/${i.targetId}` : null;
    case 'MEMBERSHIP':
      return '/membership';
    case 'REWARDS':
      return '/rewards';
    default:
      return null;
  }
}
