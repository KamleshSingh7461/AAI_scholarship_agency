'use client';

import { useId, useState } from 'react';
import { saveSignupPhone } from '@aci/web-shared/tracking';
import { Icon } from './icons';

/**
 * The one-field sign-up used across the public site: mobile number → the athlete portal's sign-up page, which sends the
 * code at once (the number travels in a 30-minute first-party cookie, never in the URL).
 */
export function PhoneSignup({
  signupUrl,
  source,
  tone = 'light',
  label = 'Get my scholarships',
  autoFocus = false,
  stacked = false,
}: {
  signupUrl: string;
  /** Where on the site the form is, for click tracking and the sign-up page's `from`. */
  source: string;
  tone?: 'light' | 'dark';
  label?: string;
  autoFocus?: boolean;
  /** Field and button on separate lines at every width (narrow places such as the sign-up sheet). */
  stacked?: boolean;
}) {
  const id = useId();
  const [phone, setPhone] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const dark = tone === 'dark';

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const digits = phone.replace(/\D/g, '').replace(/^(91|0)(?=\d{10}$)/, '');
    if (!/^[6-9]\d{9}$/.test(digits)) {
      setError('Enter a 10-digit Indian mobile number.');
      return;
    }
    setBusy(true);
    saveSignupPhone(digits);
    window.location.href = `${signupUrl}&from=${encodeURIComponent(source)}`;
  };

  return (
    <form onSubmit={submit} noValidate className="w-full">
      <label htmlFor={id} className={`mb-2 block text-sm font-bold ${dark ? 'text-chalk' : 'text-ink'}`}>
        Your mobile number
      </label>
      <div className={`flex flex-col gap-2.5 ${stacked ? '' : 'sm:flex-row'}`}>
        <div
          className={`flex h-14 min-w-0 shrink-0 items-center rounded-xl bg-white ring-2 transition-shadow focus-within:ring-brand-600 ${stacked ? '' : 'sm:flex-1'} ${
            error ? 'ring-brand-600' : dark ? 'ring-transparent' : 'ring-ink/15'
          }`}
        >
          <span className="pl-4 pr-2 font-bold text-ink/60">+91</span>
          <input
            id={id}
            type="tel"
            inputMode="numeric"
            autoComplete="tel-national"
            maxLength={14}
            placeholder="98765 43210"
            value={phone}
            autoFocus={autoFocus}
            onChange={(e) => {
              setPhone(e.target.value);
              if (error) setError('');
            }}
            aria-invalid={!!error}
            aria-describedby={`${id}-note`}
            className="h-full min-w-0 flex-1 rounded-r-xl bg-transparent pr-4 text-lg font-semibold tracking-wide text-ink !outline-none placeholder:font-normal placeholder:text-ink/35"
          />
        </div>
        <button
          type="submit"
          disabled={busy}
          data-track={`${source}: register`}
          className="inline-flex h-14 shrink-0 items-center justify-center gap-2 rounded-xl bg-brand-600 px-6 text-[1.05rem] font-extrabold text-white shadow-[0_12px_24px_-12px_rgb(208_38_46/0.8)] transition-transform hover:-translate-y-0.5 hover:bg-brand-700 disabled:opacity-70"
        >
          {busy ? 'Opening…' : label} <Icon name="arrow-right" className="size-5" />
        </button>
      </div>
      <p id={`${id}-note`} className={`mt-2.5 flex items-center gap-1.5 text-[13px] ${error ? 'font-semibold text-brand-600' : dark ? 'text-chalk/70' : 'text-ink/60'}`}>
        {error ? (
          error
        ) : (
          <>
            <Icon name="whatsapp" className="size-4 shrink-0 text-accent-600" />
            Free · we send a 6-digit code on WhatsApp or SMS · no password
          </>
        )}
      </p>
    </form>
  );
}
