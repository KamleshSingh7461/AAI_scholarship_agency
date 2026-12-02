import Link from 'next/link';
import type { CSSProperties } from 'react';
import { EligibilityCheck, type EligibilityProgram } from '@/components/eligibility-check';
import { KitList } from '@/components/kit-list';
import { Odometer } from '@/components/odometer';
import { Receipt } from '@/components/receipt';
import { DASHBOARD_URL, ProgramCard, SectionHeading, SIGNUP_URL } from '@/components/site';
import { UniversityCard } from '@/components/university-card';
import { JsonLd } from '@/components/json-ld';
import { GUIDES } from '@/lib/guides';
import { athleteSignedIn, inr, publicApi, type CatalogProgram, type CatalogStats, type CatalogUniversity } from '@/lib/api';

// Rendered per request: a page pre-built during the image build (API unreachable) would show empty data after each deploy.
export const dynamic = 'force-dynamic';

/** Partner network size used in the headline claims (signed partners, not only those with programs listed online). */
const PARTNER_UNIVERSITIES = 45;

const LANES = [
  { title: 'Build your profile', text: 'Sign up with your mobile number using a WhatsApp or SMS code. Add your personal, academic and sports details and upload your documents.' },
  { title: 'Apply', text: 'Pick a program at a partner university and apply free. We pitch your profile to the university; selection is not guaranteed.' },
  { title: 'Get approved', text: 'Our team verifies your profile and recommends you. The university takes the final decision.' },
  { title: 'Pay & sign', text: 'Once approved, pay our admin fee (a share of the total scholarship value, agreed when you apply) and sign your agreements online. Your scholarship then becomes active.' },
  { title: 'Renew yearly', text: 'Confirm your enrolment and re-sign once a year to keep your scholarship. We remind you on WhatsApp before it is due.' },
];

const RULES = [
  { title: 'The university has the final say.', text: 'We verify every profile and recommend candidates. The university makes the decision — no one can promise you a seat.' },
  { title: 'You see the money before you pay.', text: 'Every scholarship lists what it covers each year — tuition, room, food, other — and who pays for each part.' },
  { title: 'No passwords.', text: 'You log in with a one-time code sent to your WhatsApp or by SMS. There is nothing to remember and nothing to steal.' },
  { title: 'Your documents stay private.', text: 'Uploads are stored encrypted and are visible only to our review team and the university you apply to.' },
  { title: 'Every signature has a trail.', text: 'Both agreements are signed electronically with a full audit trail. Download your signed copies any time.' },
  { title: 'One year at a time.', text: 'Scholarships are released one academic year at a time. We remind you 30 days before your renewal is due.' },
];

const FAQS = [
  {
    q: 'Who decides whether I get the scholarship?',
    a: 'The university. Our team verifies your profile and documents and recommends eligible athletes; the partner university makes the final decision on every candidate.',
  },
  {
    q: 'Is there a fee to apply?',
    a: 'No. Applying is free. You pay our admin fee only if a university approves your scholarship: a percentage of the total scholarship value, shown on every scholarship page and agreed when you apply, plus GST. No scholarship, no fee. We pitch your profile to universities but cannot guarantee selection.',
  },
  {
    q: 'What exactly does a scholarship cover?',
    a: 'Each scholarship lists tuition, accommodation, food and other benefits per year, and says whether the university, Alumni Connect India or the student pays for each. You see the yearly and total value before you apply.',
  },
  {
    q: 'How do I log in?',
    a: 'With your mobile number. We send a one-time code on WhatsApp or by SMS — there is no password to create or forget.',
  },
  {
    q: 'What will I sign?',
    a: 'Two agreements: the Scholarship Award Agreement and the Representation Agreement. You sign both online, and you can download your signed copies from the portal whenever you need them.',
  },
  {
    q: 'Does my scholarship renew automatically?',
    a: 'No — it is released one academic year at a time. Each year you confirm your enrolment and re-sign on the portal. We remind you on WhatsApp 30 days before it is due.',
  },
  {
    q: 'I am under 18. Can I apply?',
    a: 'Yes, if the program’s age range includes you. We will ask for a parent or guardian’s details and ID as part of your profile.',
  },
];

export default async function HomePage() {
  const [stats, programs, universities, signedIn] = await Promise.all([
    publicApi<CatalogStats>('/catalog/stats'),
    publicApi<{ items: CatalogProgram[] }>('/catalog/programs?pageSize=100'),
    publicApi<CatalogUniversity[]>('/catalog/universities'),
    athleteSignedIn(),
  ]);
  const open = programs?.items ?? [];
  const featured = open.slice(0, 6);
  const sample = featured[0];
  const sports = stats?.sports ?? [...new Set(open.flatMap((p) => p.eligibleSports))].sort();
  const eligibility: EligibilityProgram[] = open
    .filter((p) => p.isOpen)
    .map((p) => ({
      slug: p.slug,
      name: p.name,
      university: p.university?.shortName ?? p.university?.name ?? null,
      sports: p.eligibleSports,
      minAge: p.minAge,
      maxAge: p.maxAge,
      gender: p.genderEligibility,
      tuitionPct: Math.round(p.tuitionCoverageBps / 100),
    }));
  const cta = signedIn ? DASHBOARD_URL : SIGNUP_URL;
  const trust: [string, string, string][] = [
    [`${PARTNER_UNIVERSITIES}+`, 'Partner universities', 'across India'],
    ['100%', 'Scholarship', 'up to full tuition covered'],
    [sports.length ? String(sports.length) : '30', 'Sports', 'from athletics to wushu'],
    ['₹0', 'To start', 'free profile & eligibility check'],
  ];

  return (
    <>
      <JsonLd
        data={{
          '@context': 'https://schema.org',
          '@type': 'FAQPage',
          mainEntity: FAQS.map((f) => ({ '@type': 'Question', name: f.q, acceptedAnswer: { '@type': 'Answer', text: f.a } })),
        }}
      />
      {/* ---------------------------------------------------------------- Hero: the offer + eligibility check */}
      <section className="hero-x relative overflow-hidden">
        <div className="relative mx-auto grid max-w-7xl grid-cols-1 gap-10 px-4 pb-14 pt-8 sm:px-6 lg:grid-cols-12 lg:items-center lg:gap-12 lg:pb-20 lg:pt-14">
          <div className="lg:col-span-7">
            <p className="eyebrow inline-flex flex-wrap items-center gap-x-3 gap-y-1 rounded-full bg-ink px-4 py-2 text-[0.68rem] text-paper">
              <span className="live-dot" aria-hidden /> Intake 2026–27 open
              <span className="text-brand-400" aria-hidden>/</span>
              {PARTNER_UNIVERSITIES}+ partner universities
            </p>

            <h1 className="display offer-title mt-7">
              <span className="rise" style={{ '--i': 0 } as CSSProperties}>
                <span>Get up to</span>
              </span>
              <span className="rise" style={{ '--i': 1 } as CSSProperties}>
                <span>
                  <span className="pct-100">100%</span>
                </span>
              </span>
              <span className="rise" style={{ '--i': 2 } as CSSProperties}>
                <span>
                  sports <span className="finish-word">scholarship.</span>
                </span>
              </span>
            </h1>

            <p className="mt-6 flex flex-wrap items-center gap-3">
              <span className="stamp eyebrow bg-chalk text-[0.8rem] font-semibold text-brand-600">Free profile · Free eligibility check</span>
            </p>

            <p className="mt-6 max-w-xl text-lg leading-relaxed text-ink/75 sm:text-xl">
              <strong className="text-ink">Alumni Connect India is partnered with {PARTNER_UNIVERSITIES}+ universities.</strong> Turn your sport into a
              degree: create your athlete profile in 15 minutes and see which scholarships you qualify for.
            </p>

            <div className="mt-8 flex flex-col gap-3 sm:flex-row sm:items-center sm:gap-4">
              <a href={cta} className="btn btn-red cta-pulse h-[3.75rem] px-8 text-lg">
                {signedIn ? 'Go to my dashboard' : 'Create free profile'} <span className="arrow">→</span>
              </a>
              <a href="#eligibility" className="btn border-2 border-ink bg-transparent text-ink hover:bg-ink hover:text-paper">
                Check my eligibility
              </a>
            </div>

            <ul className="mt-7 grid grid-cols-1 gap-2.5 text-[0.95rem] font-semibold text-ink/80 sm:grid-cols-3">
              {['Free to create a profile', 'Free to apply', 'Login with WhatsApp OTP'].map((t) => (
                <li key={t} className="flex items-center gap-2">
                  <span className="tick-ok" aria-hidden>✓</span>
                  {t}
                </li>
              ))}
            </ul>
          </div>

          <div className="lg:col-span-5">
            <EligibilityCheck programs={eligibility} sports={sports} signupUrl={SIGNUP_URL} />
          </div>
        </div>
      </section>

      {/* ---------------------------------------------------------------- Trust band */}
      <section className="bg-brand-600 text-white" aria-label="Why athletes choose Alumni Connect India">
        <dl className="mx-auto grid max-w-7xl grid-cols-2 gap-px bg-white/15 lg:grid-cols-4">
          {trust.map(([value, label, sub]) => (
            <div key={label} className="reveal flex flex-col-reverse bg-brand-600 px-4 py-7 sm:px-6 lg:py-9">
              <dt className="mt-2">
                <span className="block text-base font-extrabold sm:text-lg">{label}</span>
                <span className="block text-sm text-white/75">{sub}</span>
              </dt>
              <dd className="display trust-num">
                <Odometer value={value} />
              </dd>
            </div>
          ))}
        </dl>
        <div className="ticker eyebrow border-t border-white/20 bg-brand-700 py-3 text-[0.72rem] text-white/90" aria-hidden>
          <div className="sport-run">
            {[0, 1].map((k) => (
              <span key={k} className="flex shrink-0 items-center">
                {sports.map((sp) => (
                  <span key={sp} className="flex items-center">
                    <span className="px-5">{sp.split(' (')[0]}</span>
                    <span className="text-white/45">●</span>
                  </span>
                ))}
              </span>
            ))}
          </div>
        </div>
      </section>

      {/* ---------------------------------------------------------------- Live scoreboard */}
      {stats && (
        <section className="bg-ink text-paper">
          <div className="mx-auto flex max-w-7xl flex-col gap-6 px-4 py-10 sm:px-6 lg:flex-row lg:items-center lg:justify-between">
            <p className="eyebrow flex items-center gap-2.5 text-paper/60">
              <span className="live-dot" aria-hidden /> Live right now
            </p>
            <dl className="grid grid-cols-3 gap-6 lg:gap-14">
              {(
                [
                  ['Programs open', String(stats.openPrograms)],
                  ['Seats left', String(stats.seatsLeft)],
                  ['Scholarship value', inr(stats.availableValueInr, true)],
                ] as const
              ).map(([label, value]) => (
                <div key={label} className="flex min-w-0 flex-col-reverse">
                  <dt className="mt-1 text-xs text-paper/55 sm:text-sm">{label}</dt>
                  <dd className="display text-[clamp(1.9rem,5vw,3.25rem)]">
                    <Odometer value={value} />
                  </dd>
                </div>
              ))}
            </dl>
            <a href={cta} className="btn btn-paper btn-sm self-start lg:self-auto">
              Claim your seat <span className="arrow">→</span>
            </a>
          </div>
        </section>
      )}

      {/* ---------------------------------------------------------------- How it works: the track */}
      <section id="how-it-works" className="track overflow-hidden text-white">
        <div className="mx-auto grid grid-cols-1 max-w-7xl gap-8 px-4 pb-14 pt-20 sm:px-6 lg:grid-cols-12 lg:items-end lg:pt-24">
          <div className="lg:col-span-8">
            <p className="eyebrow text-white/75">How it works</p>
            <h2 className="display mt-3 text-[clamp(3rem,8.5vw,7rem)]">
              Five lanes
              <br />
              to campus.
            </h2>
          </div>
          <p className="text-lg text-white/85 lg:col-span-4">
            Everything happens online, from your phone or laptop. Run one lane at a time — the portal tells you exactly what comes next.
          </p>
        </div>
        <div className="relative">
        <ol className="lanes">
          {LANES.map((l, i) => (
            <li key={l.title} className="lane">
              <div className="reveal mx-auto grid grid-cols-1 max-w-7xl items-center gap-x-10 gap-y-3 px-4 pb-10 pt-8 sm:px-6 md:grid-cols-[8rem_minmax(0,1fr)_minmax(0,1.3fr)] md:pr-16">
                <span className="display lane-no" aria-hidden>
                  {i + 1}
                </span>
                <h3 className="display text-[clamp(2.25rem,4vw,3.25rem)]">
                  <span className="sr-only">Step {i + 1}: </span>
                  {l.title}
                </h3>
                <p className="max-w-xl text-white/85">{l.text}</p>
              </div>
              <span className="lane-run" aria-hidden />
            </li>
          ))}
        </ol>
          <span className="finish-strip" aria-hidden />
        </div>
        <div className="h-16" />
      </section>

      {/* ---------------------------------------------------------------- Scholarships: race bibs */}
      <section className="mx-auto max-w-7xl px-4 py-24 sm:px-6 lg:py-28">
        <SectionHeading eyebrow="On the start line" title="Scholarships open now">
          <Link href="/scholarships" className="link-underline font-semibold">
            All scholarships <span className="arrow">→</span>
          </Link>
        </SectionHeading>
        {featured.length ? (
          <div className="mt-14 grid grid-cols-1 gap-x-8 gap-y-12 md:grid-cols-2 lg:grid-cols-3">
            {featured.map((p) => (
              <div key={p.id} className="reveal">
                <ProgramCard p={p} />
              </div>
            ))}
          </div>
        ) : (
          <div className="mt-14 grid grid-cols-1 items-center gap-8 rounded-[10px] border-2 border-dashed border-ink/25 p-10 md:grid-cols-[auto_1fr_auto]">
            <p className="display text-[7rem] leading-[0.8] text-ink/15">000</p>
            <div>
              <p className="text-xl font-semibold">Your number’s being printed.</p>
              <p className="mt-1 text-ink/65">New scholarships are being added. Create your profile now so you are ready to apply the day they open.</p>
            </div>
            <a href={SIGNUP_URL} className="btn btn-ink btn-sm">
              Create profile <span className="arrow">→</span>
            </a>
          </div>
        )}
      </section>

      {/* ---------------------------------------------------------------- Transparency: the receipt */}
      {sample && (
        <section className="bg-ink text-paper">
          <div className="mx-auto grid grid-cols-1 max-w-7xl gap-16 px-4 py-24 sm:px-6 lg:grid-cols-12 lg:items-center lg:py-28">
            <div className="lg:col-span-6">
              <p className="eyebrow text-brand-400">No small print</p>
              <h2 className="display mt-3 text-[clamp(3rem,7.5vw,6.25rem)]">
                Every rupee,
                <br />
                on the record.
              </h2>
              <p className="mt-6 max-w-lg text-lg text-paper/70">
                Before you apply, each scholarship shows what it covers every year, who pays for each part, and the admin fee you pay only if you are awarded.
                This one is straight from today’s catalogue.
              </p>
              <ul className="mt-10 border-t border-paper/15">
                {[
                  'Tuition, room, food and other costs listed separately',
                  'Free to apply; admin fee only if you are awarded',
                  'Signed agreements you can download any time',
                ].map((t, i) => (
                  <li key={t} className="flex items-baseline gap-5 border-b border-paper/15 py-4">
                    <span className="eyebrow text-brand-400">0{i + 1}</span>
                    <span>{t}</span>
                  </li>
                ))}
              </ul>
            </div>
            <div className="flex justify-center lg:col-span-5 lg:col-start-8">
              <Receipt p={sample} />
            </div>
          </div>
        </section>
      )}

      {/* ---------------------------------------------------------------- Rulebook */}
      <section className="mx-auto max-w-7xl px-4 py-24 sm:px-6 lg:py-28">
        <SectionHeading eyebrow="Our rulebook" title="Six rules we play by." />
        <ol className="mt-14 grid grid-cols-1 gap-px border-y-2 border-ink bg-ink/15 md:grid-cols-2 lg:grid-cols-3">
          {RULES.map((r, i) => (
            <li key={r.title} className="reveal bg-paper px-1 py-8 md:p-8">
              <p className="eyebrow text-brand-600">Rule {String(i + 1).padStart(2, '0')}</p>
              <h3 className="mt-5 text-2xl font-extrabold leading-tight tracking-tight">{r.title}</h3>
              <p className="mt-3 text-ink/70">{r.text}</p>
            </li>
          ))}
        </ol>
      </section>

      {/* ---------------------------------------------------------------- Kit list */}
      <section className="bg-paper-2/70">
        <div className="mx-auto grid grid-cols-1 max-w-7xl gap-14 px-4 py-24 sm:px-6 lg:grid-cols-12 lg:py-28">
          <div className="lg:col-span-5">
            <div className="lg:sticky lg:top-28">
              <SectionHeading eyebrow="Before you start" title={<>Pack your<br />kit bag.</>} />
              <p className="mt-6 max-w-md text-lg text-ink/70">
                Your profile takes about 15 minutes. These are the documents the athlete portal asks for — tick them off as you find them.
              </p>
            </div>
          </div>
          <div className="lg:col-span-6 lg:col-start-7">
            <KitList signupUrl={SIGNUP_URL} />
          </div>
        </div>
      </section>

      {/* ---------------------------------------------------------------- Partner universities */}
      {!!universities?.length && (
        <section className="mx-auto max-w-7xl px-4 pt-24 sm:px-6 lg:pt-28">
          <SectionHeading eyebrow="Partner universities" title="Where you could play next.">
            <Link href="/universities" className="link-underline font-semibold">
              All universities <span className="arrow">→</span>
            </Link>
          </SectionHeading>
          {/* Featured partners first (the API sorts them to the top), up to six. */}
          <ul className="mt-14 grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {universities.slice(0, 6).map((u) => (
              <li key={u.id} className="flex">
                <UniversityCard u={u} />
              </li>
            ))}
          </ul>
        </section>
      )}

      {/* ---------------------------------------------------------------- Guides */}
      <section className="border-t border-ink/15">
        <div className="mx-auto max-w-7xl px-4 py-24 sm:px-6 lg:py-28">
          <SectionHeading eyebrow="Guides" title="Know the game off the field.">
            <Link href="/guides" className="link-underline font-semibold">
              All guides <span className="arrow">→</span>
            </Link>
          </SectionHeading>
          <ul className="mt-12 grid grid-cols-1 gap-x-10 border-t-2 border-ink md:grid-cols-3">
            {GUIDES.slice(0, 3).map((g) => (
              <li key={g.slug} className="border-b border-ink/15">
                <Link href={`/guides/${g.slug}`} className="group block py-8">
                  <p className="eyebrow text-[0.68rem] text-ink/55">
                    {g.category} · {g.minutes} min read
                  </p>
                  <h3 className="mt-3 text-xl font-extrabold leading-snug transition-colors group-hover:text-brand-600">{g.title}</h3>
                  <p className="mt-3 text-sm text-ink/65">{g.description}</p>
                </Link>
              </li>
            ))}
          </ul>
        </div>
      </section>

      {/* ---------------------------------------------------------------- FAQ */}
      <section className="mx-auto grid grid-cols-1 max-w-7xl gap-12 px-4 py-24 sm:px-6 lg:grid-cols-12 lg:py-28">
        <div className="lg:col-span-4">
          <SectionHeading eyebrow="FAQ" title={<>Questions,<br />answered.</>} />
          <p className="mt-6 text-ink/70">
            Still unsure?{' '}
            <Link href="/contact" className="link-underline font-semibold text-ink">
              Talk to our athlete support team
            </Link>
            .
          </p>
        </div>
        <div className="border-t-2 border-ink lg:col-span-8">
          {FAQS.map((f) => (
            <details key={f.q} className="faq border-b border-ink/15">
              <summary className="flex items-center justify-between gap-6 py-6 text-lg font-semibold sm:text-xl">
                {f.q}
                <span className="plus" aria-hidden />
              </summary>
              <p className="max-w-2xl pb-7 pr-10 text-ink/70">{f.a}</p>
            </details>
          ))}
        </div>
      </section>

      {/* ---------------------------------------------------------------- Finish line */}
      <section className="bg-ink text-paper">
        <div className="checker h-5" aria-hidden />
        <div className="mx-auto grid grid-cols-1 max-w-7xl gap-12 px-4 py-24 sm:px-6 lg:grid-cols-12 lg:items-end lg:py-28">
          <h2 className="display text-[clamp(3rem,10vw,9rem)] lg:col-span-12">
            Fifteen minutes
            <br />
            to your <span className="text-brand-500">start line.</span>
          </h2>
          <div className="lg:col-span-5 lg:col-start-8">
            <p className="text-lg text-paper/70">
              Create one athlete profile and apply to any scholarship you are eligible for. Secure OTP login, documents stored encrypted, agreements signed
              online.
            </p>
            <a href={SIGNUP_URL} className="btn btn-paper mt-8">
              Create athlete profile <span className="arrow">→</span>
            </a>
          </div>
        </div>
      </section>

      {!signedIn && (
        <>
          <div className="mobile-cta flex items-center gap-3 md:hidden">
            <p className="min-w-0 flex-1 text-sm leading-tight text-paper">
              <strong className="block">Up to 100% scholarship</strong>
              <span className="text-paper/65">Free profile · {PARTNER_UNIVERSITIES}+ universities</span>
            </p>
            <a href={SIGNUP_URL} className="btn btn-red btn-sm shrink-0">
              Create free profile
            </a>
          </div>
          <div className="h-20 md:hidden" aria-hidden />
        </>
      )}
    </>
  );
}
