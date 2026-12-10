import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { bibNumber, SeatsMeter, shortDate } from '@/components/site';
import { inr, publicApi, STUDENT_APP_URL, type CatalogProgram } from '@/lib/api';
import { JsonLd } from '@/components/json-ld';
import { GuideLinks } from '@/components/guide-links';
import { abs, breadcrumbLd, pageMetadata } from '@/lib/seo';

// Rendered per request: a page pre-built during the image build (API unreachable) would show empty data after each deploy.
export const dynamic = 'force-dynamic';

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const p = await publicApi<CatalogProgram>(`/catalog/programs/${(await params).slug}`);
  if (!p) return { title: 'Scholarship' };
  const uni = p.university?.name ?? 'partner university';
  const waiver = p.tuitionCoverageBps >= 10000 ? 'full tuition waiver' : `${p.tuitionCoverageBps / 100}% tuition waiver`;
  // "Sports Scholarship" in every title: it is what athletes type, and programme names do not always say it.
  const title = `${p.name}${/scholarship/i.test(p.name) ? '' : ' Sports Scholarship'} — ${uni}`;
  const description =
    `${p.name} at ${uni}: ${waiver} for ${p.durationYears} years, total value ${inr(p.benefitsInr.totalValue)}.` +
    `${p.eligibleSports.length ? ` For ${p.eligibleSports.slice(0, 4).join(', ')}${p.eligibleSports.length > 4 ? ' and more' : ''}.` : ''}` +
    `${p.applicationClosesAt ? ` Apply by ${shortDate(p.applicationClosesAt)}.` : ''} Free to apply.`;
  return pageMetadata({ title, description, path: `/scholarships/${p.slug}` });
}

function scholarshipLd(p: CatalogProgram) {
  return {
    '@context': 'https://schema.org',
    '@type': 'MonetaryGrant',
    name: p.name,
    url: abs(`/scholarships/${p.slug}`),
    ...(p.description ? { description: p.description } : {}),
    amount: { '@type': 'MonetaryAmount', currency: 'INR', value: Math.round(p.benefitsInr.totalValue / 100) },
    ...(p.university
      ? {
          funder: {
            '@type': 'CollegeOrUniversity',
            name: p.university.name,
            ...(p.university.slug ? { url: abs(`/universities/${p.university.slug}`) } : {}),
            address: { '@type': 'PostalAddress', ...(p.university.city ? { addressLocality: p.university.city } : {}), ...(p.university.state ? { addressRegion: p.university.state } : {}), addressCountry: 'IN' },
          },
        }
      : {}),
    ...(p.applicationClosesAt ? { validThrough: p.applicationClosesAt } : {}),
  };
}

const who = (b: string) => (b === 'UNIVERSITY' ? 'Covered by the university' : b === 'COMPANY' ? 'Paid by Alumni Connect India' : 'Paid by the student');

export default async function ProgramPage({ params }: { params: Promise<{ slug: string }> }) {
  const p = await publicApi<CatalogProgram>(`/catalog/programs/${(await params).slug}`);
  if (!p) notFound();
  const [prefix, number] = bibNumber(p.code);
  const rows = [
    ['Tuition', p.benefitsInr.tuitionPerYear, p.bearers.tuition, p.tuitionCoverageBps < 10000 ? `${p.tuitionCoverageBps / 100}% of tuition` : 'Full tuition'],
    ['Accommodation (room)', p.benefitsInr.roomPerYear, p.bearers.room, ''],
    ['Food', p.benefitsInr.foodPerYear, p.bearers.food, ''],
    ['Other benefits', p.benefitsInr.otherPerYear, p.bearers.other, p.otherCostsNote ?? ''],
  ] as const;
  const eligibility = [
    p.eligibleSports.length > 0 && `Sports: ${p.eligibleSports.join(', ')}`,
    (p.minAge || p.maxAge) && `Age ${p.minAge ?? 'any'} – ${p.maxAge ?? 'any'} years`,
    p.genderEligibility !== 'ANY' && `Open to ${p.genderEligibility.toLowerCase()} athletes`,
    p.courses.length > 0 && `Courses: ${p.courses.join(', ')}`,
    p.eligibilityCriteria,
  ].filter(Boolean) as string[];

  return (
    <div className="mx-auto max-w-7xl px-4 pb-28 pt-10 sm:px-6">
      <JsonLd
        data={[
          scholarshipLd(p),
          breadcrumbLd([
            { name: 'Home', path: '/' },
            { name: 'Scholarships', path: '/scholarships' },
            { name: p.name, path: `/scholarships/${p.slug}` },
          ]),
        ]}
      />
      <Link href="/scholarships" className="eyebrow link-grow text-ink/70">
        ← All scholarships
      </Link>

      <div className="mt-8 grid grid-cols-1 gap-14 lg:grid-cols-[minmax(0,1fr)_24rem]">
        <div>
          <p className="eyebrow text-ink/60">
            {p.university?.slug ? (
              <Link href={`/universities/${p.university.slug}`} className="link-grow text-ink">{p.university.name}</Link>
            ) : (
              <span className="text-ink">{p.university?.name}</span>
            )}
            {' · '}
            {[p.university?.city, p.university?.state].filter(Boolean).join(', ')}
          </p>
          <h1 className="display mt-4 text-[clamp(2.75rem,6.5vw,5.5rem)]">{p.name}</h1>
          <div className="eyebrow mt-6 flex flex-wrap gap-2 text-[0.68rem]">
            <span className="rounded-[3px] bg-ink px-2.5 py-1.5 text-paper">{p.durationYears}-year award</span>
            <span className="rounded-[3px] border border-ink/30 px-2.5 py-1.5">Intake {p.academicYear}</span>
            <span className="rounded-[3px] border border-ink/30 px-2.5 py-1.5">{p.scholarshipType.toLowerCase()} scholarship</span>
          </div>
          {p.description && <p className="mt-8 max-w-2xl whitespace-pre-line text-lg leading-relaxed text-ink/75">{p.description}</p>}

          <h2 className="eyebrow mt-14 text-brand-600">What it covers, per year</h2>
          <div className="mt-4 border-y-2 border-ink">
            {rows.map(([label, amount, bearer, note]) => (
              <div key={label} className={`grid grid-cols-[minmax(0,1fr)_auto] gap-x-6 gap-y-1 border-b border-ink/15 py-5 sm:grid-cols-[minmax(0,1fr)_16rem_9rem] ${bearer === 'STUDENT' ? 'text-ink/45' : ''}`}>
                <div>
                  <p className="font-semibold text-ink">{label}</p>
                  {note && <p className="text-sm text-ink/55">{note}</p>}
                </div>
                <p className="order-3 col-span-2 text-sm sm:order-none sm:col-span-1 sm:text-base">{who(bearer)}</p>
                <p className="text-right font-bold tabular-nums text-ink">{bearer === 'STUDENT' ? '—' : inr(amount)}</p>
              </div>
            ))}
            <div className="flex items-baseline justify-between py-5">
              <p className="font-bold">Total per year</p>
              <p className="display text-4xl text-accent-700">{inr(p.benefitsInr.annualValue)}</p>
            </div>
          </div>

          {eligibility.length > 0 && (
            <>
              <h2 className="eyebrow mt-14 text-brand-600">Eligibility</h2>
              <ul className="square-list mt-5 space-y-3 text-lg text-ink/80">
                {eligibility.map((e) => (
                  <li key={e}>{e}</li>
                ))}
              </ul>
            </>
          )}

          <div className="mt-14 grid grid-cols-1 gap-4 rounded-[6px] bg-paper-2 p-6 sm:grid-cols-[9rem_1fr]">
            <p className="eyebrow text-brand-600">Renewal</p>
            <p className="text-ink/75">
              The scholarship is released one academic year at a time. Each year you confirm your enrolment and re-sign your agreements on the portal — we
              remind you 30 days before. The university keeps the final right to approve every candidate.
            </p>
          </div>

          <GuideLinks
            className="mt-8"
            title="Before you apply"
            slugs={[
              ...(/^lpu\b|lovely professional/i.test(`${p.university?.slug ?? ''} ${p.university?.name ?? ''}`) ? ['lpu-sports-scholarship'] : []),
              'sports-scholarship-documents-checklist',
              'build-a-winning-athlete-profile',
              'sports-certificates-levels-explained',
            ]}
          />
        </div>

        <aside className="lg:sticky lg:top-28 lg:self-start">
          <div className="bib">
            <span className="bib-pin left-3 top-3 z-10" aria-hidden />
            <span className="bib-pin right-3 top-3 z-10" aria-hidden />
            <div className="bib-band px-7 pb-4 pt-6">
              <p className="eyebrow text-[0.68rem] text-white/80">Total scholarship value</p>
              <p className="display mt-2 text-6xl">{inr(p.benefitsInr.totalValue)}</p>
              <p className="mt-2 text-sm text-white/85">
                {inr(p.benefitsInr.annualValue)} × {p.durationYears} years
              </p>
            </div>
            <div className="px-7 pb-2 pt-5">
              <p className="eyebrow text-[0.68rem] text-ink/50">{prefix}</p>
              <p className="display text-[5.5rem] leading-[0.82]">{number}</p>
            </div>
            <div className="bib-stub px-7 pb-7 pt-5">
              <SeatsMeter left={p.seatsLeft} total={p.seatsTotal} />
              <dl className="mt-5 space-y-2.5 text-sm">
                {p.applicationClosesAt && (
                  <div className="flex justify-between gap-4">
                    <dt className="text-ink/60">Applications close</dt>
                    <dd className="font-semibold">{shortDate(p.applicationClosesAt)}</dd>
                  </div>
                )}
                <div className="flex justify-between gap-4">
                  <dt className="text-ink/60">Application fee</dt>
                  <dd className="font-semibold">Free</dd>
                </div>
                <div className="flex justify-between gap-4">
                  <dt className="text-ink/60">Admin fee if awarded</dt>
                  <dd className="font-semibold">{p.agencyFee.bps / 100}% ≈ {inr(p.agencyFee.estimateInr)}{p.agencyFee.taxBps ? ' + GST' : ''}</dd>
                </div>
              </dl>
              <p className="mt-3 text-xs leading-relaxed text-ink/60">
                Payable only if the university approves your scholarship ({p.agencyFee.bps / 100}% of its total value{p.agencyFee.taxBps ? `, plus GST at ${p.agencyFee.taxBps / 100}%` : ''}). A GST tax invoice is issued on payment. No scholarship, no fee. Selection is not guaranteed.
              </p>
              {p.isOpen ? (
                <a href={`${STUDENT_APP_URL}/programs/${p.id}`} className="btn btn-red mt-6 w-full">
                  Apply now <span className="arrow">→</span>
                </a>
              ) : (
                <p className="eyebrow mt-6 rounded-[4px] bg-paper-2 p-3 text-center">Applications are closed</p>
              )}
              <p className="mt-3 text-center text-xs text-ink/55">You’ll log in with a WhatsApp or SMS code.</p>
            </div>
            <span className="bib-pin bottom-3 left-3" aria-hidden />
            <span className="bib-pin bottom-3 right-3" aria-hidden />
          </div>
        </aside>
      </div>

      {/* Phones and tablets: the Apply button sits far down the page, so it also rides along at the bottom. */}
      {p.isOpen && (
        <>
          <a
            href={`${STUDENT_APP_URL}/programs/${p.id}`}
            data-track="scholarship: apply bar"
            className="mobile-cta lg:hidden md:left-1/2 md:right-auto md:w-[34rem] md:-translate-x-1/2"
          >
            <span className="min-w-0 flex-1">
              <span className="block truncate font-extrabold text-ink">{inr(p.benefitsInr.totalValue)} scholarship</span>
              <span className="block truncate text-xs text-ink/60">
                {p.seatsLeft} of {p.seatsTotal} seats left · free to apply
              </span>
            </span>
            <span className="rounded-lg bg-brand-600 px-4 py-2.5 text-sm font-extrabold text-white">Apply free →</span>
          </a>
          <div className="h-20 lg:hidden" aria-hidden />
        </>
      )}
    </div>
  );
}
