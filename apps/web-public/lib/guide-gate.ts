import { publicApi, type CatalogUniversity } from '@/lib/api';
import { GUIDES, type Guide } from '@/lib/guides';

/** The catalogue university a university guide is about (matched on slug prefix or short name), if it is listed. */
export function guideUniversity(g: Guide, universities: CatalogUniversity[]): CatalogUniversity | null {
  if (!g.liveUniversity) return null;
  const m = g.liveUniversity.match.toLowerCase();
  return universities.find((u) => u.slug.toLowerCase().startsWith(m) || u.shortName?.toLowerCase() === m) ?? null;
}

/**
 * Slugs of guides about one university that is not in the public catalogue right now. Such a guide calls the university a
 * partner, so until the university is listed it stays out of search (noindex), the sitemap and the guides list.
 * If the catalogue cannot be reached, nothing is hidden (a failed fetch must not drop pages from the sitemap).
 */
export async function hiddenGuideSlugs(): Promise<Set<string>> {
  const universities = await publicApi<CatalogUniversity[]>('/catalog/universities', 300);
  if (!universities) return new Set();
  return new Set(GUIDES.filter((g) => g.liveUniversity && !guideUniversity(g, universities)).map((g) => g.slug));
}
