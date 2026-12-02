// Unit tests for the pure attribution rules. Run: npm test -w @aci/marketing-service (Node ≥22.18 strips TS types).
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  attribute,
  attributionColumns,
  buildCampaignUrl,
  buildReport,
  channelForMedium,
  deriveTouch,
  isBot,
  isDuplicateTouch,
  keyFor,
  slugify,
  type TimedTouch,
  type TouchData,
} from '../src/attribution.ts';

const OWN = ['interested.alumniindia.com', 'athlete.alumniindia.com', 'localhost'];
const at = (iso: string) => new Date(iso);
const touch = (iso: string, t: Partial<TouchData>): TimedTouch => ({
  occurredAt: at(iso),
  channel: 'direct',
  source: '(direct)',
  medium: '(none)',
  campaign: null,
  content: null,
  term: null,
  gclid: null,
  fbclid: null,
  referrerHost: null,
  landingPath: '/',
  linkCode: null,
  ...t,
});

describe('deriveTouch', () => {
  const base = { landingPath: '/scholarships', isNewVisitor: false, ownHosts: OWN };

  it('labels a UTM landing and lower-cases the values', () => {
    const t = deriveTouch({ ...base, params: { utm_source: 'Facebook', utm_medium: 'CPC', utm_campaign: 'Dec_Trials', utm_content: 'video-1' } });
    assert.deepEqual(
      { channel: t?.channel, source: t?.source, medium: t?.medium, campaign: t?.campaign, content: t?.content },
      { channel: 'paid_social', source: 'facebook', medium: 'cpc', campaign: 'dec_trials', content: 'video-1' },
    );
  });

  it('treats a gclid without UTMs as Google paid search and keeps the click id case', () => {
    const t = deriveTouch({ ...base, params: { gclid: 'EAIaIQobChMI-AbC' } });
    assert.equal(t?.channel, 'paid_search');
    assert.equal(t?.source, 'google');
    assert.equal(t?.medium, 'cpc');
    assert.equal(t?.gclid, 'EAIaIQobChMI-AbC');
  });

  it('treats a bare fbclid as organic social (Meta tags every outbound link)', () => {
    const t = deriveTouch({ ...base, params: { fbclid: 'IwAR1' }, referrer: 'https://l.instagram.com/' });
    assert.equal(t?.channel, 'organic_social');
    assert.equal(t?.source, 'instagram');
  });

  it('classifies search engines, social sites and other referrers', () => {
    assert.equal(deriveTouch({ ...base, params: {}, referrer: 'https://www.google.co.in/' })?.channel, 'organic_search');
    assert.equal(deriveTouch({ ...base, params: {}, referrer: 'https://www.google.co.in/' })?.source, 'google');
    assert.equal(deriveTouch({ ...base, params: {}, referrer: 'https://t.co/abc' })?.source, 'twitter');
    const r = deriveTouch({ ...base, params: {}, referrer: 'https://www.sportsblog.in/post' });
    assert.equal(r?.channel, 'referral');
    assert.equal(r?.source, 'sportsblog.in');
  });

  it('ignores internal navigation between our own sites', () => {
    assert.equal(deriveTouch({ ...base, params: {}, referrer: 'https://interested.alumniindia.com/pricing' }), null);
    assert.equal(deriveTouch({ ...base, params: {}, referrer: 'http://localhost:3000/' }), null);
  });

  it('records a first direct visit but not repeat direct visits', () => {
    assert.equal(deriveTouch({ ...base, params: {}, isNewVisitor: true })?.channel, 'direct');
    assert.equal(deriveTouch({ ...base, params: {}, isNewVisitor: false }), null);
  });

  it('keeps the short-link code', () => {
    const t = deriveTouch({ ...base, params: { utm_source: 'whatsapp', utm_medium: 'messaging', utm_campaign: 'parents', aci_link: 'parents-1a2b' } });
    assert.equal(t?.linkCode, 'parents-1a2b');
    assert.equal(t?.channel, 'messaging');
  });
});

describe('channelForMedium', () => {
  it('maps common mediums', () => {
    assert.equal(channelForMedium('cpc', 'google'), 'paid_search');
    assert.equal(channelForMedium('cpc', 'instagram'), 'paid_social');
    assert.equal(channelForMedium('paid_social', 'meta'), 'paid_social');
    assert.equal(channelForMedium('email', 'newsletter'), 'email');
    assert.equal(channelForMedium('poster', 'school'), 'campaign');
  });
});

describe('isDuplicateTouch', () => {
  const prev = touch('2026-12-01T10:00:00Z', { channel: 'paid_social', source: 'facebook', medium: 'cpc', campaign: 'x' });
  const next: TouchData = { ...prev };
  it('drops a reload of the same campaign within 30 minutes', () => {
    assert.equal(isDuplicateTouch(prev, next, at('2026-12-01T10:10:00Z')), true);
  });
  it('keeps it after the window, or for a different campaign', () => {
    assert.equal(isDuplicateTouch(prev, next, at('2026-12-01T11:00:00Z')), false);
    assert.equal(isDuplicateTouch(prev, { ...next, campaign: 'y' }, at('2026-12-01T10:10:00Z')), false);
    assert.equal(isDuplicateTouch(null, next, at('2026-12-01T10:10:00Z')), false);
  });
});

describe('attribute', () => {
  const direct = touch('2026-11-01T09:00:00Z', {});
  const ad = touch('2026-11-10T09:00:00Z', { channel: 'paid_search', source: 'google', medium: 'cpc', campaign: 'trials' });
  const blog = touch('2026-11-20T09:00:00Z', { channel: 'referral', source: 'sportsblog.in', medium: 'referral' });
  const laterDirect = touch('2026-11-25T09:00:00Z', {});
  const afterSignup = touch('2026-12-05T09:00:00Z', { channel: 'paid_social', source: 'facebook', medium: 'cpc', campaign: 'late' });
  const signupAt = at('2026-12-01T00:00:00Z');

  it('credits the earliest touch first and the latest non-direct touch last', () => {
    const r = attribute([laterDirect, blog, direct, ad], signupAt);
    assert.equal(r.first, direct);
    assert.equal(r.last, blog);
  });

  it('never credits touches after the conversion', () => {
    const r = attribute([ad, afterSignup], signupAt);
    assert.equal(r.last, ad);
    assert.deepEqual(attribute([afterSignup], signupAt), { first: null, last: null });
  });

  it('falls back to the latest direct touch when there is nothing else', () => {
    const r = attribute([direct, laterDirect], signupAt);
    assert.equal(r.first, direct);
    assert.equal(r.last, laterDirect);
  });

  it('combines touches from several linked visitors (phone + laptop)', () => {
    const phone = touch('2026-11-15T09:00:00Z', { channel: 'paid_social', source: 'instagram', medium: 'cpc', campaign: 'reels' });
    const r = attribute([ad, phone], signupAt);
    assert.equal(r.first, ad);
    assert.equal(r.last, phone);
  });

  it('maps a result onto conversion columns', () => {
    const cols = attributionColumns(attribute([direct, ad], signupAt), true) as Record<string, unknown>;
    assert.equal(cols.ftSource, '(direct)');
    assert.equal(cols.ltSource, 'google');
    assert.equal(cols.ltCampaign, 'trials');
    assert.ok(cols.attributedAt instanceof Date);
    const none = attributionColumns({ first: null, last: null }, false) as Record<string, unknown>;
    assert.equal(none.ltSource, null);
    assert.equal(none.attributedAt, null);
  });
});

describe('buildReport', () => {
  const input = {
    clicks: [{ source: 'facebook', medium: 'cpc', campaign: 'trials', n: 10 }],
    touches: [
      { source: 'facebook', medium: 'cpc', campaign: 'trials', landings: 6, visitorIds: ['a', 'b', 'c', 'd'] },
      { source: 'google', medium: 'cpc', campaign: 'trials', landings: 3, visitorIds: ['c', 'e'] },
    ],
    conversions: [
      { source: 'facebook', medium: 'cpc', campaign: 'trials', type: 'SIGNUP' as const, n: 2, valueMinor: 0 },
      { source: 'google', medium: 'cpc', campaign: 'trials', type: 'APPLICATION_SUBMITTED' as const, n: 1, valueMinor: 0 },
      { source: null, medium: null, campaign: null, type: 'SIGNUP' as const, n: 3, valueMinor: 0 },
      { source: 'facebook', medium: 'cpc', campaign: 'trials', type: 'ADMIN_FEE_PAID' as const, n: 1, valueMinor: 1_200_000 },
    ],
  };

  it('computes per-campaign metrics and conversion rate', () => {
    const rows = buildReport(input, 'source_medium_campaign');
    const fb = rows.find((r) => r.source === 'facebook')!;
    assert.equal(fb.clicks, 10);
    assert.equal(fb.landings, 6);
    assert.equal(fb.visitors, 4);
    assert.equal(fb.signups, 2);
    assert.equal(fb.feesPaid, 1);
    assert.equal(fb.feeValueMinor, 1_200_000);
    assert.equal(fb.conversionRate, 0.5);
    const none = rows.find((r) => r.source === '(none)')!;
    assert.equal(none.signups, 3);
    assert.equal(none.conversionRate, null);
  });

  it('de-duplicates visitors when collapsing to campaign level', () => {
    const rows = buildReport(input, 'campaign');
    const trials = rows.find((r) => r.campaign === 'trials')!;
    assert.equal(trials.visitors, 5); // a b c d e — c visited from both sources
    assert.equal(trials.landings, 9);
    assert.equal(trials.applications, 1);
  });

  it('collapses ungrouped dimensions', () => {
    assert.deepEqual(keyFor({ source: 'x', medium: 'y', campaign: null }, 'source'), { source: 'x', medium: '*', campaign: '*' });
  });
});

describe('helpers', () => {
  it('builds the campaign URL and keeps existing query params', () => {
    const url = buildCampaignUrl(
      { destinationUrl: 'https://interested.alumniindia.com/scholarships?sport=athletics', utmSource: 'facebook', utmMedium: 'cpc', utmCampaign: 'dec', utmContent: null, utmTerm: null },
      'dec-1a2b',
    );
    const u = new URL(url);
    assert.equal(u.searchParams.get('sport'), 'athletics');
    assert.equal(u.searchParams.get('utm_campaign'), 'dec');
    assert.equal(u.searchParams.get('aci_link'), 'dec-1a2b');
    assert.equal(u.searchParams.has('utm_content'), false);
  });

  it('spots bots and link-preview fetchers', () => {
    assert.equal(isBot('facebookexternalhit/1.1'), true);
    assert.equal(isBot('WhatsApp/2.23.20.0 A'), true);
    assert.equal(isBot('Googlebot/2.1'), true);
    assert.equal(isBot(undefined), true);
    assert.equal(isBot('Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 Chrome/131.0 Mobile Safari/537.36'), false);
    assert.equal(isBot('Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) Instagram 350.0'), false);
  });

  it('slugifies campaign names for short codes', () => {
    assert.equal(slugify('Dec Trials — Mumbai!'), 'dec-trials-mumbai');
  });
});
