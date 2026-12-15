import type { Metadata } from 'next';
import { COMPANY } from '@aci/web-shared';

/** Public site origin, e.g. https://interested.alumniindia.com (no trailing slash). */
export const SITE_URL = (process.env.NEXT_PUBLIC_PUBLIC_SITE_URL ?? 'http://localhost:3000').replace(/\/$/, '');

export const SITE_NAME = 'Alumni Connect India';

/** Only claims the site can show: free to apply, fee only if selected (see /pricing), SGFI support (homepage). */
export const DEFAULT_DESCRIPTION =
  'Sports scholarships at Indian universities for student-athletes. Build a free athlete card, apply free, pay only if a university selects you. Supported by SGFI.';

export const KEYWORDS = [
  'sports scholarship India',
  'athletic scholarship',
  'sports quota admission',
  'scholarship for athletes',
  'university sports scholarship',
  'student athlete scholarship India',
  'sports scholarship for school athletes',
  'SGFI',
  'Alumni Connect India',
];

/** Absolute URL for a path or an already-absolute URL. */
export const abs = (u: string) => (/^https?:\/\//.test(u) ? u : `${SITE_URL}${u.startsWith('/') ? '' : '/'}${u}`);

/** The company as a schema.org Organization (used site-wide). */
export function organizationLd() {
  return {
    '@context': 'https://schema.org',
    '@type': 'Organization',
    '@id': `${SITE_URL}/#organization`,
    name: SITE_NAME,
    legalName: COMPANY.legalName,
    description: 'Helps student-athletes in India apply for sports scholarships at partner universities. Supported by the School Games Federation of India (SGFI).',
    url: SITE_URL,
    // The company's main website: tells search engines both sites belong to the same organisation.
    sameAs: ['https://www.alumniindia.com/'],
    foundingDate: '2025-06-06',
    logo: abs('/logo.png'),
    email: COMPANY.email,
    ...(COMPANY.phone ? { telephone: COMPANY.phone.replace(/\s/g, '') } : {}),
    taxID: COMPANY.gstin,
    address: {
      '@type': 'PostalAddress',
      streetAddress: `${COMPANY.addressLines[0]}, ${COMPANY.addressLines[1]}`,
      addressLocality: 'Mumbai',
      addressRegion: 'Maharashtra',
      postalCode: '400101',
      addressCountry: 'IN',
    },
    contactPoint: {
      '@type': 'ContactPoint',
      contactType: 'customer support',
      email: COMPANY.email,
      ...(COMPANY.phone ? { telephone: COMPANY.phone.replace(/\s/g, '') } : {}),
      areaServed: 'IN',
      availableLanguage: ['English', 'Hindi'],
    },
  };
}

export function websiteLd() {
  return {
    '@context': 'https://schema.org',
    '@type': 'WebSite',
    '@id': `${SITE_URL}/#website`,
    // Google reads the site name shown above each result from here (homepage); the domain is its suggested fallback.
    name: SITE_NAME,
    alternateName: new URL(SITE_URL).hostname,
    url: `${SITE_URL}/`,
    inLanguage: 'en-IN',
    publisher: { '@id': `${SITE_URL}/#organization` },
    // Search lands on the scholarships list, which filters by ?q=.
    potentialAction: {
      '@type': 'SearchAction',
      target: { '@type': 'EntryPoint', urlTemplate: `${SITE_URL}/scholarships?q={search_term_string}` },
      'query-input': 'required name=search_term_string',
    },
  };
}

export function breadcrumbLd(items: { name: string; path: string }[]) {
  return {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: items.map((it, i) => ({ '@type': 'ListItem', position: i + 1, name: it.name, item: abs(it.path) })),
  };
}

/** Branded share image (app/opengraph-image.png). Pages that set their own openGraph must include it explicitly. */
export const OG_IMAGE = { url: '/opengraph-image.png', width: 1200, height: 630, alt: 'Alumni Connect India — sports scholarships for India’s student-athletes' };

/**
 * Per-page metadata: title, description, canonical, Open Graph and Twitter card from one place, so no page inherits another page's
 * share title or canonical. `absoluteTitle` skips the "| Alumni Connect India" template (the homepage already names the brand).
 */
export function pageMetadata(opts: {
  title: string;
  description: string;
  path: string;
  absoluteTitle?: boolean;
  images?: { url: string; width?: number; height?: number; alt?: string }[];
  type?: 'website' | 'article';
  robots?: Metadata['robots'];
  openGraph?: Record<string, unknown>;
}): Metadata {
  const images = opts.images ?? [OG_IMAGE];
  const shareTitle = opts.title;
  return {
    title: opts.absoluteTitle ? { absolute: opts.title } : opts.title,
    description: opts.description,
    alternates: { canonical: opts.path },
    ...(opts.robots ? { robots: opts.robots } : {}),
    openGraph: {
      type: opts.type ?? 'website',
      locale: 'en_IN',
      siteName: SITE_NAME,
      url: opts.path,
      title: shareTitle,
      description: opts.description,
      images,
      ...(opts.openGraph ?? {}),
    },
    twitter: { card: 'summary_large_image', title: shareTitle, description: opts.description, images: images.map((i) => i.url) },
  };
}

/** IndexNow key (public by design: served at /<key>.txt so Bing, Yandex and others accept our "page changed" pings). */
export const INDEXNOW_KEY = '58f259209284add7d34a3e8d02aed151';
