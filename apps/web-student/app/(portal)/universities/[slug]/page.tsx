'use client';
import { useParams } from 'next/navigation';
import { DesktopRedirect } from '@/components/desktop-redirect';

/** Phones/tablets: the app's university page. Desktop: where that university can be applied to. */
export default function UniversityPage() {
  const { slug } = useParams<{ slug: string }>();
  return <DesktopRedirect to={`/universities/${encodeURIComponent(slug)}/apply`} />;
}
