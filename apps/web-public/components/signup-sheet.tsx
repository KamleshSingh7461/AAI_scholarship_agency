'use client';

import { usePathname } from 'next/navigation';
import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { Icon } from './icons';
import { PhoneSignup } from './phone-signup';

const OPEN_EVENT = 'aci:signup';
const CLOSED_KEY = 'aci_signup_sheet';
/** No sheet where it would get in the way: the quiz, contact and the legal pages. */
const QUIET = ['/start', '/contact', '/terms', '/privacy', '/refund-policy', '/delete-account', '/shipping-policy'];
const quietPath = (p: string) => QUIET.some((q) => p === q || p.startsWith(`${q}/`));

/** Opens the sign-up sheet if it is on the page; otherwise the link goes to the sign-up page. */
function openSheet(e: React.MouseEvent) {
  if ((window as { __aciSheet?: boolean }).__aciSheet) {
    e.preventDefault();
    window.dispatchEvent(new Event(OPEN_EVENT));
  }
}

/** A sign-up link that opens the sheet when there is one (and works as a plain link without JavaScript). */
export function SignupButton({ href, className, track, children }: { href: string; className?: string; track: string; children: ReactNode }) {
  return (
    <a href={href} onClick={openSheet} className={className} data-track={track}>
      {children}
    </a>
  );
}

/**
 * Soft sign-up gate: a sheet with the one-field sign-up, after 8 seconds or half a page of scrolling. It can be closed;
 * it stays closed for the rest of the visit (session) and comes back on the next one. Never for signed-in athletes.
 */
export function SignupSheet({
  signupUrl,
  loginUrl,
  partners,
  quiz,
}: {
  signupUrl: string;
  loginUrl: string;
  partners: number;
  quiz: { sport: string; matches: number } | null;
}) {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const panel = useRef<HTMLDivElement>(null);
  // Guides are landing pages from Google, which marks down pages that cover the text with a pop-up: there the sheet opens
  // only on demand (the "Register free" bar and buttons stay).
  const quiet = quietPath(pathname) || pathname === '/guides' || pathname.startsWith('/guides/');

  const close = useCallback(() => {
    setOpen(false);
    try {
      sessionStorage.setItem(CLOSED_KEY, 'closed');
    } catch {
      /* private mode */
    }
  }, []);

  // Buttons elsewhere open it on demand, even after it was closed.
  useEffect(() => {
    (window as { __aciSheet?: boolean }).__aciSheet = true;
    const onOpen = () => setOpen(true);
    window.addEventListener(OPEN_EVENT, onOpen);
    return () => {
      (window as { __aciSheet?: boolean }).__aciSheet = false;
      window.removeEventListener(OPEN_EVENT, onOpen);
    };
  }, []);

  // The automatic opening: once per visit, after 8 s or 50% scroll.
  useEffect(() => {
    if (quiet) return;
    let closed = false;
    try {
      closed = sessionStorage.getItem(CLOSED_KEY) === 'closed';
    } catch {
      /* private mode */
    }
    if (closed) return;
    let done = false;
    const show = () => {
      if (done) return;
      // Not over the homepage card while it is on screen or once the visitor has started it (it is a sign-up
      // already); a later scroll can still open the sheet.
      const hero = document.getElementById('hero-signup');
      if (hero) {
        const r = hero.getBoundingClientRect();
        if (hero.dataset.started === '1' || (r.bottom > 0 && r.top < window.innerHeight)) return;
      }
      done = true;
      // Not over a number someone is typing into a sign-up form already.
      const el = document.activeElement;
      if (el instanceof HTMLInputElement && el.type === 'tel') return;
      setOpen(true);
    };
    const t = window.setTimeout(show, 8000);
    const onScroll = () => {
      const max = document.documentElement.scrollHeight - window.innerHeight;
      if (max > 0 && window.scrollY / max >= 0.5) show();
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => {
      window.clearTimeout(t);
      window.removeEventListener('scroll', onScroll);
    };
  }, [quiet, pathname]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && close();
    window.addEventListener('keydown', onKey);
    const overflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      window.removeEventListener('keydown', onKey);
      document.body.style.overflow = overflow;
    };
  }, [open, close]);

  if (!open) return null;
  const sport = quiz?.sport.replace(/\s*\(.*\)\s*$/, '');
  const title = quiz ? (quiz.matches ? `Your ${quiz.matches} ${sport} match${quiz.matches === 1 ? ' is' : 'es are'} waiting` : `Be first for ${sport} scholarships`) : 'See the scholarships you can get';

  return (
    <div className="fixed inset-0 z-[60] flex items-end justify-center md:items-center md:p-6" role="dialog" aria-modal="true" aria-labelledby="signup-sheet-title">
      <button type="button" aria-label="Close" onClick={close} className="sheet-fade absolute inset-0 cursor-default bg-ink/60 backdrop-blur-[2px]" />
      <div
        ref={panel}
        className="sheet-up relative max-h-[92vh] w-full overflow-y-auto rounded-t-[28px] bg-paper px-5 pb-[calc(1.5rem+env(safe-area-inset-bottom))] pt-3 shadow-2xl md:max-w-[30rem] md:rounded-[28px] md:px-8 md:pb-8 md:pt-8"
      >
        <span className="mx-auto mb-4 block h-1.5 w-12 rounded-full bg-ink/15 md:hidden" aria-hidden />
        <button
          type="button"
          onClick={close}
          className="absolute right-3 top-3 grid size-10 place-items-center rounded-full text-2xl leading-none text-ink/50 hover:bg-ink/5 hover:text-ink"
          aria-label="Close"
        >
          ×
        </button>
        <p className="app-kicker text-brand-600">Free · 1 minute</p>
        <h2 id="signup-sheet-title" className="mt-2 text-balance pr-8 text-[1.7rem] font-extrabold leading-[1.1] tracking-[-0.03em]">
          {title}
        </h2>
        <ul className="mt-4 space-y-2 text-[15px] text-ink/75">
          {[partners ? `Up to 100% scholarships at ${partners} universities` : 'Up to 100% scholarships at universities across India', 'Free to register and apply', 'Pay only if a university selects you'].map((t) => (
            <li key={t} className="flex items-center gap-2.5">
              <Icon name="check-decagram" className="size-5 shrink-0 text-accent-600" />
              {t}
            </li>
          ))}
        </ul>
        <div className="mt-5">
          <PhoneSignup signupUrl={signupUrl} source="sheet" label="Register free" stacked autoFocus={false} />
        </div>
        <div className="mt-4 flex items-center justify-between gap-3 text-sm">
          <a href={loginUrl} className="font-semibold text-ink/70 underline-offset-4 hover:underline">
            Already registered? Log in
          </a>
          <button type="button" onClick={close} className="font-semibold text-ink/50 hover:text-ink">
            Maybe later
          </button>
        </div>
      </div>
    </div>
  );
}

/** The site-wide bar (phones and tablets), except where a page has its own (scholarship pages: Apply) or none fits. */
export function SiteSignupBar({ href, partners }: { href: string; partners: number }) {
  const pathname = usePathname();
  if (quietPath(pathname) || /^\/scholarships\/[^/]+/.test(pathname)) return null;
  // On the homepage it waits until the hero's own sign-up form has scrolled away.
  return <SignupBar key={pathname} href={href} watch="hero-signup" partners={partners} />;
}

/**
 * Phones and tablets: a "Register free" bar at the bottom once the hero's sign-up form has scrolled away
 * (hidden while it is on screen, so there are never two sign-up buttons in view).
 */
export function SignupBar({ href, watch, partners }: { href: string; watch: string; partners: number }) {
  const [show, setShow] = useState(false);
  useEffect(() => {
    const el = document.getElementById(watch);
    if (!el) {
      setShow(true);
      return;
    }
    const io = new IntersectionObserver(([e]) => setShow(!e.isIntersecting));
    io.observe(el);
    return () => io.disconnect();
  }, [watch]);
  return (
    <>
      <SignupButton
        href={href}
        track="phone bar"
        className={`mobile-cta !animate-none transition-[transform,opacity] duration-300 lg:hidden md:left-1/2 md:right-auto md:w-[34rem] md:-translate-x-1/2 ${
          show ? 'translate-y-0 opacity-100' : 'pointer-events-none translate-y-6 opacity-0'
        }`}
      >
        <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-brand-600 text-white">
          <Icon name="whatsapp" className="size-6" />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block truncate font-extrabold text-ink">Register free · 1 minute</span>
          <span className="block truncate text-xs text-ink/60">Up to 100% scholarship · {partners ? `${partners} universities` : 'free to apply'}</span>
        </span>
        <span className="rounded-lg bg-ink px-3 py-2 text-sm font-bold text-chalk">Start</span>
      </SignupButton>
      <div className="h-24 lg:hidden" aria-hidden />
    </>
  );
}
