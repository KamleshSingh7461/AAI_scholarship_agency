'use client';
import { useParams } from 'next/navigation';
import { DesktopRedirect } from '@/components/desktop-redirect';

/** Phones/tablets: the app's apply screen. Desktop: applying happens on the scholarship page. */
export default function ApplyPage() {
  const { programId } = useParams<{ programId: string }>();
  return <DesktopRedirect to={`/programs/${programId}`} />;
}
