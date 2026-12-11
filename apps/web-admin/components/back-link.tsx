'use client';
import Link from 'next/link';
import { useEffect, useState, type ReactNode } from 'react';
import { lastListUrl } from '@/lib/url-state';

/** "← List" link on a record page that returns to the list as it was left (same tab, filters, search and page). */
export function BackLink({ to, children }: { to: string; children: ReactNode }) {
  const [href, setHref] = useState(to);
  useEffect(() => setHref(lastListUrl(to)), [to]);
  return (
    <Link href={href} className="eyebrow link-grow inline-block text-slate-600 hover:text-ink">
      {children}
    </Link>
  );
}
