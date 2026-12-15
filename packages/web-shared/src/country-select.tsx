'use client';
import { COUNTRIES, countryByIso, countryLabel, HOME_COUNTRY } from '@aci/contracts';

const HOME = countryByIso(HOME_COUNTRY);
const REST = COUNTRIES.filter((c) => c.iso !== HOME_COUNTRY);

/**
 * The "+91 ▾" part of a mobile number field. The visible label is the dialling code; the real control is a native
 * select on top of it, so phones show their own list and typing a name jumps to it.
 */
export function CountrySelect({ iso, onChange, className = '' }: { iso: string; onChange: (iso: string) => void; className?: string }) {
  const c = countryByIso(iso);
  return (
    <span className={`relative inline-flex shrink-0 items-center gap-1 focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-current ${className}`}>
      <span aria-hidden>+{c.dial}</span>
      <svg aria-hidden viewBox="0 0 12 12" className="size-3 opacity-60" fill="none" stroke="currentColor" strokeWidth="2">
        <path d="M2.5 4.5 6 8l3.5-3.5" />
      </svg>
      <select
        aria-label="Country code"
        value={c.iso}
        onChange={(e) => onChange(e.target.value)}
        // 16px text: smaller makes iPhones zoom in when it opens.
        className="absolute inset-0 size-full cursor-pointer appearance-none text-base text-slate-900 opacity-0"
      >
        <option value={HOME.iso}>
          {countryLabel(HOME)}
        </option>
        {REST.map((x) => (
          <option key={x.iso} value={x.iso}>
            {countryLabel(x)}
          </option>
        ))}
      </select>
    </span>
  );
}

export const phonePlaceholder = (iso: string) => (iso === HOME_COUNTRY ? '98765 43210' : 'Mobile number');

/** What to say when `toE164` refuses the number. */
export const phoneProblem = (iso: string) =>
  iso === HOME_COUNTRY ? 'Enter a 10-digit Indian mobile number, or choose your country.' : `Check the number: this is not a ${countryByIso(iso).name} mobile number.`;
