/**
 * Pure campaign-attribution logic (no Nest, no Prisma) so it can be unit-tested with `node --test`.
 *
 * Vocabulary
 *  - touch: an arrival that can take credit (campaign link, ad click, search engine, other site, first direct visit)
 *  - first touch: the visitor's earliest touch before the conversion
 *  - last touch: the latest NON-direct touch before the conversion ("last non-direct click"), else the latest touch
 */

export type Channel =
  | 'paid_search'
  | 'paid_social'
  | 'display'
  | 'email'
  | 'messaging'
  | 'affiliate'
  | 'organic_search'
  | 'organic_social'
  | 'referral'
  | 'campaign'
  | 'direct';

export interface CampaignParams {
  utm_source?: string | null;
  utm_medium?: string | null;
  utm_campaign?: string | null;
  utm_content?: string | null;
  utm_term?: string | null;
  gclid?: string | null;
  fbclid?: string | null;
  /** Short-link code appended by the /go/<code> redirect. */
  aci_link?: string | null;
}

export interface TouchData {
  channel: Channel;
  source: string;
  medium: string;
  campaign: string | null;
  content: string | null;
  term: string | null;
  gclid: string | null;
  fbclid: string | null;
  referrerHost: string | null;
  landingPath: string;
  linkCode: string | null;
}

export interface TimedTouch extends TouchData {
  occurredAt: Date;
}

export const DIRECT_SOURCE = '(direct)';
export const NONE = '(none)';

const MAX = 200;

/** Lower-cases, trims and caps a UTM value; empty → null. UTM values are case-insensitive for reporting. */
export function cleanParam(v: string | null | undefined, max = MAX): string | null {
  if (typeof v !== 'string') return null;
  const s = v.trim().toLowerCase().slice(0, max);
  return s ? s : null;
}

/** Click ids are case-sensitive; only trim and cap. */
function cleanId(v: string | null | undefined): string | null {
  if (typeof v !== 'string') return null;
  const s = v.trim().slice(0, MAX);
  return s ? s : null;
}

export function hostOf(url: string | null | undefined): string | null {
  if (!url) return null;
  try {
    return new URL(url).hostname.toLowerCase().replace(/^www\./, '') || null;
  } catch {
    return null;
  }
}

/** True when `host` is one of ours (exact match or a subdomain of a listed suffix). */
export function isOwnHost(host: string | null, ownHosts: string[]): boolean {
  if (!host) return false;
  return ownHosts.some((h) => {
    const o = h.toLowerCase().replace(/^www\./, '');
    return host === o || host.endsWith(`.${o}`);
  });
}

const SEARCH_ENGINES: [RegExp, string][] = [
  [/(^|\.)google\.[a-z.]+$/, 'google'],
  [/(^|\.)bing\.com$/, 'bing'],
  [/(^|\.)duckduckgo\.com$/, 'duckduckgo'],
  [/(^|\.)yahoo\.[a-z.]+$/, 'yahoo'],
  [/(^|\.)yandex\.[a-z.]+$/, 'yandex'],
  [/(^|\.)ecosia\.org$/, 'ecosia'],
  [/(^|\.)baidu\.com$/, 'baidu'],
];

const SOCIAL_SITES: [RegExp, string][] = [
  [/(^|\.)(facebook\.com|fb\.com|fb\.me)$/, 'facebook'],
  [/(^|\.)instagram\.com$/, 'instagram'],
  [/(^|\.)(t\.co|twitter\.com|x\.com)$/, 'twitter'],
  [/(^|\.)(linkedin\.com|lnkd\.in)$/, 'linkedin'],
  [/(^|\.)(youtube\.com|youtu\.be)$/, 'youtube'],
  [/(^|\.)(whatsapp\.com|wa\.me)$/, 'whatsapp'],
  [/(^|\.)reddit\.com$/, 'reddit'],
  [/(^|\.)quora\.com$/, 'quora'],
  [/(^|\.)telegram\.(org|me)$|(^|\.)t\.me$/, 'telegram'],
  [/(^|\.)threads\.net$/, 'threads'],
];

const SOCIAL_SOURCES = new Set(['facebook', 'fb', 'instagram', 'ig', 'meta', 'twitter', 'x', 'linkedin', 'youtube', 'snapchat', 'tiktok', 'reddit', 'quora', 'threads', 'pinterest']);

function match(host: string, table: [RegExp, string][]): string | null {
  for (const [re, name] of table) if (re.test(host)) return name;
  return null;
}

/** Maps utm_medium (plus source) to a channel. Unknown non-empty mediums become 'campaign'. */
export function channelForMedium(medium: string | null, source: string | null): Channel {
  const m = medium ?? '';
  const socialSource = source ? SOCIAL_SOURCES.has(source) : false;
  if (['cpc', 'ppc', 'paid', 'paidsearch', 'paid_search', 'paid-search', 'sem'].includes(m)) return socialSource ? 'paid_social' : 'paid_search';
  if (['paid_social', 'paidsocial', 'paid-social', 'social_paid', 'social-paid', 'cpv'].includes(m)) return 'paid_social';
  if (['display', 'banner', 'cpm', 'programmatic'].includes(m)) return 'display';
  if (['email', 'e-mail', 'e_mail', 'newsletter'].includes(m)) return 'email';
  if (['sms', 'whatsapp', 'messaging', 'push'].includes(m)) return 'messaging';
  if (['affiliate', 'partner'].includes(m)) return 'affiliate';
  if (['organic', 'seo'].includes(m)) return 'organic_search';
  if (['social', 'social-network', 'social_network', 'social-media', 'social_media', 'sm'].includes(m)) return 'organic_social';
  if (m === 'referral') return 'referral';
  return 'campaign';
}

export interface TouchInput {
  params: CampaignParams;
  referrer?: string | null;
  landingPath: string;
  /** The visitor has no touch yet, so even a plain direct visit is recorded (it becomes the first touch). */
  isNewVisitor: boolean;
  /** Our own hosts; a referrer from one of these is internal navigation, not a new arrival. */
  ownHosts: string[];
}

/**
 * Decides whether a page view is a new arrival worth crediting and, if so, how to label it.
 * Returns null for internal navigation and for repeat direct visits.
 */
export function deriveTouch(input: TouchInput): TouchData | null {
  const p = input.params ?? {};
  const source = cleanParam(p.utm_source);
  const medium = cleanParam(p.utm_medium);
  const campaign = cleanParam(p.utm_campaign);
  const content = cleanParam(p.utm_content);
  const term = cleanParam(p.utm_term);
  const gclid = cleanId(p.gclid);
  const fbclid = cleanId(p.fbclid);
  const linkCode = cleanParam(p.aci_link, 40);
  const refHost = hostOf(input.referrer ?? null);
  const external = refHost && !isOwnHost(refHost, input.ownHosts) ? refHost : null;
  const landingPath = (input.landingPath || '/').slice(0, 300);
  const base = { campaign, content, term, gclid, fbclid, referrerHost: external, landingPath, linkCode };

  if (source || medium || campaign) {
    const s = source ?? (gclid ? 'google' : fbclid ? 'facebook' : external ?? NONE);
    const m = medium ?? (gclid ? 'cpc' : NONE);
    const channel = medium ? channelForMedium(medium, s) : gclid ? 'paid_search' : 'campaign';
    return { ...base, channel, source: s, medium: m };
  }
  // Google Ads auto-tagging without UTMs.
  if (gclid) return { ...base, channel: 'paid_search', source: 'google', medium: 'cpc' };
  // Meta adds fbclid to every outbound link (paid or not), so on its own it means "came from Facebook/Instagram".
  if (fbclid) {
    const s = external ? match(external, SOCIAL_SITES) ?? 'facebook' : 'facebook';
    return { ...base, channel: 'organic_social', source: s, medium: 'social' };
  }
  if (external) {
    const engine = match(external, SEARCH_ENGINES);
    if (engine) return { ...base, channel: 'organic_search', source: engine, medium: 'organic' };
    const social = match(external, SOCIAL_SITES);
    if (social) return { ...base, channel: 'organic_social', source: social, medium: 'social' };
    return { ...base, channel: 'referral', source: external, medium: 'referral' };
  }
  if (linkCode) return { ...base, channel: 'campaign', source: NONE, medium: NONE };
  if (input.isNewVisitor) return { ...base, channel: 'direct', source: DIRECT_SOURCE, medium: NONE };
  return null;
}

/** Same campaign identity (ignores click ids and landing page). */
export function sameCampaign(a: TouchData, b: TouchData): boolean {
  return (
    a.channel === b.channel &&
    a.source === b.source &&
    a.medium === b.medium &&
    a.campaign === b.campaign &&
    a.content === b.content &&
    a.term === b.term &&
    a.linkCode === b.linkCode
  );
}

/** A reload or a second page view of the same campaign within `windowMs` is not a new touch. */
export function isDuplicateTouch(prev: TimedTouch | null | undefined, next: TouchData, at: Date, windowMs = 30 * 60_000): boolean {
  if (!prev) return false;
  if (at.getTime() - prev.occurredAt.getTime() > windowMs) return false;
  if (next.gclid && next.gclid !== prev.gclid) return false;
  return sameCampaign(prev, next);
}

export interface Attribution<T extends TimedTouch = TimedTouch> {
  first: T | null;
  last: T | null;
}

/**
 * Picks the touches credited for a conversion at `at`, from all touches of every visitor linked to the user.
 * Touches after the conversion never take credit.
 */
export function attribute<T extends TimedTouch>(touches: T[], at: Date): Attribution<T> {
  const eligible = touches
    .filter((t) => t.occurredAt.getTime() <= at.getTime())
    .sort((a, b) => a.occurredAt.getTime() - b.occurredAt.getTime());
  if (!eligible.length) return { first: null, last: null };
  const first = eligible[0];
  let last: T = eligible[eligible.length - 1];
  for (let i = eligible.length - 1; i >= 0; i--) {
    if (eligible[i].channel !== 'direct') {
      last = eligible[i];
      break;
    }
  }
  return { first, last };
}

/** Column values to store on a conversion for one attribution result. */
export function attributionColumns(a: Attribution, attributed: boolean) {
  const cols = (prefix: 'ft' | 'lt', t: TimedTouch | null) => ({
    [`${prefix}Channel`]: t?.channel ?? null,
    [`${prefix}Source`]: t?.source ?? null,
    [`${prefix}Medium`]: t?.medium ?? null,
    [`${prefix}Campaign`]: t?.campaign ?? null,
    [`${prefix}Content`]: t?.content ?? null,
    [`${prefix}Term`]: t?.term ?? null,
    [`${prefix}LinkCode`]: t?.linkCode ?? null,
    [`${prefix}At`]: t?.occurredAt ?? null,
  });
  return { ...cols('ft', a.first), ...cols('lt', a.last), attributedAt: attributed ? new Date() : null };
}

const BOT_RE = /bot|crawl|spider|slurp|facebookexternalhit|facebot|whatsapp|telegrambot|preview|headless|lighthouse|pingdom|uptime|curl|wget|python-requests|axios|node-fetch|go-http-client|java\/|httpclient|okhttp|monitor|scan|fetch/i;

/** Link-preview fetchers (WhatsApp, Facebook...) and crawlers must not count as clicks or visits. */
export function isBot(userAgent: string | null | undefined): boolean {
  if (!userAgent) return true;
  return BOT_RE.test(userAgent);
}

export function deviceOf(userAgent: string | null | undefined): 'mobile' | 'tablet' | 'desktop' | null {
  if (!userAgent) return null;
  if (/ipad|tablet|(android(?!.*mobile))/i.test(userAgent)) return 'tablet';
  if (/mobi|iphone|ipod|android/i.test(userAgent)) return 'mobile';
  return 'desktop';
}

/** Full campaign URL for a saved link: destination + UTM params (+ aci_link when going through the short link). */
export function buildCampaignUrl(
  link: { destinationUrl: string; utmSource: string; utmMedium: string; utmCampaign: string; utmContent?: string | null; utmTerm?: string | null },
  linkCode?: string,
): string {
  const u = new URL(link.destinationUrl);
  u.searchParams.set('utm_source', link.utmSource);
  u.searchParams.set('utm_medium', link.utmMedium);
  u.searchParams.set('utm_campaign', link.utmCampaign);
  if (link.utmContent) u.searchParams.set('utm_content', link.utmContent);
  if (link.utmTerm) u.searchParams.set('utm_term', link.utmTerm);
  if (linkCode) u.searchParams.set('aci_link', linkCode);
  return u.toString();
}

/** Short codes: lower-case letters, digits and dashes. */
export const LINK_CODE_RE = /^[a-z0-9](?:[a-z0-9-]{1,38}[a-z0-9])$/;

export function slugify(s: string, max = 32): string {
  return s
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, max)
    .replace(/-+$/g, '');
}

export type ConversionType = 'SIGNUP' | 'PROFILE_COMPLETED' | 'APPLICATION_SUBMITTED' | 'ADMIN_FEE_PAID';

export interface ReportRowKey {
  source: string;
  medium: string;
  campaign: string;
}

export interface ReportRow extends ReportRowKey {
  clicks: number;
  landings: number;
  visitors: number;
  signups: number;
  profiles: number;
  applications: number;
  feesPaid: number;
  feeValueMinor: number;
  /** signups / visitors, 0..1 (null when there were no tracked visitors) */
  conversionRate: number | null;
}

export type GroupBy = 'campaign' | 'source' | 'medium' | 'source_medium' | 'source_medium_campaign';

/** Applies the grouping: dimensions not grouped on are collapsed to '*'. */
export function keyFor(k: { source?: string | null; medium?: string | null; campaign?: string | null }, groupBy: GroupBy): ReportRowKey {
  const source = k.source ?? NONE;
  const medium = k.medium ?? NONE;
  const campaign = k.campaign ?? NONE;
  switch (groupBy) {
    case 'campaign':
      return { source: '*', medium: '*', campaign };
    case 'source':
      return { source, medium: '*', campaign: '*' };
    case 'medium':
      return { source: '*', medium, campaign: '*' };
    case 'source_medium':
      return { source, medium, campaign: '*' };
    default:
      return { source, medium, campaign };
  }
}

export interface MetricInput {
  clicks: { source: string | null; medium: string | null; campaign: string | null; n: number }[];
  touches: { source: string | null; medium: string | null; campaign: string | null; landings: number; visitorIds: string[] }[];
  conversions: { source: string | null; medium: string | null; campaign: string | null; type: ConversionType; n: number; valueMinor: number }[];
}

/** Merges per-dimension metric rows into report rows (visitors are de-duplicated across merged groups). */
export function buildReport(input: MetricInput, groupBy: GroupBy): ReportRow[] {
  const rows = new Map<string, ReportRow & { _v: Set<string> }>();
  const get = (k: { source: string | null; medium: string | null; campaign: string | null }) => {
    const key = keyFor(k, groupBy);
    const id = `${key.source}\u0000${key.medium}\u0000${key.campaign}`;
    let r = rows.get(id);
    if (!r) {
      r = { ...key, clicks: 0, landings: 0, visitors: 0, signups: 0, profiles: 0, applications: 0, feesPaid: 0, feeValueMinor: 0, conversionRate: null, _v: new Set() };
      rows.set(id, r);
    }
    return r;
  };
  for (const c of input.clicks) get(c).clicks += c.n;
  for (const t of input.touches) {
    const r = get(t);
    r.landings += t.landings;
    for (const v of t.visitorIds) r._v.add(v);
  }
  for (const c of input.conversions) {
    const r = get(c);
    if (c.type === 'SIGNUP') r.signups += c.n;
    else if (c.type === 'PROFILE_COMPLETED') r.profiles += c.n;
    else if (c.type === 'APPLICATION_SUBMITTED') r.applications += c.n;
    else if (c.type === 'ADMIN_FEE_PAID') {
      r.feesPaid += c.n;
      r.feeValueMinor += c.valueMinor;
    }
  }
  return [...rows.values()]
    .map(({ _v, ...r }) => ({ ...r, visitors: _v.size, conversionRate: _v.size ? r.signups / _v.size : null }))
    .sort((a, b) => b.signups - a.signups || b.visitors - a.visitors || b.clicks - a.clicks || a.campaign.localeCompare(b.campaign));
}
