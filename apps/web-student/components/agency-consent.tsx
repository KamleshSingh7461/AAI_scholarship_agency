'use client';
import { useState, type ReactNode } from 'react';
import { money } from '@aci/web-shared';
import { Button, Checkbox, Field, Input, Modal } from '@aci/web-shared/ui';

const PUBLIC_SITE = (process.env.NEXT_PUBLIC_PUBLIC_SITE_URL ?? '').replace(/\/$/, '');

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

const pctOf = (bps: number) => `${(bps / 100).toLocaleString('en-IN', { maximumFractionDigits: 2 })}%`;

/** Splits the server-rendered consent text into title, party lines, numbered clauses and the closing declaration. */
function parseTerms(text: string) {
  const lines = text.split('\n');
  const title = lines[0]?.trim() ?? '';
  const parties: [string, string][] = [];
  const clauses: string[] = [];
  const closing: string[] = [];
  for (const raw of lines.slice(1)) {
    const line = raw.trim();
    if (!line) continue;
    const clause = line.match(/^\d+\.\s+(.*)$/);
    const party = line.match(/^(Applicant|Scholarship|Agency):\s+(.*)$/);
    if (clause) clauses.push(clause[1]);
    else if (party && !clauses.length) parties.push([party[1], party[2]]);
    else closing.push(line);
  }
  return { title, parties, clauses, closing };
}

/** The full consent text, formatted as a document (shown in a dialog). */
export function ConsentDocument({ text, version }: { text: string; version: string }) {
  const t = parseTerms(text);
  return (
    <article className="text-[0.92rem] leading-relaxed text-slate-700" aria-label={t.title || 'Service fee consent'}>
      <p className="text-sm text-slate-500">Please read these terms before you apply. A copy is saved with your application.</p>
      {t.parties.length > 0 && (
        <dl className="mt-4 divide-y divide-dashed divide-ink/15 border-y border-ink/15">
          {t.parties.map(([k, v]) => (
            <div key={k} className="grid grid-cols-[7.5rem_minmax(0,1fr)] gap-4 py-2.5">
              <dt className="eyebrow pt-0.5 text-[0.62rem] text-slate-500">{k}</dt>
              <dd className="font-medium text-ink">{v}</dd>
            </div>
          ))}
        </dl>
      )}
      <ol className="mt-5 space-y-3">
        {t.clauses.map((c, i) => (
          <li key={i} className="grid grid-cols-[1.75rem_minmax(0,1fr)] gap-2">
            <span className="font-mono text-xs font-semibold text-brand-600 tabular-nums">{String(i + 1).padStart(2, '0')}</span>
            <span>{c}</span>
          </li>
        ))}
      </ol>
      {t.closing.length > 0 && (
        <p className="mt-6 rounded-[4px] bg-ink/[0.04] px-4 py-3 font-medium text-ink">{t.closing.join(' ')}</p>
      )}
      <p className="eyebrow mt-5 text-[0.6rem] text-slate-400">Terms version {version}</p>
    </article>
  );
}

function Row({ label, children, strong }: { label: string; children: ReactNode; strong?: boolean }) {
  return (
    <div className="flex items-baseline justify-between gap-4 py-2">
      <dt className="text-slate-600">{label}</dt>
      <dd className={`text-right tabular-nums ${strong ? 'text-base font-bold text-ink' : 'font-semibold text-ink'}`}>{children}</dd>
    </div>
  );
}

/**
 * Fee summary + key terms + declarations for the apply form. The parent owns the checkbox / guardian state
 * and submits { version, accepted, guardianName }.
 */
export function AgencyConsentSection({
  terms,
  loadError,
  feeAgree,
  onFeeAgree,
  guardian,
  onGuardian,
  infoAgree,
  onInfoAgree,
}: {
  terms: ConsentTerms | undefined;
  loadError: boolean;
  feeAgree: boolean;
  onFeeAgree: (v: boolean) => void;
  guardian: string;
  onGuardian: (v: string) => void;
  infoAgree: boolean;
  onInfoAgree: (v: boolean) => void;
}) {
  const [open, setOpen] = useState(false);

  if (loadError) {
    return <p className="rounded-[4px] border border-brand-600/40 bg-brand-600/5 p-4 text-sm text-brand-700">We couldn’t load the fee terms. Refresh the page to try again.</p>;
  }
  if (!terms) {
    return (
      <div className="space-y-3" aria-busy="true" aria-label="Loading fee terms">
        <div className="h-36 animate-pulse rounded-[4px] bg-ink/[0.06]" />
        <div className="h-20 animate-pulse rounded-[4px] bg-ink/[0.06]" />
      </div>
    );
  }
  const pct = pctOf(terms.feeBps);

  return (
    <div className="space-y-5">
      {/* Fee summary */}
      <section aria-labelledby="fee-summary" className="receipt rounded-[4px] border border-ink/15 px-4 pb-3 pt-4">
        <h3 id="fee-summary" className="eyebrow text-[0.62rem] text-brand-600">
          What you pay
        </h3>
        <dl className="mt-2 divide-y divide-dashed divide-ink/20 font-sans text-sm">
          <Row label="To apply">Free</Row>
          <Row label="If you are awarded">{pct} of total value</Row>
          <Row label="For this scholarship" strong>
            ≈ {money(terms.estimatedFee, terms.currency)}
          </Row>
        </dl>
        <p className="mt-2 border-t border-dashed border-ink/20 pt-2 font-sans text-xs leading-relaxed text-slate-500">
          One-time payment, due only after the university approves you. Calculated on the value actually awarded.
        </p>
      </section>

      {/* Key terms */}
      <section aria-labelledby="key-terms">
        <h3 id="key-terms" className="eyebrow text-[0.62rem] text-slate-500">
          Good to know
        </h3>
        <ul className="square-list mt-3 space-y-2 text-sm text-slate-700">
          <li>No scholarship, no fee.</li>
          <li>We pitch your profile to universities, but selection is never guaranteed.</li>
          <li>Your scholarship activates once the fee is paid and the agreements are signed.</li>
          <li>
            Full refund if the scholarship does not start (for example, if the university withdraws it). See our{' '}
            <a href={`${PUBLIC_SITE}/refund-policy`} target="_blank" rel="noopener noreferrer" className="underline">Refund policy</a> and{' '}
            <a href={`${PUBLIC_SITE}/terms`} target="_blank" rel="noopener noreferrer" className="underline">Terms</a>.
          </li>
        </ul>
        <button type="button" onClick={() => setOpen(true)} className="link-underline mt-3 text-sm font-semibold text-ink">
          Read the full consent terms
        </button>
      </section>

      {/* Declarations */}
      <fieldset className="space-y-4 rounded-[4px] border border-ink/15 bg-chalk p-4">
        <legend className="eyebrow px-1 text-[0.62rem] text-slate-500">Declarations</legend>
        {terms.requiresGuardian && (
          <Field label="Parent / guardian full name" hint="You are under 18, so a parent or guardian must give this consent." required>
            <Input value={guardian} onChange={(e) => onGuardian(e.target.value)} maxLength={120} autoComplete="off" />
          </Field>
        )}
        <Checkbox
          checked={feeAgree}
          onChange={(e) => onFeeAgree(e.target.checked)}
          label={
            <>
              {terms.requiresGuardian ? 'As the parent/guardian, I agree' : 'I agree'} to the{' '}
              <a
                href="#agency-fee-terms"
                onClick={(e) => {
                  e.preventDefault();
                  setOpen(true);
                }}
                className="font-semibold text-ink underline decoration-ink/30 underline-offset-2 hover:decoration-ink"
              >
                service fee consent terms
              </a>
              , including the {pct} fee on any scholarship awarded.
            </>
          }
        />
        <Checkbox
          checked={infoAgree}
          onChange={(e) => onInfoAgree(e.target.checked)}
          label="My profile information is true. I understand the university takes the final decision and the scholarship must be renewed every year."
        />
      </fieldset>

      <Modal
        open={open}
        onClose={() => setOpen(false)}
        title="Service fee consent"
        size="lg"
        footer={
          <div className="flex w-full flex-wrap items-center justify-end gap-2">
            <Button variant="ghost" onClick={() => setOpen(false)}>
              Close
            </Button>
            {!feeAgree && (
              <Button
                onClick={() => {
                  onFeeAgree(true);
                  setOpen(false);
                }}
              >
                I agree
              </Button>
            )}
          </div>
        }
      >
        <ConsentDocument text={terms.text} version={terms.version} />
      </Modal>
    </div>
  );
}
