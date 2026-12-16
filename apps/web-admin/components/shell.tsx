'use client';
import Image from 'next/image';
import clsx from 'clsx';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useEffect, useState, type ReactNode } from 'react';
import { useAuth } from '@aci/web-shared/auth';
import { useApi } from '@aci/web-shared/hooks';
import { Avatar, PortalFooter } from '@aci/web-shared/ui';
import { statusLabel } from '@aci/web-shared';
import { CurrencyToggle } from './money';

const PUBLIC_SITE = process.env.NEXT_PUBLIC_PUBLIC_SITE_URL ?? '';

type Role = 'SUPER_ADMIN' | 'ADMIN' | 'FINANCE' | 'REVIEWER' | 'UNIVERSITY_REP' | 'EMPLOYEE';
const ALL: Role[] = ['SUPER_ADMIN', 'ADMIN', 'FINANCE', 'REVIEWER', 'UNIVERSITY_REP'];

export const NAV: { section: string; href: string; label: string; roles: Role[] }[] = [
  { section: 'Work', href: '/', label: 'Dashboard', roles: ALL },
  { section: 'Work', href: '/students', label: 'Students', roles: ALL },
  { section: 'Work', href: '/applications', label: 'Applications', roles: ALL },
  { section: 'Work', href: '/inbox', label: 'WhatsApp inbox', roles: ['SUPER_ADMIN', 'ADMIN'] },
  { section: 'Work', href: '/athletes', label: 'Athlete profiles', roles: ['SUPER_ADMIN', 'ADMIN', 'REVIEWER', 'FINANCE', 'UNIVERSITY_REP'] },
  { section: 'Work', href: '/paperwork', label: 'Signed Paperwork', roles: ['SUPER_ADMIN', 'ADMIN', 'REVIEWER', 'FINANCE', 'UNIVERSITY_REP'] },
  { section: 'Work', href: '/renewals', label: 'Yearly Renewals', roles: ALL },
  { section: 'Finance', href: '/finance', label: 'Money & Value', roles: ['SUPER_ADMIN', 'ADMIN', 'FINANCE'] },
  { section: 'Finance', href: '/payments', label: 'Payments', roles: ['SUPER_ADMIN', 'ADMIN', 'FINANCE', 'REVIEWER'] },
  { section: 'Finance', href: '/reports', label: 'Reports', roles: ['SUPER_ADMIN', 'ADMIN', 'FINANCE', 'REVIEWER'] },
  { section: 'Growth', href: '/marketing', label: 'Marketing', roles: ['SUPER_ADMIN'] },
  { section: 'Growth', href: '/rewards', label: 'Membership & rewards', roles: ['SUPER_ADMIN'] },
  { section: 'Growth', href: '/sponsored', label: 'Sponsored cards', roles: ['SUPER_ADMIN'] },
  { section: 'Growth', href: '/my-referrals', label: 'My referrals', roles: ['EMPLOYEE'] },
  { section: 'Setup', href: '/university-profile', label: 'University profile', roles: ['UNIVERSITY_REP'] },
  { section: 'Setup', href: '/universities', label: 'Universities', roles: ALL },
  { section: 'Setup', href: '/programs', label: 'Programs', roles: ALL },
  { section: 'Setup', href: '/settings', label: 'Settings', roles: ['SUPER_ADMIN', 'ADMIN'] },
  { section: 'Setup', href: '/whatsapp', label: 'WhatsApp & messages', roles: ['SUPER_ADMIN'] },
];

export function AdminShell({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const { user, logout, actingAs, stopActingAs } = useAuth();
  const [open, setOpen] = useState(false);
  const role = (user?.role ?? 'REVIEWER') as Role;
  // Staff of any role can also be an employee who owns a referral code.
  const { data: refs } = useApi<{ has: boolean }>(role !== 'EMPLOYEE' && role !== 'UNIVERSITY_REP' && user ? '/marketing/my-referrals/has' : null);
  const items = NAV.filter((n) => n.roles.includes(role) || (n.href === '/my-referrals' && refs?.has));
  const portal = role === 'UNIVERSITY_REP' ? 'University portal' : 'Staff portal';

  // Employees only have their referral dashboard.
  useEffect(() => {
    if (role === 'EMPLOYEE' && !pathname.startsWith('/my-referrals')) router.replace('/my-referrals');
  }, [role, pathname, router]);

  useEffect(() => setOpen(false), [pathname]);
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false);
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open]);

  const nav = (
    <nav aria-label="Admin">
      {items.map((n, i) => {
        const active = n.href === '/' ? pathname === '/' : pathname.startsWith(n.href);
        const newSection = i === 0 || items[i - 1].section !== n.section;
        return (
          <div key={n.href}>
            {newSection && <p className={clsx('eyebrow mb-1 px-3 text-[0.6rem] text-paper/35', i > 0 && 'mt-6')}>{n.section}</p>}
            <Link
              href={n.href}
              onClick={() => setOpen(false)}
              aria-current={active ? 'page' : undefined}
              className={clsx(
                'group relative flex items-center py-2 pl-3 pr-2 text-[14.5px] font-semibold transition-colors',
                active ? 'text-paper' : 'text-paper/60 hover:text-paper',
              )}
            >
              <span className={clsx('absolute inset-y-1.5 left-0 w-[3px] transition-colors', active ? 'bg-brand-500' : 'bg-transparent group-hover:bg-paper/25')} />
              {n.label}
            </Link>
          </div>
        );
      })}
    </nav>
  );

  const sidebar = (
    <div className="flex h-full flex-col bg-ink px-4 pb-4 pt-6 text-paper">
      <Link href="/" className="block px-2" aria-label={`${portal} home`}>
        <Image src="/wordmark.png" alt="Alumni Connect India Private Limited" width={983} height={285} className="h-9 w-auto invert" priority />
      </Link>
      <p className="eyebrow mt-3 px-2 text-[0.6rem] text-paper/45">{portal}</p>
      {actingAs && <p className="mt-1 truncate px-2 text-xs font-semibold text-amber-300" title={actingAs.name}>{actingAs.name}</p>}
      <div className="mt-8 flex-1 overflow-y-auto">{nav}</div>
      <div className="mt-4 space-y-3 border-t border-paper/10 pt-4">
        <CurrencyToggle dark />
        <div className="flex items-center gap-3">
          <Avatar name={user?.fullName ?? user?.phone} size={34} />
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-semibold">{user?.fullName ?? user?.phone}</p>
            <p className="eyebrow text-[0.58rem] text-paper/50">{actingAs ? 'Super admin, for the university' : statusLabel(user?.role)}</p>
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
          <Image src="/wordmark.png" alt="Alumni Connect India" width={983} height={285} className="h-7 w-auto invert" />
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
        {actingAs && (
          <div role="status" className="-mx-4 -mt-6 mb-6 flex flex-wrap items-center justify-between gap-3 border-b border-amber-300 bg-amber-50 px-4 py-3 sm:-mx-6 sm:px-6 lg:-mx-10 lg:-mt-9 lg:mb-8 lg:px-10 print:hidden">
            <p className="text-sm text-amber-950">
              <span className="font-semibold">Managing {actingAs.name} for ACI.</span>{' '}
              <span className="text-amber-900/80">You see and do what the university&apos;s own login would; every change is recorded as yours, for this university.</span>
            </p>
            <button
              onClick={() => stopActingAs(`/universities/${actingAs.id}`)}
              className="eyebrow shrink-0 rounded-[4px] border border-amber-400 bg-white px-3 py-1.5 text-[0.66rem] font-semibold text-amber-950 hover:bg-amber-100"
            >
              Back to staff portal
            </button>
          </div>
        )}
        {role === 'EMPLOYEE' && !pathname.startsWith('/my-referrals') ? null : children}
        {/* The inbox fills the screen like WhatsApp Web */}
        {!pathname.startsWith('/inbox') && <PortalFooter siteUrl={PUBLIC_SITE} />}
      </main>
    </div>
  );
}
