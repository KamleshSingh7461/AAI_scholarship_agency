import { COUNTRIES, countryByIso, HOME_COUNTRY, type Country } from './countries';

/**
 * Normalises Indian and international numbers to E.164. Bare 10-digit numbers are treated as Indian (+91), so forms
 * with a country picker must use `toE164` and send the result (with its +).
 * Returns null when the number is not plausibly valid.
 */
export function normalizePhone(input: string, defaultCountryCode = '91'): string | null {
  if (!input) return null;
  let digits = input.replace(/[^\d+]/g, '');
  if (digits.startsWith('00')) digits = '+' + digits.slice(2);
  if (!digits.startsWith('+')) {
    digits = digits.replace(/^0+/, '');
    if (digits.length === 10) digits = `+${defaultCountryCode}${digits}`;
    else digits = '+' + digits;
  }
  const body = digits.slice(1);
  if (!/^\d{8,15}$/.test(body)) return null;
  if (body.startsWith('91') && !/^91[6-9]\d{9}$/.test(body)) return null;
  return '+' + body;
}

/** True for an Indian number (E.164). Our Indian SMS route can only reach these. */
export const isIndianPhone = (e164: string): boolean => e164.startsWith('+91');

/**
 * The number typed next to a country picker → E.164, or null when it cannot be a mobile number of that country.
 * Accepts what people really type: spaces, the leading 0 used at home, the country code again, or a full +number
 * of any country (which wins over the picker).
 */
export function toE164(iso: string, input: string): string | null {
  const raw = input.trim();
  if (/^(\+|00)/.test(raw)) return normalizePhone(raw);
  const c = countryByIso(iso);
  let d = raw.replace(/\D/g, '');
  const fits = (s: string) => c.lengths.includes(s.length);
  if (c.trunk === '0') d = d.replace(/^0+/, '');
  else if (c.trunk && d.startsWith(c.trunk) && !fits(d) && fits(d.slice(c.trunk.length))) d = d.slice(c.trunk.length);
  if (!fits(d) && d.startsWith(c.dial) && fits(d.slice(c.dial.length))) d = d.slice(c.dial.length);
  return fits(d) ? normalizePhone(`+${c.dial}${d}`) : null;
}

/** +447911123456 → the country (best guess where several share a code) and the number without its code. */
export function splitE164(e164: string): { country: Country; national: string } {
  const d = e164.replace(/\D/g, '');
  const main: Record<string, string> = { '1': 'US', '7': 'RU', '39': 'IT', '44': 'GB', '47': 'NO', '61': 'AU', '212': 'MA', '262': 'RE', '290': 'SH', '358': 'FI', '590': 'GP', '599': 'CW' };
  for (const n of [3, 2, 1]) {
    const code = d.slice(0, n);
    const country = main[code] ? countryByIso(main[code]) : COUNTRIES.find((c) => c.dial === code);
    if (country) return { country, national: d.slice(n) };
  }
  return { country: countryByIso(HOME_COUNTRY), national: d };
}

export function maskPhone(e164: string): string {
  if (e164.length < 6) return e164;
  return e164.slice(0, 3) + ' ' + '•'.repeat(Math.max(0, e164.length - 7)) + e164.slice(-4);
}
