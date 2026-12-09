'use client';
import { useId, useState, type FormEvent } from 'react';
import { saveSignupPhone } from '@aci/web-shared/tracking';
import { Icon } from '../icons';

const SPORTS = ['Cricket', 'Football', 'Athletics', 'Kabaddi', 'Hockey', 'Badminton', 'Wrestling', 'Volleyball', 'Basketball', 'Other'];
const LEVELS = ['District', 'State', 'National', 'International'];
const AGES = ['16', '17', '18', '19', '20+'];

interface Props {
  /** Student app sign-up page; the number typed here travels in a 30-minute first-party cookie, never in the URL. */
  signupUrl: string;
  /** The 30-second quiz, for visitors not ready to give their number. */
  startUrl: string;
  /** Set when the visitor is already signed in: the card links to the dashboard instead of the number form. */
  dashboardUrl?: string;
  /** Membership is live: show the gold card preview. */
  goldPreview?: boolean;
}

/**
 * Homepage hero: the visitor builds an athlete card by tapping sport, level and age, then sends it with their mobile
 * number. On phones the chips and the number form sit inside the card; from lg up the chips sit beside it.
 */
export function AthleteCard({ signupUrl, startUrl, dashboardUrl, goldPreview = false }: Props) {
  const [sport, setSport] = useState('');
  const [level, setLevel] = useState('');
  const [age, setAge] = useState('');
  const [gold, setGold] = useState(false);
  const [phone, setPhone] = useState('');
  const [error, setError] = useState<string | null>(null);

  const digits = phone.replace(/\D/g, '').replace(/^(91|0)(?=\d{10}$)/, '');
  const filled = [sport, level, age, digits.length === 10 ? 'x' : ''].filter(Boolean).length;
  const pct = Math.round((filled / 4) * 100);

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (!/^[6-9]\d{9}$/.test(digits)) {
      setError('Enter your 10-digit mobile number.');
      return;
    }
    setError(null);
    saveSignupPhone(digits);
    window.location.href = `${signupUrl}&from=${encodeURIComponent('home card')}`;
  };

  const pickers = (compact: boolean) => (
    <div className={compact ? 'space-y-3' : 'space-y-6'}>
      <Chips label="1 · Your sport" items={SPORTS} value={sport} onPick={setSport} compact={compact} />
      <Chips label="2 · Your best level" items={LEVELS} value={level} onPick={setLevel} compact={compact} />
      <Chips label="3 · Your age" items={AGES} value={age} onPick={setAge} compact={compact} />
    </div>
  );

  const action = (inCard: boolean) =>
    dashboardUrl ? (
      <a
        href={dashboardUrl}
        className={`flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-brand-600 font-bold text-white hover:bg-brand-700 ${inCard ? 'mt-4' : ''}`}
      >
        Go to my dashboard <Icon name="arrow-right" className="size-5" />
      </a>
    ) : (
      <PhoneForm inCard={inCard} phone={phone} setPhone={setPhone} error={error} onSubmit={submit} />
    );

  return (
    <div className="grid grid-cols-1 gap-10 lg:grid-cols-12 lg:items-center lg:gap-12">
      <div className="lg:col-span-7">
        <p className="eyebrow text-[0.65rem] text-chalk/90 sm:text-xs">2027–28 intake · registering now</p>
        <h1 className="mt-2.5 text-[1.9rem] font-black uppercase leading-[0.98] [font-stretch:68%] sm:text-5xl lg:mt-4 lg:text-[clamp(3.5rem,6.4vw,6rem)] lg:leading-[0.9]">
          Build your athlete card. <span className="text-gold">Universities pick from the cards.</span>
        </h1>
        <p className="mt-2.5 max-w-xl text-sm leading-relaxed text-chalk/90 sm:text-lg lg:mt-5">
          <span className="lg:hidden">Up to 100% sports scholarships. Free to build, free to send.</span>
          <span className="hidden lg:inline">
            Tap your sport, level and age. Your card goes to partner universities offering up to 100% sports scholarships. Free to build, free to send.
          </span>
        </p>
        <p lang="hi" className="mt-1 text-[0.8rem] font-medium text-chalk/85 sm:text-base lg:mt-2 lg:font-semibold">
          अपना कार्ड बनाइए, यूनिवर्सिटी चुनेंगी।
        </p>
        <div className="mt-8 hidden lg:block">{pickers(false)}</div>
      </div>

      <div className="flex flex-col items-center gap-3 lg:col-span-5 lg:gap-4">
        <div
          id="hero-signup"
          className={`card-tilt w-full max-w-[420px] rounded-[20px] p-[3px] shadow-[0_30px_70px_-30px_rgba(0,0,0,0.6)] lg:rounded-[28px] ${gold ? 'p-[5px]' : ''}`}
          style={{
            background: gold
              ? 'linear-gradient(135deg,#ffe08a,#b8862a 40%,#fff1c2 60%,#c9952f)'
              : 'linear-gradient(135deg,#fffdf8,#e9e3d6 45%,#fffdf8)',
          }}
        >
          <div className="flex flex-col overflow-hidden rounded-[17px] bg-chalk p-4 text-ink lg:aspect-[5/7] lg:rounded-[25px] lg:p-6">
            <div className="flex items-center justify-between">
              <span className="eyebrow text-[0.6rem] text-brand-700 lg:text-[0.7rem]">ACI athlete card</span>
              {gold ? (
                <span className="eyebrow rounded-md bg-gold px-2 py-1 text-[0.6rem] font-semibold text-ink">Member</span>
              ) : (
                <span className="eyebrow text-[0.6rem] text-ink/50 lg:text-[0.7rem]">2027–28</span>
              )}
            </div>
            <div className="mt-2.5 flex h-[60px] items-end justify-between gap-2 rounded-xl bg-brand-600 px-3 py-2.5 text-chalk lg:mt-5 lg:h-[150px] lg:rounded-2xl lg:bg-brand-600 lg:p-4">
              <span className="truncate text-[1.75rem] font-black uppercase leading-[0.85] [font-stretch:68%] lg:text-6xl">{sport || 'Sport'}</span>
              <span className="shrink-0 text-right text-xs font-bold leading-snug text-chalk/90 lg:hidden">
                {level || 'Level'}
                <br />
                {age ? `Age ${age}` : 'Age'}
              </span>
            </div>
            <dl className="mt-4 hidden grid-cols-2 gap-3 lg:grid">
              {[
                ['Level', level || '—'],
                ['Age', age || '—'],
                ['Scholarship', 'Up to 100%'],
                ['Cost to apply', '₹0'],
              ].map(([k, v]) => (
                <div key={k}>
                  <dt className="eyebrow text-[0.62rem] text-ink/55">{k}</dt>
                  <dd className="mt-1 text-xl font-extrabold">{v}</dd>
                </div>
              ))}
            </dl>

            <div className="mt-3 lg:hidden">{pickers(true)}</div>

            <div className="mt-3.5 lg:mt-auto">
              <div className="flex justify-between text-[0.7rem] font-semibold lg:text-sm lg:font-bold">
                <span>Card ready</span>
                <span className="text-brand-700">{pct}%{pct < 100 && digits.length !== 10 ? ' · add your number' : ''}</span>
              </div>
              <div className="mt-1.5 h-1.5 rounded-full bg-ink/10 lg:mt-2 lg:h-2">
                <div className="h-full rounded-full bg-brand-600 transition-[width] duration-500" style={{ width: `${pct}%` }} />
              </div>
            </div>

            <div className="lg:hidden">{action(true)}</div>
          </div>
        </div>

        <div className="hidden w-full max-w-[420px] lg:block">{action(false)}</div>

        {!dashboardUrl && (
          <p className="text-center text-sm text-chalk/85">
            Not ready yet?{' '}
            <a href={startUrl} data-track="home: quiz link" className="font-bold text-chalk underline decoration-chalk decoration-2 underline-offset-4">
              See your matches in 30 seconds
            </a>
          </p>
        )}

        {goldPreview && (
          <button
            type="button"
            onClick={() => setGold((g) => !g)}
            aria-pressed={gold}
            className="min-h-11 w-full max-w-[420px] rounded-xl border border-chalk/50 bg-white/10 text-sm font-semibold text-chalk hover:bg-white/20"
          >
            {gold ? 'Show the free card' : 'Preview my member card'}
          </button>
        )}
      </div>
    </div>
  );
}

function Chips({ label, items, value, onPick, compact }: { label: string; items: string[]; value: string; onPick: (v: string) => void; compact: boolean }) {
  const id = useId();
  return (
    <div role="group" aria-labelledby={id}>
      <p id={id} className={`eyebrow ${compact ? 'mb-1.5 text-[0.56rem] text-ink/55' : 'mb-2.5 text-[0.7rem] text-chalk/85'}`}>
        {label}
      </p>
      <div className={compact ? 'chip-strip -mr-4 flex gap-1.5 overflow-x-auto pb-0.5 pr-4' : 'flex flex-wrap gap-2.5'}>
        {items.map((it) => {
          const on = value === it;
          return (
            <button
              key={it}
              type="button"
              aria-pressed={on}
              onClick={() => onPick(it)}
              className={`shrink-0 rounded-full border font-semibold transition-colors ${
                compact ? 'min-h-9 px-3 text-[0.8rem]' : 'min-h-11 border-2 px-4 text-[0.95rem]'
              } ${
                compact
                  ? on
                    ? 'border-brand-600 bg-brand-600 text-white'
                    : 'border-ink/20 bg-white text-ink hover:border-ink/40'
                  : on
                    ? 'border-chalk bg-chalk text-brand-700'
                    : 'border-chalk/40 bg-white/10 text-chalk hover:border-chalk/70'
              }`}
            >
              {it}
            </button>
          );
        })}
      </div>
    </div>
  );
}

function PhoneForm({
  inCard,
  phone,
  setPhone,
  error,
  onSubmit,
}: {
  inCard: boolean;
  phone: string;
  setPhone: (v: string) => void;
  error: string | null;
  onSubmit: (e: FormEvent) => void;
}) {
  const id = useId();
  const box = inCard ? 'border-ink/20 bg-white text-ink' : 'border-[#cfc7b6] bg-white text-ink';
  return (
    <form onSubmit={onSubmit} noValidate className={inCard ? 'mt-3.5' : 'rounded-[20px] bg-chalk p-4 text-ink'}>
      <label htmlFor={id} className={`block font-semibold ${inCard ? 'text-[0.8rem]' : 'font-bold'}`}>
        4 · Your mobile number
      </label>
      <div className="mt-2 flex gap-2">
        <span className={`flex items-center rounded-[10px] border px-2.5 text-sm font-semibold ${box}`}>+91</span>
        <input
          id={id}
          type="tel"
          inputMode="numeric"
          autoComplete="tel-national"
          placeholder="98765 43210"
          value={phone}
          onChange={(e) => setPhone(e.target.value)}
          aria-invalid={!!error}
          aria-describedby={error ? `${id}-err` : undefined}
          className={`h-11 min-w-0 flex-1 rounded-[10px] border px-3 text-base font-medium outline-none focus:border-brand-600 ${box} ${inCard ? '' : 'lg:h-[52px] lg:text-[1.05rem]'}`}
        />
      </div>
      {error && (
        <p id={`${id}-err`} role="alert" className={`mt-1.5 text-xs font-semibold text-brand-700`}>
          {error}
        </p>
      )}
      <button type="submit" data-track="home card: register" className={`mt-2.5 w-full rounded-xl bg-brand-600 font-bold text-white hover:bg-brand-700 ${inCard ? 'h-[46px] text-[0.95rem]' : 'h-14 text-[1.05rem] font-extrabold'}`}>
        Send my card to universities
      </button>
      <p className={`mt-1.5 text-[0.7rem] leading-snug ${inCard ? 'text-ink/55' : 'text-[0.8rem] text-ink/60'}`}>
        We send a 6-digit code on WhatsApp. No password, no fee to apply.
      </p>
    </form>
  );
}
