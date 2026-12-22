'use client';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { useState } from 'react';
import { ApiError, apiPost, money, pct } from '@aci/web-shared';
import { useApi } from '@aci/web-shared/hooks';
import { Alert, Button, ErrorState, Field, Input, PageLoader, Select, Textarea } from '@aci/web-shared/ui';
import { AgencyConsentSection, type ConsentTerms } from '@/components/agency-consent';
import { BackLink, bibNumber, Pins, SeatsMeter } from '@/components/race';
import type { CatalogProgram } from '@/lib/catalog';
import type { Application, MeResponse } from '@/lib/types';
import { MemberEdge, inr, limitText, num, useMembership } from '@/components/membership-promo';
import { startCheckout, type PaymentOrderResponse } from '@/lib/checkout';

const who = (b: string) => (b === 'UNIVERSITY' ? 'University' : b === 'COMPANY' ? 'Alumni Connect India' : 'You');

export default function ProgramDetailPage() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const { data: p, error } = useApi<CatalogProgram>(`/catalog/programs/${id}`);
  const { data: me } = useApi<MeResponse>('/athletes/me');
  const { data: mine } = useApi<{ items: Application[] }>('/applications/mine', { pageSize: 50 });
  const [statement, setStatement] = useState('');
  const [course, setCourse] = useState('');
  const [agree, setAgree] = useState(false);
  const [feeAgree, setFeeAgree] = useState(false);
  const [guardianName, setGuardianName] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [needMember, setNeedMember] = useState<string | null>(null);
  const { data: ms } = useMembership();
  const profileReady = !!me?.completeness.apply.ready;
  const { data: terms, error: termsError, mutate: reloadTerms } = useApi<ConsentTerms>(profileReady && p?.isOpen ? '/applications/mine/consent' : null, { programId: id });

  if (error) return <ErrorState error={error} />;
  if (!p || !me || !mine) return <PageLoader />;
  const existing = mine.items.find((a) => a.programId === p.id && !['REJECTED', 'UNIVERSITY_REJECTED', 'WITHDRAWN', 'EXPIRED'].includes(a.status));
  const [prefix, number] = bibNumber(p.code);
  const guardian = guardianName ?? terms?.guardianName ?? '';
  const consentReady = !!terms && feeAgree && (!terms.requiresGuardian || guardian.trim().length >= 2);
  const courseReady = !p?.courses.length || !!course;

  const apply = async () => {
    if (!terms) return;
    setBusy(true);
    setErr(null);
    setNeedMember(null);
    try {
      const app = await apiPost<Application>('/applications/mine', {
        programId: p.id,
        statement: statement || undefined,
        preferredCourse: course || undefined,
        consent: { version: terms.version, accepted: true, guardianName: terms.requiresGuardian ? guardian.trim() : undefined },
      });
      if (app.status === 'PAYMENT_PENDING') {
        const order = await apiPost<PaymentOrderResponse>(`/applications/mine/${app.id}/pay`);
        await startCheckout(order, (u) => router.push(u));
      } else router.push(`/applications/${app.id}`);
    } catch (e) {
      const ae = e as ApiError;
      if (ae.body?.code === 'CONSENT_OUTDATED') {
        setFeeAgree(false);
        void reloadTerms();
      }
      if (ae.body?.code === 'MEMBERSHIP_REQUIRED') setNeedMember(ae.message);
      else setErr(ae.body?.problems?.join(' · ') ?? ae.message);
    } finally {
      setBusy(false);
    }
  };

  const eligibility = [
    p.eligibleSports.length > 0 && `Sports: ${p.eligibleSports.join(', ')}`,
    (p.minAge || p.maxAge) && `Age ${p.minAge ?? 'any'}–${p.maxAge ?? 'any'}`,
    p.eligibilityCriteria,
  ].filter(Boolean) as string[];

  return (
    <div>
      <BackLink href="/programs">All scholarships</BackLink>
      <div className="grid grid-cols-1 gap-10 lg:grid-cols-[minmax(0,1fr)_23rem]">
        <div>
          <p className="eyebrow text-slate-500">
            <span className="text-ink">{p.university?.name}</span>
            {p.university?.city ? ` · ${[p.university.city, p.university.state].filter(Boolean).join(', ')}` : ''}
          </p>
          <h1 className="display rise mt-4 text-[clamp(2.6rem,5.5vw,4.5rem)]">{p.name}</h1>
          <div className="eyebrow mt-5 flex flex-wrap gap-2 text-[0.64rem]">
            <span className="rounded-[3px] bg-ink px-2.5 py-1.5 text-paper">{p.durationYears}-year award</span>
            <span className="rounded-[3px] border border-ink/30 px-2.5 py-1.5">Intake {p.academicYear}</span>
            {p.tuitionCoverageBps < 10000 && <span className="rounded-[3px] border border-ink/30 px-2.5 py-1.5">{pct(p.tuitionCoverageBps)} tuition</span>}
          </div>
          {p.description && <p className="mt-6 max-w-2xl whitespace-pre-line text-lg leading-relaxed text-slate-700">{p.description}</p>}

          <h2 className="eyebrow mt-12 text-brand-600">Benefits per year</h2>
          <div className="mt-4 border-y-2 border-ink">
            {(
              [
                ['Tuition', p.benefitsInr.tuitionPerYear, p.bearers.tuition],
                ['Room', p.benefitsInr.roomPerYear, p.bearers.room],
                ['Food', p.benefitsInr.foodPerYear, p.bearers.food],
                ['Other', p.benefitsInr.otherPerYear, p.bearers.other],
              ] as const
            ).map(([label, amt, bearer]) => (
              <div key={label} className={`grid grid-cols-[minmax(0,1fr)_auto] gap-x-6 border-b border-dashed border-ink/15 py-4 2xl:grid-cols-[minmax(0,1fr)_14rem_8rem] ${bearer === 'STUDENT' ? 'text-slate-500' : ''}`}>
                <span className="font-semibold text-ink">{label}</span>
                <span className="order-3 col-span-2 text-sm 2xl:order-none 2xl:col-span-1 2xl:text-base">Paid by {who(bearer)}</span>
                <span className="text-right font-bold tabular-nums text-ink">{bearer === 'STUDENT' ? '—' : money(amt, 'INR')}</span>
              </div>
            ))}
            <div className="flex items-baseline justify-between py-4">
              <span className="font-bold">Total per year</span>
              <span className="display text-4xl text-accent-700">{money(p.benefitsInr.annualValue, 'INR')}</span>
            </div>
          </div>
          {p.otherCostsNote && <p className="mt-3 text-sm text-slate-500">{p.otherCostsNote}</p>}

          {eligibility.length > 0 && (
            <>
              <h2 className="eyebrow mt-12 text-brand-600">Eligibility</h2>
              <ul className="square-list mt-4 space-y-2.5 text-slate-700">
                {eligibility.map((e) => (
                  <li key={e}>{e}</li>
                ))}
              </ul>
            </>
          )}
        </div>

        <aside className="space-y-4 lg:sticky lg:top-8 lg:self-start">
          <div className="bib">
            <Pins />
            <div className="bib-band px-6 pb-4 pt-5">
              <p className="eyebrow text-[0.62rem] text-white/80">Total scholarship value</p>
              <p className="display mt-2 text-5xl">{money(p.benefitsInr.totalValue, 'INR')}</p>
              <p className="mt-1.5 text-sm text-white/85">
                {money(p.benefitsInr.annualValue, 'INR')} × {p.durationYears} years
              </p>
            </div>
            <div className="px-6 pb-4 pt-4">
              <p className="eyebrow text-[0.62rem] text-slate-500">{prefix}</p>
              <p className="display text-[4.5rem] leading-[0.82]">{number}</p>
              <div className="mt-4">
                <SeatsMeter left={p.seatsLeft} total={p.seatsTotal} />
              </div>
            </div>

            <div className="bib-stub px-6 pb-6 pt-5">
              {existing ? (
                <Alert tone="info" title="You have already applied">
                  <Link className="font-semibold underline" href={`/applications/${existing.id}`}>
                    View application {existing.applicationNo} →
                  </Link>
                </Alert>
              ) : !p.isOpen ? (
                <Alert tone="warning">Applications are closed for this scholarship.</Alert>
              ) : !profileReady ? (
                me.profile.status === 'REJECTED' ? (
                  <Alert tone="error" title="Your profile was not approved">{me.profile.reviewRemarks ?? 'Please contact us for the details.'}</Alert>
                ) : (
                  <div className="space-y-3">
                    <Link href={`/basics?next=${encodeURIComponent(`/programs/${p.id}`)}`}>
                      <Button block size="lg" tabIndex={-1}>
                        Apply <span className="arrow">→</span>
                      </Button>
                    </Link>
                    <p className="text-sm text-slate-600">One short form first. ID documents come later.</p>
                  </div>
                )
              ) : (
                <div className="space-y-4">
                  <Field label="Why should you get this scholarship? (optional)">
                    <Textarea value={statement} onChange={(e) => setStatement(e.target.value)} maxLength={4000} placeholder="Your achievements, goals, circumstances…" />
                  </Field>
                  {p.courses.length > 0 ? (
                    <Field label="Course" required>
                      <Select value={course} onChange={(e) => setCourse(e.target.value)}>
                        <option value="">Select</option>
                        {p.courses.map((c) => <option key={c}>{c}</option>)}
                      </Select>
                    </Field>
                  ) : (
                    <Field label="Preferred course">
                      <Input value={course} onChange={(e) => setCourse(e.target.value)} />
                    </Field>
                  )}
                  <AgencyConsentSection
                    terms={terms}
                    loadError={!!termsError}
                    feeAgree={feeAgree}
                    onFeeAgree={setFeeAgree}
                    guardian={guardian}
                    onGuardian={setGuardianName}
                    infoAgree={agree}
                    onInfoAgree={setAgree}
                  />
                  {err && <Alert tone="error">{err}</Alert>}
                  {needMember && (
                    <div className="scoreboard relative p-5 pr-8" role="alert">
                      <span className="checker absolute inset-y-0 right-0 w-2.5" aria-hidden />
                      <p className="eyebrow text-[0.62rem] text-brand-400">Free limit reached</p>
                      <p className="display mt-2 text-2xl leading-tight">Become a member to send this application</p>
                      <p className="mt-2 text-sm text-paper/65">{needMember}</p>
                      <Link href="/membership" className="mt-4 inline-flex h-11 items-center gap-2 rounded-[4px] bg-brand-600 px-5 font-bold text-white hover:bg-paper hover:text-ink">
                        Become a member{ms ? ` · ${inr(ms.price.amountInr)}/yr` : ''} <span className="arrow">→</span>
                      </Link>
                      <p className="mt-3 text-xs text-paper/50">Your answers stay here. Come back after paying and submit.</p>
                    </div>
                  )}
                  {ms && !ms.member && ms.canBuy && !needMember && limitText(ms.limits) && (
                    <p className="rounded-[4px] bg-paper px-3 py-2 text-xs text-slate-600">
                      Free accounts can apply to {limitText(ms.limits)}.{' '}
                      <Link href="/membership" className="font-semibold text-ink underline">
                        Members apply everywhere, are shown first and get {num(ms.welcomeCoins)} coins →
                      </Link>
                    </p>
                  )}
                  <div>
                    <Button block size="lg" disabled={!agree || !consentReady || !courseReady} loading={busy} onClick={apply}>
                      Submit application <span className="arrow">→</span>
                    </Button>
                    {terms && !(agree && consentReady && courseReady) && (
                      <p className="mt-2 text-center text-xs text-slate-500">
                        {!courseReady ? 'Choose a course to submit.' : terms.requiresGuardian && guardian.trim().length < 2 ? 'Enter the parent/guardian name and tick both declarations to submit.' : 'Tick both declarations to submit.'}
                      </p>
                    )}
                  </div>
                </div>
              )}
            </div>
          </div>
          {!existing && <MemberEdge m={ms} university={p.university?.name} />}
        </aside>
      </div>
    </div>
  );
}
