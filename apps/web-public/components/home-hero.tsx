'use client';
import Link from 'next/link';
import { useMemo, useRef, useState } from 'react';
import { Icon, shortSport, sportIcon } from './icons';

/** The few programme fields the eligibility check needs (kept small: this list is sent to the browser). */
export interface EligibilityProgram {
  slug: string;
  name: string;
  university: string | null;
  sports: string[];
  minAge: number | null;
  maxAge: number | null;
  gender: string;
  tuitionPct: number;
}

interface Props {
  sports: string[];
  programs: EligibilityProgram[];
  stats: [string, string][];
  ctaUrl: string;
  ctaLabel: string;
  signupUrl: string;
  partners: number;
}

const AGES = Array.from({ length: 17 }, (_, i) => i + 14);

/**
 * Home hero copy and the eligibility check, styled like the mobile app's Home: gold kicker, sentence-case headline,
 * a white "search" bar that is the eligibility check, white sport tiles and a ruled stats row. The check runs in the
 * browser on the live catalogue; nothing is sent or stored.
 */
export function HomeHero({ sports, programs, stats, ctaUrl, ctaLabel, signupUrl, partners }: Props) {
  const [sport, setSport] = useState('');
  const [age, setAge] = useState('');
  const ageRef = useRef<HTMLSelectElement>(null);

  const matches = useMemo(() => {
    if (!sport || !age) return null;
    const a = Number(age);
    return programs.filter(
      (p) =>
        (p.sports.length === 0 || p.sports.includes(sport)) &&
        (p.minAge == null || a >= p.minAge) &&
        (p.maxAge == null || a <= p.maxAge),
    );
  }, [programs, sport, age]);
  const best = matches?.reduce((m, p) => Math.max(m, p.tuitionPct), 0) ?? 0;

  const pickSport = (s: string) => {
    setSport(s);
    if (!age) ageRef.current?.focus();
  };

  return (
    <div>
      <p className="hero-kicker flex items-center gap-3">
        <span className="h-[2px] w-7 bg-gold" aria-hidden />
        Admissions open · 2026–27
      </p>
      <h1 className="mt-4 text-[clamp(2.35rem,6vw,4.6rem)] font-extrabold leading-[1.04] tracking-[-0.035em] text-chalk">
        Get up to <span className="text-gold">100% sports scholarship</span> for your degree.
      </h1>
      <p className="mt-4 max-w-xl text-[1.05rem] leading-relaxed text-chalk/80 sm:text-lg">
        We help school and college athletes win sports scholarships at <strong className="font-bold text-chalk">{partners}+ universities</strong> across
        India. Pick your sport and age to see what you can get. Registering is free and takes 1 minute.
      </p>

      {/* Eligibility check, shaped like the app's search bar */}
      <form
        id="eligibility"
        className="mt-7 flex scroll-mt-28 flex-col gap-2 rounded-2xl bg-chalk p-2 shadow-[0_18px_50px_-20px_rgba(0,0,0,0.6)] sm:flex-row sm:items-center"
        onSubmit={(e) => {
          e.preventDefault();
          if (!age) ageRef.current?.focus();
        }}
        aria-label="Check your scholarship eligibility"
      >
        <label className="flex min-w-0 flex-1 items-center gap-2.5 rounded-xl px-3 sm:py-1">
          <Icon name={sport ? sportIcon(sport) : 'magnify'} className="size-5 shrink-0 text-ink" />
          <span className="sr-only">Your sport</span>
          <select value={sport} onChange={(e) => setSport(e.target.value)} className="hero-select">
            <option value="">Your sport</option>
            {sports.map((s) => (
              <option key={s} value={s}>{shortSport(s)}</option>
            ))}
          </select>
        </label>
        <span className="hidden h-7 w-px bg-ink/15 sm:block" aria-hidden />
        <label className="flex items-center gap-2.5 rounded-xl px-3 sm:w-36 sm:py-1">
          <span className="sr-only">Your age</span>
          <select ref={ageRef} value={age} onChange={(e) => setAge(e.target.value)} className="hero-select">
            <option value="">Your age</option>
            {AGES.map((n) => (
              <option key={n} value={n}>{n} years</option>
            ))}
          </select>
        </label>
        <button type="submit" className="hero-check">
          See my scholarships
          <Icon name="arrow-right" className="size-[18px]" />
        </button>
      </form>

      <div aria-live="polite">
        {matches && (
          <div className="hero-result mt-3 flex flex-col gap-4 rounded-2xl bg-chalk p-4 text-ink sm:flex-row sm:items-center">
            <span className={`grid size-12 shrink-0 place-items-center rounded-full ${matches.length ? 'bg-accent-50 text-accent-600' : 'bg-[#f8ecd4] text-[#7a4b00]'}`}>
              <Icon name={matches.length ? 'check-decagram' : 'clock-outline'} className="size-7" />
            </span>
            <div className="min-w-0 flex-1">
              {matches.length ? (
                <>
                  <p className="text-lg font-extrabold tracking-tight">
                    Good news: {matches.length} scholarship{matches.length === 1 ? '' : 's'} match{matches.length === 1 ? 'es' : ''} you
                  </p>
                  <p className="text-sm text-ink/65">
                    {shortSport(sport)} · age {age}
                    {best ? ` · up to ${best}% tuition covered` : ''} ·{' '}
                    {[...new Map(matches.map((m) => [m.university ?? m.name, m])).values()].slice(0, 3).map((m, i) => (
                      <span key={m.slug}>
                        {i > 0 ? ', ' : ''}
                        <Link href={`/scholarships/${m.slug}`} className="underline decoration-ink/25 underline-offset-2 hover:decoration-ink">
                          {m.university ?? m.name}
                        </Link>
                      </span>
                    ))}
                  </p>
                </>
              ) : (
                <>
                  <p className="text-lg font-extrabold tracking-tight">No {shortSport(sport)} scholarship open for age {age} today</p>
                  <p className="text-sm text-ink/65">New scholarships open through the year. Register free now so you can apply the day one opens.</p>
                </>
              )}
            </div>
            <a href={signupUrl} className="inline-flex h-11 shrink-0 items-center justify-center gap-2 rounded-xl bg-brand-600 px-5 font-bold text-white transition-colors hover:bg-brand-700">
              {matches.length ? 'Register free to apply' : 'Register free'} <Icon name="arrow-right" className="size-[18px]" />
            </a>
          </div>
        )}
      </div>

      {/* Sport tiles: tap to pre-fill the check */}
      <ul className="hero-sports -mx-4 mt-6 flex gap-4 overflow-x-auto px-4 pb-1 sm:mx-0 sm:px-0" aria-label="Pick your sport">
        {sports.slice(0, 10).map((s) => (
          <li key={s} className="shrink-0">
            <button type="button" onClick={() => pickSport(s)} className="group flex w-[4.4rem] flex-col items-center gap-2" aria-pressed={sport === s}>
              <span
                className={`grid size-16 place-items-center rounded-[18px] bg-chalk text-ink shadow-[0_8px_20px_-10px_rgba(0,0,0,0.5)] transition-transform group-hover:-translate-y-0.5 group-active:scale-95 ${sport === s ? 'ring-[3px] ring-gold' : ''}`}
              >
                <Icon name={sportIcon(s)} className="size-7" />
              </span>
              <span className="w-full truncate text-center text-[0.78rem] font-bold text-chalk">{shortSport(s)}</span>
            </button>
          </li>
        ))}
        <li className="shrink-0">
          <Link href="/scholarships" className="group flex w-[4.4rem] flex-col items-center gap-2">
            <span className="grid size-16 place-items-center rounded-[18px] border-2 border-chalk/40 text-chalk transition-colors group-hover:border-chalk">
              <span className="text-sm font-extrabold">+{Math.max(0, sports.length - 10)}</span>
            </span>
            <span className="text-[0.78rem] font-bold text-chalk">All sports</span>
          </Link>
        </li>
      </ul>

      {/* Live numbers, ruled like the app */}
      <dl className="mt-7 grid grid-cols-2 gap-y-4 border-t border-chalk/20 pt-5 sm:grid-cols-4">
        {stats.map(([value, label], i) => (
          <div key={label} className={`px-4 first:pl-0 ${i > 0 ? 'sm:border-l sm:border-chalk/20' : ''} ${i % 2 ? 'border-l border-chalk/20 sm:border-l' : ''}`}>
            <dd className="text-[1.6rem] font-extrabold tracking-tight text-chalk">{value}</dd>
            <dt className="text-[0.8rem] font-medium text-chalk/70">{label}</dt>
          </div>
        ))}
      </dl>

      <div className="mt-8 flex flex-col gap-3 sm:flex-row sm:items-center">
        <a href={ctaUrl} className="hero-cta">
          {ctaLabel} <Icon name="arrow-right" className="size-5" />
        </a>
        <Link href="/scholarships" className="hero-ghost">
          <Icon name="trophy-outline" className="size-5" /> See all scholarships
        </Link>
      </div>
      <p className="mt-4 text-[0.82rem] font-medium text-chalk/70">Free to register and apply · Pay only if a university selects you · No passwords</p>
    </div>
  );
}
