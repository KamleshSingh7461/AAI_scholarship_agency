'use client';
import { useAuth } from '@aci/web-shared/auth';
import { SiteTracker, useIdentifyVisitor } from '@aci/web-shared/tracking';

const SITES = [process.env.NEXT_PUBLIC_PUBLIC_SITE_URL, process.env.NEXT_PUBLIC_STUDENT_APP_URL];

/** Page views on the portal, and links the visitor to the athlete after sign-in (campaign credit for signups). */
export function Tracker() {
  const { user } = useAuth();
  useIdentifyVisitor(user);
  return <SiteTracker site="portal" siteUrls={SITES} />;
}
