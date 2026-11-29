import type { MetadataRoute } from 'next';

/** Private portal: keep every page out of search engines (pages also send noindex). */
export default function robots(): MetadataRoute.Robots {
  return { rules: [{ userAgent: '*', disallow: '/' }] };
}
