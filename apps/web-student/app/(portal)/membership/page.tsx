'use client';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { apiPost, date, openDocument } from '@aci/web-shared';
import { Alert, Button, Card, PageLoader, useToast } from '@aci/web-shared/ui';
import { Coin, MemberBadge, inr, limitText, num, useMembership } from '@/components/membership-promo';
import { BenefitCards, type IconName } from '@/components/reward-art';
import { startCheckout, type PaymentOrderResponse } from '@/lib/checkout';


export default function MembershipPage() {
  const router = useRouter();
  const toast = useToast();
  const { data: m, error } = useMembership();
  const [busy, setBusy] = useState(false);

  if (error) return <Alert tone="error" title="Could not load membership">{(error as Error).message}</Alert>;
  if (!m) return <PageLoader />;

  const buy = async () => {
    setBusy(true);
    try {
      const order = await apiPost<PaymentOrderResponse>('/marketing/membership/checkout');
      await startCheckout(order, (u) => router.push(u));
    } catch (err) {
      toast.error((err as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const lim = limitText(m.limits);
  const benefits: { icon: IconName; title: string; body: string; tag?: string }[] = [
    { icon: 'school', title: 'Apply to more universities', body: lim ? `Free accounts can apply to ${lim}. Members have no limit.` : 'Apply to every university you like.' },
    { icon: 'rocket', title: 'Shown first to universities', body: 'When a university looks at athletes, your application is at the top of the list.' },
    { icon: 'coin', title: `${num(m.welcomeCoins)} ACI Coins`, body: 'Welcome reward in your wallet once your profile is complete.' },
    { icon: 'percent', title: 'FGSN Learn coupon', body: 'Your own discount coupon for FGSN Learn courses.' },
    { icon: 'cap', title: 'Free masterclasses', body: 'Invite athletes who become members: up to 10x coins and free FGSN Masterclasses.', tag: 'Through Rewards & coupons' },
    { icon: 'bell', title: 'Scholarships first', body: 'Hear about new scholarships you qualify for before everyone else.' },
    { icon: 'headset', title: 'Priority support', body: 'Your questions go to the front of the queue.' },
  ];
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
    <div className="space-y-10">
      <header className="border-b-2 border-ink pb-6">
        <p className="eyebrow flex items-center gap-3 text-brand-600">Athlete membership {m.member && <MemberBadge />}</p>
        <h1 className="display rise mt-3 text-[clamp(2.6rem,7vw,5rem)]">{m.member ? 'You are a member.' : 'More universities. More chances.'}</h1>
        <p className="mt-4 max-w-2xl text-slate-600">
          {m.member && m.current?.endsAt
            ? `Membership ${m.current.membershipNo}, valid until ${date(m.current.endsAt)}. Your applications are shown first to universities.`
            : `${lim ? `Free accounts can apply to ${lim}. ` : ''}Members apply to as many universities as they like and are shown first. One year costs ${inr(
                m.price.amountInr,
              )} with GST — about ${inr(Math.round(m.price.amountInr / 12))} a month — and you also get ${num(m.welcomeCoins)} ACI Coins and an FGSN Learn coupon.`}
        </p>
      </header>

      {m.member && !m.profileComplete && m.welcomeCoins > 0 && (
        <Alert tone="warning" title={`Your ${num(m.welcomeCoins)} welcome coins are waiting`}>
          They are credited as soon as your athlete profile is complete.{' '}
          <Link href="/onboarding" className="font-semibold underline">
            Finish your profile →
          </Link>
        </Alert>
      )}

      <div className="grid gap-8 xl:grid-cols-[1fr_340px]">
        <div className="space-y-8">
          <BenefitCards title="Member benefits" items={benefits} />

          <section aria-label="Free and member compared" className="overflow-hidden rounded-[6px] border-2 border-ink">
            <table className="w-full text-sm">
              <thead>
                <tr className="bg-ink text-paper">
                  <th className="px-4 py-3 text-left font-semibold">What you get</th>
                  <th className="w-[22%] px-4 py-3 text-center font-semibold text-paper/60">Free</th>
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
          </section>
        </div>

        <div className="space-y-4 lg:sticky lg:top-20 lg:self-start">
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

          <Card title={m.member ? 'Renew' : 'Become a member'}>
            <p className="text-3xl font-black text-ink">{inr(m.price.amountInr)}</p>
            <p className="text-sm text-slate-500">
              for {m.price.durationMonths} months · includes {inr(m.price.gstInr)} GST ({m.price.gstPercent}%)
            </p>
            {m.canBuy ? (
              <Button className="mt-4 w-full" loading={busy} onClick={buy}>
                {m.member ? 'Renew for another year' : `Become a member · ${inr(m.price.amountInr)}`}
              </Button>
            ) : (
              <p className="mt-4 text-sm text-slate-600">{m.buyBlockedReason}</p>
            )}
            <p className="mt-3 text-xs text-slate-500">
              A GST tax invoice is emailed to you after you pay and kept here. A renewal starts when your current year ends.
            </p>
          </Card>

          {m.invoices.length > 0 && (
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
          )}
        </div>
      </div>
    </div>
  );
}
