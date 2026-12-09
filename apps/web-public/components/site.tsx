import Image from 'next/image';
import Link from 'next/link';
import type { ReactNode } from 'react';
import { COMPANY } from '@aci/web-shared';
import { athleteSignedIn, inr, publicApi, STUDENT_APP_URL, type CatalogProgram, type CatalogStats } from '@/lib/api';
import { MobileNav } from './mobile-nav';

export const NAV = [
  { href: '/scholarships', label: 'Scholarships' },
  { href: '/universities', label: 'Universities' },
  { href: '/guides', label: 'Guides' },
  { href: '/pricing', label: 'Pricing' },
  { href: '/about', label: 'About' },
  { href: '/contact', label: 'Contact' },
];

export const SIGNUP_URL = `${STUDENT_APP_URL}/login?signup=1`;
/** The "find my scholarship" quiz: where ads and the main buttons should send first-time visitors. */
export const START_URL = '/start';
/** The intake athletes register for now. Move it on each year once that year's admissions close (about August). */
export const INTAKE = '2027–28';

/**
 * "12 partner universities", or just "partner universities" while none is listed online. The count is always the live
 * catalogue's, so the site never claims a number a visitor cannot see on /universities.
 */
export function partnersPhrase(count: number | null | undefined) {
  const n = count ?? 0;
  return n > 0 ? `${n} partner ${n === 1 ? 'university' : 'universities'}` : 'partner universities';
}
export const LOGIN_URL = `${STUDENT_APP_URL}/login`;
export const DASHBOARD_URL = `${STUDENT_APP_URL}/`;

export function Logo({ light = false, className = 'h-10' }: { light?: boolean; className?: string }) {
  return (
    <Link href="/" className="inline-flex shrink-0" aria-label="Alumni Connect India home">
      <Image
        src="/wordmark.png"
        alt="Alumni Connect India Private Limited"
        width={983}
        height={285}
        className={`${className} w-auto ${light ? 'invert' : ''}`}
        priority
      />
    </Link>
  );
}

export async function Header() {
  const [stats, signedIn] = await Promise.all([publicApi<CatalogStats>('/catalog/stats'), athleteSignedIn()]);
  const ticker = [
    `Now registering for ${INTAKE}`,
    'Up to 100% sports scholarship',
    ...(stats?.universities ? [partnersPhrase(stats.universities)] : []),
    'Free to register and apply',
    ...(stats && stats.openPrograms > 0
      ? [
          `${stats.openPrograms} program${stats.openPrograms === 1 ? '' : 's'} taking applications`,
          `${stats.seatsLeft} seats left`,
        ]
      : []),
    'Log in with a WhatsApp or SMS code',
    'Pay only if you are selected',
  ];
  const run = (hidden: boolean) => (
    <span className="flex shrink-0 items-center" aria-hidden={hidden || undefined}>
      {ticker.map((t) => (
        <span key={t} className="flex items-center">
          <span className="px-6">{t}</span>
          <span className="text-chalk/45">/</span>
        </span>
      ))}
    </span>
  );

  return (
    <>
      <div className="ticker eyebrow bg-brand-700 py-2.5 text-[0.7rem] text-chalk/90">
        <div className="ticker-track">
          {run(false)}
          {run(true)}
        </div>
      </div>
      <header className="sticky top-0 z-40 border-b border-ink/15 bg-paper/90 backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-3 px-4 sm:h-[4.5rem] sm:gap-6 sm:px-6">
          <Logo className="h-9 sm:h-10 lg:h-11" />
          <nav className="eyebrow hidden items-center gap-8 text-ink/80 lg:flex" aria-label="Main">
            {NAV.map((n) => (
              <Link key={n.href} href={n.href} className="link-grow hover:text-ink">
                {n.label}
              </Link>
            ))}
          </nav>
          <div className="hidden items-center gap-5 sm:flex sm:ml-auto lg:ml-0">
            {signedIn ? (
              <a href={DASHBOARD_URL} className="btn btn-ink btn-sm">
                My dashboard <span className="arrow">→</span>
              </a>
            ) : (
              <>
                <a href={LOGIN_URL} className="link-grow font-semibold">Log in</a>
                <a href={SIGNUP_URL} className="btn btn-ink btn-sm">
                  Register free <span className="arrow">→</span>
                </a>
              </>
            )}
          </div>
          <div className="flex items-center gap-2 lg:hidden">
            {signedIn ? (
              <a href={DASHBOARD_URL} className="btn btn-ink btn-sm !px-3 sm:hidden">
                Dashboard
              </a>
            ) : (
              <a href={SIGNUP_URL} className="inline-flex h-11 items-center rounded-[4px] bg-brand-600 px-3.5 text-sm font-extrabold text-white sm:hidden" data-track="header: register">
                Register free
              </a>
            )}
            <MobileNav nav={NAV} loginUrl={LOGIN_URL} signupUrl={SIGNUP_URL} dashboardUrl={signedIn ? DASHBOARD_URL : undefined} />
          </div>
        </div>
      </header>
    </>
  );
}

export function Footer() {
  const cols: { title: string; links: { href: string; label: string; external?: boolean }[] }[] = [
    {
      title: 'Athletes',
      links: [
        { href: '/scholarships', label: 'Browse scholarships' },
        { href: '/universities', label: 'Partner universities' },
        { href: '/guides', label: 'Scholarship guides' },
        { href: SIGNUP_URL, label: 'Register free', external: true },
        { href: LOGIN_URL, label: 'Athlete log-in', external: true },
      ],
    },
    {
      title: 'Company',
      links: [
        { href: '/about', label: 'About us' },
        { href: '/#how-it-works', label: 'How it works' },
        { href: '/pricing', label: 'Pricing' },
        { href: '/contact', label: 'Contact us' },
      ],
    },
    {
      title: 'Legal',
      links: [
        { href: '/terms', label: 'Terms and conditions' },
        { href: '/privacy', label: 'Privacy policy' },
        { href: '/refund-policy', label: 'Refund and cancellation' },
        { href: '/delete-account', label: 'Delete your account' },
        { href: '/shipping-policy', label: 'Shipping and delivery' },
      ],
    },
  ];
  return (
    <footer className="border-t border-ink/15 bg-paper">
      <div className="mx-auto grid max-w-7xl grid-cols-1 gap-10 px-4 py-10 sm:px-6 md:grid-cols-12 md:gap-12 md:py-16">
        <div className="md:col-span-5">
          <Logo className="h-12" />
          <p className="mt-6 max-w-sm text-ink/65">
            We work with partner universities to place talented student-athletes on athletic scholarships — with transparent terms, secure paperwork and
            support through every year of study.
          </p>
          <address className="mt-8 not-italic">
            <p className="eyebrow text-ink/50">Registered office</p>
            <a href={COMPANY.mapsUrl} target="_blank" rel="noopener noreferrer" className="mt-3 block max-w-sm leading-relaxed text-ink/80 hover:text-ink">
              <span className="font-semibold text-ink">{COMPANY.legalName}</span>
              {COMPANY.addressLines.map((l) => (
                <span key={l} className="block">{l}</span>
              ))}
            </a>
            <ul className="mt-4 space-y-1.5 font-medium">
              <li>
                <a href={`mailto:${COMPANY.email}`} className="link-grow">{COMPANY.email}</a>
              </li>
              {COMPANY.phone && (
                <li>
                  <a href={`tel:${COMPANY.phone.replace(/\s/g, '')}`} className="link-grow">{COMPANY.phone}</a>
                </li>
              )}
            </ul>
          </address>
        </div>
        <div className="grid grid-cols-2 gap-x-6 gap-y-8 sm:grid-cols-3 md:col-span-7">
          {cols.map((c) => (
            <div key={c.title}>
              <p className="eyebrow text-ink/50">{c.title}</p>
              <ul className="mt-4 space-y-3 font-medium">
                {c.links.map((l) => (
                  <li key={l.label}>
                    {l.external ? (
                      <a href={l.href} className="link-grow">{l.label}</a>
                    ) : (
                      <Link href={l.href} className="link-grow">{l.label}</Link>
                    )}
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      </div>
      <div className="border-t border-ink/15">
        <div className="mx-auto flex max-w-7xl flex-col gap-2 px-4 py-6 text-xs text-ink/55 sm:px-6 md:flex-row md:items-center md:justify-between">
          <p>
            © {new Date().getFullYear()} {COMPANY.legalName}. All rights reserved.
          </p>
          <p className="tabular-nums">
            CIN {COMPANY.cin} <span className="px-1.5 text-ink/30">|</span> GSTIN {COMPANY.gstin}
          </p>
        </div>
      </div>
    </footer>
  );
}

export function SectionHeading({ eyebrow, title, light = false, children }: { eyebrow: string; title: ReactNode; light?: boolean; children?: ReactNode }) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-6">
      <div>
        <p className={`eyebrow ${light ? 'text-paper/60' : 'text-brand-600'}`}>{eyebrow}</p>
        <h2 className="display mt-3 text-[clamp(2.25rem,7vw,5.5rem)]">{title}</h2>
      </div>
      {children}
    </div>
  );
}

/** Splits a program code like "IES-4Y-2526-412" into the printed prefix and the big bib number. */
export function bibNumber(code: string): [string, string] {
  const i = code.lastIndexOf('-');
  return i > 0 ? [code.slice(0, i), code.slice(i + 1)] : ['', code];
}

export const shortDate = (iso: string) => new Date(iso).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });

export function SeatsMeter({ left, total, dark = false }: { left: number; total: number; dark?: boolean }) {
  const pct = total > 0 ? Math.max(0, Math.min(100, Math.round((left / total) * 100))) : 0;
  const few = total > 0 && left > 0 && left / total <= 0.2;
  return (
    <div>
      <div className="flex items-baseline justify-between text-sm">
        <span className="font-semibold">{left === 0 ? 'All seats taken' : `${left} of ${total} seats left`}</span>
        {few && <span className="eyebrow text-[0.65rem] text-brand-600">Few left</span>}
      </div>
      <div className={`meter mt-2 ${dark ? 'bg-paper/15' : ''}`} role="presentation">
        <span style={{ width: `${pct}%` }} />
      </div>
    </div>
  );
}

export function ProgramCard({ p }: { p: CatalogProgram }) {
  const [prefix, number] = bibNumber(p.code);
  const place = [p.university?.city, p.university?.state].filter(Boolean).join(', ');
  return (
    <Link href={`/scholarships/${p.slug}`} className="bib group" aria-label={`${p.name}, ${p.university?.name ?? ''}`}>
      <span className="bib-pin left-3 top-3 z-10" aria-hidden />
      <span className="bib-pin right-3 top-3 z-10" aria-hidden />
      <div className="bib-band px-7 pb-4 pt-6">
        <p className="display truncate text-2xl">{p.university?.shortName ?? p.university?.name}</p>
        <p className="eyebrow mt-1 truncate text-[0.68rem] text-white/80">{place || 'India'}</p>
      </div>
      <div className="px-7 pb-6 pt-5">
        <div className="flex items-center justify-between gap-3">
          <p className="eyebrow text-[0.68rem] text-ink/50">{prefix}</p>
          <p className="eyebrow text-[0.68rem] text-ink/50">{p.durationYears}-yr · {p.academicYear}</p>
        </div>
        <p className="display mt-1 text-[6.5rem] leading-[0.82] tracking-tight transition-colors group-hover:text-brand-600">{number}</p>
        <h3 className="mt-3 text-lg font-semibold leading-snug">{p.name}</h3>
      </div>
      <div className="bib-stub px-7 pb-7 pt-5">
        <dl className="grid grid-cols-3 gap-3">
          <div>
            <dt className="eyebrow text-[0.62rem] text-ink/50">Per year</dt>
            <dd className="mt-1 font-bold tabular-nums">{inr(p.benefitsInr.annualValue)}</dd>
          </div>
          <div>
            <dt className="eyebrow text-[0.62rem] text-ink/50">Total</dt>
            <dd className="mt-1 font-bold tabular-nums text-accent-700">{inr(p.benefitsInr.totalValue)}</dd>
          </div>
          <div>
            <dt className="eyebrow text-[0.62rem] text-ink/50">Fee if awarded</dt>
            <dd className="mt-1 font-bold tabular-nums">{p.agencyFee.bps / 100}%{p.agencyFee.taxBps ? ' + GST' : ''}</dd>
          </div>
        </dl>
        <div className="mt-5">
          <SeatsMeter left={p.seatsLeft} total={p.seatsTotal} />
        </div>
        {p.applicationClosesAt && <p className="eyebrow mt-4 text-[0.65rem] text-ink/55">Closes {shortDate(p.applicationClosesAt)}</p>}
      </div>
      <span className="bib-pin bottom-3 left-3" aria-hidden />
      <span className="bib-pin bottom-3 right-3" aria-hidden />
    </Link>
  );
}
