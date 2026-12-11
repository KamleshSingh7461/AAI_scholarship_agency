'use client';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import clsx from 'clsx';
import { date, openDocument } from '@aci/web-shared';
import { Alert, Button, Card, PageLoader, useToast } from '@aci/web-shared/ui';
import { Coin, MemberBadge, Meter, inr, limitText, num, useMembership, useUsage } from '@/components/membership-promo';
import { Icon, type IconName } from '@/components/reward-art';
import { startCheckout } from '@/lib/checkout';
import { CheckoutCancelled, membershipCheckout } from '@/lib/membership-checkout';


export default function MembershipPage() {
  const router = useRouter();
  const toast = useToast();
  const { data: m, error } = useMembership();
  const usage = useUsage();
  const [busy, setBusy] = useState(false);
  // Phones and tablets: a buy bar at the bottom once the price card has scrolled away.
  const offerRef = useRef<HTMLDivElement>(null);
  const [offerGone, setOfferGone] = useState(false);
  useEffect(() => {
    const el = offerRef.current;
    if (!el) return;
    const io = new IntersectionObserver(([e]) => setOfferGone(!e.isIntersecting && e.boundingClientRect.top < 0));
    io.observe(el);
    return () => io.disconnect();
  }, [m]);

  if (error) return <Alert tone="error" title="Could not load membership">{(error as Error).message}</Alert>;
  if (!m) return <PageLoader />;

  const buy = async () => {
    setBusy(true);
    try {
      const order = await membershipCheckout();
      await startCheckout(order, (u) => router.push(u));
    } catch (err) {
      if (!(err instanceof CheckoutCancelled)) toast.error((err as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const lim = limitText(m.limits);
  const benefits: { icon: IconName; title: string; body: string; tag?: string }[] = [
    { icon: 'school', title: 'Apply to every university', body: lim ? `No limit. Free accounts stop at ${lim}.` : 'No limit on universities.' },
    { icon: 'rocket', title: 'Shown first to universities', body: 'Your application is at the top of their list.' },
    { icon: 'coin', title: `${num(m.welcomeCoins)} ACI Coins`, body: 'In your wallet once your profile is complete.' },
    { icon: 'percent', title: 'FGSN Learn coupon', body: 'Your own discount on FGSN Learn courses.' },
    { icon: 'bell', title: 'New scholarships first', body: 'Hear about ones you qualify for before others.' },
    { icon: 'headset', title: 'Priority support', body: 'Your questions are answered first.' },
    { icon: 'cap', title: 'Free masterclasses', body: 'Invite athletes who join: up to 10x coins.', tag: 'Rewards' },
  ];
  const buying = !m.member && m.canBuy;
  const invoices = (
            <Card title="Tax invoices">
              <ul className="divide-y divide-slate-100 text-sm">
                {m.invoices.map((i) => (
                  <li key={i.membershipId} className="flex items-center justify-between gap-3 py-2">
                    <div className="min-w-0">
                      <p className="font-semibold text-ink">{i.invoiceNo ?? i.membershipNo}</p>
                      <p className="text-xs text-slate-500">
                        {i.paidAt ? date(i.paidAt) : ''} · {inr(i.amountInr)}
                        {i.status === 'REFUNDED' ? ' · refunded' : ''}
                      </p>
                    </div>
                    {i.invoiceDocumentId ? (
                      <button type="button" className="shrink-0 text-xs font-semibold text-brand-600 underline" onClick={() => openDocument(i.invoiceDocumentId!)}>
                        Download
                      </button>
                    ) : (
                      <span className="shrink-0 text-xs text-slate-500">Being prepared</span>
                    )}
                  </li>
                ))}
              </ul>
            </Card>
  );
  const buyButton = (
    <Button className="w-full" loading={busy} onClick={buy} data-track="membership: buy">
      {m.member ? 'Renew for another year' : `Become a member · ${inr(m.price.amountInr)}`}
    </Button>
  );
  const rows: [string, string, string][] = [
    ['Universities you can apply to', m.limits.nonMemberUniversities !== null ? String(m.limits.nonMemberUniversities) : 'Unlimited', 'Unlimited'],
    ['Open applications at a time', m.limits.nonMemberOpenApplications !== null ? String(m.limits.nonMemberOpenApplications) : 'Standard', 'Unlimited'],
    ['Where universities see you', 'After members', 'Shown first'],
    ['Welcome ACI Coins', '—', num(m.welcomeCoins)],
    ['FGSN Learn coupon', '—', 'Yours to keep'],
    ['New scholarship alerts', 'Standard', 'First to hear'],
    ['Support', 'Standard', 'Priority'],
  ];

  return (
    <div className={clsx('space-y-6', buying && 'pb-24 lg:pb-0')}>
      {m.member && (
        <header>
          <p className="eyebrow flex items-center gap-3 text-brand-600">
            Athlete membership <MemberBadge />
          </p>
          <h1 className="display mt-2 text-4xl">You are a member</h1>
          {m.current?.endsAt && (
            <p className="mt-2 text-slate-600">
              {m.current.membershipNo} · valid until {date(m.current.endsAt)}. You are shown first to universities.
            </p>
          )}
        </header>
      )}

      {m.member && !m.profileComplete && m.welcomeCoins > 0 && (
        <Alert tone="warning" title={`Your ${num(m.welcomeCoins)} welcome coins are waiting`}>
          They are credited as soon as your athlete profile is complete.{' '}
          <Link href="/onboarding" className="font-semibold underline">
            Finish your profile →
          </Link>
        </Alert>
      )}

      <div className="grid gap-6 lg:grid-cols-[1fr_360px] lg:gap-8">
        {/* Price and button: first on phones and tablets, right column on desktop. */}
        {!m.member && (
          <div ref={offerRef} className="lg:sticky lg:top-8 lg:col-start-2 lg:row-start-1 lg:self-start">
            <section aria-label="Membership price" className="scoreboard relative p-5 pr-8 sm:p-7 sm:pr-10">
              <span className="checker absolute inset-y-0 right-0 w-2.5" aria-hidden />
              <p className="eyebrow flex items-center gap-2 text-[0.62rem] text-brand-400">
                <Coin size={22} /> Athlete membership
              </p>
              <p className="mt-3 flex items-baseline gap-2">
                <span className="display text-[3.25rem] leading-none text-paper">{inr(m.price.amountInr)}</span>
                <span className="text-paper/70">/ year</span>
              </p>
              <p className="mt-1 text-sm text-paper/60">about {inr(Math.round(m.price.amountInr / 12))} a month · GST included</p>
              {usage && m.limits.nonMemberUniversities !== null && (
                <div className="mt-5">
                  <Meter label="Free universities used" used={usage.universities} max={m.limits.nonMemberUniversities} dark />
                </div>
              )}
              <div className="mt-5">{m.canBuy ? buyButton : <p className="text-sm text-paper/70">{m.buyBlockedReason}</p>}</div>
              <p className="mt-3 text-xs text-paper/50">One payment for {m.price.durationMonths} months. GST invoice by email.</p>
            </section>
          </div>
        )}

        <div className="space-y-6 lg:col-start-1 lg:row-start-1">
          <section aria-label="What members get">
            <p className="eyebrow text-[0.65rem] text-brand-600">{m.member ? 'Your member perks' : 'What you get'}</p>
            <ul className="mt-3 grid gap-3 sm:grid-cols-2">
              {benefits.map((b, i) => (
                <li
                  key={b.title}
                  className={clsx(
                    'flex items-start gap-3 rounded-[6px] p-4',
                    i < 2 ? 'border-2 border-ink bg-white' : 'border border-ink/15 bg-white/70',
                    benefits.length % 2 === 1 && i === benefits.length - 1 && 'sm:col-span-2',
                  )}
                >
                  <span className={clsx('grid shrink-0 place-items-center rounded-full bg-brand-600 text-white', i < 2 ? 'size-11' : 'size-9')}>
                    <Icon name={b.icon} className={i < 2 ? 'size-6' : 'size-5'} />
                  </span>
                  <span className="min-w-0">
                    <span className={clsx('block font-bold leading-snug text-ink', i < 2 ? 'text-[17px]' : 'text-[15px]')}>
                      {b.title}
                      {b.tag && <span className="eyebrow ml-2 align-middle text-[0.55rem] text-slate-500">{b.tag}</span>}
                    </span>
                    <span className="mt-0.5 block text-sm text-slate-600">{b.body}</span>
                  </span>
                </li>
              ))}
            </ul>
          </section>

          <details className="group overflow-hidden rounded-[6px] border-2 border-ink">
            <summary className="flex cursor-pointer list-none items-center justify-between gap-3 bg-ink px-4 py-3 font-semibold text-paper">
              Compare free and member
              <span className="transition-transform group-open:rotate-45" aria-hidden>
                +
              </span>
            </summary>
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-ink/15 bg-white">
                  <th className="px-4 py-3 text-left font-semibold">What you get</th>
                  <th className="w-[22%] px-4 py-3 text-center font-semibold text-slate-500">Free</th>
                  <th className="w-[26%] bg-brand-600 px-4 py-3 text-center font-bold text-white">
                    <span className="inline-flex items-center gap-1.5">
                      <Coin size={18} /> Member
                    </span>
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-dashed divide-ink/15 bg-white">
                {rows.map(([label, free, member]) => (
                  <tr key={label}>
                    <td className="px-4 py-3 text-ink">{label}</td>
                    <td className="px-4 py-3 text-center text-slate-500">{free}</td>
                    <td className="bg-brand-600/5 px-4 py-3 text-center font-bold text-ink">{member}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </details>
          {!m.member && m.invoices.length > 0 && invoices}
        </div>

        {m.member && (
        <div className="space-y-4 lg:sticky lg:top-8 lg:col-start-2 lg:row-start-1 lg:self-start">
          {m.member && m.current ? (
            <Card title="Your membership">
              <dl className="space-y-2 text-sm">
                <div className="flex justify-between gap-4">
                  <dt className="text-slate-500">Number</dt>
                  <dd className="font-semibold">{m.current.membershipNo}</dd>
                </div>
                <div className="flex justify-between gap-4">
                  <dt className="text-slate-500">Valid</dt>
                  <dd className="font-semibold">
                    {m.current.startsAt ? date(m.current.startsAt) : '—'} – {m.current.endsAt ? date(m.current.endsAt) : '—'}
                  </dd>
                </div>
                {m.upcoming && (
                  <div className="flex justify-between gap-4">
                    <dt className="text-slate-500">Next year</dt>
                    <dd className="font-semibold">until {m.upcoming.endsAt ? date(m.upcoming.endsAt) : '—'}</dd>
                  </div>
                )}
                <div className="flex justify-between gap-4">
                  <dt className="text-slate-500">ACI Coins</dt>
                  <dd className="font-semibold">
                    <Link href="/rewards" className="underline">
                      {num(m.coins)}
                    </Link>
                  </dd>
                </div>
              </dl>
              {m.current.couponCode && (
                <div className="mt-4 rounded-lg bg-slate-50 p-3">
                  <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">FGSN Learn coupon</p>
                  <p className="mt-1 font-mono text-lg font-bold tracking-wider text-ink">{m.current.couponCode}</p>
                  <button
                    type="button"
                    className="mt-1 text-xs font-semibold text-brand-600 underline"
                    onClick={() => navigator.clipboard?.writeText(m.current!.couponCode!).then(() => toast.success('Coupon copied'))}
                  >
                    Copy
                  </button>
                </div>
              )}
            </Card>
          ) : null}

          <Card title="Renew">
            <p className="text-3xl font-black text-ink">{inr(m.price.amountInr)}</p>
            <p className="text-sm text-slate-500">
              for {m.price.durationMonths} months · includes {inr(m.price.gstInr)} GST ({m.price.gstPercent}%)
            </p>
            {m.canBuy ? <div className="mt-4">{buyButton}</div> : <p className="mt-4 text-sm text-slate-600">{m.buyBlockedReason}</p>}
            <p className="mt-3 text-xs text-slate-500">
              A GST tax invoice is emailed to you after you pay and kept here. A renewal starts when your current year ends.
            </p>
          </Card>

          {m.invoices.length > 0 && invoices}
        </div>
        )}
      </div>

      {buying && (
        <div
          className={clsx(
            'fixed inset-x-0 bottom-0 z-30 border-t border-ink bg-ink px-4 py-3 transition-transform duration-200 lg:hidden print:hidden',
            offerGone ? 'translate-y-0' : 'translate-y-full',
          )}
          aria-hidden={!offerGone}
        >
          <div className="mx-auto flex max-w-2xl items-center gap-3">
            <Coin size={30} />
            <p className="min-w-0 flex-1 leading-tight text-paper">
              <span className="block font-bold">{inr(m.price.amountInr)} / year</span>
              <span className="block truncate text-xs text-paper/60">More universities, shown first</span>
            </p>
            <Button loading={busy} onClick={buy} tabIndex={offerGone ? 0 : -1} data-track="membership: buy bar">
              Become a member
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}
