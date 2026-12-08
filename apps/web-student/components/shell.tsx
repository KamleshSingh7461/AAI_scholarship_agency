'use client';
import Image from 'next/image';
import clsx from 'clsx';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, useState, type ReactNode } from 'react';
import { useAuth } from '@aci/web-shared/auth';
import { useApi } from '@aci/web-shared/hooks';
import { PortalFooter, ProfilePhoto } from '@aci/web-shared/ui';
import { AthleteBib } from './race';
import { Coin, EliteBadge, LimitPitch, MemberBadge, MemberStrip, inr, useMembership } from './membership-promo';

const PUBLIC_SITE = (process.env.NEXT_PUBLIC_PUBLIC_SITE_URL ?? 'http://localhost:3000').replace(/\/$/, '');
/** The public website, for athletes who want to browse universities or scholarships while logged in. */
const SITE_LINKS = [
  { href: `${PUBLIC_SITE}/`, label: 'Home' },
  { href: `${PUBLIC_SITE}/universities`, label: 'Universities' },
  { href: `${PUBLIC_SITE}/scholarships`, label: 'All scholarships' },
  { href: `${PUBLIC_SITE}/contact`, label: 'Contact' },
];

function SiteLinks({ className }: { className?: string }) {
  return (
    <div className={className}>
      <p className="eyebrow px-1 text-[0.6rem] text-paper/40">Website</p>
      <ul className="mt-2 flex flex-wrap gap-x-4 gap-y-1.5 px-1">
        {SITE_LINKS.map((l) => (
          <li key={l.href}>
            <a href={l.href} className="text-[13px] font-semibold text-paper/65 underline-offset-4 hover:text-paper hover:underline">
              {l.label}
            </a>
          </li>
        ))}
      </ul>
    </div>
  );
}

interface Tab {
  href: string;
  label: string;
}
interface Section {
  key: 'home' | 'scholarships' | 'award' | 'member' | 'profile';
  href: string;
  label: string;
  /** Paths that belong to this section (prefix match; '/' is exact). */
  paths: string[];
  tabs?: Tab[];
}

/** Five sections instead of ten pages: related pages sit together as tabs. */
const SECTIONS: Section[] = [
  { key: 'home', href: '/', label: 'Home', paths: ['/'] },
  {
    key: 'scholarships',
    href: '/programs',
    label: 'Scholarships',
    paths: ['/programs', '/applications'],
    tabs: [
      { href: '/programs', label: 'Find scholarships' },
      { href: '/applications', label: 'My applications' },
    ],
  },
  {
    key: 'member',
    href: '/membership',
    label: 'Membership & rewards',
    paths: ['/membership', '/rewards'],
    tabs: [
      { href: '/membership', label: 'Membership' },
      { href: '/rewards', label: 'Rewards & coupons' },
    ],
  },
  {
    key: 'award',
    href: '/agreements',
    label: 'Agreements & payments',
    paths: ['/agreements', '/renewals', '/payments', '/documents'],
    tabs: [
      { href: '/agreements', label: 'Agreements' },
      { href: '/renewals', label: 'Yearly renewals' },
      { href: '/payments', label: 'Payments' },
      { href: '/documents', label: 'Documents' },
    ],
  },
  { key: 'profile', href: '/profile', label: 'My profile', paths: ['/profile', '/onboarding'] },
];

/** No membership strip where it would get in the way: the membership page itself and payment/signing steps. */
const STRIP_HIDDEN = ['/membership', '/payments', '/agreements', '/receipt'];

const under = (pathname: string, p: string) => pathname === p || pathname.startsWith(p + '/');
const inSection = (s: Section, pathname: string) => s.paths.some((p) => (p === '/' ? pathname === '/' : under(pathname, p)));

/** Tabs across the top of a section's list pages (not on detail pages, which have their own back link). */
function SectionTabs({ pathname, pendingSign }: { pathname: string; pendingSign: number }) {
  const sec = SECTIONS.find((s) => s.tabs?.some((t) => t.href === pathname));
  if (!sec?.tabs) return null;
  return (
    <nav aria-label={sec.label} className="-mt-2 mb-8 flex gap-1 overflow-x-auto border-b border-ink/15 print:hidden">
      {sec.tabs.map((t) => {
        const active = t.href === pathname;
        return (
          <Link
            key={t.href}
            href={t.href}
            aria-current={active ? 'page' : undefined}
            className={clsx(
              '-mb-px flex shrink-0 items-center gap-2 whitespace-nowrap border-b-2 px-3 pb-3 pt-1 text-[15px] font-semibold transition-colors',
              active ? 'border-brand-600 text-ink' : 'border-transparent text-slate-500 hover:text-ink',
            )}
          >
            {t.label}
            {t.href === '/agreements' && pendingSign > 0 && (
              <span className="eyebrow rounded-[3px] bg-brand-600 px-1.5 py-0.5 text-[0.58rem] text-white">{pendingSign}</span>
            )}
          </Link>
        );
      })}
    </nav>
  );
}

export function PortalShell({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const { user, logout } = useAuth();
  const [open, setOpen] = useState(false);
  const { data: me } = useApi<{ profile: { firstName: string | null; lastName: string | null; athleteCode: string | null; profilePhotoDocumentId: string | null } }>('/athletes/me');
  const { data: envelopes } = useApi<{ status: string }[]>('/esign/envelopes/mine');
  const pendingSign = envelopes?.filter((e) => e.status === 'SENT' || e.status === 'VIEWED').length ?? 0;
  const { data: ms } = useMembership();
  const member = !!ms?.member;
  const pitch = ms && !ms.member && ms.canBuy;
  const name = [me?.profile.firstName, me?.profile.lastName].filter(Boolean).join(' ') || user?.phone;

  useEffect(() => setOpen(false), [pathname]);
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false);
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open]);

  return (
    <div className="min-h-screen lg:grid lg:grid-cols-[17.5rem_minmax(0,1fr)] print:block">
      {/* ---------------------------------------------------------------- Desktop rail */}
      <aside className="sticky top-0 hidden h-screen flex-col overflow-y-auto bg-ink px-5 pb-5 pt-6 text-paper lg:flex print:!hidden">
        <Link href="/" className="block px-1" aria-label="Athlete portal home">
          <Image src="/wordmark.png" alt="Alumni Connect India" width={983} height={285} className="h-9 w-auto invert" priority />
        </Link>
        <p className="eyebrow mt-3 px-1 text-[0.62rem] text-paper/45">Athlete portal</p>

        <div className="mt-6">
          <AthleteBib code={me?.profile.athleteCode} name={name} notch="var(--color-ink)" photo={<ProfilePhoto documentId={me?.profile.profilePhotoDocumentId} name={name} size={52} />} />
        </div>
        {member && (
          <Link href="/membership" className="mt-3 flex items-center justify-between px-1 text-[13px] text-paper/60 hover:text-paper">
            <span className="flex gap-1.5">
              <MemberBadge />
              {ms?.elite && <EliteBadge />}
            </span>
            <span className="flex items-center gap-1.5">
              {ms?.coins ? (
                <>
                  <Coin size={16} /> {ms.coins.toLocaleString('en-IN')} coins
                </>
              ) : (
                'Membership'
              )}{' '}
              →
            </span>
          </Link>
        )}
        {!member && ms?.elite && (
          <Link href="/rewards" className="mt-3 flex px-1">
            <EliteBadge />
          </Link>
        )}
        {pitch && (
          <Link href="/membership" className="group mt-4 block rounded-[6px] border border-brand-500/50 bg-brand-600/15 p-4 transition-colors hover:bg-brand-600/25">
            <p className="eyebrow flex items-center gap-2 text-[0.6rem] text-brand-400">
              <Coin size={22} /> Become a member
            </p>
            <p className="mt-1.5 text-[13px] leading-snug text-paper/80">Unlimited universities, shown first, {ms.welcomeCoins.toLocaleString('en-IN')} coins + a coupon.</p>
            <p className="mt-2 text-[13px] font-bold text-paper">
              {inr(ms.price.amountInr)}/yr <span className="arrow">→</span>
            </p>
          </Link>
        )}

        <nav className="mt-7 flex-1" aria-label="Portal">
          <ul>
            {SECTIONS.map((n, i) => {
              const active = inSection(n, pathname);
              return (
                <li key={n.key} className="border-b border-paper/10">
                  <Link
                    href={n.href}
                    aria-current={pathname === n.href ? 'page' : undefined}
                    className={clsx(
                      'group relative flex items-center gap-3 py-3 pl-3 pr-1 text-[15px] font-semibold transition-colors',
                      active ? 'text-paper' : 'text-paper/60 hover:text-paper',
                    )}
                  >
                    <span className={clsx('absolute inset-y-2 left-0 w-[3px] transition-colors', active ? 'bg-brand-500' : 'bg-transparent group-hover:bg-paper/30')} />
                    <span className="eyebrow w-5 text-[0.62rem] text-paper/40">{String(i + 1).padStart(2, '0')}</span>
                    <span className="flex-1">{n.label}</span>
                    {n.key === 'award' && pendingSign > 0 && (
                      <span className="eyebrow rounded-[3px] bg-brand-600 px-1.5 py-0.5 text-[0.62rem] text-white">{pendingSign} to sign</span>
                    )}
                    {n.key === 'member' && pitch && <span className="eyebrow rounded-[3px] bg-brand-600 px-1.5 py-0.5 text-[0.62rem] text-white">Join</span>}
                    {n.key === 'member' && member && <Coin size={18} />}
                  </Link>
                  {active && n.tabs && (
                    <ul className="-mt-1 pb-3 pl-11">
                      {n.tabs.map((t) => (
                        <li key={t.href}>
                          <Link
                            href={t.href}
                            className={clsx('block py-1 text-[13.5px] transition-colors', under(pathname, t.href) ? 'font-semibold text-paper' : 'text-paper/50 hover:text-paper')}
                          >
                            {t.label}
                          </Link>
                        </li>
                      ))}
                    </ul>
                  )}
                </li>
              );
            })}
          </ul>
        </nav>

        <SiteLinks className="mt-6" />
        <button onClick={() => logout()} className="eyebrow mt-6 self-start px-1 text-[0.68rem] text-paper/55 hover:text-paper">
          Log out →
        </button>
      </aside>

      {/* ---------------------------------------------------------------- Mobile bar (phones and tablets), with the membership strip under it */}
      <div className="sticky top-0 z-30 lg:hidden print:hidden">
      <header className="flex h-16 items-center justify-between border-b border-ink/15 bg-paper/90 px-4 backdrop-blur-md">
        <Link href="/" aria-label="Athlete portal home">
          <Image src="/wordmark.png" alt="Alumni Connect India" width={983} height={285} className="h-8 w-auto" />
        </Link>
        <span className="flex items-center gap-2.5">
        {member && <MemberBadge className="hidden min-[400px]:inline-flex" />}
        <Link href="/profile" aria-label="My profile">
          <ProfilePhoto documentId={me?.profile.profilePhotoDocumentId} name={name} size={36} ring={false} />
        </Link>
        <button
          onClick={() => setOpen(true)}
          className="eyebrow flex h-10 items-center gap-2 rounded-[4px] border border-ink px-3.5 font-semibold"
          aria-expanded={open}
          aria-controls="portal-menu"
        >
          Menu
          {pendingSign > 0 && <span className="size-2 rounded-full bg-brand-600" aria-label={`${pendingSign} to sign`} />}
        </button>
        </span>
      </header>
      {!STRIP_HIDDEN.some((p) => under(pathname, p)) && <MemberStrip m={ms} />}
      </div>
      {open && (
        <div id="portal-menu" className="fixed inset-0 z-50 overflow-y-auto bg-ink px-5 pb-10 pt-4 text-paper lg:hidden" role="dialog" aria-modal="true" aria-label="Menu">
          <div className="flex h-12 items-center justify-between">
            <Image src="/wordmark.png" alt="Alumni Connect India" width={983} height={285} className="h-8 w-auto invert" />
            <button onClick={() => setOpen(false)} className="eyebrow h-10 rounded-[4px] border border-paper/40 px-3.5 font-semibold">
              Close
            </button>
          </div>
          {pitch && (
            <Link
              href="/membership"
              onClick={() => setOpen(false)}
              className="mt-5 flex items-center gap-3 rounded-[6px] border border-brand-500/50 bg-brand-600/20 p-4"
            >
              <Coin size={34} />
              <span className="min-w-0 flex-1">
                <span className="block font-bold">Become a member · {inr(ms.price.amountInr)}/yr</span>
                <span className="block text-[13px] text-paper/70">More universities, shown first, {ms.welcomeCoins.toLocaleString('en-IN')} coins + a coupon</span>
              </span>
              <span className="arrow">→</span>
            </Link>
          )}
          <div className="mt-6 max-w-xs">
            <AthleteBib code={me?.profile.athleteCode} name={name} notch="var(--color-ink)" photo={<ProfilePhoto documentId={me?.profile.profilePhotoDocumentId} name={name} size={52} />} />
          </div>
          <nav className="mt-6" aria-label="Portal">
            {SECTIONS.map((n) => (
              <div key={n.key} className="border-b border-paper/10 py-3">
                <Link
                  href={n.href}
                  onClick={() => setOpen(false)}
                  aria-current={pathname === n.href ? 'page' : undefined}
                  className={clsx('display flex items-baseline justify-between gap-3 text-4xl', inSection(n, pathname) ? 'text-brand-400' : 'text-paper')}
                >
                  {n.label}
                  <span className={clsx('eyebrow shrink-0 text-[0.62rem]', 'text-brand-400')}>
                    {n.key === 'award' && pendingSign > 0 ? `${pendingSign} to sign` : n.key === 'member' && pitch ? 'Join' : n.key === 'member' && member ? 'Member' : ''}
                  </span>
                </Link>
                {n.tabs && (
                  <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1">
                    {n.tabs.map((t) => (
                      <Link
                        key={t.href}
                        href={t.href}
                        onClick={() => setOpen(false)}
                        className={clsx('text-[14px] font-semibold', pathname === t.href ? 'text-paper' : 'text-paper/55')}
                      >
                        {t.label}
                      </Link>
                    ))}
                  </div>
                )}
              </div>
            ))}
          </nav>
          <SiteLinks className="mt-8" />
          <button onClick={() => logout()} className="eyebrow mt-8 text-paper/60">
            Log out →
          </button>
        </div>
      )}

      <main className="mx-auto w-full max-w-6xl px-4 py-8 sm:px-6 lg:px-12 lg:py-12">
        <SectionTabs pathname={pathname} pendingSign={pendingSign} />
        {(pathname === '/programs' || pathname === '/applications') && <LimitPitch m={ms} />}
        {children}
        <PortalFooter siteUrl={PUBLIC_SITE} />
      </main>
    </div>
  );
}
