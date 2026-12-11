'use client';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { useToast } from '@aci/web-shared/ui';
import { startCheckout } from '@/lib/checkout';
import { CheckoutCancelled, membershipCheckout } from '@/lib/membership-checkout';
import { Coin, inr, type MembershipView } from './membership-promo';

/** Pages where the bar would only repeat what the page is about (buying, or finishing a payment). */
export const PAY_BAR_HIDDEN = [/^\/membership/, /^\/payments\/return/];

/**
 * Starts the membership payment straight away (the same order the Membership page creates), so "Pay" goes to the
 * gateway in one tap from anywhere.
 */
export function useMembershipCheckout() {
  const router = useRouter();
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const pay = async () => {
    if (busy) return;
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
  return { pay, busy };
}

/** Desktop: the "pay and become a member" strip above every page, for athletes who are not members yet. */
export function MemberPayBar({ m }: { m: MembershipView }) {
  const { pay, busy } = useMembershipCheckout();
  const lapsed = !!m.current && m.current.status !== 'ACTIVE';
  return (
    <div className="sticky top-0 z-30 border-b border-brand-700/40 bg-ink text-paper print:hidden">
      <div className="mx-auto flex w-full max-w-6xl flex-wrap items-center gap-x-5 gap-y-2 px-4 py-3 sm:px-6 lg:px-12">
        <Coin size={28} />
        <p className="min-w-0 flex-1 text-[14px] leading-snug">
          <strong className="font-extrabold">{lapsed ? 'Your membership has ended.' : 'Become a member to get seen first.'}</strong>{' '}
          <span className="text-paper/70">Unlimited universities, priority with universities, {m.welcomeCoins.toLocaleString('en-IN')} ACI Coins.</span>
        </p>
        <button
          onClick={pay}
          disabled={busy}
          className="eyebrow flex h-10 items-center gap-2 rounded-[4px] bg-brand-600 px-4 text-[0.7rem] font-bold text-white transition-colors hover:bg-brand-700 disabled:opacity-60"
        >
          {busy ? 'Opening payment…' : `Pay ${inr(m.price.amountInr)} · become a member`}
        </button>
      </div>
    </div>
  );
}
