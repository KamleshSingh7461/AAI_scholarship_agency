'use client';
import Link from 'next/link';
import { useState, type ReactNode } from 'react';
import { date } from '@aci/web-shared';
import { useApi } from '@aci/web-shared/hooks';
import { Alert, Card, EmptyState, PageLoader, useToast } from '@aci/web-shared/ui';
import { Lock, MemberBadge, inr, useMembership } from '@/components/membership-promo';

interface Mine {
  code: string;
  signupLink: string;
  websiteLink: string;
  programme: { enabled: boolean; tiers: { at: number; coins: number }[]; afterLastTier: number; parentBonusPct: number; expiryDays: number };
  profileComplete: boolean;
  coins: number;
  nextExpiry: { at: string; coins: number } | null;
  earned: { welcome: number; referrals: number; bonus: number; other: number };
  counts: { invited: number; completed: number; pending: number };
  referralCoinsSoFar: number;
  next: { at: number; coins: number } | null;
  invited: { name: string; joinedAt: string; profileCompletedAt: string | null; status: 'COUNTED' | 'SIGNED_UP' | 'UNDER_REVIEW' }[];
}

interface Entry {
  id: string;
  kind: string;
  amount: number;
  expiresAt: string | null;
  note: string | null;
  createdAt: string;
}

const KIND: Record<string, string> = {
  MEMBERSHIP_WELCOME: 'Membership welcome',
  REFERRAL: 'Referral reward',
  REFERRAL_BONUS: 'Referral bonus',
  ADMIN_CREDIT: 'Added by our team',
  ADMIN_DEBIT: 'Removed by our team',
  EXPIRED: 'Expired',
  REDEEMED: 'Redeemed',
  REVERSAL: 'Reversed',
};

const STATUS: Record<Mine['invited'][number]['status'], { label: string; cls: string }> = {
  COUNTED: { label: 'Counted', cls: 'bg-green-50 text-green-700' },
  SIGNED_UP: { label: 'Signed up — profile not complete', cls: 'bg-amber-50 text-amber-800' },
  UNDER_REVIEW: { label: 'Under review', cls: 'bg-slate-100 text-slate-600' },
};

const num = (n: number) => n.toLocaleString('en-IN');

export default function RewardsPage() {
  const toast = useToast();
  const { data: me, error } = useApi<Mine>('/marketing/rewards/me');
  const { data: ms } = useMembership();
  const [page, setPage] = useState(1);
  const { data: hist } = useApi<{ items: Entry[]; total: number; pageSize: number }>('/marketing/rewards/me/history', { page, pageSize: 20 });

  if (error) return <Alert tone="error" title="Could not load your rewards">{(error as Error).message}</Alert>;
  if (!me) return <PageLoader />;

  const copy = (text: string, what: string) => navigator.clipboard?.writeText(text).then(() => toast.success(`${what} copied`));
  const share = `Join me on Alumni Connect India — sports scholarships for athletes. Sign up with my code ${me.code}: ${me.signupLink}`;
  const p = me.programme;
  const last = p.tiers[p.tiers.length - 1];

  const coupon = ms?.member ? ms.current?.couponCode : null;
  const tierFrom = me.next ? ([...p.tiers].reverse().find((t) => t.at < me.next!.at)?.at ?? 0) : 0;
  const tierPct = me.next ? Math.max(0, Math.min(100, Math.round(((me.counts.completed - tierFrom) / Math.max(1, me.next.at - tierFrom)) * 100))) : 100;

  return (
    <div className="space-y-10">
      <header className="flex flex-wrap items-end justify-between gap-6 border-b-2 border-ink pb-6">
        <div>
          <p className="eyebrow flex items-center gap-3 text-brand-600">
            Rewards & coupons {ms?.member && <MemberBadge />}
          </p>
          <h1 className="display rise mt-3 text-[clamp(2.6rem,7vw,5rem)]">
            <span className="tabular-nums">{num(me.coins)}</span> ACI Coins
          </h1>
          {me.nextExpiry ? (
            <p className="mt-3 text-sm text-slate-600">
              {num(me.nextExpiry.coins)} expire on {date(me.nextExpiry.at)}. Coins last {p.expiryDays} days.
            </p>
          ) : (
            <p className="mt-3 text-sm text-slate-600">Earn coins by becoming a member and by inviting athletes.</p>
          )}
        </div>
        {p.enabled && (
          <Link href="#invite" className="eyebrow link-grow text-[0.7rem] text-ink">
            Invite & earn →
          </Link>
        )}
      </header>

      {!me.profileComplete && (
        <Alert tone="warning" title="Complete your profile to receive rewards">
          Coins are only credited once your own athlete profile is complete.{' '}
          <Link href="/onboarding" className="font-semibold underline">
            Finish your profile →
          </Link>
        </Alert>
      )}

      <section id="coupons" className="scroll-mt-24 space-y-4" aria-label="Your coupons">
        <h2 className="display text-3xl">Your coupons</h2>
        <div className="grid gap-4 lg:grid-cols-2">
          {coupon ? (
            <Ticket>
              <p className="eyebrow text-[0.62rem] text-gold">FGSN Learn · member coupon</p>
              <p className="mt-3 break-all font-mono text-[clamp(1.6rem,4vw,2.25rem)] font-bold tracking-wider">{coupon}</p>
              <p className="mt-2 text-sm text-paper/60">
                Use this code for a discount on FGSN Learn courses.
                {ms?.current?.endsAt ? ` Valid while your membership runs, until ${date(ms.current.endsAt)}.` : ''}
              </p>
              <button type="button" onClick={() => copy(coupon, 'Coupon')} className="mt-5 inline-flex h-10 items-center rounded-[4px] bg-gold px-4 text-sm font-bold text-ink hover:bg-paper">
                Copy coupon
              </button>
            </Ticket>
          ) : (
            <Ticket>
              <p className="eyebrow flex items-center gap-1.5 text-[0.62rem] text-paper/50">
                <Lock /> Locked · FGSN Learn coupon
              </p>
              <p className="mt-3 select-none font-mono text-[clamp(1.6rem,4vw,2.25rem)] font-bold tracking-wider text-paper/25 blur-[4px]" aria-hidden>
                FGSN-7K2QX9
              </p>
              <p className="mt-2 text-sm text-paper/60">
                Members get their own FGSN Learn discount coupon{ms && ms.welcomeCoins > 0 ? `, plus ${num(ms.welcomeCoins)} ACI Coins to start` : ''}.
              </p>
              <Link href="/membership" className="mt-5 inline-flex h-10 items-center gap-2 rounded-[4px] bg-gold px-4 text-sm font-bold text-ink hover:bg-paper">
                Unlock with membership{ms ? ` · ${inr(ms.price.amountInr)}/yr` : ''} <span className="arrow">→</span>
              </Link>
            </Ticket>
          )}
          <div className="flex flex-col justify-between gap-4 rounded-[6px] border-2 border-dashed border-ink/25 p-6">
            <div>
              <p className="eyebrow text-[0.62rem] text-slate-500">Coming soon</p>
              <p className="display mt-2 text-2xl">Spend your coins</p>
              <p className="mt-2 text-sm text-slate-600">
                Soon you can swap ACI Coins for discounts and coupons. Every coin you earn now counts, so keep inviting athletes.
              </p>
            </div>
            <p className="text-sm text-slate-500">
              Your balance: <strong className="tabular-nums text-ink">{num(me.coins)} coins</strong>
            </p>
          </div>
        </div>
      </section>

      {ms && !ms.member && ms.canBuy && (
        <section className="rounded-[6px] border-2 border-ink bg-chalk p-6" aria-label="Members earn more">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <p className="eyebrow text-[0.62rem] text-brand-600">Members earn more</p>
              <p className="display mt-2 text-2xl">Start with {num(ms.welcomeCoins)} coins and a coupon in your pocket.</p>
              <p className="mt-1 text-sm text-slate-600">Plus unlimited universities, and your applications shown first.</p>
            </div>
            <Link href="/membership" className="inline-flex h-11 items-center gap-2 rounded-[4px] bg-ink px-5 font-bold text-paper hover:bg-brand-600">
              See membership <span className="arrow">→</span>
            </Link>
          </div>
        </section>
      )}

      {p.enabled && (
        <section id="invite" className="scroll-mt-24 space-y-4" aria-label="Invite and earn">
          <h2 className="display text-3xl">Invite & earn</h2>
          <div className="grid gap-6 lg:grid-cols-2">
            <Card title="Invite athletes" subtitle="They sign up with your code and complete their profile — you earn coins.">
              <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">Your code</p>
              <p className="mt-1 font-mono text-3xl font-black tracking-wider text-ink">{me.code}</p>
              <div className="mt-4 flex flex-wrap gap-2">
                <button type="button" onClick={() => copy(me.signupLink, 'Link')} className="rounded-lg bg-ink px-4 py-2 text-sm font-semibold text-paper">
                  Copy invite link
                </button>
                <a
                  href={`https://wa.me/?text=${encodeURIComponent(share)}`}
                  target="_blank"
                  rel="noreferrer"
                  className="rounded-lg px-4 py-2 text-sm font-semibold text-ink ring-1 ring-inset ring-slate-300"
                >
                  Share on WhatsApp
                </a>
                <button type="button" onClick={() => copy(me.code, 'Code')} className="rounded-lg px-4 py-2 text-sm font-semibold text-ink ring-1 ring-inset ring-slate-300">
                  Copy code
                </button>
              </div>
              {me.next && (
                <div className="mt-6">
                  <div className="flex items-baseline justify-between gap-3 text-sm">
                    <span className="font-semibold text-ink">
                      {me.counts.completed} of {me.next.at} athletes
                    </span>
                    <span className="text-slate-500">+{num(me.next.coins)} coins next</span>
                  </div>
                  <div className="meter mt-2">
                    <span style={{ width: `${tierPct}%` }} />
                  </div>
                </div>
              )}
            </Card>

            <Card title="How you earn">
              <ul className="space-y-2 text-sm text-slate-700">
                {ms && ms.welcomeCoins > 0 && (
                  <li>
                    <strong>Become a member</strong>: {num(ms.welcomeCoins)} coins welcome
                  </li>
                )}
                {p.tiers.map((t, i) => (
                  <li key={t.at}>
                    <strong>{t.at} athletes</strong>: {i === 0 ? '' : '+'}
                    {num(t.coins)} coins
                  </li>
                ))}
                {p.afterLastTier > 0 && last && (
                  <li>
                    <strong>Every athlete after {last.at}</strong>: +{num(p.afterLastTier)} coins
                  </li>
                )}
                {p.parentBonusPct > 0 && (
                  <li>
                    <strong>Bonus</strong>: when an athlete you invited invites others, you get {p.parentBonusPct}% of the coins they earn.
                  </li>
                )}
              </ul>
              <p className="mt-3 text-xs text-slate-500">An athlete counts once they have signed up with your code and completed their profile.</p>
            </Card>
          </div>
        </section>
      )}

      <div className="grid gap-4 sm:grid-cols-4">
        <Stat label="Athletes invited" value={me.counts.invited} />
        <Stat label="Counted" value={me.counts.completed} />
        <Stat label="Referral coins" value={me.earned.referrals + me.earned.bonus} />
        <Stat label="Next reward" value={me.next ? `+${num(me.next.coins)}` : '—'} sub={me.next ? `at ${me.next.at} athletes (${me.next.at - me.counts.completed} to go)` : undefined} />
      </div>

      <Card title="Athletes you invited">
        {me.invited.length === 0 ? (
          <EmptyState title="Nobody yet">Share your link — athletes who sign up with it appear here.</EmptyState>
        ) : (
          <ul className="divide-y divide-slate-100">
            {me.invited.map((r, i) => (
              <li key={i} className="flex flex-wrap items-center justify-between gap-2 py-3">
                <div>
                  <p className="font-semibold text-ink">{r.name}</p>
                  <p className="text-xs text-slate-500">Joined {date(r.joinedAt)}</p>
                </div>
                <span className={`rounded-full px-3 py-1 text-xs font-semibold ${STATUS[r.status].cls}`}>{STATUS[r.status].label}</span>
              </li>
            ))}
          </ul>
        )}
      </Card>

      <Card title="Coin history">
        {!hist ? (
          <PageLoader />
        ) : hist.items.length === 0 ? (
          <EmptyState title="No coins yet">Coins you earn and spend appear here.</EmptyState>
        ) : (
          <>
            <ul className="divide-y divide-slate-100">
              {hist.items.map((e) => (
                <li key={e.id} className="flex items-center justify-between gap-4 py-3">
                  <div>
                    <p className="font-semibold text-ink">{KIND[e.kind] ?? e.kind}</p>
                    <p className="text-xs text-slate-500">
                      {date(e.createdAt)}
                      {e.note ? ` · ${e.note}` : ''}
                      {e.amount > 0 && e.expiresAt ? ` · expires ${date(e.expiresAt)}` : ''}
                    </p>
                  </div>
                  <span className={`font-bold tabular-nums ${e.amount > 0 ? 'text-green-700' : 'text-slate-500'}`}>
                    {e.amount > 0 ? '+' : ''}
                    {num(e.amount)}
                  </span>
                </li>
              ))}
            </ul>
            {hist.total > hist.pageSize && (
              <div className="mt-3 flex justify-between text-sm">
                <button type="button" disabled={page === 1} onClick={() => setPage(page - 1)} className="font-semibold underline disabled:opacity-40">
                  Newer
                </button>
                <button type="button" disabled={page * hist.pageSize >= hist.total} onClick={() => setPage(page + 1)} className="font-semibold underline disabled:opacity-40">
                  Older
                </button>
              </div>
            )}
          </>
        )}
      </Card>
    </div>
  );
}

function Stat({ label, value, sub }: { label: string; value: number | string; sub?: string }) {
  return (
    <div className="rounded-xl border border-slate-200 bg-white p-4">
      <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">{label}</p>
      <p className="mt-1 text-2xl font-black tabular-nums text-ink">{typeof value === 'number' ? num(value) : value}</p>
      {sub && <p className="mt-1 text-xs text-slate-500">{sub}</p>}
    </div>
  );
}

/** A tear-off coupon: ink panel with punched notches and a dashed tear line. */
function Ticket({ children }: { children: ReactNode }) {
  return (
    <div className="scoreboard relative p-6 pr-12">
      <span className="absolute -left-3 top-1/2 size-6 -translate-y-1/2 rounded-full bg-paper" aria-hidden />
      <span className="absolute -right-3 top-1/2 size-6 -translate-y-1/2 rounded-full bg-paper" aria-hidden />
      <span className="absolute inset-y-4 right-7 border-r-2 border-dashed border-paper/20" aria-hidden />
      {children}
    </div>
  );
}
