'use client';
import { SiteTracker } from '@aci/web-shared/tracking';

const SITES = [process.env.NEXT_PUBLIC_PUBLIC_SITE_URL, process.env.NEXT_PUBLIC_STUDENT_APP_URL];

/** First-party page-view / campaign tracking (see packages/web-shared/src/tracking.tsx). */
export function Tracker() {
  return <SiteTracker site="public" siteUrls={SITES} />;
}
