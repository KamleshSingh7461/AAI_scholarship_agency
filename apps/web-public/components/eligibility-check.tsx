'use client';
import Link from 'next/link';
import { useId, useMemo, useState } from 'react';

/** The few programme fields the check needs (kept small: this list is sent to the browser). */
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

type Gender = '' | 'MALE' | 'FEMALE';

/**
 * Two-tap eligibility check on the homepage: sport, age and gender → how many open scholarships fit, then a push to
 * create a profile. Runs entirely in the browser on the live catalogue; nothing is sent or stored.
 */
export function EligibilityCheck({ programs, sports, signupUrl }: { programs: EligibilityProgram[]; sports: string[]; signupUrl: string }) {
  const id = useId();
  const [sport, setSport] = useState('');
  const [age, setAge] = useState('');
  const [gender, setGender] = useState<Gender>('');
  const [checked, setChecked] = useState(false);

  const matches = useMemo(() => {
    const a = Number(age);
    return programs.filter(
      (p) =>
        (!sport || p.sports.length === 0 || p.sports.includes(sport)) &&
        (!age || ((p.minAge == null || a >= p.minAge) && (p.maxAge == null || a <= p.maxAge))) &&
        (!gender || p.gender === 'ANY' || p.gender === gender),
    );
  }, [programs, sport, age, gender]);

  const ready = !!sport && !!age;
  const best = matches.reduce((m, p) => Math.max(m, p.tuitionPct), 0);

  return (
    <div id="eligibility" className="elig-card relative scroll-mt-28 rounded-[14px] bg-chalk p-5 text-ink shadow-[0_30px_80px_-30px_rgba(18,17,16,0.55)] ring-1 ring-ink/10 sm:p-7">
      <div className="flex items-center justify-between gap-3">
        <p className="eyebrow text-brand-600">Free eligibility check</p>
        <span className="eyebrow rounded-full bg-ink px-2.5 py-1 text-[0.62rem] text-paper">30 sec</span>
      </div>
      <h2 className="mt-3 text-2xl font-extrabold leading-tight tracking-tight sm:text-[1.7rem]">Am I eligible for a scholarship?</h2>

      <form
        className="mt-5 grid grid-cols-2 gap-3"
        onSubmit={(e) => {
          e.preventDefault();
          setChecked(true);
        }}
      >
        <label className="col-span-2 block">
          <span className="text-sm font-semibold text-ink/70">Your sport</span>
          <select
            id={`${id}-sport`}
            required
            value={sport}
            onChange={(e) => (setSport(e.target.value), setChecked(false))}
            className="elig-input mt-1.5"
          >
            <option value="">Choose your sport</option>
            {sports.map((s) => (
              <option key={s} value={s}>{s}</option>
            ))}
          </select>
        </label>
        <label className="block">
          <span className="text-sm font-semibold text-ink/70">Age</span>
          <select required value={age} onChange={(e) => (setAge(e.target.value), setChecked(false))} className="elig-input mt-1.5">
            <option value="">Age</option>
            {Array.from({ length: 17 }, (_, i) => i + 14).map((n) => (
              <option key={n} value={n}>{n} years</option>
            ))}
          </select>
        </label>
        <label className="block">
          <span className="text-sm font-semibold text-ink/70">Gender</span>
          <select value={gender} onChange={(e) => (setGender(e.target.value as Gender), setChecked(false))} className="elig-input mt-1.5">
            <option value="">Any</option>
            <option value="MALE">Male</option>
            <option value="FEMALE">Female</option>
          </select>
        </label>
        <button type="submit" className="btn btn-red elig-go col-span-2 mt-1 w-full justify-center">
          Check my eligibility <span className="arrow">→</span>
        </button>
      </form>

      <div aria-live="polite" className="min-h-0">
        {checked && ready && (
          <div className="elig-result mt-5 rounded-[10px] bg-ink p-5 text-paper">
            {matches.length > 0 ? (
              <>
                <p className="display text-[2.6rem] leading-none text-brand-400">
                  {matches.length} match{matches.length === 1 ? '' : 'es'}
                </p>
                <p className="mt-2 text-paper/80">
                  You fit {matches.length === 1 ? 'an open scholarship' : `${matches.length} open scholarships`} for {sport.split(' (')[0]}
                  {best ? `, with up to ${best}% tuition covered` : ''}. Create your free profile to apply.
                </p>
                <ul className="mt-3 space-y-1 text-sm text-paper/65">
                  {matches.slice(0, 3).map((p) => (
                    <li key={p.slug}>
                      <Link href={`/scholarships/${p.slug}`} className="hover:text-paper hover:underline">
                        {p.name}
                        {p.university ? ` · ${p.university}` : ''}
                      </Link>
                    </li>
                  ))}
                </ul>
              </>
            ) : (
              <>
                <p className="text-xl font-extrabold">New scholarships open every month.</p>
                <p className="mt-2 text-paper/75">
                  Nothing open right now fits {sport.split(' (')[0]} at {age}. Create your free profile and we will match you with our 45+ partner
                  universities as soon as one does.
                </p>
              </>
            )}
            <a href={signupUrl} className="btn btn-paper mt-4 w-full justify-center">
              Create free profile <span className="arrow">→</span>
            </a>
          </div>
        )}
      </div>
      <p className="mt-4 text-center text-xs text-ink/50">Free to check · Free to apply · Nothing is saved</p>
    </div>
  );
}
