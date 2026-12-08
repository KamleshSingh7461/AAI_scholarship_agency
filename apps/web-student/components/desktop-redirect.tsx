'use client';
import { useRouter } from 'next/navigation';
import { useEffect } from 'react';
import { PageLoader } from '@aci/web-shared/ui';

const PUBLIC_SITE = (process.env.NEXT_PUBLIC_PUBLIC_SITE_URL ?? 'http://localhost:3000').replace(/\/$/, '');

/**
 * Pages that exist for the app screens on phones and tablets (the app's universities, apply, profile steps…). On a
 * desktop the portal has these elsewhere: send the visitor there. `site: true` means the public website.
 */
export function DesktopRedirect({ to, site }: { to: string; site?: boolean }) {
  const router = useRouter();
  useEffect(() => {
    if (site) window.location.replace(`${PUBLIC_SITE}${to}`);
    else router.replace(to);
  }, [router, to, site]);
  return <PageLoader />;
}
