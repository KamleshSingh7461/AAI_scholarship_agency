'use client';
import Image from 'next/image';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, useState } from 'react';

export interface ScoreMessage {
  text: string;
  /** Shows the SGFI seal before the text. */
  sgfi?: boolean;
}

interface Props {
  nav: { href: string; label: string }[];
  messages: ScoreMessage[];
  loginUrl: string;
  signupUrl: string;
  dashboardUrl?: string;
  phone: string;
}

/**
 * The site header: one floating glass capsule instead of a ticker, a header row and a band.
 *  - Phones: the ACI mark, a stadium "scoreboard" whose message flips like a split-flap board, and a menu button
 *    whose lines morph into a cross. Desktop: wordmark, links, the scoreboard (2xl), Log in and Register free.
 *  - Dark glass over a page's dark photo hero (an element with data-dark-hero), light glass once the page scrolls.
 *  - The menu is a full-screen red panel with the links sliding in one after another.
 */
/** "Scholarships" also covers the universities list, which is its other half. */
const isActive = (pathname: string, href: string) => pathname.startsWith(href) || (href === '/scholarships' && pathname.startsWith('/universities'));

export function SiteHeader({ nav, messages, loginUrl, signupUrl, dashboardUrl, phone }: Props) {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const [darkHero, setDarkHero] = useState(false);

  useEffect(() => {
    setOpen(false);
    setDarkHero(!!document.querySelector('[data-dark-hero]'));
  }, [pathname]);
  useEffect(() => {
    const on = () => setScrolled(window.scrollY > 24);
    on();
    window.addEventListener('scroll', on, { passive: true });
    return () => window.removeEventListener('scroll', on);
  }, []);
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false);
    window.addEventListener('keydown', onKey);
    const overflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      window.removeEventListener('keydown', onKey);
      document.body.style.overflow = overflow;
    };
  }, [open]);

  const dark = darkHero && !scrolled && !open;
  const tel = `tel:${phone.replace(/[^\d+]/g, '')}`;

  return (
    <>
      <div className="sticky top-0 z-40 h-[68px] px-3 pt-2.5 sm:px-5 lg:h-[84px] lg:px-6 lg:pt-3">
        <div
          className={`foil-ring mx-auto flex h-14 max-w-7xl items-center gap-2 rounded-full pl-2 pr-1.5 backdrop-blur-xl transition-[background-color,box-shadow,color] duration-300 lg:h-[60px] lg:gap-6 lg:pl-5 lg:pr-2 ${
            dark ? 'bg-ink/75 text-chalk' : 'bg-chalk/90 text-ink shadow-[0_10px_30px_-18px_rgb(18_17_16/0.45)]'
          }`}
        >
          {/* Phones: the mark. Desktop: the wordmark. */}
          <Link href="/" aria-label="Alumni Connect India home" className="shrink-0">
            <Image src="/icon.png" alt="" width={40} height={40} className="size-10 rounded-[12px] lg:hidden" priority />
            <Image src={dark ? '/wordmark-white.png' : '/wordmark.png'} alt="Alumni Connect India" width={1200} height={271} className="hidden h-9 w-auto lg:block" priority />
          </Link>

          <Scoreboard messages={messages} dark={dark} className="min-w-0 flex-1 lg:hidden" />

          <nav className="eyebrow hidden items-center gap-7 text-[0.72rem] lg:flex" aria-label="Main">
            {nav.map((n) => (
              <Link key={n.href} href={n.href} className={`link-grow ${isActive(pathname, n.href) ? '' : 'opacity-75 hover:opacity-100'}`}>
                {n.label}
              </Link>
            ))}
          </nav>
          <Scoreboard messages={messages} dark={dark} className="ml-auto hidden w-[260px] 2xl:flex" />
          <div className="ml-auto hidden items-center gap-4 whitespace-nowrap lg:flex 2xl:ml-0">
            {dashboardUrl ? (
              <a href={dashboardUrl} className="flex h-11 items-center rounded-full bg-brand-600 px-5 text-sm font-extrabold text-white hover:bg-brand-700">
                My dashboard →
              </a>
            ) : (
              <>
                <a href={loginUrl} className="text-sm font-bold opacity-80 hover:opacity-100">
                  Log in
                </a>
                <a href={signupUrl} data-track="header: register" className="flex h-11 items-center rounded-full bg-brand-600 px-5 text-sm font-extrabold text-white hover:bg-brand-700">
                  Register free →
                </a>
              </>
            )}
          </div>

          {/* Signed in (phones): the dashboard one tap away. */}
          {dashboardUrl && !open && (
            <a href={dashboardUrl} aria-label="My dashboard" className="grid size-11 shrink-0 place-items-center rounded-full bg-brand-600 text-white lg:hidden">
              <svg viewBox="0 0 24 24" className="size-5" fill="currentColor" aria-hidden>
                <path d="M12 4a4 4 0 1 1 0 8 4 4 0 0 1 0-8m0 10c4.42 0 8 1.79 8 4v2H4v-2c0-2.21 3.58-4 8-4" />
              </svg>
            </a>
          )}
          <MenuButton open={open} dark={dark} onClick={() => setOpen((o) => !o)} />
        </div>
      </div>

      {open && <Menu nav={nav} pathname={pathname} loginUrl={loginUrl} signupUrl={signupUrl} dashboardUrl={dashboardUrl} tel={tel} phone={phone} onClose={() => setOpen(false)} />}
    </>
  );
}

/** A soft "now showing" pill: a live dot and one message at a time, gliding up into place. */
function Scoreboard({ messages, dark, className }: { messages: ScoreMessage[]; dark: boolean; className: string }) {
  const [i, setI] = useState(0);
  useEffect(() => {
    if (messages.length < 2) return;
    const t = window.setInterval(() => setI((n) => (n + 1) % messages.length), 3200);
    return () => window.clearInterval(t);
  }, [messages.length]);
  const m = messages[i] ?? messages[0];
  if (!m) return null;
  return (
    <div
      className={`flex h-10 items-center gap-2.5 rounded-full px-3.5 ${dark ? 'bg-white/[0.12] text-chalk' : 'bg-ink/[0.045] text-ink/85'} ${className}`}
      role="status"
      aria-live="off"
      aria-label={messages.map((x) => x.text).join('. ')}
    >
      <span className="live-dot shrink-0" aria-hidden />
      <span className="score-window relative min-w-0 flex-1 overflow-hidden" aria-hidden>
        <span key={i} className="score-flap flex items-center gap-2 truncate text-[0.82rem] font-semibold">
          {m.sgfi && <Image src="/sgfi-logo.jpg" alt="" width={18} height={18} className="size-[18px] shrink-0 rounded-full" />}
          <span className="truncate">{m.text}</span>
        </span>
      </span>
    </div>
  );
}

/** Two lines that morph into a cross. */
function MenuButton({ open, dark, onClick }: { open: boolean; dark: boolean; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-expanded={open}
      aria-controls="site-menu"
      aria-label={open ? 'Close menu' : 'Open menu'}
      className={`relative grid size-11 shrink-0 place-items-center rounded-full transition-colors lg:hidden ${
        open ? 'bg-chalk text-brand-700' : dark ? 'bg-white/15 text-chalk' : 'bg-ink text-chalk'
      }`}
    >
      <span className={`absolute h-[2px] w-[18px] rounded-full bg-current transition-transform duration-300 ${open ? 'rotate-45' : '-translate-y-[4px]'}`} />
      <span className={`absolute h-[2px] rounded-full bg-current transition-all duration-300 ${open ? 'w-[18px] -rotate-45' : 'w-[12px] translate-x-[3px] translate-y-[4px]'}`} />
    </button>
  );
}

/** Full-screen red menu: the links slide in one after another, then sign-up, log-in and a call button. */
function Menu({
  nav,
  pathname,
  loginUrl,
  signupUrl,
  dashboardUrl,
  tel,
  phone,
  onClose,
}: {
  nav: { href: string; label: string }[];
  pathname: string;
  loginUrl: string;
  signupUrl: string;
  dashboardUrl?: string;
  tel: string;
  phone: string;
  onClose: () => void;
}) {
  return (
    <div id="site-menu" role="dialog" aria-modal="true" aria-label="Menu" className="menu-panel fixed inset-0 z-30 overflow-y-auto bg-crimson text-chalk lg:hidden">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src="/hero-campus.jpg" alt="" className="pointer-events-none absolute inset-x-0 top-0 h-72 w-full object-cover opacity-25" />
      <div className="absolute inset-x-0 top-0 h-72 bg-gradient-to-b from-transparent to-crimson" aria-hidden />
      <div className="relative px-5 pb-10 pt-[88px]">
        <nav aria-label="Mobile">
          {nav.map((n, i) => (
            <Link
              key={n.href}
              href={n.href}
              onClick={onClose}
              className="menu-item flex items-baseline justify-between border-b border-white/15 py-3"
              style={{ animationDelay: `${60 + i * 45}ms` }}
            >
              <span className={`text-[2.6rem] font-black uppercase leading-none [font-stretch:68%] ${isActive(pathname, n.href) ? 'text-gold' : ''}`}>{n.label}</span>
              <span className="font-mono text-xs text-white/50">0{i + 1}</span>
            </Link>
          ))}
        </nav>

        <div className="menu-item mt-6" style={{ animationDelay: `${60 + nav.length * 45}ms` }}>
          {dashboardUrl ? (
            <a href={dashboardUrl} className="flex h-14 items-center justify-center rounded-2xl bg-chalk text-lg font-extrabold text-brand-700">
              My dashboard →
            </a>
          ) : (
            <>
              <a href={signupUrl} data-track="menu: register" className="flex items-center gap-3 rounded-2xl bg-chalk p-4 text-ink">
                <span className="min-w-0 flex-1">
                  <span className="block text-lg font-extrabold">Register free</span>
                  <span className="block text-sm text-ink/60">Mobile number + code · 1 minute</span>
                </span>
                <span className="grid size-10 place-items-center rounded-full bg-brand-600 text-white" aria-hidden>
                  →
                </span>
              </a>
              <a href={loginUrl} className="mt-4 block text-center font-semibold text-white/80">
                Already registered? <span className="text-white underline underline-offset-4">Log in</span>
              </a>
            </>
          )}
          <a href={tel} className="mt-5 flex h-12 items-center justify-center gap-2 rounded-2xl border border-white/30 font-bold">
            Call {phone} · Mon–Sat
          </a>
          <p className="mt-6 flex items-center justify-center gap-2 text-sm text-white/70">
            <Image src="/sgfi-logo.jpg" alt="" width={22} height={22} className="size-[22px] rounded-full" />
            Supported by the School Games Federation of India
          </p>
        </div>
      </div>
    </div>
  );
}
