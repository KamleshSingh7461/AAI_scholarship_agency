'use client';
import Link from 'next/link';
import { useRef, useState } from 'react';
import { Icon, shortSport, sportIcon } from './icons';

export type { EligibilityProgram } from '@/lib/eligibility';

interface Props {
  sports: string[];
  stats: [string, string][];
  ctaUrl: string;
  ctaLabel: string;
  /** The /start quiz: the sport and age picked here are passed on, so it opens at the remaining question. */
  startUrl: string;
  partners: number;
}

const AGES = Array.from({ length: 17 }, (_, i) => i + 14);

/**
 * Home hero copy and the entry to the /start quiz, styled like the mobile app's Home: gold kicker, sentence-case
 * headline, a white "search" bar (sport + age), white sport tiles and a ruled stats row. Submitting opens /start with
 * the answers so far; the result and the mobile number are asked there.
 */
export function HomeHero({ sports, stats, ctaUrl, ctaLabel, startUrl, partners }: Props) {
  const [sport, setSport] = useState('');
  const [age, setAge] = useState('');
  const ageRef = useRef<HTMLSelectElement>(null);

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
        India. Pick your sport and age to see what you can get. It takes 30 seconds and it is free.
      </p>

      {/* Entry to the quiz, shaped like the app's search bar */}
      <form
        id="eligibility"
        action={startUrl}
        method="get"
        className="mt-7 flex scroll-mt-28 flex-col gap-2 rounded-2xl bg-chalk p-2 shadow-[0_18px_50px_-20px_rgba(0,0,0,0.6)] sm:flex-row sm:items-center"
        aria-label="Find your scholarship"
      >
        <label className="flex min-w-0 flex-1 items-center gap-2.5 rounded-xl px-3 sm:py-1">
          <Icon name={sport ? sportIcon(sport) : 'magnify'} className="size-5 shrink-0 text-ink" />
          <span className="sr-only">Your sport</span>
          <select name="sport" value={sport} onChange={(e) => setSport(e.target.value)} className="hero-select">
            <option value="">Your sport</option>
            {sports.map((s) => (
              <option key={s} value={s}>{shortSport(s)}</option>
            ))}
          </select>
        </label>
        <span className="hidden h-7 w-px bg-ink/15 sm:block" aria-hidden />
        <label className="flex items-center gap-2.5 rounded-xl px-3 sm:w-36 sm:py-1">
          <span className="sr-only">Your age</span>
          <select name="age" ref={ageRef} value={age} onChange={(e) => setAge(e.target.value)} className="hero-select">
            <option value="">Your age</option>
            {AGES.map((n) => (
              <option key={n} value={n}>{n} years</option>
            ))}
          </select>
        </label>
        <button type="submit" className="hero-check" data-track="home: hero check">
          See my scholarships
          <Icon name="arrow-right" className="size-[18px]" />
        </button>
      </form>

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
        <a href={ctaUrl} className="hero-cta" data-track="home: hero cta">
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
