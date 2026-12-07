'use client';
import { useParams } from 'next/navigation';
import { DesktopRedirect } from '@/components/desktop-redirect';

/** Phones/tablets: the app's university page. Desktop: the public website's. */
export default function UniversityPage() {
  const { slug } = useParams<{ slug: string }>();
  return <DesktopRedirect to={`/universities/${slug}`} site />;
}
