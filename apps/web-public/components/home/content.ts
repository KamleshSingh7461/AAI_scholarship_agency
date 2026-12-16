/**
 * Homepage proof and trust content. Every section of the homepage that depends on something below stays hidden while
 * its value is empty, so the page never shows a placeholder. Fill a field in, redeploy, and the section appears.
 *
 * Only add what is real and in writing: a federation letter, a signed MoU, a review copied word for word from Google,
 * an athlete shown with their (and a parent's) written consent. Images go in apps/web-public/public/.
 */

export interface Review {
  quote: string;
  name: string;
  /** e.g. "Parent · Pune" or "Coach · Sai Academy, Nagpur" */
  role: string;
  /** e.g. "Google review · March 2027"; leave empty for a coach quote */
  source?: string;
}

export interface SelectedAthlete {
  name: string;
  sport: string;
  /** e.g. "IES University · 50% scholarship · 2027" */
  detail: string;
}

export interface PaperItem {
  title: string;
  caption: string;
  /** Path under public/, e.g. "/proof/sgfi-letter.jpg" */
  image: string;
}

export const HOME_CONTENT: {
  sgfi: {
    logo: string;
    /** A short quote from SGFI's letter. Hidden while empty. */
    quote: string | null;
    /** e.g. "Letter dated 12 November 2026". Shown with the quote. */
    quoteSource: string | null;
  };
  /** Photos of letters, MoUs and the office. Each shows only once it has an image. */
  paperTrail: PaperItem[];
  /** Google rating shown in the proof strip, e.g. { rating: '4.9', count: 120, url: 'https://g.page/…' } */
  google: { rating: string; count: number; url: string } | null;
  /** Newspaper / channel names for "As seen in". */
  press: string[];
  reviews: Review[];
  selectedAthletes: SelectedAthlete[];
  /** Director photos by name (path under public/). A director without a photo shows initials. */
  directorPhotos: Record<string, string>;
  /** Founder video (YouTube embed URL). Hidden while empty. */
  founderVideo: string | null;
  /**
   * Athlete membership (on sale in the athlete portal; price also on the pricing page). Set to null to hide the
   * membership band and the gold card preview.
   */
  membership: { priceInr: number; perks: string[] } | null;
} = {
  sgfi: { logo: '/sgfi-logo.jpg', quote: null, quoteSource: null },
  paperTrail: [],
  google: null,
  press: [],
  reviews: [],
  selectedAthletes: [],
  directorPhotos: {
    'Sunny Virendra Bhandarkar': '/team/sunny-bhandarkar.jpg',
    'Pranav Prakash Prabhu': '/team/pranav-prabhu.jpg',
  },
  founderVideo: null,
  membership: {
    priceInr: 995,
    perks: ['Shown first to universities', 'Apply to as many universities as you like', 'ACI Coins and member coupons'],
  },
};
