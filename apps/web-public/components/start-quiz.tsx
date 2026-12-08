'use client';
import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { getQuizAnswers, saveQuiz, type QuizAnswers } from '@aci/web-shared/tracking';
import { matchPrograms, type EligibilityProgram } from '@/lib/eligibility';
import { Icon, shortSport, sportIcon } from './icons';

type Who = QuizAnswers['who'];
type Step = 'who' | 'sport' | 'age' | 'checking' | 'result';

const WHO: { who: Who; gender: 'MALE' | 'FEMALE'; label: string; sub: string }[] = [
  { who: 'self', gender: 'MALE', label: 'Me', sub: 'I am a boy' },
  { who: 'self', gender: 'FEMALE', label: 'Me', sub: 'I am a girl' },
  { who: 'son', gender: 'MALE', label: 'My son', sub: 'I am a parent' },
  { who: 'daughter', gender: 'FEMALE', label: 'My daughter', sub: 'I am a parent' },
];
const AGES = Array.from({ length: 12 }, (_, i) => i + 14); // 14–25

interface Props {
  sports: string[];
  programs: EligibilityProgram[];
  partners: number;
  signupUrl: string;
  loginUrl: string;
  /** Signed-in athletes go to the portal instead of the phone step. */
  portalUrl: string | null;
  initialSport?: string;
  initialAge?: number;
}

/**
 * The /start funnel: three one-tap questions, a short "checking" screen, then the matches with the university names
 * held back until the athlete registers. The mobile number typed at the end is handed to the sign-up form (cookie,
 * 30 minutes) so registering is one tap plus the code. Everything runs in the browser on the live catalogue.
 */
export function StartQuiz({ sports, programs, partners, signupUrl, loginUrl, portalUrl, initialSport, initialAge }: Props) {
  const [who, setWho] = useState<(typeof WHO)[number] | null>(null);
  const [sport, setSport] = useState(initialSport && sports.includes(initialSport) ? initialSport : '');
  const [age, setAge] = useState<number | null>(initialAge && initialAge >= 10 && initialAge <= 40 ? initialAge : null);
  const [step, setStep] = useState<Step>('who');
  const [phone, setPhone] = useState('');
  const [phoneError, setPhoneError] = useState<string | null>(null);
  const top = useRef<HTMLDivElement>(null);
  // Questions still to ask: sport and age may already come from the homepage's search bar.
  const [questions] = useState<Step[]>(() => ['who', ...(sport ? [] : (['sport'] as Step[])), ...(age ? [] : (['age'] as Step[]))]);

  // A returning visitor who already answered goes straight to their result.
  useEffect(() => {
    const saved = getQuizAnswers();
    if (!saved || initialSport) return;
    const w = WHO.find((x) => x.who === saved.who && x.gender === saved.gender) ?? null;
    if (!w) return;
    setWho(w);
    setSport(saved.sport);
    setAge(saved.age);
    setStep('result');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const matches = useMemo(() => (sport && age ? matchPrograms(programs, sport, age, who?.gender) : []), [programs, sport, age, who]);
  const best = matches.reduce((m, p) => Math.max(m, p.tuitionPct), 0);
  const unis = [...new Map(matches.map((m) => [m.university ?? m.name, m])).values()];

  const go = (next: Step) => {
    setStep(next);
    top.current?.scrollIntoView({ block: 'start', behavior: 'smooth' });
  };
  // After a pick, move on to the first question still unanswered.
  const after = (has: { who?: boolean; sport?: boolean; age?: boolean }) => {
    if (!(has.sport ?? sport)) return go('sport');
    if (!(has.age ?? age)) return go('age');
    go('checking');
  };

  useEffect(() => {
    if (step !== 'checking') return;
    const t = setTimeout(() => setStep('result'), 1800);
    return () => clearTimeout(t);
  }, [step]);

  useEffect(() => {
    if (step === 'result' && who && sport && age) saveQuiz({ who: who.who, gender: who.gender, sport, age, matches: matches.length });
  }, [step, who, sport, age, matches.length]);

  const subject = who?.who === 'son' ? 'your son' : who?.who === 'daughter' ? 'your daughter' : 'you';
  const qIndex = Math.max(0, questions.indexOf(step));
  const qCount = Math.max(questions.length, qIndex + 1);
  const progress = step === 'checking' || step === 'result' ? 100 : ((qIndex + 0.5) / (qCount + 1)) * 100;

  const submit = (e: FormEvent) => {
    e.preventDefault();
    const digits = phone.replace(/\D/g, '').replace(/^(91|0)(?=\d{10}$)/, '');
    if (!/^[6-9]\d{9}$/.test(digits)) {
      setPhoneError('Enter a 10-digit Indian mobile number, for example 98765 43210.');
      return;
    }
    if (!who || !sport || !age) return;
    saveQuiz({ who: who.who, gender: who.gender, sport, age, matches: matches.length }, digits);
    window.location.href = `${signupUrl}&from=start`;
  };

  return (
    <div ref={top} className="mx-auto w-full max-w-xl scroll-mt-28">
      {/* progress */}
      <div className="flex items-center justify-between text-[0.8rem] font-bold text-chalk/75">
        <span>{step === 'result' ? 'Your result' : step === 'checking' ? 'Checking…' : qCount === 1 ? 'Just one question' : `Question ${qIndex + 1} of ${qCount}`}</span>
        <span>Free · 30 seconds</span>
      </div>
      <div className="mt-2 h-2 overflow-hidden rounded-full bg-chalk/20" role="progressbar" aria-valuenow={Math.round(progress)} aria-valuemin={0} aria-valuemax={100}>
        <span className="block h-full rounded-full bg-gold transition-[width] duration-500" style={{ width: `${progress}%` }} />
      </div>

      <div className="hero-result mt-6 rounded-[24px] bg-chalk p-5 text-ink shadow-[0_30px_70px_-25px_rgba(0,0,0,0.65)] sm:p-7" key={step}>
        {step === 'who' && (
          <>
            <h2 className="text-2xl font-extrabold tracking-tight sm:text-3xl">Who is the scholarship for?</h2>
            <p className="mt-1 text-ink/60">Tap one.</p>
            <div className="mt-5 grid grid-cols-2 gap-3">
              {WHO.map((w) => (
                <button
                  key={w.label + w.sub}
                  type="button"
                  data-track={`start: who ${w.who} ${w.gender.toLowerCase()}`}
                  onClick={() => {
                    setWho(w);
                    after({ who: true });
                  }}
                  className={`flex flex-col items-start gap-1 rounded-2xl p-4 text-left ring-1 transition hover:-translate-y-0.5 hover:ring-brand-600 ${who === w ? 'bg-brand-50 ring-2 ring-brand-600' : 'bg-paper ring-ink/10'}`}
                >
                  <Icon name={w.who === 'self' ? 'run-fast' : 'account-group'} className="size-7 text-brand-600" />
                  <span className="text-lg font-extrabold">{w.label}</span>
                  <span className="text-sm text-ink/60">{w.sub}</span>
                </button>
              ))}
            </div>
          </>
        )}

        {step === 'sport' && (
          <>
            <h2 className="text-2xl font-extrabold tracking-tight sm:text-3xl">Which sport {who?.who === 'self' ? 'do you play' : `does ${subject} play`}?</h2>
            <p className="mt-1 text-ink/60">Pick the main one.</p>
            <div className="mt-5 grid max-h-[26rem] grid-cols-3 gap-2.5 overflow-y-auto pr-1 sm:grid-cols-4">
              {sports.map((s) => (
                <button
                  key={s}
                  type="button"
                  data-track="start: sport"
                  onClick={() => {
                    setSport(s);
                    after({ sport: true });
                  }}
                  className={`flex flex-col items-center gap-1.5 rounded-2xl px-1 py-3 text-center ring-1 transition hover:ring-brand-600 ${sport === s ? 'bg-brand-50 ring-2 ring-brand-600' : 'bg-paper ring-ink/10'}`}
                >
                  <Icon name={sportIcon(s)} className="size-7" />
                  <span className="w-full truncate text-[0.8rem] font-bold">{shortSport(s)}</span>
                </button>
              ))}
            </div>
            <BackLink onClick={() => go('who')} />
          </>
        )}

        {step === 'age' && (
          <>
            <h2 className="text-2xl font-extrabold tracking-tight sm:text-3xl">How old {who?.who === 'self' ? 'are you' : `is ${subject}`}?</h2>
            <p className="mt-1 text-ink/60">Age today.</p>
            <div className="mt-5 grid grid-cols-4 gap-2.5">
              {AGES.map((n) => (
                <button
                  key={n}
                  type="button"
                  data-track="start: age"
                  onClick={() => {
                    setAge(n);
                    after({ age: true });
                  }}
                  className={`h-14 rounded-2xl text-xl font-extrabold ring-1 transition hover:ring-brand-600 ${age === n ? 'bg-brand-50 ring-2 ring-brand-600' : 'bg-paper ring-ink/10'}`}
                >
                  {n}
                </button>
              ))}
              <button
                type="button"
                data-track="start: age"
                onClick={() => {
                  setAge(26);
                  after({ age: true });
                }}
                className="col-span-4 h-12 rounded-2xl bg-paper font-bold ring-1 ring-ink/10 transition hover:ring-brand-600"
              >
                26 or older
              </button>
            </div>
            <BackLink onClick={() => go('sport')} />
          </>
        )}

        {step === 'checking' && (
          <div className="py-4">
            <h2 className="text-2xl font-extrabold tracking-tight">Checking {partners}+ universities…</h2>
            <ul className="mt-5 space-y-3">
              {[`Sport: ${shortSport(sport)}`, `Age: ${age === 26 ? '26+' : age}`, 'Open seats and closing dates'].map((t, i) => (
                <li key={t} className="hero-result flex items-center gap-3 font-semibold" style={{ animationDelay: `${i * 0.45}s` }}>
                  <Icon name="check-decagram" className="size-6 text-accent-600" />
                  {t}
                </li>
              ))}
            </ul>
          </div>
        )}

        {step === 'result' && (
          <>
            {matches.length ? (
              <>
                <span className="grid size-12 place-items-center rounded-full bg-accent-50 text-accent-600">
                  <Icon name="check-decagram" className="size-7" />
                </span>
                <h2 className="mt-3 text-2xl font-extrabold tracking-tight sm:text-3xl">
                  Good news: {matches.length} scholarship{matches.length === 1 ? '' : 's'} match{matches.length === 1 ? 'es' : ''} {subject}
                </h2>
                <p className="mt-1 text-ink/65">
                  {shortSport(sport)} · age {age === 26 ? '26+' : age}
                  {best ? ` · up to ${best}% of tuition covered` : ''}
                </p>
                <ul className="mt-4 space-y-2" aria-label="Matching universities, shown after you register">
                  {unis.slice(0, 3).map((m) => (
                    <li key={m.slug} className="flex items-center gap-3 rounded-xl bg-paper px-4 py-3 ring-1 ring-ink/[0.06]">
                      <Icon name="school" className="size-5 shrink-0 text-ink/50" />
                      <span className="select-none font-bold blur-[5px]" aria-hidden>
                        {m.university ?? m.name}
                      </span>
                      <span className="ml-auto shrink-0 text-xs font-bold uppercase tracking-wider text-brand-600">Register to see</span>
                    </li>
                  ))}
                </ul>
              </>
            ) : (
              <>
                <span className="grid size-12 place-items-center rounded-full bg-[#f8ecd4] text-[#7a4b00]">
                  <Icon name="clock-outline" className="size-7" />
                </span>
                <h2 className="mt-3 text-2xl font-extrabold tracking-tight sm:text-3xl">
                  {shortSport(sport)} scholarships for age {age === 26 ? '26+' : age} are not open yet
                </h2>
                <p className="mt-2 text-ink/70">
                  New scholarships are added through the year at our {partners}+ partner universities. Register free now and your answers are saved, so {subject} can apply the day one opens.
                </p>
              </>
            )}

            {portalUrl ? (
              <a href={portalUrl} className="mt-6 inline-flex h-14 w-full items-center justify-center gap-2 rounded-2xl bg-brand-600 text-lg font-extrabold text-white hover:bg-brand-700">
                Go to my scholarships <Icon name="arrow-right" className="size-5" />
              </a>
            ) : (
              <form onSubmit={submit} className="mt-6 border-t border-ink/10 pt-5" noValidate>
                <label htmlFor="start-phone" className="text-lg font-extrabold">
                  {matches.length ? 'Where should we send your matches?' : 'Register free to be ready'}
                </label>
                <p className="text-sm text-ink/60">Your mobile number. Next, you type the 6-digit code we send you on WhatsApp. No password.</p>
                <div className={`mt-3 flex h-14 items-center gap-2 rounded-2xl bg-paper px-4 ring-1 focus-within:ring-2 ${phoneError ? 'ring-brand-600' : 'ring-ink/15 focus-within:ring-brand-600'}`}>
                  <span className="font-bold text-ink/60">+91</span>
                  <input
                    id="start-phone"
                    type="tel"
                    inputMode="numeric"
                    autoComplete="tel-national"
                    placeholder="98765 43210"
                    value={phone}
                    onChange={(e) => {
                      setPhone(e.target.value.replace(/[^\d ]/g, '').slice(0, 14));
                      setPhoneError(null);
                    }}
                    className="h-full min-w-0 flex-1 bg-transparent text-lg font-bold tracking-wide outline-none"
                    aria-invalid={!!phoneError}
                    aria-describedby={phoneError ? 'start-phone-error' : undefined}
                  />
                </div>
                {phoneError && (
                  <p id="start-phone-error" className="mt-2 text-sm font-semibold text-brand-600">
                    {phoneError}
                  </p>
                )}
                <button
                  type="submit"
                  data-track={matches.length ? 'start: phone (matches)' : 'start: phone (no match)'}
                  className="mt-4 inline-flex h-14 w-full items-center justify-center gap-2 rounded-2xl bg-brand-600 text-lg font-extrabold text-white transition-colors hover:bg-brand-700"
                >
                  {matches.length ? 'Show my matches' : 'Register free'} <Icon name="arrow-right" className="size-5" />
                </button>
                <p className="mt-3 flex items-center justify-center gap-1.5 text-center text-xs text-ink/55">
                  <Icon name="shield-check" className="size-4" /> Free to register and apply. We use your number only for your account.
                </p>
              </form>
            )}

            <div className="mt-5 flex flex-wrap items-center justify-between gap-3 text-sm">
              <button
                type="button"
                className="font-semibold text-ink/55 hover:text-ink"
                onClick={() => {
                  setWho(null);
                  setSport('');
                  setAge(null);
                  go('who');
                }}
              >
                ← Start again
              </button>
              {!portalUrl && (
                <a href={loginUrl} className="font-semibold text-ink/55 hover:text-ink">
                  Already registered? Log in
                </a>
              )}
            </div>
          </>
        )}
      </div>
    </div>
  );
}

function BackLink({ onClick }: { onClick: () => void }) {
  return (
    <button type="button" onClick={onClick} className="mt-5 text-sm font-semibold text-ink/55 hover:text-ink">
      ← Back
    </button>
  );
}
