'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, useState } from 'react';

export function MobileNav({ nav, loginUrl, signupUrl, dashboardUrl }: { nav: { href: string; label: string }[]; loginUrl: string; signupUrl: string; dashboardUrl?: string }) {
  const [open, setOpen] = useState(false);
  const pathname = usePathname();

  useEffect(() => setOpen(false), [pathname]);
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false);
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open]);

  return (
    <div className="lg:hidden">
      <button
        type="button"
        className="eyebrow flex h-11 items-center gap-2 rounded-[4px] border border-ink px-4 font-semibold"
        aria-expanded={open}
        aria-controls="mobile-menu"
        onClick={() => setOpen((o) => !o)}
      >
        {open ? 'Close' : 'Menu'}
      </button>
      {open && (
        <div
          id="mobile-menu"
          className="absolute inset-x-0 top-full max-h-[calc(100dvh-4rem)] overflow-y-auto border-b border-ink/15 bg-paper px-4 pb-8 pt-4 shadow-[0_24px_40px_-24px_rgb(18_17_16/0.4)] sm:px-6"
        >
          {dashboardUrl ? (
            <a href={dashboardUrl} className="btn btn-sm btn-ink w-full">My dashboard →</a>
          ) : (
            <a href={signupUrl} className="flex items-center gap-3 rounded-2xl bg-brand-600 p-4 text-white" data-track="menu: register">
              <span className="min-w-0 flex-1">
                <span className="block text-lg font-extrabold">Register free</span>
                <span className="block text-sm text-white/80">Mobile number + code · 1 minute</span>
              </span>
              <span className="text-xl" aria-hidden>→</span>
            </a>
          )}
          <nav aria-label="Mobile" className="mt-2 flex flex-col sm:grid sm:grid-cols-2 sm:gap-x-8">
            {nav.map((n, i) => (
              <Link key={n.href} href={n.href} onClick={() => setOpen(false)} className="display flex items-baseline justify-between border-b border-ink/10 py-3.5 text-4xl">
                {n.label}
                <span className="eyebrow text-ink/40">0{i + 1}</span>
              </Link>
            ))}
          </nav>
          {!dashboardUrl && (
            <a href={loginUrl} className="mt-5 block text-center font-semibold text-ink/70">
              Already registered? <span className="text-ink underline underline-offset-4">Log in</span>
            </a>
          )}
        </div>
      )}
    </div>
  );
}
