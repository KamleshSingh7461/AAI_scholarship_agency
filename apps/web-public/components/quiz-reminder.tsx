'use client';
import { usePathname } from 'next/navigation';
import { useEffect, useState } from 'react';
import { Icon, shortSport } from './icons';

/**
 * Floating bar for a visitor who finished the /start quiz but has not registered: "your result is waiting".
 * Hidden on /start itself and for the rest of the browser session once closed. On phones it replaces the
 * homepage's own sign-up bar (the homepage leaves that out when a quiz result exists).
 */
export function QuizReminder({ sport, matches, startUrl }: { sport: string; matches: number; startUrl: string }) {
  const pathname = usePathname();
  const [closed, setClosed] = useState(true);
  useEffect(() => setClosed(sessionStorage.getItem('aci_quiz_bar') === 'closed'), []);
  // Not on /start, nor on a scholarship page, which has its own Apply bar.
  if (closed || pathname === startUrl || /^\/scholarships\/[^/]+/.test(pathname)) return null;
  const name = shortSport(sport);
  return (
    <>
      <div className="mobile-cta md:left-auto md:right-6 md:bottom-6 md:w-[26rem]" role="region" aria-label="Your scholarship result">
        <a href={startUrl} className="flex min-w-0 flex-1 items-center gap-3" data-track="reminder: open result">
          <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-brand-600 text-white">
            <Icon name="check-decagram" className="size-6" />
          </span>
          <span className="min-w-0 flex-1">
            <span className="block truncate font-extrabold text-ink">
              {matches ? `Your ${matches} ${name} match${matches === 1 ? ' is' : 'es are'} waiting` : `Your ${name} result is saved`}
            </span>
            <span className="block truncate text-xs text-ink/60">Register free to {matches ? 'see them' : 'be ready when one opens'} · 1 minute</span>
          </span>
          <Icon name="arrow-right" className="size-5 shrink-0 text-brand-600" />
        </a>
        <button
          type="button"
          onClick={() => {
            sessionStorage.setItem('aci_quiz_bar', 'closed');
            setClosed(true);
          }}
          className="grid size-8 shrink-0 place-items-center rounded-full text-lg leading-none text-ink/40 hover:bg-ink/5 hover:text-ink"
          aria-label="Close"
        >
          ×
        </button>
      </div>
      <div className="h-24" aria-hidden />
    </>
  );
}
