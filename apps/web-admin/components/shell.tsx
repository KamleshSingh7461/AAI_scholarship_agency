'use client';
import Image from 'next/image';
import clsx from 'clsx';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useEffect, useState, type ReactNode } from 'react';
import { can, hasRole, rolesOf, type Permission, type Role } from '@aci/contracts';
import { useAuth, type SessionUser } from '@aci/web-shared/auth';
import { useApi } from '@aci/web-shared/hooks';
import { Avatar, PortalFooter } from '@aci/web-shared/ui';
import { statusLabel } from '@aci/web-shared';
import { useRequestCounts, useUniversityCounts } from '@/lib/new-requests';
import { ConfirmEmail } from './confirm-email';
import { dutiesText } from './duties';
import { CurrencyToggle } from './money';

const PUBLIC_SITE = process.env.NEXT_PUBLIC_PUBLIC_SITE_URL ?? '';

/** Shown to people with the permission, or with one of the roles for pages that go with the role itself. */
export const NAV: { section: string; href: string; label: string; needs: Permission | Role[]; /** Not for a university's own login */ ours?: true }[] = [
  { section: 'Work', href: '/', label: 'Dashboard', needs: 'awards.read' },
  { section: 'Work', href: '/students', label: 'Students', needs: 'awards.read' },
  { section: 'Work', href: '/applications', label: 'Applications', needs: 'applications.read' },
  { section: 'Work', href: '/university-requests', label: 'University requests', needs: 'requests.manage' },
  { section: 'Work', href: '/athlete-requests', label: 'Athlete requests', needs: 'requests.answer' },
  { section: 'Work', href: '/inbox', label: 'WhatsApp inbox', needs: 'inbox.use' },
  { section: 'Work', href: '/athletes', label: 'Athlete profiles', needs: 'athletes.basics' },
  { section: 'Work', href: '/paperwork', label: 'Signed Paperwork', needs: 'agreements.read' },
  { section: 'Work', href: '/renewals', label: 'Yearly Renewals', needs: 'awards.read' },
  { section: 'Finance', href: '/finance', label: 'Money & Value', needs: 'finance.read' },
  { section: 'Finance', href: '/payments', label: 'Payments', needs: 'payments.read' },
  { section: 'Finance', href: '/reports', label: 'Reports', needs: 'reports.read' },
  { section: 'Growth', href: '/marketing', label: 'Marketing', needs: ['SUPER_ADMIN'] },
  { section: 'Growth', href: '/rewards', label: 'Membership & rewards', needs: ['SUPER_ADMIN'] },
  { section: 'Growth', href: '/my-referrals', label: 'My referrals', needs: ['EMPLOYEE'] },
  { section: 'Setup', href: '/university-profile', label: 'University profile', needs: ['UNIVERSITY_REP'] },
  { section: 'Setup', href: '/universities', label: 'Universities', needs: 'catalogue.read', ours: true },
  { section: 'Setup', href: '/programs', label: 'Scholarships', needs: 'catalogue.read' },
  { section: 'Setup', href: '/team', label: 'Team', needs: 'team.manage' },
  { section: 'Setup', href: '/settings', label: 'Settings', needs: 'staff.manage' },
  { section: 'Setup', href: '/activity', label: 'Activity log', needs: 'audit.read' },
  { section: 'Setup', href: '/whatsapp', label: 'WhatsApp & messages', needs: ['SUPER_ADMIN'] },
];

/**
 * The menu of a university, in the order of its work: who wants to join, who has a scholarship, what it offers. Each
 * entry says what it is for. "Athlete profiles" is left out: a profile opens inside the application.
 */
const UNIVERSITY_NAV: { section: string; href: string; label: string; hint: string }[] = [
  { section: '', href: '/', label: 'Dashboard', hint: 'What needs you today' },
  { section: 'New athletes', href: '/applications', label: 'Applications', hint: 'Applied for your scholarships' },
  { section: 'New athletes', href: '/athlete-requests', label: 'Athlete requests', hint: 'Want to join, no scholarship yet' },
  { section: 'Your students', href: '/students', label: 'Students', hint: 'Have a scholarship from you' },
  { section: 'Your students', href: '/paperwork', label: 'Signed papers', hint: 'Agreements your students signed' },
  { section: 'Your students', href: '/renewals', label: 'Yearly renewals', hint: 'Who has to register again' },
  { section: 'Your university', href: '/programs', label: 'Scholarships', hint: 'What you offer: value, courses, seats' },
  { section: 'Your university', href: '/university-profile', label: 'Public page', hint: 'What athletes and parents see' },
  { section: 'Your university', href: '/team', label: 'Team', hint: 'Who signs in, and what they may do' },
];

const allowed = (user: SessionUser | null, { needs, ours }: (typeof NAV)[number]) => !(ours && hasRole(user, 'UNIVERSITY_REP')) && (Array.isArray(needs) ? hasRole(user, ...needs) : can(user, needs));
const isOn = (href: string, pathname: string) => (href === '/' ? pathname === '/' : pathname.startsWith(href));

export function AdminShell({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const { user, logout } = useAuth();
  const [open, setOpen] = useState(false);
  // Staff of any role can also be an employee who owns a referral code.
  const { data: refs } = useApi<{ has: boolean }>(user && !hasRole(user, 'EMPLOYEE', 'UNIVERSITY_REP') ? '/marketing/my-referrals/has' : null);
  const rep = hasRole(user, 'UNIVERSITY_REP');
  const visible = NAV.filter((n) => allowed(user, n) || (n.href === '/my-referrals' && refs?.has));
  const items: { section: string; href: string; label: string; hint?: string }[] = rep ? UNIVERSITY_NAV.filter((n) => visible.some((o) => o.href === n.href)) : visible;
  const { fresh } = useRequestCounts();
  const waiting = useUniversityCounts();
  const badge: Record<string, number> = { '/university-requests': fresh, '/applications': waiting.applications, '/athlete-requests': waiting.requests };
  const portal = rep ? 'University portal' : 'Staff portal';

  // A page outside the person's roles (often the dashboard, right after signing in) opens their first page instead.
  // My referrals is left alone: whether staff have a code is only known after a moment.
  const page = NAV.find((n) => isOn(n.href, pathname));
  const refused = !!user && !!page && page.href !== '/my-referrals' && !allowed(user, page);
  const home = items[0]?.href;
  useEffect(() => {
    if (refused && home) router.replace(home);
  }, [refused, home, router]);

  useEffect(() => {
    if (user) document.title = `${portal} · Alumni Connect India`;
  }, [user, portal, pathname]);

  useEffect(() => setOpen(false), [pathname]);
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false);
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open]);

  const nav = (
    <nav aria-label="Main menu">
      {items.map((n, i) => {
        const active = isOn(n.href, pathname);
        const newSection = i === 0 || items[i - 1].section !== n.section;
        return (
          <div key={n.href}>
            {newSection && n.section && <p className={clsx('eyebrow mb-1 px-3 text-[0.6rem]', n.hint ? 'text-paper/60' : 'text-paper/35', i > 0 && (n.hint ? 'mt-4' : 'mt-6'))}>{n.section}</p>}
            <Link
              href={n.href}
              onClick={() => setOpen(false)}
              aria-current={active ? 'page' : undefined}
              className={clsx(
                'group relative flex items-center gap-2 pl-3 pr-2 text-[14.5px] font-semibold transition-colors',
                n.hint ? 'py-1.5' : 'py-2',
                active ? 'text-paper' : 'text-paper/60 hover:text-paper',
              )}
            >
              <span className={clsx('absolute inset-y-1.5 left-0 w-[3px] transition-colors', active ? 'bg-brand-500' : 'bg-transparent group-hover:bg-paper/25')} />
              {n.hint ? (
                <span className="min-w-0">
                  <span className="block text-paper">{n.label}</span>
                  <span className="block text-xs font-normal leading-snug text-paper/65">{n.hint}</span>
                </span>
              ) : (
                n.label
              )}
              {badge[n.href] > 0 && (
                <span className="ml-auto rounded-full bg-brand-600 px-2 py-0.5 text-xs font-bold text-white">
                  {badge[n.href]}<span className="sr-only"> {rep ? 'waiting for you' : 'new'}</span>
                </span>
              )}
            </Link>
          </div>
        );
      })}
    </nav>
  );

  const sidebar = (
    <div className="flex h-full flex-col bg-ink px-4 pb-4 pt-6 text-paper">
      <Link href="/" className="block px-2" aria-label={`${portal} home`}>
        <Image src="/wordmark-white.png" alt="Alumni Connect India" width={1200} height={271} className="h-9 w-auto" priority />
      </Link>
      <p className="eyebrow mt-3 px-2 text-[0.6rem] text-paper/45">{portal}</p>
      <div className="mt-8 flex-1 overflow-y-auto">{nav}</div>
      <div className="mt-4 space-y-3 border-t border-paper/10 pt-4">
        <CurrencyToggle dark />
        <div className="flex items-center gap-3">
          <Avatar name={user?.fullName ?? user?.phone} size={34} />
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-semibold">{user?.fullName ?? user?.phone}</p>
            <p className="eyebrow text-[0.58rem] text-paper/50">{rep ? dutiesText(user?.universityAccess) : rolesOf(user).map(statusLabel).join(' · ')}</p>
          </div>
        </div>
        <button onClick={() => logout()} className="eyebrow px-0.5 text-[0.62rem] text-paper/55 hover:text-paper">
          Log out →
        </button>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen lg:grid lg:grid-cols-[15.5rem_minmax(0,1fr)] print:block">
      <aside className="sticky top-0 hidden h-screen lg:block print:!hidden">{sidebar}</aside>
      <header className="sticky top-0 z-30 flex h-14 items-center justify-between bg-ink px-4 text-paper lg:hidden print:hidden">
        <Link href="/" aria-label={`${portal} home`}>
          <Image src="/wordmark-white.png" alt="Alumni Connect India" width={1200} height={271} className="h-7 w-auto" />
        </Link>
        <button
          onClick={() => setOpen(true)}
          className="eyebrow h-9 rounded-[4px] border border-paper/40 px-3 text-[0.66rem] font-semibold"
          aria-expanded={open}
          aria-controls="admin-menu"
        >
          Menu
        </button>
      </header>
      {open && (
        <div id="admin-menu" className="fixed inset-0 z-50 bg-ink/60 lg:hidden" onClick={() => setOpen(false)} role="dialog" aria-modal="true" aria-label="Menu">
          <div className="relative h-full w-72 max-w-[85vw]" onClick={(e) => e.stopPropagation()}>
            <button className="eyebrow absolute right-3 top-4 z-10 text-[0.62rem] text-paper/70 hover:text-paper" onClick={() => setOpen(false)}>
              Close
            </button>
            {sidebar}
          </div>
        </div>
      )}
      <main className="min-w-0 px-4 py-6 sm:px-6 lg:px-10 lg:py-9">
        {!pathname.startsWith('/inbox') && <ConfirmEmail />}
        {refused ? null : children}
        {/* The inbox fills the screen like WhatsApp Web */}
        {!pathname.startsWith('/inbox') && <PortalFooter siteUrl={PUBLIC_SITE} />}
      </main>
    </div>
  );
}
