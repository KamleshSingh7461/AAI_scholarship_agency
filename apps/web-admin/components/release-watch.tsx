'use client';
import { usePathname } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';

const EVERY = 5 * 60_000;

/**
 * Keeps an open tab on the live release. A tab keeps running the code it loaded, so after a deploy it could still
 * save the old way (as happened with removing a university cover photo). It checks /version every few minutes and
 * when the tab comes back into view; once a newer release is live it shows a bar to reload, and reloads by itself on
 * the next move to another page, never in the middle of what is being typed. The first answer is the release this
 * tab was loaded with; any later different answer means a new release is live.
 */
export function ReleaseWatch() {
  const pathname = usePathname();
  const [stale, setStale] = useState(false);
  const first = useRef(pathname);

  useEffect(() => {
    let mine: string | null = null;
    let busy = false;
    const check = async (first = false) => {
      if (busy || (!first && document.visibilityState !== 'visible')) return;
      busy = true;
      try {
        const r = await fetch('/version', { cache: 'no-store' });
        if (r.ok) {
          const { release } = (await r.json()) as { release?: string };
          if (release && mine === null) mine = release;
          else if (release && release !== mine) setStale(true);
        }
      } catch {
        /* offline or restarting: try again later */
      } finally {
        busy = false;
      }
    };
    const t = setInterval(check, EVERY);
    const onShow = () => document.visibilityState === 'visible' && void check();
    document.addEventListener('visibilitychange', onShow);
    window.addEventListener('focus', onShow);
    void check(true);
    return () => {
      clearInterval(t);
      document.removeEventListener('visibilitychange', onShow);
      window.removeEventListener('focus', onShow);
    };
  }, []);

  // Moving to another page is a safe moment: load it fresh with the new release.
  useEffect(() => {
    if (pathname === first.current) return;
    first.current = pathname;
    if (stale) window.location.reload();
  }, [pathname, stale]);

  if (!stale) return null;
  return (
    <div role="status" className="fixed inset-x-0 bottom-4 z-[100] flex justify-center px-4">
      <div className="flex items-center gap-4 rounded-xl bg-ink px-4 py-3 text-sm text-paper shadow-xl ring-1 ring-white/10">
        <span>The staff portal has been updated. Reload to use the latest version.</span>
        <button type="button" onClick={() => window.location.reload()} className="rounded-lg bg-white px-3 py-1.5 font-semibold text-ink hover:bg-slate-100">
          Reload
        </button>
      </div>
    </div>
  );
}
