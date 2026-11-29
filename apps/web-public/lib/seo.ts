import { COMPANY } from '@aci/web-shared';

/** Public site origin, e.g. https://interested.alumniindia.com (no trailing slash). */
export const SITE_URL = (process.env.NEXT_PUBLIC_PUBLIC_SITE_URL ?? 'http://localhost:3000').replace(/\/$/, '');

export const SITE_NAME = 'Alumni Connect India';

export const DEFAULT_DESCRIPTION =
  'Sports scholarships for student-athletes in India. Create a free athlete profile, apply to athletic scholarships at partner universities like Lovely Professional University, and track your application online.';

export const KEYWORDS = [
  'sports scholarship India',
  'athletic scholarship',
  'sports quota admission',
  'scholarship for athletes',
  'university sports scholarship',
  'student athlete scholarship India',
  'LPU sports scholarship',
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
    url: SITE_URL,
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
    name: SITE_NAME,
    url: SITE_URL,
    inLanguage: 'en-IN',
    publisher: { '@id': `${SITE_URL}/#organization` },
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

/** IndexNow key (public by design: served at /<key>.txt so Bing, Yandex and others accept our "page changed" pings). */
export const INDEXNOW_KEY = '58f259209284add7d34a3e8d02aed151';
