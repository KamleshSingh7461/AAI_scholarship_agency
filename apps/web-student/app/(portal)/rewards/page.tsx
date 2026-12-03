'use client';
import Link from 'next/link';
import { useState } from 'react';
import { date } from '@aci/web-shared';
import { useApi } from '@aci/web-shared/hooks';
import { Alert, Card, EmptyState, PageLoader, useToast } from '@aci/web-shared/ui';
import { EliteBadge, MemberBadge, inr, num, useMembership, type RewardsMine } from '@/components/membership-promo';
import { Icon, MilestoneTrack, PrizeTile } from '@/components/reward-art';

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
  REFERRAL_BOOST: 'Member referral boost',
  ADMIN_CREDIT: 'Added by our team',
  ADMIN_DEBIT: 'Removed by our team',
  EXPIRED: 'Expired',
  REDEEMED: 'Redeemed',
  REVERSAL: 'Reversed',
};

const STATUS: Record<RewardsMine['invited'][number]['status'], { label: string; cls: string }> = {
  COUNTED: { label: 'Counted', cls: 'bg-green-50 text-green-700' },
  SIGNED_UP: { label: 'Signed up — profile not complete', cls: 'bg-amber-50 text-amber-800' },
  UNDER_REVIEW: { label: 'Under review', cls: 'bg-slate-100 text-slate-600' },
};

const PERK_TEXT: Record<string, string> = { MASTERCLASS: 'free FGSN Masterclass', GOODIE_BAG: 'goodie bag', ELITE_BADGE: 'Elite badge' };

export default function RewardsPage() {
  const toast = useToast();
  const { data: me, error } = useApi<RewardsMine>('/marketing/rewards/me');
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
  const boosts = me.boosts ?? [];

  // Stops on the tracker: every tier and every member milestone.
  const stopsAt = [...new Set([...p.tiers.map((t) => t.at), ...boosts.map((b) => b.members)])].sort((a, b) => a - b);
  const boostAt = (n: number) => boosts.find((b) => (b.step > 0 ? b.step === n : n > (last?.at ?? 0) && b.members === n));
  const stops = stopsAt.map((at) => {
    const tier = p.tiers.find((t) => t.at === at);
    const b = boostAt(at);
    const after = !tier;
    return {
      at,
      signup: tier ? num(tier.coins) : `+${num(p.afterLastTier)} each`,
      member: b ? `${num(b.coins)}${after ? ' each' : ''}` : tier ? num(tier.coins) : `${num(p.afterLastTier)} each`,
      extra: b?.perks.length ? `+ ${b.perks.map((k) => PERK_TEXT[k] ?? k).join(' + ')}` : undefined,
    };
  });
  // Most you can earn by the last stop, when everyone you invite becomes a member.
  const top = stopsAt[stopsAt.length - 1] ?? 0;
  let maxCoins = 0;
  for (let k = 1; k <= top; k++) {
    const tier = p.tiers.find((t) => t.at === k);
    const base = tier ? tier.coins : k > (last?.at ?? 0) ? p.afterLastTier : 0;
    const b = boosts.find((x) => x.members <= top && (x.step > 0 ? x.step === k : k > (last?.at ?? 0)));
    maxCoins += base * (b?.multiplier ?? 1);
  }

  const masterclasses = me.perks.filter((x) => x.kind === 'MASTERCLASS');
  const bag = me.perks.find((x) => x.kind === 'GOODIE_BAG');
  const mcBoosts = boosts.filter((b) => b.perks.includes('MASTERCLASS'));
  const bagBoost = boosts.find((b) => b.perks.includes('GOODIE_BAG'));
  const eliteBoost = boosts.find((b) => b.perks.includes('ELITE_BADGE'));
  const nextMc = mcBoosts.find((b) => !masterclasses.some((x) => x.milestone === b.members));

  return (
    <div className="space-y-10">
      <header className="flex flex-wrap items-end justify-between gap-6 border-b-2 border-ink pb-6">
        <div>
          <p className="eyebrow flex flex-wrap items-center gap-3 text-brand-600">
            Rewards & coupons {ms?.member && <MemberBadge />} {me.elite && <EliteBadge />}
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

      {/* ------------------------------------------------ referral tracker */}
      {p.enabled && (
        <section id="invite" className="scroll-mt-24 overflow-hidden rounded-[14px] border-2 border-ink bg-chalk" aria-label="Invite and earn">
          <div className="flex flex-wrap items-center justify-between gap-4 p-5 sm:p-6">
            <div className="flex items-center gap-4">
              <span className="grid size-14 shrink-0 place-items-center rounded-full bg-brand-600 text-white shadow-[0_6px_18px_rgb(208_38_46/0.35)]">
                <Icon name="coin" className="size-7" />
              </span>
              <div>
                <p className="display text-[clamp(1.5rem,3.5vw,2.25rem)] leading-none">Earn up to {num(maxCoins)} ACI Coins</p>
                <p className="mt-1 text-sm text-slate-600">
                  when {top} athletes you invite join and buy the membership
                  {eliteBoost ? ', plus masterclasses, a goodie bag and the Elite badge' : ''}
                </p>
              </div>
            </div>
            <a
              href={`https://wa.me/?text=${encodeURIComponent(share)}`}
              target="_blank"
              rel="noreferrer"
              className="inline-flex h-11 items-center gap-2 rounded-[8px] bg-ink px-5 font-bold text-paper hover:bg-brand-600"
            >
              Refer now <span className="arrow">→</span>
            </a>
          </div>

          <div className="px-5 pb-6 pt-2 sm:px-8">
            <MilestoneTrack stops={stops} signups={me.counts.completed} members={me.memberReferrals} />
            <p className="mt-5 flex flex-wrap gap-x-5 gap-y-1 text-sm text-slate-600">
              <span>
                <span className="mr-1.5 inline-block size-2.5 rounded-full bg-brand-600/60 align-middle" />
                {me.counts.completed} joined
              </span>
              <span>
                <span className="mr-1.5 inline-block size-2.5 rounded-full bg-gold align-middle" />
                {me.memberReferrals} became members
              </span>
              {me.next && (
                <span className="font-semibold text-ink">
                  Next: +{num(me.next.coins)} at {me.next.at} athletes ({me.next.at - me.counts.completed} to go)
                </span>
              )}
            </p>
          </div>

          <div className="grid gap-4 border-t border-ink/10 bg-paper/60 p-5 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-center sm:p-6">
            <div>
              <p className="eyebrow text-[0.62rem] text-slate-500">Your invite code</p>
              <p className="mt-1 font-mono text-3xl font-black tracking-wider text-ink">{me.code}</p>
            </div>
            <div className="flex flex-wrap gap-2">
              <button type="button" onClick={() => copy(me.signupLink, 'Link')} className="rounded-[8px] bg-ink px-4 py-2 text-sm font-semibold text-paper">
                Copy invite link
              </button>
              <a
                href={`https://wa.me/?text=${encodeURIComponent(share)}`}
                target="_blank"
                rel="noreferrer"
                className="rounded-[8px] bg-chalk px-4 py-2 text-sm font-semibold text-ink ring-1 ring-inset ring-slate-300"
              >
                Share on WhatsApp
              </a>
              <button type="button" onClick={() => copy(me.code, 'Code')} className="rounded-[8px] bg-chalk px-4 py-2 text-sm font-semibold text-ink ring-1 ring-inset ring-slate-300">
                Copy code
              </button>
            </div>
          </div>

          <div className="flex flex-wrap justify-between gap-2 bg-ink px-5 py-3 text-[13px] text-paper/85 sm:px-6">
            <span>
              An athlete counts once their profile is complete · a member once they pay for the annual membership
              {p.parentBonusPct > 0 ? ` · you also get ${p.parentBonusPct}% of what your invitees earn from their own invites` : ''}
            </span>
            <span className="text-paper/55">Coins last {p.expiryDays} days</span>
          </div>
        </section>
      )}

      {/* ------------------------------------------------ coupons & prizes */}
      <section id="coupons" className="scroll-mt-24 space-y-4" aria-label="Your coupons and prizes">
        <div className="flex flex-wrap items-end justify-between gap-2">
          <h2 className="display text-3xl">Your coupons & prizes</h2>
          {ms && !ms.member && ms.canBuy && (
            <Link href="/membership" className="text-sm font-semibold text-brand-600 underline">
              Unlock more with membership →
            </Link>
          )}
        </div>
        <div className="grid gap-4 md:grid-cols-2">
          {coupon ? (
            <PrizeTile
              icon="percent"
              stub="gold"
              title="FGSN Learn discount"
              action={
                <button type="button" onClick={() => copy(coupon, 'Coupon')} className="text-sm font-bold text-brand-600 underline">
                  Copy coupon
                </button>
              }
            >
              <span className="font-mono text-base font-bold tracking-wider text-ink">{coupon}</span>
              {ms?.current?.endsAt ? <span className="block text-xs">Member coupon · valid until {date(ms.current.endsAt)}</span> : null}
            </PrizeTile>
          ) : (
            <PrizeTile
              icon="percent"
              stub="gold"
              locked
              title="FGSN Learn discount"
              action={
                <Link href="/membership" className="text-sm font-bold text-brand-600 underline">
                  Unlock with membership{ms ? ` · ${inr(ms.price.amountInr)}/yr` : ''} →
                </Link>
              }
            >
              Your own discount coupon for FGSN Learn courses{ms && ms.welcomeCoins > 0 ? `, plus ${num(ms.welcomeCoins)} welcome coins` : ''}.
            </PrizeTile>
          )}

          {masterclasses.map((mc) => (
            <PrizeTile
              key={mc.id}
              icon="cap"
              stub="red"
              title={mc.status === 'DELIVERED' ? 'FGSN Masterclass · used' : 'Free FGSN Masterclass'}
              action={
                mc.couponCode && mc.status === 'UNLOCKED' ? (
                  <button type="button" onClick={() => copy(mc.couponCode!, 'Masterclass coupon')} className="text-sm font-bold text-brand-600 underline">
                    Copy coupon
                  </button>
                ) : undefined
              }
            >
              <span className="font-mono text-base font-bold tracking-wider text-ink">{mc.couponCode}</span>
              <span className="block text-xs">Unlocked when {mc.milestone} athletes you invited became members</span>
            </PrizeTile>
          ))}
          {nextMc && (
            <PrizeTile icon="cap" stub="red" locked title="Free FGSN Masterclass">
              Unlocks when {nextMc.members} athletes you invite buy the membership ({Math.min(me.memberReferrals, nextMc.members)}/{nextMc.members}).
            </PrizeTile>
          )}

          {bagBoost &&
            (bag ? (
              <PrizeTile icon="gift" stub="green" title={bag.status === 'DELIVERED' ? 'Goodie bag · sent' : 'Goodie bag unlocked'}>
                {bag.status === 'DELIVERED'
                  ? `Sent${bag.deliveredAt ? ` on ${date(bag.deliveredAt)}` : ''}${bag.note ? ` · ${bag.note}` : ''}.`
                  : 'Our team will contact you and send it to the address on your profile.'}
              </PrizeTile>
            ) : (
              <PrizeTile icon="gift" stub="green" locked title="Goodie bag">
                When {bagBoost.members} athletes you invite buy the membership ({Math.min(me.memberReferrals, bagBoost.members)}/{bagBoost.members}).
              </PrizeTile>
            ))}

          {eliteBoost &&
            (me.elite ? (
              <PrizeTile icon="shield" stub="ink" title="Elite athlete badge">
                Shown on your profile while {eliteBoost.members} or more athletes you invited are members.
              </PrizeTile>
            ) : (
              <PrizeTile icon="shield" stub="ink" locked title="Elite athlete badge">
                When {eliteBoost.members} athletes you invite buy the membership ({Math.min(me.memberReferrals, eliteBoost.members)}/{eliteBoost.members}).
              </PrizeTile>
            ))}

          <PrizeTile icon="ticket" stub="ink" locked title="Spend your coins">
            Coming soon: swap ACI Coins for discounts and coupons. Your balance: <strong className="text-ink">{num(me.coins)} coins</strong>.
          </PrizeTile>
        </div>
      </section>

      <div className="grid gap-4 sm:grid-cols-4">
        <Stat label="Athletes invited" value={me.counts.invited} />
        <Stat label="Counted" value={me.counts.completed} />
        <Stat label="Became members" value={me.memberReferrals} />
        <Stat label="Referral coins" value={me.earned.referrals + me.earned.bonus + (me.earned.boost ?? 0)} />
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
                <span className="flex flex-wrap gap-2">
                  {r.member && <MemberBadge />}
                  <span className={`rounded-full px-3 py-1 text-xs font-semibold ${STATUS[r.status].cls}`}>{STATUS[r.status].label}</span>
                </span>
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
