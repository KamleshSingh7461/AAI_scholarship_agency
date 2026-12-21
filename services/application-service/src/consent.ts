import { createHash } from 'node:crypto';
import type { AthleteSummary, ProgramView } from './clients';

// ---------------------------------------------------------------------------
// Admin-fee consent the athlete (or, for a minor, the parent/guardian) accepts before applying.
// The rendered text, its hash, the rate and who accepted are stored on the application as evidence.
// Changing the wording? Bump CONSENT_VERSION so older acceptances stay distinguishable.
// DRAFT: have counsel review the wording before go-live.
// ---------------------------------------------------------------------------

export const CONSENT_VERSION = '2026-11-29.v4';

export interface ConsentTerms {
  version: string;
  feeBps: number;
  currency: string;
  totalValue: number;
  estimatedFee: number;
  requiresGuardian: boolean;
  guardianName: string | null;
  text: string;
}

export interface ConsentRecord extends Omit<ConsentTerms, 'requiresGuardian'> {
  textSha256: string;
  acceptedBy: 'ATHLETE' | 'GUARDIAN';
  acceptedByName: string;
  acceptedAt: string;
  ip: string | null;
  userAgent: string | null;
}

export function formatMoney(minor: number, currency: string): string {
  const v = minor / 100;
  return new Intl.NumberFormat(currency === 'INR' ? 'en-IN' : 'en-US', {
    style: 'currency',
    currency,
    maximumFractionDigits: v % 1 === 0 ? 0 : 2,
  }).format(v);
}

export const formatPct = (bps: number) => `${(bps / 100).toLocaleString('en-IN', { maximumFractionDigits: 2 })}%`;

/** Fee in the programme's currency (minor units), rounded to the nearest unit. */
export const agencyFee = (totalValue: number, feeBps: number) => Math.round((totalValue * feeBps) / 10000);

/** The fee charged at award time, always in INR paise (USD scholarships converted at the award's snapshotted rate). */
export function agencyFeeInr(totalValue: number, currency: string, usdInrRate4: number, feeBps: number, taxBps: number) {
  const totalInr = currency === 'INR' ? totalValue : Math.round((totalValue * usdInrRate4) / 10000);
  const base = agencyFee(totalInr, feeBps);
  const tax = Math.round((base * taxBps) / 10000);
  return { base, tax, total: base + tax };
}

/** Admin fee states that let the award activate. */
export const AGENCY_FEE_SETTLED = ['NOT_REQUIRED', 'PAID', 'WAIVED'];

export function consentTerms(
  opts: { companyName: string; feeBps: number; taxBps?: number },
  athlete: Pick<AthleteSummary, 'fullName' | 'isMinor' | 'guardian'>,
  program: Pick<ProgramView, 'name' | 'durationYears' | 'university' | 'value'>,
  guardianName?: string | null,
): ConsentTerms {
  const { currency, totalValue } = program.value;
  const estimatedFee = agencyFee(totalValue, opts.feeBps);
  const pct = formatPct(opts.feeBps);
  const tax = opts.taxBps ? `, plus GST at ${formatPct(opts.taxBps)}` : '';
  const university = program.university?.name ?? 'the university';
  const athleteName = athlete.fullName?.trim() || 'the athlete';
  const guardian = athlete.isMinor ? (guardianName?.trim() || athlete.guardian?.name?.trim() || null) : null;

  const who = athlete.isMinor
    ? `I, ${guardian ?? '[parent/guardian name]'}, am the parent/legal guardian of ${athleteName}, who is under 18. I give this consent on their behalf and agree to these terms.`
    : `I, ${athleteName}, give this consent and agree to these terms.`;

  const text = [
    'ADMIN FEE CONSENT',
    '',
    `Applicant: ${athleteName}`,
    `Scholarship: "${program.name}" at ${university} (${program.durationYears}-year award)`,
    `Company: ${opts.companyName} ("the Company")`,
    '',
    `1. The Company will present (pitch) my profile to ${university} and other universities where I am eligible, and represent me in my scholarship applications.`,
    '2. The Company does not guarantee that I will be selected, approved or awarded any scholarship. The decision rests solely with the university.',
    `3. If a scholarship is approved or allotted to me through the Company, in this programme or any other programme at any university, I agree to pay the Company an admin fee of ${pct} of the total value of the scholarship awarded (its value over the full term of the award)${tax}.`,
    '4. The admin fee is payable once the university approves the scholarship. The scholarship is activated only after the admin fee is paid and the agreements are signed.',
    `5. For this scholarship, at its currently listed total value of ${formatMoney(totalValue, currency)}, the admin fee would be about ${formatMoney(estimatedFee, currency)}${tax}. The final admin fee is calculated on the value actually awarded.`,
    '6. There is no application fee, and no admin fee is payable under this consent if no scholarship is awarded to me.',
    '7. The detailed terms will be set out in the Athlete Representation Agreement, which I will sign when a scholarship is awarded.',
    '',
    who,
  ].join('\n');

  return {
    version: CONSENT_VERSION,
    feeBps: opts.feeBps,
    currency,
    totalValue,
    estimatedFee,
    requiresGuardian: athlete.isMinor,
    guardianName: guardian,
    text,
  };
}

/** With our team, not yet at the university */
export const WITH_OUR_TEAM = ['SUBMITTED', 'UNDER_REVIEW'];
/** Made by our team from an "Apply here" request, and the athlete has not yet chosen a course and accepted the fee. */
export const waitsForAthlete = (a: { status: string; confirmAskedAt: Date | null; agencyConsentAt: Date | null }) =>
  !!a.confirmAskedAt && !a.agencyConsentAt && WITH_OUR_TEAM.includes(a.status);

/** One line for the history of the application */
export const consentNote = (c: ConsentRecord) =>
  `Admin fee consent (${formatPct(c.feeBps)} of total scholarship value) accepted by ${c.acceptedBy === 'GUARDIAN' ? `guardian ${c.acceptedByName}` : 'athlete'} · terms ${c.version}`;

export function consentRecord(
  terms: ConsentTerms,
  athleteName: string,
  meta: { ip?: string | null; userAgent?: string | null; at?: Date },
): ConsentRecord {
  const { requiresGuardian, ...rest } = terms;
  return {
    ...rest,
    textSha256: createHash('sha256').update(terms.text, 'utf8').digest('hex'),
    acceptedBy: requiresGuardian ? 'GUARDIAN' : 'ATHLETE',
    acceptedByName: requiresGuardian ? terms.guardianName! : athleteName,
    acceptedAt: (meta.at ?? new Date()).toISOString(),
    ip: meta.ip ?? null,
    userAgent: meta.userAgent?.slice(0, 300) ?? null,
  };
}
