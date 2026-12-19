'use client';
import clsx from 'clsx';
import Image from 'next/image';
import Link from 'next/link';
import { OPEN_REQUEST_STATUSES, type UniversityRequestStatus } from '@aci/contracts';
import { date } from '@aci/web-shared';
import { useApi } from '@aci/web-shared/hooks';
import { useToast } from '@aci/web-shared/ui';

/** What /marketing/membership returns. */
export interface MembershipView {
  member: boolean;
  current: { id: string; membershipNo: string; status: string; startsAt: string | null; endsAt: string | null; couponCode: string | null; invoiceNo: string | null; invoiceDocumentId: string | null } | null;
  upcoming: { id: string; startsAt: string | null; endsAt: string | null } | null;
  canBuy: boolean;
  buyBlockedReason: string | null;
  price: { amountInr: number; gstInr: number; gstPercent: number; durationMonths: number };
  welcomeCoins: number;
  profileComplete: boolean;
  coins: number;
  limits: { nonMemberUniversities: number | null; nonMemberOpenApplications: number | null };
  /** 10+ athletes they invited are members. */
  elite?: boolean;
  invoices: { membershipId: string; membershipNo: string; paidAt: string | null; amountInr: number; status: string; invoiceNo: string | null; invoiceDocumentId: string | null }[];
}

/** What /marketing/rewards/me returns. */
export interface RewardsMine {
  code: string;
  signupLink: string;
  websiteLink: string;
  programme: { enabled: boolean; tiers: { at: number; coins: number }[]; afterLastTier: number; parentBonusPct: number; expiryDays: number };
  profileComplete: boolean;
  coins: number;
  nextExpiry: { at: string; coins: number } | null;
  earned: { welcome: number; referrals: number; bonus: number; boost: number; other: number };
  counts: { invited: number; completed: number; pending: number };
  referralCoinsSoFar: number;
  next: { at: number; coins: number } | null;
  /** Counted referrals who bought the membership (and were not refunded). */
  memberReferrals: number;
  boosts: { members: number; step: number; multiplier: number; perks: string[]; coins: number; normalCoins: number; reached: boolean }[];
  perks: { id: string; kind: string; milestone: number; couponCode: string | null; status: string; unlockedAt: string; deliveredAt: string | null; note: string | null }[];
  elite: boolean;
  invited: { name: string; joinedAt: string; profileCompletedAt: string | null; member: boolean; status: 'COUNTED' | 'SIGNED_UP' | 'UNDER_REVIEW' }[];
}
export type RewardsSummary = RewardsMine;

export const useMembership = () => useApi<MembershipView>('/marketing/membership');
export const useRewards = () => useApi<RewardsMine>('/marketing/rewards/me');

export const inr = (n: number) => `₹${n.toLocaleString('en-IN', { maximumFractionDigits: 2 })}`;
export const num = (n: number) => n.toLocaleString('en-IN');

/** "2 universities and 3 open applications", or null when non-members have no limits. */
export function limitText(l: MembershipView['limits']): string | null {
  const parts = [
    l.nonMemberUniversities !== null ? `${l.nonMemberUniversities} universit${l.nonMemberUniversities === 1 ? 'y' : 'ies'}` : null,
    l.nonMemberOpenApplications !== null ? `${l.nonMemberOpenApplications} open application${l.nonMemberOpenApplications === 1 ? '' : 's'}` : null,
  ].filter(Boolean);
  return parts.length ? parts.join(' and ') : null;
}

/** What a member gets, in the order athletes care about. */
export function memberPerks(m: MembershipView): { title: string; body: string }[] {
  const lim = limitText(m.limits);
  return [
    { title: 'Apply to more universities', body: lim ? `Free accounts can apply to ${lim}. Members have no limit.` : 'Send your profile to every university you like.' },
    { title: 'Shown first to universities', body: 'When a university looks at athletes, your application is at the top of the list.' },
    { title: `${num(m.welcomeCoins)} ACI Coins welcome`, body: 'Credited to your wallet once your athlete profile is complete.' },
    { title: 'FGSN Learn coupon', body: 'Your own discount coupon for courses on FGSN Learn.' },
    { title: 'Scholarships first', body: 'Hear about new scholarships you are eligible for before everyone else.' },
    { title: 'Priority support', body: 'Your questions go to the front of the queue.' },
  ];
}

const Tick = ({ className }: { className?: string }) => (
  <svg viewBox="0 0 20 20" aria-hidden className={clsx('size-5 shrink-0', className)}>
    <circle cx="10" cy="10" r="10" fill="currentColor" opacity="0.18" />
    <path d="M5.5 10.5l3 3 6-7" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
);

/**
 * The big "become a member" panel for athletes who are not members. Renders nothing for members,
 * while loading, or when membership is switched off.
 */
export function MembershipHero({ m, compact = false, usage }: { m: MembershipView | undefined; compact?: boolean; usage?: Usage }) {
  if (!m || m.member || !m.canBuy) return null;
  const perks = memberPerks(m);
  const lapsed = m.current && m.current.status !== 'ACTIVE';
  const maxU = m.limits.nonMemberUniversities;
  return (
    <section className="scoreboard relative" aria-label="Athlete membership">
      <span className="checker absolute inset-y-0 right-0 w-3" aria-hidden />
      <div className={clsx('grid gap-8 p-6 pr-9 sm:p-8 sm:pr-11', !compact && 'lg:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)]')}>
        <div>
          <p className="eyebrow text-[0.66rem] text-brand-400">{lapsed ? 'Your membership has ended' : 'Athlete membership'}</p>
          <h2 className="display mt-3 text-[clamp(2.25rem,4.5vw,3.5rem)] leading-[0.95]">
            {lapsed ? 'Get back to the top of the list.' : 'More universities. More chances.'}
          </h2>
          <p className="mt-4 max-w-md text-paper/70">
            {limitText(m.limits) ? `Free accounts can apply to ${limitText(m.limits)}. ` : ''}Members apply to as many universities as they like, are shown
            first, and get{' '}
            <strong className="whitespace-nowrap text-paper">
              <Coin size={18} className="-mt-0.5 mr-1 align-middle" />
              {num(m.welcomeCoins)} ACI Coins
            </strong>{' '}
            plus an FGSN Learn coupon.
          </p>
          {usage && maxU !== null && (
            <div className="mt-5 max-w-sm">
              <Meter label="Free universities used" used={usage.universities} max={maxU} dark />
            </div>
          )}
          <div className="mt-6 flex flex-wrap items-end gap-x-5 gap-y-3">
            <Link
              href="/membership"
              className="inline-flex h-12 items-center gap-3 rounded-[4px] bg-brand-600 px-6 font-bold text-white transition-colors hover:bg-paper hover:text-ink"
            >
              Become a member <span className="arrow">→</span>
            </Link>
            <p className="text-sm text-paper/60">
              <span className="display text-2xl text-paper">{inr(m.price.amountInr)}</span> / year · GST included
              <br />
              about {inr(Math.round(m.price.amountInr / 12))} a month
            </p>
          </div>
        </div>
        {!compact && (
          <ul className="grid content-start gap-3 sm:grid-cols-2 lg:grid-cols-1 xl:grid-cols-2">
            {perks.map((p) => (
              <li key={p.title} className="flex gap-3">
                <Tick className="mt-0.5 text-brand-400" />
                <span>
                  <span className="block font-semibold text-paper">{p.title}</span>
                  <span className="block text-sm text-paper/55">{p.body}</span>
                </span>
              </li>
            ))}
          </ul>
        )}
      </div>
    </section>
  );
}

/**
 * Slim "Become a member" bar under the top bar on phones and tablets (no side rail there), on every portal page.
 * Non-members only; nothing while loading or when membership is off.
 */
export function MemberStrip({ m }: { m: MembershipView | undefined }) {
  if (!m || m.member || !m.canBuy) return null;
  const lapsed = m.current && m.current.status !== 'ACTIVE';
  return (
    <Link
      href="/membership"
      data-track="portal: member strip"
      className="flex items-center gap-3 border-b border-ink bg-ink px-4 py-2.5 text-paper transition-colors hover:bg-[#23211f] lg:hidden print:hidden"
    >
      <Coin size={26} />
      <span className="min-w-0 flex-1 leading-tight">
        <span className="block truncate text-[14px] font-bold">{lapsed ? 'Renew your membership' : 'Become a member'}</span>
        <span className="block truncate text-[12px] text-paper/65">
          More universities, shown first<span className="hidden sm:inline"> · {num(m.welcomeCoins)} ACI Coins + a coupon</span>
        </span>
      </span>
      <span className="shrink-0 rounded-[4px] bg-brand-600 px-3 py-1.5 text-[13px] font-bold text-white">
        {inr(m.price.amountInr)}/yr <span className="arrow">→</span>
      </span>
    </Link>
  );
}

/** On a scholarship page: what a membership changes for this university. Non-members only. */
export function MemberEdge({ m, university }: { m: MembershipView | undefined; university?: string | null }) {
  if (!m || m.member || !m.canBuy) return null;
  const lim = limitText(m.limits);
  return (
    <Link href="/membership" data-track="portal: member edge" className="scoreboard group relative block p-5 pr-8">
      <span className="checker absolute inset-y-0 right-0 w-2.5" aria-hidden />
      <p className="eyebrow flex items-center gap-2 text-[0.62rem] text-brand-400">
        <Coin size={20} /> Members go first
      </p>
      <p className="display mt-2 text-2xl leading-tight">Be at the top of {university ? `${university}’s` : 'the'} list</p>
      <ul className="mt-3 space-y-1.5 text-sm text-paper/75">
        <li className="flex gap-2">
          <Tick className="!size-4 text-brand-400" /> Members are shown first when universities review athletes
        </li>
        <li className="flex gap-2">
          <Tick className="!size-4 text-brand-400" /> {lim ? `No university limit (free: ${lim})` : 'No university limit'}
        </li>
      </ul>
      <p className="mt-4 font-bold text-paper">
        Become a member · {inr(m.price.amountInr)}/yr <span className="arrow">→</span>
      </p>
    </Link>
  );
}

/** A slim card confirming membership, with the coupon. For members only. */
export function MemberCard({ m }: { m: MembershipView | undefined }) {
  const toast = useToast();
  if (!m?.member || !m.current) return null;
  const coupon = m.current.couponCode;
  return (
    <section className="relative overflow-hidden rounded-[6px] border-2 border-ink bg-chalk p-5" aria-label="Your membership">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <MemberBadge />
          <p className="text-sm text-slate-600">
            {m.current.membershipNo}
            {m.current.endsAt ? ` · valid until ${date(m.current.endsAt)}` : ''}
          </p>
        </div>
        <Link href="/membership" className="eyebrow link-grow text-[0.66rem] text-ink">
          Membership →
        </Link>
      </div>
      {coupon && (
        <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-[4px] border border-dashed border-ink/30 bg-paper px-4 py-3">
          <div>
            <p className="eyebrow text-[0.6rem] text-slate-500">FGSN Learn coupon</p>
            <p className="font-mono text-lg font-bold tracking-wider text-ink">{coupon}</p>
          </div>
          <button
            type="button"
            onClick={() => navigator.clipboard?.writeText(coupon).then(() => toast.success('Coupon copied'))}
            className="rounded-[4px] bg-ink px-3 py-1.5 text-sm font-semibold text-paper"
          >
            Copy
          </button>
        </div>
      )}
    </section>
  );
}

/** Ink "Elite" pill with a shield: 10+ invited athletes are members. */
export function EliteBadge({ className }: { className?: string }) {
  return (
    <span className={clsx('eyebrow inline-flex items-center gap-1.5 rounded-[3px] bg-ink px-2 py-1 text-[0.62rem] font-bold text-paper ring-1 ring-brand-500/70', className)}>
      <span aria-hidden className="text-brand-400">⛨</span> Elite
    </span>
  );
}

/** The ACI Coin: the logo's butterfly-A on a red coin. Used for coins, rewards and membership everywhere. */
export function Coin({ size = 20, className }: { size?: number; className?: string }) {
  return <Image src="/coin.png" alt="" aria-hidden width={size} height={size} className={clsx('inline-block shrink-0 rounded-full', className)} />;
}

/** Red "Member" pill with the ACI Coin. */
export function MemberBadge({ className }: { className?: string }) {
  return (
    <span className={clsx('eyebrow inline-flex items-center gap-1.5 rounded-[3px] bg-brand-600 py-0.5 pl-0.5 pr-2 text-[0.62rem] font-bold text-white', className)}>
      <Coin size={16} /> Member
    </span>
  );
}

/**
 * Three tiles: coins, coupon (unlocked or locked), and the invite code. Each one leads to
 * /rewards or /membership, so the rewards are always one tap away.
 */
export function RewardsStrip({ m, r }: { m: MembershipView | undefined; r: RewardsSummary | undefined }) {
  if (!m && !r) return null;
  const coupon = m?.member ? m.current?.couponCode : null;
  const tile = 'group flex flex-col justify-between gap-4 rounded-[6px] border border-ink/15 bg-chalk p-5 transition-colors hover:border-ink';
  return (
    <section aria-label="Your rewards" className="grid gap-4 sm:grid-cols-3">
      <Link href="/rewards" className={tile}>
        <p className="eyebrow text-[0.62rem] text-slate-500">ACI Coins</p>
        <div>
          <p className="display flex items-center gap-2 text-4xl tabular-nums text-ink">
            <Coin size={34} />
            {num(r?.coins ?? m?.coins ?? 0)}
          </p>
          <p className="mt-1 text-sm text-slate-500">
            {m && !m.member
              ? `Members get ${num(m.welcomeCoins)} to start`
              : m && !m.profileComplete && m.welcomeCoins > 0
                ? `${num(m.welcomeCoins)} arrive when your profile is complete`
                : 'See how to earn more'}{' '}
            <span className="arrow">→</span>
          </p>
        </div>
      </Link>
      {coupon ? (
        <Link href="/rewards#coupons" className={tile}>
          <p className="eyebrow text-[0.62rem] text-slate-500">Your coupon</p>
          <div>
            <p className="font-mono text-xl font-bold tracking-wider text-ink">{coupon}</p>
            <p className="mt-1 text-sm text-slate-500">
              FGSN Learn discount <span className="arrow">→</span>
            </p>
          </div>
        </Link>
      ) : (
        <Link href="/membership" className={clsx(tile, 'border-dashed border-ink/30 bg-paper')}>
          <p className="eyebrow flex items-center gap-1.5 text-[0.62rem] text-slate-500">
            <Lock /> Coupon locked
          </p>
          <div>
            <p className="font-mono text-xl font-bold tracking-wider text-ink/25 blur-[3px] select-none" aria-hidden>
              FGSN-XXXXXX
            </p>
            <p className="mt-1 text-sm font-semibold text-brand-600">
              Unlock with membership <span className="arrow">→</span>
            </p>
          </div>
        </Link>
      )}
      {r?.programme.enabled ? (
        <Link href="/rewards#invite" className={tile}>
          <p className="eyebrow text-[0.62rem] text-slate-500">Invite & earn</p>
          <div>
            <p className="font-mono text-xl font-bold tracking-wider text-ink">{r.code}</p>
            <p className="mt-1 text-sm text-slate-500">
              {r.next ? `+${num(r.next.coins)} coins at ${r.next.at} athletes · ${r.next.at - r.counts.completed} to go` : 'Share your code'} <span className="arrow">→</span>
            </p>
            {(() => {
              const b = r.boosts?.find((x) => !x.reached);
              return b ? (
                <p className="mt-1 text-xs font-semibold text-brand-700">
                  {b.members} invitees become members: {b.multiplier}x coins{b.perks.includes('MASTERCLASS') ? ' + free masterclass' : b.perks.length ? ' + prizes' : ''}
                </p>
              ) : null;
            })()}
          </div>
        </Link>
      ) : (
        <span />
      )}
    </section>
  );
}

export function Lock({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 16 16" aria-hidden className={clsx('size-3.5', className)} fill="none" stroke="currentColor" strokeWidth="1.8">
      <rect x="3" y="7" width="10" height="7" rx="1.5" />
      <path d="M5.5 7V5a2.5 2.5 0 015 0v2" strokeLinecap="round" />
    </svg>
  );
}

/**
 * Narrow card for the profile page's side column: for members, the badge, coins and coupon; for
 * everyone else, the pitch that a member profile goes further.
 */
export function ProfileMembershipCard({ m }: { m: MembershipView | undefined }) {
  const toast = useToast();
  if (!m) return null;
  if (m.member && m.current) {
    const coupon = m.current.couponCode;
    return (
      <div className="scoreboard px-5 py-4">
        <div className="flex items-center justify-between gap-2">
          <MemberBadge />
          <Link href="/rewards" className="text-[13px] font-semibold text-paper/70 hover:text-paper">
            {num(m.coins)} coins →
          </Link>
        </div>
        <p className="mt-3 text-[13px] text-paper/60">Your profile is shown first to universities{m.current.endsAt ? ` until ${date(m.current.endsAt)}` : ''}.</p>
        {coupon && (
          <button
            type="button"
            onClick={() => navigator.clipboard?.writeText(coupon).then(() => toast.success('Coupon copied'))}
            className="mt-3 w-full rounded-[4px] border border-dashed border-paper/30 px-3 py-2 text-left"
          >
            <span className="eyebrow block text-[0.56rem] text-paper/45">FGSN Learn coupon · tap to copy</span>
            <span className="font-mono text-sm font-bold tracking-wider text-paper">{coupon}</span>
          </button>
        )}
      </div>
    );
  }
  if (!m.canBuy) return null;
  const lim = limitText(m.limits);
  return (
    <Link href="/membership" className="group relative block overflow-hidden rounded-[6px] border-2 border-ink bg-chalk p-5 transition-colors hover:bg-paper">
      <span className="checker absolute inset-x-0 top-0 h-2" aria-hidden />
      <p className="eyebrow mt-1 text-[0.6rem] text-brand-600">Free profile</p>
      <p className="display mt-2 text-2xl leading-none">Get more chances</p>
      <ul className="mt-3 space-y-1.5 text-[13px] text-slate-700">
        <li className="flex gap-2">
          <Tick className="!size-4 text-brand-600" /> Shown first to universities
        </li>
        <li className="flex gap-2">
          <Tick className="!size-4 text-brand-600" /> {lim ? `No university limit (free: ${lim})` : 'No university limit'}
        </li>
        <li className="flex gap-2">
          <Tick className="!size-4 text-brand-600" /> {num(m.welcomeCoins)} coins + FGSN Learn coupon
        </li>
      </ul>
      <p className="mt-4 font-bold text-ink">
        Become a member · {inr(m.price.amountInr)}/yr <span className="arrow">→</span>
      </p>
    </Link>
  );
}

const DEAD = ['REJECTED', 'UNIVERSITY_REJECTED', 'WITHDRAWN', 'EXPIRED'];
const TERMINAL = ['AWARDED', ...DEAD];

export interface Usage {
  universities: number;
  open: number;
}

/** An application to a university without a listed scholarship, checked by our team. */
export interface UniversityRequestView {
  id: string;
  universityId: string;
  universityName: string;
  status: UniversityRequestStatus;
  requestedAt: string;
  /** The scholarship application it became */
  applicationId: string | null;
}

export const useUniversityRequests = () => useApi<{ items: UniversityRequestView[] }>('/applications/mine/university-requests');

/** How much of the free allowance the athlete has used, counted the way the application service counts it (free-limits.ts). */
export function useUsage(): Usage | undefined {
  const { data } = useApi<{ items: { universityId: string; status: string }[] }>('/applications/mine', { pageSize: 50 });
  const { data: requests } = useUniversityRequests();
  if (!data || !requests) return undefined;
  const open = data.items.filter((a) => !TERMINAL.includes(a.status));
  const asked = requests.items.filter((r) => OPEN_REQUEST_STATUSES.includes(r.status));
  const covered = new Set(open.map((a) => a.universityId));
  return {
    universities: new Set([...data.items.filter((a) => !DEAD.includes(a.status)), ...asked].map((x) => x.universityId)).size,
    open: open.length + asked.filter((r) => !covered.has(r.universityId)).length,
  };
}

/** True when an athlete without a membership has no free place left for another university. */
export function freeLimitFull(m: MembershipView | undefined, u: Usage | undefined): boolean {
  if (!m || m.member || !u) return false;
  const { nonMemberUniversities: maxU, nonMemberOpenApplications: maxO } = m.limits;
  return (maxU !== null && u.universities >= maxU) || (maxO !== null && u.open >= maxO);
}

/** "2 of 3 used" with one segment per allowed item; turns red when full. */
export function Meter({ label, used, max, dark = false }: { label: string; used: number; max: number; dark?: boolean }) {
  const full = used >= max;
  return (
    <div className="min-w-[10rem]">
      <p className={clsx('flex justify-between gap-3 text-[13px]', dark ? 'text-paper/60' : 'text-slate-600')}>
        <span>{label}</span>
        <span className={clsx('font-bold tabular-nums', full ? (dark ? 'text-brand-400' : 'text-brand-600') : dark ? 'text-paper' : 'text-ink')}>
          {Math.min(used, max)} of {max}
        </span>
      </p>
      <span className="mt-1.5 flex gap-1" aria-hidden>
        {Array.from({ length: max }, (_, i) => (
          <span
            key={i}
            className={clsx('h-2 flex-1 rounded-full', i < used ? (full ? (dark ? 'bg-brand-500' : 'bg-brand-600') : dark ? 'bg-paper' : 'bg-ink') : dark ? 'bg-paper/15' : 'bg-ink/10')}
          />
        ))}
      </span>
    </div>
  );
}

/**
 * Banner on the scholarship pages for athletes without a membership: how much of the free allowance is
 * used, and the way past it. Renders nothing for members or when membership is off.
 */
export function LimitPitch({ m }: { m: MembershipView | undefined }) {
  const u = useUsage();
  if (!m || m.member || !m.canBuy || !u) return null;
  const { nonMemberUniversities: maxU, nonMemberOpenApplications: maxO } = m.limits;
  const meters = [
    maxU !== null ? { label: 'Universities', used: u.universities, max: maxU } : null,
    maxO !== null ? { label: 'Open applications', used: u.open, max: maxO } : null,
  ].filter((x): x is { label: string; used: number; max: number } => !!x);
  const full = meters.some((x) => x.used >= x.max);
  return (
    <section
      aria-label="Free account"
      className={clsx(
        'relative mb-8 grid gap-5 overflow-hidden rounded-[6px] border-2 p-5 pr-8 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-center',
        full ? 'border-brand-600 bg-brand-600/5' : 'border-ink bg-chalk',
      )}
    >
      <span className="checker absolute inset-y-0 right-0 w-3" aria-hidden />
      <div className="min-w-0">
        <p className={clsx('eyebrow text-[0.62rem]', full ? 'text-brand-600' : 'text-slate-500')}>{full ? 'Free limit reached' : 'Free account'}</p>
        <p className="mt-1 font-semibold text-ink">
          {full
            ? 'You have used your free applications. Become a member to apply to more universities and be shown first.'
            : `${limitText(m.limits) ? `Free accounts can apply to ${limitText(m.limits)}. ` : ''}Members have no limit and are shown first.`}
        </p>
        {meters.length > 0 && (
          <div className="mt-3 flex flex-wrap gap-x-8 gap-y-3">
            {meters.map((x) => (
              <Meter key={x.label} {...x} />
            ))}
          </div>
        )}
      </div>
      <Link
        href="/membership"
        className="inline-flex h-11 items-center gap-2 justify-self-start whitespace-nowrap rounded-[4px] bg-brand-600 px-5 font-bold text-white transition-colors hover:bg-ink"
      >
        <Coin size={20} /> Become a member · {inr(m.price.amountInr)}/yr
      </Link>
    </section>
  );
}
