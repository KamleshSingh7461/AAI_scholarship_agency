'use client';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { apiPost, date, openDocument } from '@aci/web-shared';
import { useApi } from '@aci/web-shared/hooks';
import { Alert, Button, Card, PageLoader, useToast } from '@aci/web-shared/ui';
import { startCheckout, type PaymentOrderResponse } from '@/lib/checkout';

interface MembershipView {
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
  invoices: { membershipId: string; membershipNo: string; paidAt: string | null; amountInr: number; status: string; invoiceNo: string | null; invoiceDocumentId: string | null }[];
}

const inr = (n: number) => `₹${n.toLocaleString('en-IN', { maximumFractionDigits: 2 })}`;
const num = (n: number) => n.toLocaleString('en-IN');

export default function MembershipPage() {
  const router = useRouter();
  const toast = useToast();
  const { data: m, error } = useApi<MembershipView>('/marketing/membership');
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

  const lim = m.limits;
  const perks: { title: string; body: string }[] = [
    {
      title: 'Unlimited universities',
      body:
        lim.nonMemberUniversities !== null || lim.nonMemberOpenApplications !== null
          ? `Send your profile to as many universities as you like, with as many open applications as you need. Without a membership: ${[
              lim.nonMemberUniversities !== null ? `${lim.nonMemberUniversities} universit${lim.nonMemberUniversities === 1 ? 'y' : 'ies'}` : null,
              lim.nonMemberOpenApplications !== null ? `${lim.nonMemberOpenApplications} open application${lim.nonMemberOpenApplications === 1 ? '' : 's'}` : null,
            ]
              .filter(Boolean)
              .join(' and ')}.`
          : 'Send your profile to as many universities as you like.',
    },
    { title: 'Priority with universities', body: 'Your applications are shown first when universities review athletes.' },
    { title: 'Scholarships first', body: 'Hear about new scholarships you are eligible for before everyone else.' },
    { title: `${num(m.welcomeCoins)} ACI Coins`, body: 'A welcome reward in your ACI Coins wallet, credited once your profile is complete.' },
    { title: 'FGSN Learn coupon', body: 'Your own discount coupon for courses on FGSN Learn.' },
    { title: 'Priority support', body: 'Your questions go to the front of the queue with our support team.' },
  ];

  return (
    <div className="space-y-10">
      <header className="border-b-2 border-ink pb-6">
        <p className="eyebrow text-brand-600">Athlete membership</p>
        <h1 className="display rise mt-3 text-[clamp(2.6rem,7vw,5rem)]">{m.member ? 'You are a member.' : 'Get seen by more universities.'}</h1>
        <p className="mt-4 max-w-2xl text-slate-600">
          {m.member && m.current?.endsAt
            ? `Membership ${m.current.membershipNo}, valid until ${date(m.current.endsAt)}.`
            : `One year of membership for ${inr(m.price.amountInr)}, GST included.`}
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
        <ul className="grid gap-4 sm:grid-cols-2">
          {perks.map((p) => (
            <li key={p.title} className="rounded-xl border border-slate-200 bg-white p-5">
              <p className="font-bold text-ink">{p.title}</p>
              <p className="mt-1 text-sm text-slate-600">{p.body}</p>
            </li>
          ))}
        </ul>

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
                {m.member ? 'Renew for another year' : 'Pay and become a member'}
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
