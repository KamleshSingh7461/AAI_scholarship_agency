'use client';
import { HOME_COUNTRY, normalizePhone, splitE164, toE164 } from '@aci/contracts';
import clsx from 'clsx';
import { Mail, MessageCircle, Smartphone } from 'lucide-react';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { api, ApiError } from './api';
import { useAuth, type SessionUser } from './auth';
import { CountrySelect, phonePlaceholder, phoneProblem } from './country-select';
import { Alert, Button, Field, Input } from './ui';

type Channel = 'WHATSAPP' | 'SMS' | 'EMAIL';
const CHANNEL_LABEL: Record<Channel, string> = { WHATSAPP: 'WhatsApp', SMS: 'SMS', EMAIL: 'email' };

interface ChallengeResponse {
  challengeId: string;
  channel: Channel;
  maskedPhone?: string;
  maskedEmail?: string;
  /** false: SMS cannot reach this number (outside India), so only WhatsApp is offered */
  smsAvailable?: boolean;
  expiresInSeconds: number;
  resendAfterSeconds: number;
  devCode?: string;
}

/**
 * Passwordless login: phone number → 6-digit code by WhatsApp (default) or SMS.
 * `audience="staff"` only lets existing staff in, and can also send the code to the account's email address;
 * `audience="student"` also creates new athlete accounts.
 */
export function OtpLogin({
  audience,
  onSuccess,
  title,
  subtitle,
  referral,
  initialPhone,
  autoSend,
}: {
  audience: 'student' | 'staff';
  onSuccess: (user: SessionUser, isNewUser: boolean) => void;
  title?: string;
  subtitle?: string;
  /**
   * Athlete sign-up only: show the optional staff referral code field. `open` shows it straight away (sign-up page or
   * a pre-filled code); otherwise it sits behind a "Have a referral code?" link. The code is kept only for new accounts.
   */
  referral?: { initial?: string; open?: boolean };
  /** Number already typed elsewhere (the public site's quiz), so the athlete only has to tap "Send code". */
  initialPhone?: string;
  /** Send the code to `initialPhone` straight away and open on "Enter your code" (the number was already asked for). */
  autoSend?: boolean;
}) {
  const { setSession } = useAuth();
  const [given] = useState(() => {
    const e164 = initialPhone ? normalizePhone(initialPhone) : null;
    return e164 ? splitE164(e164) : null;
  });
  const [country, setCountry] = useState(given?.country.iso ?? HOME_COUNTRY);
  const [phone, setPhone] = useState(given?.national ?? initialPhone ?? '');
  const abroad = country !== HOME_COUNTRY;
  const [email, setEmail] = useState('');
  const [refCode, setRefCode] = useState(referral?.initial ?? '');
  const [refOpen, setRefOpen] = useState(!!referral?.open || !!referral?.initial);
  const [refError, setRefError] = useState<string | null>(null);
  const [refOk, setRefOk] = useState(false);
  const [channel, setChannel] = useState<Channel>('WHATSAPP');
  // SMS from our Indian route does not reach other countries; after a code is sent the server says if SMS is possible.
  const channels: Channel[] = audience === 'staff' ? ['WHATSAPP', 'SMS', 'EMAIL'] : abroad ? ['WHATSAPP'] : ['WHATSAPP', 'SMS'];
  const [challenge, setChallenge] = useState<ChallengeResponse | null>(null);
  const [digits, setDigits] = useState<string[]>(Array(6).fill(''));
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(!!(autoSend && initialPhone));
  const [cooldown, setCooldown] = useState(0);
  const refs = useRef<(HTMLInputElement | null)[]>([]);
  const autoSent = useRef(false);

  useEffect(() => {
    if (cooldown <= 0) return;
    const t = setTimeout(() => setCooldown((c) => c - 1), 1000);
    return () => clearTimeout(t);
  }, [cooldown]);

  /** Checks the referral code before sending the OTP. A lookup that fails (offline service) does not block sign-up. */
  const checkReferral = async (): Promise<boolean> => {
    const code = refCode.trim().toUpperCase();
    setRefError(null);
    if (!referral || !code) return true;
    if (!/^[A-Z0-9_-]{2,40}$/.test(code)) {
      setRefError('Use only letters and numbers, as on your referral card.');
      return false;
    }
    try {
      const r = await api<{ valid: boolean }>(`/marketing/referral/${encodeURIComponent(code)}`);
      if (!r.valid) {
        setRefError('We could not find this referral code. Check it, or leave it empty.');
        return false;
      }
      setRefOk(true);
    } catch {
      /* lookup unavailable: keep the code and continue */
    }
    return true;
  };

  const request = async (e?: FormEvent, ch = channel) => {
    e?.preventDefault();
    setError(null);
    const e164 = ch === 'EMAIL' ? null : toE164(country, phone);
    if (ch !== 'EMAIL' && !e164) {
      setError(phoneProblem(country));
      setLoading(false);
      return;
    }
    if (e && !(await checkReferral())) return;
    setLoading(true);
    try {
      const r = await api<ChallengeResponse>('/auth/otp/request', { method: 'POST', body: ch === 'EMAIL' ? { email: email.trim(), channel: ch, audience } : { phone: e164, channel: ch, audience } });
      setChallenge(r);
      setDigits(Array(6).fill(''));
      setCooldown(r.resendAfterSeconds);
      setTimeout(() => refs.current[0]?.focus(), 50);
    } catch (err) {
      const e2 = err as ApiError;
      setError(e2.body?.retryAfterSeconds ? `${e2.message} (${e2.body.retryAfterSeconds}s)` : e2.message);
    } finally {
      setLoading(false);
    }
  };

  // Once only (React may run effects twice in development). If sending fails, the number form shows with the error.
  useEffect(() => {
    if (!autoSend || !initialPhone || autoSent.current) return;
    autoSent.current = true;
    void request();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [autoSend, initialPhone]);

  const verify = async (code: string) => {
    if (!challenge) return;
    setError(null);
    setLoading(true);
    try {
      const referralCode = referral && refCode.trim() && !refError ? refCode.trim().toUpperCase() : undefined;
      const r = await api<{ accessToken: string; user: SessionUser; isNewUser: boolean }>('/auth/otp/verify', {
        method: 'POST',
        body: { challengeId: challenge.challengeId, code, ...(referralCode ? { referralCode } : {}) },
      });
      setSession(r.accessToken, r.user);
      onSuccess(r.user, r.isNewUser);
    } catch (err) {
      setError((err as Error).message);
      setDigits(Array(6).fill(''));
      refs.current[0]?.focus();
    } finally {
      setLoading(false);
    }
  };

  const setDigit = (i: number, v: string) => {
    const clean = v.replace(/\D/g, '');
    if (clean.length > 1) {
      // pasted the whole code
      const next = clean.slice(0, 6).split('');
      const filled = [...next, ...Array(6 - next.length).fill('')];
      setDigits(filled);
      if (next.length === 6) void verify(next.join(''));
      else refs.current[next.length]?.focus();
      return;
    }
    const next = [...digits];
    next[i] = clean;
    setDigits(next);
    if (clean && i < 5) refs.current[i + 1]?.focus();
    if (next.every((d) => d)) void verify(next.join(''));
  };

  if (!challenge && autoSend && loading) {
    return <p className="py-10 text-center text-sm text-slate-500">Sending your code…</p>;
  }

  if (!challenge) {
    return (
      <form onSubmit={request} className="space-y-5">
        {title && (
          <div>
            <h1 data-ui="otp-title" className="text-2xl font-bold tracking-tight text-slate-900">{title}</h1>
            {subtitle && <p className="mt-1 text-sm text-slate-500">{subtitle}</p>}
          </div>
        )}
        {channel === 'EMAIL' ? (
          <Field label="Email address" hint="The email registered for your login">
            <Input type="email" inputMode="email" autoComplete="email" placeholder="name@university.edu" value={email} onChange={(e) => setEmail(e.target.value)} required autoFocus />
          </Field>
        ) : (
          <Field label="Mobile number" hint={abroad ? undefined : 'Not in India? Tap +91 to choose your country.'}>
            <div className="flex gap-2">
              <CountrySelect
                iso={country}
                onChange={(iso) => {
                  setCountry(iso);
                  setError(null);
                  if (iso !== HOME_COUNTRY && audience === 'student') setChannel('WHATSAPP');
                }}
                className="rounded-lg bg-white px-3 text-sm font-semibold text-slate-900 ring-1 ring-inset ring-slate-300"
              />
              <Input type="tel" inputMode="tel" autoComplete="tel" aria-label="Mobile number" placeholder={phonePlaceholder(country)} value={phone} onChange={(e) => setPhone(e.target.value)} required autoFocus />
            </div>
          </Field>
        )}
        <div>
          <p className="mb-2 text-sm font-medium text-slate-700">{channels.length === 1 ? 'We send the code on WhatsApp, so this number must have WhatsApp' : 'Send the code by'}</p>
          <div className={clsx('grid gap-2', channels.length === 3 ? 'grid-cols-3' : channels.length === 2 ? 'grid-cols-2' : 'hidden')}>
            {channels.map((v) => (
              <button
                type="button"
                key={v}
                onClick={() => {
                  setChannel(v);
                  setError(null);
                }}
                data-ui="choice"
                aria-pressed={channel === v}
                className={clsx(
                  'flex h-11 items-center justify-center gap-2 rounded-lg text-sm font-semibold ring-1 ring-inset transition',
                  channel === v ? 'bg-brand-50 text-brand-700 ring-brand-500' : 'bg-white text-slate-600 ring-slate-300 hover:bg-slate-50',
                )}
              >
                {v === 'WHATSAPP' ? <MessageCircle data-ui="icon" className="size-4" /> : v === 'SMS' ? <Smartphone data-ui="icon" className="size-4" /> : <Mail data-ui="icon" className="size-4" />}
                {v === 'EMAIL' ? 'Email' : CHANNEL_LABEL[v]}
              </button>
            ))}
          </div>
        </div>
        {referral &&
          (refOpen ? (
            <Field label="Referral code (optional)" hint={refOk ? undefined : 'Got a code from an Alumni Connect India team member? Enter it here.'} error={refError ?? undefined}>
              <Input
                value={refCode}
                onChange={(e) => {
                  setRefCode(e.target.value.toUpperCase().replace(/\s+/g, ''));
                  setRefError(null);
                  setRefOk(false);
                }}
                placeholder="e.g. RAHUL245"
                maxLength={40}
                autoCapitalize="characters"
                autoComplete="off"
                spellCheck={false}
                data-ui="referral-code"
                className="font-mono uppercase tracking-wider"
              />
              {refOk && <p className="mt-1.5 text-sm font-semibold text-emerald-700">✓ Referral code applied</p>}
            </Field>
          ) : (
            <button type="button" onClick={() => setRefOpen(true)} className="text-sm font-semibold text-brand-700 hover:underline">
              Have a referral code?
            </button>
          ))}
        {error && <Alert tone="error">{error}</Alert>}
        <Button type="submit" block size="lg" loading={loading}>
          Send code
        </Button>
        <p className="text-center text-xs text-slate-500">We never ask for a password. Codes expire in 5 minutes and must not be shared.</p>
      </form>
    );
  }

  return (
    <div className="space-y-5">
      <div>
        <h1 data-ui="otp-title" className="text-2xl font-bold tracking-tight text-slate-900">Enter your code</h1>
        <p className="mt-1 text-sm text-slate-500">
          We sent a 6-digit code by {CHANNEL_LABEL[challenge.channel]} to <span className="font-semibold text-slate-800">{challenge.maskedEmail ?? challenge.maskedPhone}</span>.
          {challenge.channel === 'EMAIL' && ' Check your spam folder if it has not arrived.'}
          {challenge.channel === 'WHATSAPP' && challenge.smsAvailable === false && ' It arrives only if this number is on WhatsApp.'}
        </p>
      </div>
      <div className="flex justify-between gap-2">
        {digits.map((d, i) => (
          <input
            key={i}
            ref={(el) => {
              refs.current[i] = el;
            }}
            value={d}
            onChange={(e) => setDigit(i, e.target.value)}
            onKeyDown={(e) => e.key === 'Backspace' && !d && i > 0 && refs.current[i - 1]?.focus()}
            inputMode="numeric"
            autoComplete={i === 0 ? 'one-time-code' : 'off'}
            maxLength={6}
            data-ui="otp-digit"
            className="h-14 w-full rounded-xl border-0 text-center text-2xl font-bold text-slate-900 ring-1 ring-inset ring-slate-300 focus:ring-2 focus:ring-brand-500"
            aria-label={`Digit ${i + 1}`}
          />
        ))}
      </div>
      {challenge.devCode && (
        <Alert tone="warning" title="Local development">
          Your code is <button className="font-mono font-bold underline" onClick={() => setDigit(0, challenge.devCode!)}>{challenge.devCode}</button> (click to fill). Real deployments never show this.
        </Alert>
      )}
      {error && <Alert tone="error">{error}</Alert>}
      <Button block size="lg" loading={loading} disabled={digits.some((d) => !d)} onClick={() => verify(digits.join(''))}>
        Verify & continue
      </Button>
      <div className="flex items-center justify-between text-sm">
        <button className="text-slate-500 hover:text-slate-800" onClick={() => setChallenge(null)}>
          ← {challenge.channel === 'EMAIL' ? 'Change email' : 'Change number'}
        </button>
        {cooldown > 0 ? (
          <span className="text-slate-400">Resend in {cooldown}s</span>
        ) : (
          <div className="flex gap-3">
            <button className="font-semibold text-brand-700 hover:underline" onClick={() => request(undefined, challenge.channel)}>
              Resend
            </button>
            {challenge.channel === 'WHATSAPP' && challenge.smsAvailable === false ? null : challenge.channel === 'EMAIL' ? (
              <button
                className="font-semibold text-slate-600 hover:underline"
                onClick={() => {
                  setChannel('WHATSAPP');
                  setChallenge(null);
                }}
              >
                Use mobile instead
              </button>
            ) : (
              <button className="font-semibold text-slate-600 hover:underline" onClick={() => request(undefined, challenge.channel === 'WHATSAPP' ? 'SMS' : 'WHATSAPP')}>
                Use {challenge.channel === 'WHATSAPP' ? 'SMS' : 'WhatsApp'}
              </button>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
