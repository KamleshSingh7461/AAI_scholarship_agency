/**
 * Pure rules for Aadhaar data received from DigiLocker: reading the e-Aadhaar XML and comparing it with a profile.
 * Nothing here touches the network or the database. The Aadhaar number and photo in the XML are never returned.
 */
import { createHmac } from 'node:crypto';
import { XMLParser } from 'fast-xml-parser';

export interface AadhaarAddress {
  addressLine: string | null;
  city: string | null;
  state: string | null;
  zipCode: string | null;
}

export interface AadhaarIdentity {
  name: string;
  /** YYYY-MM-DD, or null when the Aadhaar shows only a year of birth */
  dob: string | null;
  year: number;
  gender: 'MALE' | 'FEMALE' | 'OTHER' | null;
  address: AadhaarAddress;
}

export type AadhaarReadError = 'NOT_AADHAAR' | 'NAME_MISSING' | 'DOB_INCOMPLETE';

const STATES = [
  'Andhra Pradesh', 'Arunachal Pradesh', 'Assam', 'Bihar', 'Chhattisgarh', 'Goa', 'Gujarat', 'Haryana', 'Himachal Pradesh', 'Jharkhand', 'Karnataka', 'Kerala',
  'Madhya Pradesh', 'Maharashtra', 'Manipur', 'Meghalaya', 'Mizoram', 'Nagaland', 'Odisha', 'Punjab', 'Rajasthan', 'Sikkim', 'Tamil Nadu', 'Telangana', 'Tripura',
  'Uttar Pradesh', 'Uttarakhand', 'West Bengal', 'Andaman and Nicobar Islands', 'Chandigarh', 'Dadra and Nagar Haveli and Daman and Diu', 'Delhi', 'Jammu and Kashmir',
  'Ladakh', 'Lakshadweep', 'Puducherry',
];
const letters = (s: string) => s.toLowerCase().replace(/&/g, 'and').replace(/[^a-z]/g, '');
const STATE_BY_KEY = new Map<string, string>([
  ...STATES.map((s) => [letters(s), s] as [string, string]),
  ['orissa', 'Odisha'],
  ['pondicherry', 'Puducherry'],
  ['uttaranchal', 'Uttarakhand'],
  ['chattisgarh', 'Chhattisgarh'],
  ['nctofdelhi', 'Delhi'],
  ['newdelhi', 'Delhi'],
  ['dadraandnagarhaveli', 'Dadra and Nagar Haveli and Daman and Diu'],
  ['damananddiu', 'Dadra and Nagar Haveli and Daman and Diu'],
]);

/** The state as our own forms spell it, or null (the athlete then picks it). */
export const canonicalState = (s: string | null | undefined): string | null => (s ? (STATE_BY_KEY.get(letters(s)) ?? null) : null);

const clean = (v: unknown): string => (v === undefined || v === null ? '' : String(v).replace(/\s+/g, ' ').trim());

/** Accepts DD-MM-YYYY, DD/MM/YYYY, YYYY-MM-DD and DDMMYYYY; null for a year-only or impossible date. */
export function parseDob(raw: string): string | null {
  const s = raw.trim();
  let m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s);
  let ymd: [string, string, string] | null = m ? [m[1], m[2], m[3]] : null;
  if (!ymd) {
    m = /^(\d{2})[-/](\d{2})[-/](\d{4})$/.exec(s) ?? /^(\d{2})(\d{2})(\d{4})$/.exec(s);
    ymd = m ? [m[3], m[2], m[1]] : null;
  }
  if (!ymd) return null;
  const [y, mo, d] = ymd.map(Number);
  const dt = new Date(Date.UTC(y, mo - 1, d));
  if (dt.getUTCFullYear() !== y || dt.getUTCMonth() !== mo - 1 || dt.getUTCDate() !== d) return null;
  return ymd.join('-');
}

/** Some Aadhaar cards carry only a year of birth. */
export function parseBirthYear(raw: string): number | null {
  const y = /^\d{4}$/.test(raw.trim()) ? Number(raw) : 0;
  return y >= 1900 && y <= new Date().getUTCFullYear() ? y : null;
}

function findNode(node: unknown, name: string, depth = 0): Record<string, unknown> | null {
  if (!node || typeof node !== 'object' || depth > 12) return null;
  for (const [k, v] of Object.entries(node as Record<string, unknown>)) {
    if (k.toLowerCase() === name) {
      const first = Array.isArray(v) ? v[0] : v;
      if (first && typeof first === 'object') return first as Record<string, unknown>;
    }
  }
  for (const v of Object.values(node as Record<string, unknown>)) {
    const hit = findNode(v, name, depth + 1);
    if (hit) return hit;
  }
  return null;
}

function uidData(xml: string): Record<string, unknown> | null {
  if (/<!DOCTYPE|<!ENTITY/i.test(xml)) return null;
  try {
    return findNode(new XMLParser({ ignoreAttributes: false, attributeNamePrefix: '', parseAttributeValue: false, parseTagValue: false, removeNSPrefix: true }).parse(xml), 'uiddata');
  } catch {
    return null;
  }
}

/**
 * Keyed hash of the person on the Aadhaar, so a second DigiLocker account of the same person is still recognised.
 * Null when the XML has no last four digits: name and birth date alone could be two different people. The digits are
 * only used inside the keyed hash and are never returned.
 */
export function personHash(xml: string, id: AadhaarIdentity, secret: string): string | null {
  const last4 = /\d{4}$/.exec(clean(uidData(xml)?.uid))?.[0];
  if (!last4) return null;
  return createHmac('sha256', secret).update(`person:${last4}|${id.dob ?? id.year}|${id.gender ?? ''}|${nameTokens(id.name).join(' ')}`).digest('hex');
}

/** Reads name, date of birth, gender and address from the e-Aadhaar XML (UIDAI UidData / Poi / Poa layout). */
export function readAadhaarXml(xml: string): AadhaarIdentity | { error: AadhaarReadError } {
  const uid = uidData(xml);
  const poi = uid && findNode(uid, 'poi');
  if (!poi) return { error: 'NOT_AADHAAR' };
  const name = clean(poi.name).slice(0, 120);
  if (!name) return { error: 'NAME_MISSING' };
  const dob = parseDob(clean(poi.dob));
  const year = dob ? Number(dob.slice(0, 4)) : parseBirthYear(clean(poi.dob));
  if (!year) return { error: 'DOB_INCOMPLETE' };
  const g = clean(poi.gender).toUpperCase();
  const poa = findNode(uid, 'poa') ?? {};
  const a = (k: string) => clean(poa[k]);
  const parts: string[] = [];
  for (const p of [a('house'), a('street'), a('lm'), a('loc'), a('po') && `PO ${a('po')}`]) {
    if (p && !parts.some((x) => letters(x) === letters(p) && letters(p) !== '')) parts.push(p);
  }
  const pin = a('pc');
  const line = parts.join(', ') || [a('vtc'), a('subdist'), a('dist')].filter(Boolean).join(', ');
  return {
    name,
    dob,
    year,
    gender: g === 'M' || g === 'MALE' ? 'MALE' : g === 'F' || g === 'FEMALE' ? 'FEMALE' : g === 'T' || g === 'TRANSGENDER' ? 'OTHER' : null,
    address: {
      addressLine: line.length >= 3 ? line.slice(0, 250) : null,
      city: (a('vtc') || a('dist')).slice(0, 80) || null,
      state: canonicalState(a('state')),
      zipCode: /^[1-9]\d{5}$/.test(pin) ? pin : null,
    },
  };
}

// ---- names ----

const TITLES = new Set(['mr', 'mrs', 'ms', 'miss', 'shri', 'smt', 'master', 'dr']);

export function nameTokens(name: string): string[] {
  const t = name
    .normalize('NFKD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .split(/[^\p{L}]+/u)
    .filter(Boolean);
  const bare = t.filter((x) => !TITLES.has(x));
  return bare.length ? bare : t;
}

/** One typing slip: a letter changed, added, dropped, or two neighbours swapped. */
function nearlySame(a: string, b: string): boolean {
  if (a === b) return true;
  if (Math.min(a.length, b.length) < 5 || Math.abs(a.length - b.length) > 1) return false;
  let i = 0;
  while (i < a.length && a[i] === b[i]) i++;
  const ra = a.slice(i);
  const rb = b.slice(i);
  return ra.slice(1) === rb.slice(1) || ra.slice(1) === rb || ra === rb.slice(1) || (ra[0] === rb[1] && ra[1] === rb[0] && ra.slice(2) === rb.slice(2));
}

/**
 * Is the name typed on the profile the same person's name as on Aadhaar? Order, spacing, initials, a missing middle
 * name and a single typing slip are accepted; a different first or family name is not.
 */
export function namesMatch(typed: string, aadhaar: string): boolean {
  const a = nameTokens(typed);
  const b = nameTokens(aadhaar);
  if (!a.length || !b.length) return false;
  if (a.join('') === b.join('') || [...a].sort().join('') === [...b].sort().join('')) return true;
  const [short, long] = a.length <= b.length ? [a, [...b]] : [b, [...a]];
  let full = 0;
  // Whole words first, so an initial does not take the place of a word that matches in full.
  for (const t of [...short].sort((x, y) => y.length - x.length)) {
    let i = t.length > 1 ? long.findIndex((x) => x.length > 1 && nearlySame(t, x)) : -1;
    if (i >= 0) full++;
    else i = long.findIndex((x) => (t.length === 1 || x.length === 1) && t[0] === x[0]);
    if (i < 0) return false;
    long.splice(i, 1);
  }
  return full > 0;
}

export const sameName = (a: string, b: string) => nameTokens(a).join(' ') === nameTokens(b).join(' ');

/** Splits a full name for our first / last name fields. A single-word name has no last name. */
export function splitName(full: string): { firstName: string; lastName: string | null } {
  const words = full
    .split(' ')
    .filter(Boolean)
    // Aadhaar often prints names in capitals: show them as people write them.
    .map((w) => (w.length > 1 && w === w.toUpperCase() ? w[0] + w.slice(1).toLowerCase() : w));
  if (words.length < 2) return { firstName: (words[0] ?? '').slice(0, 60), lastName: null };
  return { firstName: words.slice(0, -1).join(' ').slice(0, 60), lastName: words[words.length - 1].slice(0, 60) };
}

// ---- comparing with the profile ----

export type MismatchField = 'name' | 'dateOfBirth' | 'gender';

/** What the profile already says that Aadhaar contradicts. Empty fields are not a contradiction. */
export function compareWithProfile(p: { firstName: string | null; lastName: string | null; dateOfBirth: Date | null; gender: string | null }, a: Pick<AadhaarIdentity, 'name' | 'dob' | 'year' | 'gender'>): MismatchField[] {
  const out: MismatchField[] = [];
  const typed = [p.firstName, p.lastName].filter(Boolean).join(' ').trim();
  if (typed && !namesMatch(typed, a.name)) out.push('name');
  const typedDob = p.dateOfBirth?.toISOString().slice(0, 10);
  if (typedDob && (a.dob ? typedDob !== a.dob : Number(typedDob.slice(0, 4)) !== a.year)) out.push('dateOfBirth');
  if (genderConflict(p.gender, a.gender)) out.push('gender');
  return out;
}

/** Male against female only: "Other" and "Prefer not to say" are the athlete's own answer and are respected. */
export function genderConflict(profile: string | null | undefined, aadhaar: string | null | undefined): boolean {
  const binary = ['MALE', 'FEMALE'];
  return !!profile && !!aadhaar && binary.includes(profile) && binary.includes(aadhaar) && profile !== aadhaar;
}

/** The athlete may correct one slip alone. A different name and a different birth date together looks like another person. */
export const canSelfCorrect = (m: string[]) => m.length > 0 && !(m.includes('name') && m.includes('dateOfBirth'));
