'use client';
import { useEffect, useMemo, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { HOME_COUNTRY, toE164 } from '@aci/contracts';
import { CountrySelect, phonePlaceholder, phoneProblem } from '@aci/web-shared/country-select';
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
/** Shown first: the sports most Indian school and college athletes play. The rest sit behind "Show all sports". */
const POPULAR = ['Cricket', 'Football', 'Athletics', 'Kabaddi', 'Badminton', 'Hockey', 'Volleyball', 'Basketball', 'Wrestling', 'Boxing', 'Table Tennis', 'Chess'];
const STEP_LABELS: Record<'who' | 'sport' | 'age', string> = { who: 'Who', sport: 'Sport', age: 'Age' };
/** Long enough to see the tap land, short enough not to feel slow. */
const TAP_DELAY = 180;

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
 * The /start funnel: one-tap questions, a short "checking" screen, then the matches with the university names held
 * back until the athlete registers. The mobile number typed at the end is handed to the sign-up page (cookie, 30
 * minutes), which sends the code at once. Built phone-first: big targets, no scrolling inside the card, and the card
 * stays where it is between questions.
 */
export function StartQuiz({ sports, programs, partners, signupUrl, loginUrl, portalUrl, initialSport, initialAge }: Props) {
  const [who, setWho] = useState<(typeof WHO)[number] | null>(null);
  const [sport, setSport] = useState(initialSport && sports.includes(initialSport) ? initialSport : '');
  const [age, setAge] = useState<number | null>(initialAge && initialAge >= 10 && initialAge <= 40 ? initialAge : null);
  const [step, setStep] = useState<Step>('who');
  const [allSports, setAllSports] = useState(false);
  const [country, setCountry] = useState(HOME_COUNTRY);
  const [phone, setPhone] = useState('');
  const [phoneError, setPhoneError] = useState<string | null>(null);
  const top = useRef<HTMLDivElement>(null);
  const phoneRef = useRef<HTMLInputElement>(null);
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

  const popular = POPULAR.filter((s) => sports.includes(s));
  const shownSports = allSports ? sports : [...popular, ...sports.filter((s) => !popular.includes(s))].slice(0, popular.length || 12);
  const hiddenCount = sports.length - shownSports.length;

  /** Next screen. The page only scrolls when the top of the card has gone under the sticky header. */
  const go = (next: Step) => {
    setStep(next);
    const el = top.current;
    if (!el) return;
    const y = el.getBoundingClientRect().top;
    if (y < 90) window.scrollTo({ top: window.scrollY + y - 96, behavior: 'smooth' });
  };
  // After a pick, move on to the first question still unanswered (after a short beat so the tap shows).
  const after = (has: { sport?: boolean; age?: boolean }) =>
    setTimeout(() => {
      if (!(has.sport ?? sport)) return go('sport');
      if (!(has.age ?? age)) return go('age');
      go('checking');
    }, TAP_DELAY);

  useEffect(() => {
    if (step !== 'checking') return;
    const t = setTimeout(() => setStep('result'), 1800);
    return () => clearTimeout(t);
  }, [step]);

  useEffect(() => {
    if (step !== 'result' || !who || !sport || !age) return;
    saveQuiz({ who: who.who, gender: who.gender, sport, age, matches: matches.length });
    // Keyboard straight up on desktop; on touch screens it would cover the result.
    if (window.matchMedia('(pointer: fine)').matches) phoneRef.current?.focus({ preventScroll: true });
  }, [step, who, sport, age, matches.length]);

  const subject = who?.who === 'son' ? 'your son' : who?.who === 'daughter' ? 'your daughter' : 'you';
  const prevOf = (s: Step): Step | null => {
    const i = questions.indexOf(s);
    return i > 0 ? questions[i - 1] : null;
  };

  const submit = (e: FormEvent) => {
    e.preventDefault();
    const e164 = toE164(country, phone);
    if (!e164) {
      setPhoneError(phoneProblem(country));
      phoneRef.current?.focus();
      return;
    }
    if (!who || !sport || !age) return;
    saveQuiz({ who: who.who, gender: who.gender, sport, age, matches: matches.length }, e164);
    window.location.href = `${signupUrl}&from=start`;
  };

  const pick = (selected: boolean) =>
    `rounded-2xl ring-1 transition active:scale-[0.97] ${selected ? 'bg-brand-50 ring-2 ring-brand-600' : 'bg-paper ring-ink/10 hover:ring-brand-600'}`;
  const ageLabel = age === 26 ? '26+' : String(age);

  return (
    <div ref={top} className="w-full">
      <Progress questions={questions} step={step} />

      <div className="hero-result mt-4 rounded-[24px] bg-chalk p-5 text-ink shadow-[0_30px_70px_-25px_rgba(0,0,0,0.65)] sm:p-7" key={step}>
        {step === 'who' && (
          <Question title="Who is the scholarship for?" hint="Tap one.">
            <div className="grid grid-cols-2 gap-3">
              {WHO.map((w) => (
                <button
                  key={w.label + w.sub}
                  type="button"
                  data-track={`start: who ${w.who} ${w.gender.toLowerCase()}`}
                  onClick={() => {
                    setWho(w);
                    after({});
                  }}
                  className={`flex min-h-[7.5rem] flex-col items-start justify-between gap-2 p-4 text-left ${pick(who === w)}`}
                >
                  <Icon name={w.who === 'self' ? 'run-fast' : 'account-group'} className="size-7 text-brand-600" />
                  <span>
                    <span className="block text-lg font-extrabold leading-tight">{w.label}</span>
                    <span className="block text-sm text-ink/60">{w.sub}</span>
                  </span>
                </button>
              ))}
            </div>
          </Question>
        )}

        {step === 'sport' && (
          <Question
            back={prevOf('sport') ? () => go(prevOf('sport')!) : undefined}
            title={`Which sport ${who?.who === 'self' ? 'do you play' : `does ${subject} play`}?`}
            hint="Pick the main one."
          >
            <div className="grid grid-cols-3 gap-2.5 sm:grid-cols-4">
              {shownSports.map((s) => (
                <button
                  key={s}
                  type="button"
                  data-track="start: sport"
                  onClick={() => {
                    setSport(s);
                    after({ sport: true });
                  }}
                  className={`flex min-h-[5.5rem] flex-col items-center justify-center gap-1.5 px-1 py-3 text-center ${pick(sport === s)}`}
                >
                  <Icon name={sportIcon(s)} className="size-7" />
                  <span className="w-full text-[0.8rem] font-bold leading-tight">{shortSport(s)}</span>
                </button>
              ))}
            </div>
            {hiddenCount > 0 && (
              <button
                type="button"
                onClick={() => setAllSports(true)}
                className="mt-3 flex h-12 w-full items-center justify-center gap-2 rounded-2xl border-2 border-dashed border-ink/20 font-bold text-ink/70 hover:border-brand-600 hover:text-brand-600"
              >
                Show all sports (+{hiddenCount})
              </button>
            )}
          </Question>
        )}

        {step === 'age' && (
          <Question
            back={prevOf('age') ? () => go(prevOf('age')!) : undefined}
            title={`How old ${who?.who === 'self' ? 'are you' : `is ${subject}`}?`}
            hint="Age today."
          >
            <div className="grid grid-cols-4 gap-2.5 sm:grid-cols-6">
              {AGES.map((n) => (
                <button
                  key={n}
                  type="button"
                  data-track="start: age"
                  onClick={() => {
                    setAge(n);
                    after({ age: true });
                  }}
                  className={`h-14 text-xl font-extrabold ${pick(age === n)}`}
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
                className={`col-span-4 h-12 font-bold sm:col-span-6 ${pick(age === 26)}`}
              >
                26 or older
              </button>
            </div>
          </Question>
        )}

        {step === 'checking' && (
          <div className="py-4" aria-live="polite">
            <h2 className="text-2xl font-extrabold tracking-tight">{partners ? `Checking ${partners} universities…` : 'Checking open scholarships…'}</h2>
            <ul className="mt-5 space-y-3">
              {[`Sport: ${shortSport(sport)}`, `Age: ${ageLabel}`, 'Open seats and closing dates'].map((t, i) => (
                <li key={t} className="hero-result flex items-center gap-3 font-semibold" style={{ animationDelay: `${i * 0.45}s` }}>
                  <Icon name="check-decagram" className="size-6 text-accent-600" />
                  {t}
                </li>
              ))}
            </ul>
          </div>
        )}

        {step === 'result' && (
          <div aria-live="polite">
            <div className="sm:flex sm:items-start sm:gap-4">
              <span
                className={`grid size-12 shrink-0 place-items-center rounded-full ${matches.length ? 'bg-accent-50 text-accent-600' : 'bg-[#f8ecd4] text-[#7a4b00]'}`}
              >
                <Icon name={matches.length ? 'check-decagram' : 'clock-outline'} className="size-7" />
              </span>
              <div className="mt-3 sm:mt-0">
                <h2 className="text-2xl font-extrabold leading-tight tracking-tight sm:text-[1.75rem]">
                  {matches.length
                    ? `Good news: ${matches.length} scholarship${matches.length === 1 ? '' : 's'} match${matches.length === 1 ? 'es' : ''} ${subject}`
                    : `${shortSport(sport)} scholarships for age ${ageLabel} are not open yet`}
                </h2>
                <p className="mt-1.5 text-ink/65">
                  {matches.length
                    ? `${shortSport(sport)} · age ${ageLabel}${best ? ` · up to ${best}% of tuition covered` : ''}`
                    : `New scholarships are added through the year at our ${partners === 1 ? '1 partner university' : `${partners || ''} partner universities`.trim()}. Register free now and your answers are saved, so ${subject} can apply the day one opens.`}
                </p>
              </div>
            </div>

            {matches.length > 0 && (
              <ul className="mt-4 grid gap-2 sm:grid-cols-2" aria-label="Matching universities, shown after you register">
                {unis.slice(0, 4).map((m) => (
                  <li key={m.slug} className="flex items-center gap-3 rounded-xl bg-paper px-4 py-3 ring-1 ring-ink/[0.06]">
                    <Icon name="school" className="size-5 shrink-0 text-ink/50" />
                    <span className="min-w-0 flex-1 select-none truncate font-bold blur-[5px]" aria-hidden>
                      {m.university ?? m.name}
                    </span>
                    <span className="shrink-0 text-[0.7rem] font-bold uppercase tracking-wider text-brand-600">Register to see</span>
                  </li>
                ))}
              </ul>
            )}

            {portalUrl ? (
              <a href={portalUrl} className="mt-6 inline-flex h-14 w-full items-center justify-center gap-2 rounded-2xl bg-brand-600 text-lg font-extrabold text-white hover:bg-brand-700">
                Go to my scholarships <Icon name="arrow-right" className="size-5" />
              </a>
            ) : (
              <form onSubmit={submit} className="mt-6 border-t border-ink/10 pt-5" noValidate>
                <label htmlFor="start-phone" className="block text-lg font-extrabold">
                  {matches.length ? 'Where should we send your matches?' : 'Register free to be ready'}
                </label>
                <p className="text-sm text-ink/60">Your mobile number. Next, you type the 6-digit code we send you on WhatsApp. No password.</p>
                <div className="mt-3 flex flex-col gap-3 md:flex-row">
                  <div
                    className={`flex h-14 flex-1 items-center gap-2 rounded-2xl bg-paper px-4 ring-1 focus-within:ring-2 ${phoneError ? 'ring-brand-600' : 'ring-ink/15 focus-within:ring-brand-600'}`}
                  >
                    <CountrySelect iso={country} onChange={(iso) => (setCountry(iso), setPhoneError(null))} className="h-full font-bold text-ink/70" />
                    <input
                      ref={phoneRef}
                      id="start-phone"
                      type="tel"
                      inputMode="tel"
                      autoComplete="tel-national"
                      placeholder={phonePlaceholder(country)}
                      value={phone}
                      onChange={(e) => {
                        setPhone(e.target.value.replace(/[^\d+ ()-]/g, '').slice(0, 20));
                        setPhoneError(null);
                      }}
                      className="h-full min-w-0 flex-1 bg-transparent text-lg font-bold tracking-wide !outline-none"
                      aria-invalid={!!phoneError}
                      aria-describedby={phoneError ? 'start-phone-error' : undefined}
                    />
                  </div>
                  <button
                    type="submit"
                    data-track={matches.length ? 'start: phone (matches)' : 'start: phone (no match)'}
                    className="inline-flex h-14 items-center justify-center gap-2 rounded-2xl bg-brand-600 px-6 text-lg font-extrabold text-white transition-colors hover:bg-brand-700"
                  >
                    {matches.length ? 'Show my matches' : 'Register free'} <Icon name="arrow-right" className="size-5" />
                  </button>
                </div>
                {phoneError && (
                  <p id="start-phone-error" className="mt-2 text-sm font-semibold text-brand-600">
                    {phoneError}
                  </p>
                )}
                <p className="mt-3 flex items-center gap-1.5 text-xs text-ink/55">
                  <Icon name="shield-check" className="size-4 shrink-0" /> Free to register and apply. We use your number only for your account.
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
          </div>
        )}
      </div>
    </div>
  );
}

/** Labelled steps above the card: Who · Sport · Age · Result (only the questions still to ask). */
function Progress({ questions, step }: { questions: Step[]; step: Step }) {
  const labels = [...questions.map((q) => STEP_LABELS[q as keyof typeof STEP_LABELS]), 'Result'];
  const at = step === 'checking' || step === 'result' ? labels.length - 1 : Math.max(0, questions.indexOf(step));
  return (
    <ol className="grid gap-2" style={{ gridTemplateColumns: `repeat(${labels.length}, minmax(0, 1fr))` }} aria-label="Progress">
      {labels.map((l, i) => (
        <li key={l} aria-current={i === at ? 'step' : undefined}>
          <span className={`block h-1.5 rounded-full transition-colors duration-300 ${i <= at ? 'bg-gold' : 'bg-chalk/20'}`} />
          <span className={`mt-1.5 block text-[0.75rem] font-bold ${i === at ? 'text-chalk' : 'text-chalk/55'}`}>
            {i + 1}. {l}
          </span>
        </li>
      ))}
    </ol>
  );
}

function Question({ title, hint, back, children }: { title: string; hint: string; back?: () => void; children: ReactNode }) {
  return (
    <>
      {back && (
        <button type="button" onClick={back} className="-mt-1 mb-2 text-sm font-semibold text-ink/55 hover:text-ink">
          ← Back
        </button>
      )}
      <h2 className="text-[1.6rem] font-extrabold leading-tight tracking-tight sm:text-3xl">{title}</h2>
      <p className="mt-1 text-ink/60">{hint}</p>
      <div className="mt-5">{children}</div>
    </>
  );
}
