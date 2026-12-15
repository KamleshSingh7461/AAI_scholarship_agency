import type { MetadataRoute } from 'next';
import { publicApi, type CatalogProgram, type CatalogUniversity } from '@/lib/api';
import { SITE_URL } from '@/lib/seo';
import { GUIDES } from '@/lib/guides';
import { hiddenGuideSlugs } from '@/lib/guide-gate';

// Built on request (the API is not reachable while the image is built), refreshed hourly.
export const dynamic = 'force-dynamic';

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  // No lastModified here: these pages do not record when they last changed, and search engines ignore dates that always say "now".
  const page = (path: string, priority: number, changeFrequency: MetadataRoute.Sitemap[number]['changeFrequency']) => ({
    url: `${SITE_URL}${path}`,
    changeFrequency,
    priority,
  });

  const [programs, universities, hiddenGuides] = await Promise.all([
    publicApi<{ items: CatalogProgram[] }>('/catalog/programs?pageSize=100', 3600),
    publicApi<CatalogUniversity[]>('/catalog/universities', 3600),
    hiddenGuideSlugs(),
  ]);

  return [
    page('/', 1, 'daily'),
    page('/start', 0.9, 'daily'),
    page('/scholarships', 0.9, 'daily'),
    page('/universities', 0.9, 'weekly'),
    page('/guides', 0.8, 'weekly'),
    ...GUIDES.filter((g) => !hiddenGuides.has(g.slug)).map((g) => ({ url: `${SITE_URL}/guides/${g.slug}`, lastModified: new Date(g.updated), changeFrequency: 'monthly' as const, priority: 0.7 })),
    page('/pricing', 0.7, 'monthly'),
    page('/about', 0.6, 'monthly'),
    page('/contact', 0.6, 'monthly'),
    ...(universities ?? []).map((u) => page(`/universities/${u.slug}`, 0.8, 'weekly')),
    ...(programs?.items ?? []).map((p) => page(`/scholarships/${p.slug}`, 0.8, 'weekly')),
    page('/terms', 0.3, 'yearly'),
    page('/privacy', 0.3, 'yearly'),
    page('/refund-policy', 0.3, 'yearly'),
    page('/delete-account', 0.2, 'yearly'),
    page('/shipping-policy', 0.3, 'yearly'),
  ];
}
