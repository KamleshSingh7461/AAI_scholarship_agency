'use client';
import { useSearchParams } from 'next/navigation';
import { Suspense } from 'react';
import { DesktopRedirect } from '@/components/desktop-redirect';

/** Phones/tablets: the app's Member tab (membership and rewards side by side). Desktop: the portal's own pages. */
function Redirect() {
  const tab = useSearchParams().get('tab');
  return <DesktopRedirect to={tab === 'rewards' ? '/rewards' : '/membership'} />;
}

export default function MemberPage() {
  return (
    <Suspense>
      <Redirect />
    </Suspense>
  );
}
