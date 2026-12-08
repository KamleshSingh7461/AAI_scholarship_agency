'use client';
/**
 * First-party campaign tracking for the website (public site + athlete portal). No third-party scripts.
 *
 * Cookies (first-party, SameSite=Lax; shared by interested. and athlete. through the parent domain):
 *  - aci_vid  random anonymous visitor id
 *  - aci_ft   first touch: UTM params, gclid/fbclid, referrer host, landing page (set once)
 *  - aci_lt   last touch: same, replaced on each new campaign/external arrival
 *  - aci_ref  staff referral code from a ?ref=CODE link, only to pre-fill the sign-up form (30 days)
 * Nothing is collected when the browser sends Do Not Track / Global Privacy Control or the visitor opted out
 * (aci_optout=1, toggle on the privacy page). The server stores no IP addresses.
 */
import { usePathname } from 'next/navigation';
import { useEffect, useRef } from 'react';
import { api } from './api';

export type TrackingSite = 'public' | 'portal';

const VID = 'aci_vid';
const FT = 'aci_ft';
const LT = 'aci_lt';
const OPTOUT = 'aci_optout';
const REF = 'aci_ref';
const REF_TTL = 30 * 86_400;
const REF_RE = /^[A-Z0-9_-]{2,40}$/;
const YEAR = 395 * 86_400;
const LAST_TOUCH_TTL = 90 * 86_400;
const ENDPOINT = '/api/v1/marketing/ingest';
const PARAM_KEYS = ['utm_source', 'utm_medium', 'utm_campaign', 'utm_content', 'utm_term', 'gclid', 'fbclid', 'aci_link'] as const;
type Params = Partial<Record<(typeof PARAM_KEYS)[number], string>>;

let cookieDomain: string | undefined;

/** Parent domain shared by the given site URLs (e.g. alumniindia.com), if the current host is under it. */
export function sharedCookieDomain(siteUrls: (string | undefined)[], hostname: string): string | undefined {
  const hosts = siteUrls
    .map((u) => {
      try {
        return u ? new URL(u).hostname.toLowerCase() : null;
      } catch {
        return null;
      }
    })
    .filter((h): h is string => !!h && !/^[\d.]+$/.test(h) && h.includes('.'));
  if (hosts.length < 2) return undefined;
  const parts = hosts.map((h) => h.split('.').reverse());
  const common: string[] = [];
  for (let i = 0; i < Math.min(...parts.map((p) => p.length)); i++) {
    if (parts.every((p) => p[i] === parts[0][i])) common.push(parts[0][i]);
    else break;
  }
  if (common.length < 2) return undefined;
  const domain = common.reverse().join('.');
  const h = hostname.toLowerCase();
  return h === domain || h.endsWith(`.${domain}`) ? domain : undefined;
}

function readCookie(name: string): string | null {
  if (typeof document === 'undefined') return null;
  const m = document.cookie.match(new RegExp(`(?:^|; )${name}=([^;]*)`));
  return m ? decodeURIComponent(m[1]) : null;
}

function writeCookie(name: string, value: string, maxAge: number) {
  const secure = location.protocol === 'https:' ? '; Secure' : '';
  const domain = cookieDomain ? `; Domain=${cookieDomain}` : '';
  document.cookie = `${name}=${encodeURIComponent(value)}; Path=/; Max-Age=${maxAge}; SameSite=Lax${domain}${secure}`;
}

function deleteCookie(name: string) {
  writeCookie(name, '', 0);
  // Also clear a host-only copy, in case one was written before the shared domain was known.
  document.cookie = `${name}=; Path=/; Max-Age=0`;
}

export function isTrackingOptedOut(): boolean {
  return readCookie(OPTOUT) === '1';
}

/** True when collection is off for this browser (opt-out cookie, Do Not Track or Global Privacy Control). */
export function trackingDisabled(): boolean {
  if (typeof navigator === 'undefined') return true;
  const nav = navigator as Navigator & { globalPrivacyControl?: boolean; msDoNotTrack?: string };
  const dnt = nav.doNotTrack ?? (window as Window & { doNotTrack?: string }).doNotTrack ?? nav.msDoNotTrack;
  return isTrackingOptedOut() || dnt === '1' || dnt === 'yes' || nav.globalPrivacyControl === true;
}

/** Privacy-page toggle. Opting out also deletes the tracking cookies. */
export function setTrackingOptOut(optOut: boolean) {
  if (optOut) {
    writeCookie(OPTOUT, '1', YEAR);
    for (const c of [VID, FT, LT]) deleteCookie(c);
  } else {
    deleteCookie(OPTOUT);
  }
}

function uuid(): string {
  // randomUUID needs a secure context (https or localhost); fall back for plain-http hosts.
  if (typeof crypto.randomUUID === 'function') return crypto.randomUUID();
  const b = crypto.getRandomValues(new Uint8Array(16));
  b[6] = (b[6] & 0x0f) | 0x40;
  b[8] = (b[8] & 0x3f) | 0x80;
  const h = [...b].map((x) => x.toString(16).padStart(2, '0')).join('');
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
}

/** The anonymous visitor id, created on first use (null when tracking is off). */
export function getVisitorId(): string | null {
  if (trackingDisabled()) return null;
  let id = readCookie(VID);
  if (!id || !/^[0-9a-f-]{36}$/i.test(id)) id = uuid();
  writeCookie(VID, id, YEAR); // refresh expiry
  return id;
}

function campaignParams(): Params {
  const q = new URLSearchParams(location.search);
  const p: Params = {};
  for (const k of PARAM_KEYS) {
    const v = q.get(k);
    if (v) p[k] = v.slice(0, 300);
  }
  return p;
}

function externalReferrerHost(): string | null {
  if (!document.referrer) return null;
  try {
    const h = new URL(document.referrer).hostname.toLowerCase();
    const own = location.hostname.toLowerCase();
    if (h === own || (cookieDomain && (h === cookieDomain || h.endsWith(`.${cookieDomain}`)))) return null;
    return h;
  } catch {
    return null;
  }
}

/** Keeps the first/last touch cookies up to date for this landing. */
function rememberTouch(params: Params) {
  const ref = externalReferrerHost();
  const isArrival = Object.keys(params).length > 0 || !!ref;
  const touch = JSON.stringify({ ...params, ref: ref ?? undefined, page: location.pathname.slice(0, 200), at: new Date().toISOString() });
  if (!readCookie(FT)) writeCookie(FT, touch, YEAR);
  if (isArrival) writeCookie(LT, touch, LAST_TOUCH_TTL);
}

/** The stored first/last touch (for display or debugging). */
export function storedTouches(): { first: unknown; last: unknown } {
  const parse = (v: string | null) => {
    try {
      return v ? JSON.parse(v) : null;
    } catch {
      return null;
    }
  };
  return { first: parse(readCookie(FT)), last: parse(readCookie(LT)) };
}

function send(body: Record<string, unknown>, beacon = false) {
  const json = JSON.stringify(body);
  try {
    if (beacon && navigator.sendBeacon && navigator.sendBeacon(ENDPOINT, new Blob([json], { type: 'application/json' }))) return;
  } catch {
    /* fall through to fetch */
  }
  void fetch(ENDPOINT, { method: 'POST', headers: { 'content-type': 'application/json' }, body: json, keepalive: true, credentials: 'omit' }).catch(() => undefined);
}

/** Is this click worth recording: outbound/portal links, sign-up links, or anything marked data-track. */
function trackableClick(target: EventTarget | null): { href?: string; label: string } | null {
  const el = (target as Element | null)?.closest?.('a[href], [data-track]');
  if (!el) return null;
  const tagged = el.getAttribute('data-track');
  const href = el instanceof HTMLAnchorElement ? el.href : undefined;
  let interesting = !!tagged;
  if (href && !interesting) {
    try {
      const u = new URL(href);
      interesting = u.host !== location.host || /\/(login|signup|register|apply)\b/.test(u.pathname) || u.protocol === 'tel:' || u.protocol === 'mailto:';
    } catch {
      interesting = false;
    }
  }
  if (!interesting) return null;
  const label = (tagged || el.getAttribute('aria-label') || el.textContent || '').replace(/\s+/g, ' ').trim().slice(0, 120);
  // Never send phone numbers or email addresses from tel:/mailto: links.
  const safeHref = href && /^(tel|mailto):/i.test(href) ? href.split(':')[0] + ':' : href;
  return { href: safeHref?.slice(0, 500), label };
}

/** Remembers a ?ref=CODE from the address bar (so a link to any page carries the code to sign-up). */
function rememberReferral() {
  const ref = new URLSearchParams(location.search).get('ref')?.trim().toUpperCase();
  if (ref && REF_RE.test(ref)) writeCookie(REF, ref, REF_TTL);
}

/**
 * Referral code to pre-fill on the sign-up form: ?ref= in the address first, then one remembered from an earlier
 * ?ref= link on the public site. This is not tracking: it only fills a field the athlete can see and change.
 */
export function getReferralCode(): string {
  if (typeof window === 'undefined') return '';
  const fromUrl = new URLSearchParams(location.search).get('ref')?.trim().toUpperCase();
  if (fromUrl && REF_RE.test(fromUrl)) return fromUrl;
  const saved = readCookie(REF)?.toUpperCase();
  return saved && REF_RE.test(saved) ? saved : '';
}

/** Forget the remembered code once an account has been created with it. */
export function clearReferralCode() {
  if (typeof document !== 'undefined') deleteCookie(REF);
}

/** Answers from the public site's /start quiz. Not tracking: kept only so the athlete does not have to type them again. */
export interface QuizAnswers {
  who: 'self' | 'son' | 'daughter';
  gender: 'MALE' | 'FEMALE';
  sport: string;
  age: number;
  /** How many open scholarships matched when the quiz was done. */
  matches: number;
}

const QUIZ = 'aci_quiz';
const QUIZ_PHONE = 'aci_quiz_phone';
const QUIZ_TTL = 30 * 86_400;
const QUIZ_PHONE_TTL = 30 * 60;

/** Saves the quiz answers (30 days) and, when given, the mobile number typed at the end (30 minutes, for the sign-up form only). */
export function saveQuiz(answers: QuizAnswers, phone?: string) {
  writeCookie(QUIZ, JSON.stringify(answers), QUIZ_TTL);
  if (phone) writeCookie(QUIZ_PHONE, phone, QUIZ_PHONE_TTL);
}

/** The mobile number typed on the public site's sign-up forms (30 minutes), so the sign-up page can send the code at once. */
export function saveSignupPhone(phone: string) {
  writeCookie(QUIZ_PHONE, phone, QUIZ_PHONE_TTL);
}

export function getQuizAnswers(): QuizAnswers | null {
  return parseQuiz(readCookie(QUIZ));
}

/** Parses the quiz cookie value (also used by server components, which read the cookie themselves). */
export function parseQuiz(raw: string | null | undefined): QuizAnswers | null {
  if (!raw) return null;
  try {
    const q = JSON.parse(raw) as Partial<QuizAnswers>;
    if (typeof q.sport !== 'string' || typeof q.age !== 'number' || !['self', 'son', 'daughter'].includes(q.who ?? '')) return null;
    return { who: q.who!, gender: q.gender === 'FEMALE' ? 'FEMALE' : 'MALE', sport: q.sport.slice(0, 80), age: q.age, matches: Number(q.matches) || 0 };
  } catch {
    return null;
  }
}

/** The mobile number typed at the end of the quiz, if it was in the last 30 minutes. */
export function getQuizPhone(): string {
  const v = readCookie(QUIZ_PHONE) ?? '';
  return /^\+?[\d ]{10,16}$/.test(v) ? v : '';
}

/** Forget the quiz once the account exists (the phone number at once; the answers after onboarding has used them). */
export function clearQuiz(all = false) {
  if (typeof document === 'undefined') return;
  deleteCookie(QUIZ_PHONE);
  if (all) deleteCookie(QUIZ);
}

/**
 * Mount once per app (in the root layout). Records page views on every route change and tracked clicks.
 * `siteUrls`: the public site and portal URLs, used to share the cookies across both subdomains.
 */
export function SiteTracker({ site, siteUrls }: { site: TrackingSite; siteUrls: (string | undefined)[] }) {
  const pathname = usePathname();
  const first = useRef(true);

  useEffect(() => {
    cookieDomain = sharedCookieDomain(siteUrls, location.hostname);
    rememberReferral();
    const visitorId = getVisitorId();
    if (!visitorId) return;
    const params = campaignParams();
    const isLanding = first.current;
    first.current = false;
    if (isLanding || Object.keys(params).length) rememberTouch(params);
    send({
      visitorId,
      type: 'page_view',
      site,
      path: location.pathname,
      ...(isLanding && document.referrer ? { referrer: document.referrer.slice(0, 1000) } : {}),
      ...(Object.keys(params).length ? { params } : {}),
    });
    // siteUrls are build-time constants
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pathname, site]);

  useEffect(() => {
    const onClick = (e: MouseEvent) => {
      const hit = trackableClick(e.target);
      if (!hit) return;
      const visitorId = getVisitorId();
      if (!visitorId) return;
      send({ visitorId, type: 'click', site, path: location.pathname, ...(hit.href ? { href: hit.href } : {}), ...(hit.label ? { label: hit.label } : {}) }, true);
    };
    document.addEventListener('click', onClick, { capture: true });
    return () => document.removeEventListener('click', onClick, { capture: true });
  }, [site]);

  return null;
}

/**
 * Links this browser's visitor id to the signed-in athlete, once per athlete per browser session,
 * so signups and later steps are credited to the campaign that brought them. Mount inside AuthProvider.
 */
export function useIdentifyVisitor(user: { id: string; role: string } | null) {
  useEffect(() => {
    if (!user || user.role !== 'ATHLETE') return;
    const visitorId = getVisitorId();
    if (!visitorId) return;
    const key = `aci_identified:${user.id}:${visitorId}`;
    try {
      if (sessionStorage.getItem(key)) return;
    } catch {
      /* storage blocked: identify anyway */
    }
    void api('/marketing/identify', { method: 'POST', body: { visitorId } })
      .then(() => {
        try {
          sessionStorage.setItem(key, '1');
        } catch {
          /* ignore */
        }
      })
      .catch(() => undefined);
  }, [user]);
}
