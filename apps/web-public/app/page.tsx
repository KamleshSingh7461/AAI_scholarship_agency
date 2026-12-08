import Link from 'next/link';
import type { ReactNode } from 'react';
import { AppProgramCard, HeroDeck } from '@/components/app-cards';
import { Icon, shortSport, sportIcon, type IconName } from '@/components/icons';
import { PhoneSignup } from '@/components/phone-signup';
import { Receipt } from '@/components/receipt';
import { SignupButton } from '@/components/signup-sheet';
import { DASHBOARD_URL, INTAKE, LOGIN_URL, partnersPhrase, SIGNUP_URL, START_URL } from '@/components/site';
import { UniversityCard } from '@/components/university-card';
import { JsonLd } from '@/components/json-ld';
import { SPORTS } from '@aci/contracts';
import { ADMIN_FEE, COMPANY } from '@aci/web-shared';
import { athleteSignedIn, inr, publicApi, type CatalogProgram, type CatalogStats, type CatalogUniversity } from '@/lib/api';

/** Homepage banner when no university has a cover photo (public/hero-campus.jpg). */
const DEFAULT_HERO_IMAGE = '/hero-campus.jpg';

// Rendered per request: a page pre-built during the image build (API unreachable) would show empty data after each deploy.
export const dynamic = 'force-dynamic';

/*
 * One job: get a first-time visitor to register. The first screen is the sign-up itself (mobile number → code),
 * with the 30-second quiz for those not ready to; every later section ends in the same sign-up.
 */

/** Section title: small red kicker, short title, optional link on the right. */
function Heading({ kicker, title, light = false, children }: { kicker: string; title: ReactNode; light?: boolean; children?: ReactNode }) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-3">
      <div className="max-w-2xl">
        <p className={`app-kicker ${light ? 'text-gold' : 'text-brand-600'}`}>{kicker}</p>
        <h2 className={`mt-2 text-[clamp(1.6rem,3.4vw,2.5rem)] font-extrabold leading-[1.1] tracking-[-0.03em] ${light ? 'text-chalk' : ''}`}>{title}</h2>
      </div>
      {children}
    </div>
  );
}

function MoreLink({ href, children }: { href: string; children: ReactNode }) {
  return (
    <Link href={href} className="inline-flex items-center gap-1.5 font-bold text-brand-600 hover:text-brand-700">
      {children} <Icon name="arrow-right" className="size-[18px]" />
    </Link>
  );
}

/** SGFI's logo (public/sgfi-logo.jpg); SGFI agreed to its use on this site. */
const SGFI_LOGO = '/sgfi-logo.jpg';

/** Worked fee example: a 4-year scholarship of ₹1,00,000 a year, in rupees. */
const EXAMPLE_SCHOLARSHIP = 400_000;
const rupees = (n: number) => inr(n * 100);

const initials = (name: string) =>
  name
    .split(' ')
    .filter(Boolean)
    .map((w) => w[0])
    .slice(0, 2)
    .join('');

const POPULAR = ['Cricket', 'Football', 'Athletics', 'Kabaddi', 'Badminton', 'Hockey', 'Volleyball', 'Basketball'];

const STEPS: { icon: IconName; title: string; text: string }[] = [
  { icon: 'whatsapp', title: 'Register free', text: 'Your mobile number and a code on WhatsApp. One minute, no password.' },
  { icon: 'school', title: 'Apply free', text: 'Pick scholarships for your sport and age. We send your profile to the universities.' },
  { icon: 'trophy-outline', title: 'Get selected', text: 'The university chooses. Only then you pay the one-time admin fee and sign online.' },
];

const PROMISES: { icon: IconName; title: string; text: string }[] = [
  { icon: 'currency-inr', title: 'No fee unless you are selected', text: 'Registering and applying are free. The admin fee is due only after a university approves you.' },
  { icon: 'magnify', title: 'You see the money first', text: 'Every scholarship shows what it pays each year (fees, hostel, food) before you apply.' },
  { icon: 'school', title: 'The university decides', text: 'We check and recommend your profile. Nobody can promise you a seat; be careful of anyone who does.' },
  { icon: 'shield-check', title: 'Safe and in writing', text: 'Log in with a code, documents stored encrypted, agreements signed online and yours to download.' },
];

const FAQS = [
  {
    q: 'Is it free?',
    a: 'Yes. Registering and applying are free. You pay a one-time admin fee only if a university approves your scholarship — a share of the scholarship value plus GST, shown on every scholarship before you apply. No scholarship, no fee. An optional yearly membership lets you apply to more universities and puts your profile first.',
  },
  {
    q: 'How long does it take to register?',
    a: 'About a minute. Enter your mobile number and the code we send you. You can add your sports details and documents after that, at your own pace.',
  },
  {
    q: 'Who decides whether I get the scholarship?',
    a: 'The university. We check your profile and documents and recommend you, but the university makes the final choice. Nobody can guarantee a seat.',
  },
  {
    q: 'What does a scholarship cover?',
    a: 'Each scholarship shows, per year, what it pays for tuition, hostel, food and other costs, and who pays each part. You see the yearly and total value before you apply.',
  },
  {
    q: 'How is SGFI involved?',
    a: 'Alumni Connect India is supported by the School Games Federation of India (SGFI), the body that runs school sport competitions across India.',
  },
  {
    q: 'I am under 18. Can I apply?',
    a: 'Yes, if the scholarship’s age range includes you. A parent or guardian adds their details and ID to your profile.',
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
  const listed = stats?.sports?.length ? stats.sports : [...new Set(open.flatMap((p) => p.eligibleSports))];
  const allSports = [...new Set([...listed, ...SPORTS])];
  const chips = POPULAR.filter((s) => allSports.includes(s)).slice(0, 4);
  const live = !!stats && stats.openPrograms > 0;
  const heroUni = universities?.find((u) => u.featured && u.coverImageUrl) ?? universities?.find((u) => u.coverImageUrl);
  // A university's cover photo when one has it, else the site's own campus photo, so the banner never goes blank.
  const heroImage = heroUni?.coverImageUrl ?? DEFAULT_HERO_IMAGE;
  // Live counts only when something is open: a row of zeros tells a first-time visitor there is nothing here.
  const heroStats: [string, string][] = live
    ? [
        [String(stats.universities), stats.universities === 1 ? 'Partner university' : 'Partner universities'],
        [String(stats.openPrograms), 'Scholarships open'],
        [String(stats.seatsLeft), 'Seats left'],
        [inr(stats.availableValueInr, true), 'On offer'],
      ]
    : [
        [INTAKE, 'Intake, registering now'],
        ['100%', 'Top scholarship'],
        ['₹0', 'To register and apply'],
        ['1 min', 'To register'],
      ];

  const fee = Math.round((EXAMPLE_SCHOLARSHIP * ADMIN_FEE.percent) / 100);
  const gst = Math.round((fee * ADMIN_FEE.gstPercent) / 100);

  return (
    <>
      <JsonLd
        data={{
          '@context': 'https://schema.org',
          '@type': 'FAQPage',
          mainEntity: FAQS.map((f) => ({ '@type': 'Question', name: f.q, acceptedAnswer: { '@type': 'Answer', text: f.a } })),
        }}
      />

      {/* ---------------------------------------------------------------- Supported by SGFI */}
      <div className="bg-gold text-ink">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-start gap-x-6 gap-y-1 px-4 py-2 text-[0.8rem] font-bold sm:justify-center sm:px-6 sm:text-sm">
          <a href="#who" className="flex items-center gap-2.5 hover:underline">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={SGFI_LOGO} alt="" width={28} height={28} className="size-6 shrink-0 rounded-full sm:size-7" />
            Supported by the School Games Federation of India (SGFI)
          </a>
          <span className="hidden opacity-60 sm:inline" aria-hidden>
            ·
          </span>
          <span className="hidden sm:inline">Pay only if a university selects you</span>
        </div>
      </div>

      {/* ---------------------------------------------------------------- Hero: the sign-up is the first thing */}
      <section className="app-hero relative overflow-hidden text-chalk">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={heroImage} alt="" className="app-hero-photo absolute inset-0 h-full w-full object-cover" fetchPriority="high" />
        <div className="app-hero-shade absolute inset-0" aria-hidden />
        <div className="relative mx-auto grid max-w-7xl grid-cols-1 gap-10 px-4 pb-10 pt-6 sm:px-6 sm:pt-10 lg:grid-cols-12 lg:items-center lg:gap-12 lg:pb-16 lg:pt-14">
          <div className="lg:col-span-7">
            <p className="hero-kicker flex items-center gap-3 text-gold">
              <span className="h-[2px] w-7 bg-gold" aria-hidden />
              Now registering · {INTAKE} intake
            </p>
            <h1 className="mt-3 text-[clamp(2.15rem,6vw,4.4rem)] font-extrabold leading-[1.02] tracking-[-0.035em]">
              Get up to <span className="text-gold">100% sports scholarship</span> for your degree.
            </h1>
            <p className="mt-3 max-w-xl text-[1.05rem] leading-relaxed text-chalk/80 sm:text-lg">
              One free profile reaches {partnersPhrase(stats?.universities)} across India. You pay only if a university selects you.
            </p>

            {signedIn ? (
              <div className="mt-7 flex flex-wrap gap-3">
                <a href={DASHBOARD_URL} className="hero-cta" data-track="home: dashboard">
                  Go to my dashboard <Icon name="arrow-right" className="size-5" />
                </a>
                <Link href="/scholarships" className="hero-ghost">
                  See all scholarships
                </Link>
              </div>
            ) : (
              <>
                <div id="hero-signup" className="mt-6 max-w-xl rounded-[22px] bg-chalk p-4 text-ink shadow-[0_30px_60px_-30px_rgb(0_0_0/0.7)] sm:p-5">
                  <p className="mb-3 flex items-center justify-between gap-3 text-[15px] font-extrabold">
                    Register free <span className="rounded-full bg-accent-500/15 px-2.5 py-1 text-xs font-bold text-accent-700">Takes 1 minute</span>
                  </p>
                  <PhoneSignup signupUrl={SIGNUP_URL} source="home hero" />
                  <p className="mt-3 border-t border-ink/10 pt-3 text-sm text-ink/60">
                    Already registered?{' '}
                    <a href={LOGIN_URL} className="font-bold text-ink underline-offset-4 hover:underline">
                      Log in
                    </a>
                  </p>
                </div>

                <div className="mt-6 max-w-xl">
                  <p className="text-sm font-semibold text-chalk/75">
                    Not ready yet?{' '}
                    <Link href={START_URL} className="font-extrabold text-chalk underline decoration-gold decoration-2 underline-offset-4" data-track="home: quiz link">
                      See your matches in 30 seconds
                    </Link>
                  </p>
                  <div className="mt-3 flex flex-wrap gap-2">
                    {chips.map((s) => (
                      <Link
                        key={s}
                        href={`${START_URL}?sport=${encodeURIComponent(s)}`}
                        data-track="home: sport chip"
                        className="inline-flex h-10 items-center gap-2 rounded-full bg-white/10 pl-2 pr-4 text-sm font-bold ring-1 ring-inset ring-white/25 backdrop-blur transition-colors hover:bg-white/20"
                      >
                        <span className="grid size-7 place-items-center rounded-full bg-chalk text-ink">
                          <Icon name={sportIcon(s)} className="size-4" />
                        </span>
                        {shortSport(s)}
                      </Link>
                    ))}
                    <Link
                      href={START_URL}
                      data-track="home: sport chip"
                      className="inline-flex h-10 items-center rounded-full px-3 text-sm font-bold text-chalk/80 underline-offset-4 hover:text-chalk hover:underline"
                    >
                      Other sport →
                    </Link>
                  </div>
                </div>
              </>
            )}
          </div>

          <div className="hidden lg:col-span-5 lg:block">
            {open.length ? (
              <HeroDeck items={open} />
            ) : (
              <div className="hero-deck mx-auto max-w-[26rem] rounded-[24px] bg-chalk p-7 text-ink shadow-[0_30px_70px_-25px_rgba(0,0,0,0.65)]">
                <p className="app-kicker text-brand-600">What you get</p>
                <ul className="mt-4 space-y-4">
                  {[
                    ['trophy-outline', 'Up to 100% of tuition', 'Plus hostel and food on many scholarships'],
                    ['school', stats?.universities ? partnersPhrase(stats.universities) : 'Universities across India', 'One profile, sent to the ones you pick'],
                    ['currency-inr', '₹0 to register and apply', 'Admin fee only if you are selected'],
                  ].map(([icon, t, s]) => (
                    <li key={t} className="flex gap-3">
                      <span className="grid size-11 shrink-0 place-items-center rounded-xl bg-brand-600 text-white">
                        <Icon name={icon as IconName} className="size-6" />
                      </span>
                      <span>
                        <span className="block font-extrabold">{t}</span>
                        <span className="block text-sm text-ink/60">{s}</span>
                      </span>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        </div>

        <div className="relative border-t border-white/15 bg-black/10">
          <dl className="mx-auto grid max-w-7xl grid-cols-2 gap-y-4 px-4 py-5 sm:grid-cols-4 sm:px-6">
            {heroStats.map(([v, l], i) => (
              <div key={l} className={`px-1 ${i % 2 ? 'border-l border-white/15 pl-4 sm:pl-5' : ''} ${i === 2 ? 'sm:border-l sm:border-white/15 sm:pl-5' : ''}`}>
                <dt className="sr-only">{l}</dt>
                <dd className="text-2xl font-extrabold tracking-tight sm:text-3xl">{v}</dd>
                <dd className="text-[13px] text-chalk/70">{l}</dd>
              </div>
            ))}
          </dl>
        </div>
      </section>

      {/* ---------------------------------------------------------------- Open scholarships (swipe on phones and tablets) */}
      <section className="mx-auto max-w-7xl px-4 pt-12 sm:px-6 lg:pt-20">
        <Heading kicker={live ? 'Open now' : 'Coming soon'} title={live ? 'Scholarships you can apply for' : 'New scholarships are being added'}>
          {live && <MoreLink href="/scholarships">All scholarships</MoreLink>}
        </Heading>
        {featured.length ? (
          <div className="snap-row mt-6 lg:mt-10 lg:gap-5">
            {featured.map((p) => (
              <div key={p.id} className="flex">
                <AppProgramCard p={p} />
              </div>
            ))}
          </div>
        ) : (
          <div className="mt-6 flex flex-col gap-4 rounded-[22px] bg-chalk p-5 ring-1 ring-ink/10 sm:flex-row sm:items-center sm:p-6">
            <p className="flex-1 text-ink/70">
              <span className="block text-lg font-extrabold text-ink">Register now and be first to apply.</span>
              We tell you on WhatsApp the day a scholarship for your sport opens.
            </p>
            {!signedIn && (
              <SignupButton href={SIGNUP_URL} track="home: coming soon" className="inline-flex h-12 items-center justify-center gap-2 rounded-xl bg-brand-600 px-5 font-bold text-white hover:bg-brand-700">
                Register free <Icon name="arrow-right" className="size-5" />
              </SignupButton>
            )}
          </div>
        )}
      </section>

      {/* ---------------------------------------------------------------- How it works: three steps */}
      <section id="how-it-works" className="mx-auto max-w-7xl scroll-mt-24 px-4 py-12 sm:px-6 lg:py-20">
        <Heading kicker="How it works" title="Three steps, all on your phone" />
        <ol className="relative mt-6 grid gap-3 md:mt-10 md:grid-cols-3 md:gap-5">
          {STEPS.map((s, i) => (
            <li key={s.title} className="flex gap-4 rounded-[22px] bg-chalk p-5 ring-1 ring-ink/[0.07] md:flex-col md:p-6">
              <span className="relative grid size-12 shrink-0 place-items-center rounded-2xl bg-brand-600 text-white">
                <Icon name={s.icon} className="size-6" />
                <span className="absolute -right-1.5 -top-1.5 grid size-6 place-items-center rounded-full bg-ink text-xs font-extrabold text-chalk">{i + 1}</span>
              </span>
              <span>
                <span className="block text-lg font-extrabold tracking-tight">{s.title}</span>
                <span className="mt-1 block text-[0.95rem] leading-relaxed text-ink/65">{s.text}</span>
              </span>
            </li>
          ))}
        </ol>
        {!signedIn && (
          <div className="mt-6 flex flex-wrap items-center gap-x-5 gap-y-3">
            <SignupButton href={SIGNUP_URL} track="home: steps" className="inline-flex h-12 items-center gap-2 rounded-xl bg-ink px-5 font-bold text-chalk hover:bg-brand-600">
              Start with step 1 <Icon name="arrow-right" className="size-5" />
            </SignupButton>
            <span className="text-sm text-ink/60">Free · 1 minute · no documents needed to start</span>
          </div>
        )}
      </section>

      {/* ---------------------------------------------------------------- Trust: promises + a real receipt (desktop) */}
      <section className="app-hero-flat text-chalk">
        <div className="mx-auto grid max-w-7xl grid-cols-1 gap-10 px-4 py-12 sm:px-6 lg:grid-cols-12 lg:items-center lg:gap-14 lg:py-20">
          <div className="lg:col-span-7">
            <Heading kicker="No small print" title={<>Free until a university <span className="text-gold">selects you.</span></>} light />
            <ul className="mt-6 grid gap-3 sm:grid-cols-2 sm:gap-4">
              {PROMISES.map((p) => (
                <li key={p.title} className="flex gap-3 rounded-[18px] bg-white/[0.07] p-4 ring-1 ring-inset ring-white/10">
                  <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-chalk text-brand-600">
                    <Icon name={p.icon} className="size-5" />
                  </span>
                  <span>
                    <span className="block font-extrabold leading-snug">{p.title}</span>
                    <span className="mt-1 block text-sm text-chalk/70">{p.text}</span>
                  </span>
                </li>
              ))}
            </ul>
            <p className="mt-5 text-sm text-chalk/70">
              The full fee and terms are on our{' '}
              <Link href="/pricing" className="font-bold text-chalk underline underline-offset-4">
                pricing page
              </Link>
              .
            </p>
          </div>
          {sample ? (
            <div className="hidden justify-center lg:col-span-5 lg:flex">
              <Receipt p={sample} />
            </div>
          ) : (
            <div className="rounded-[22px] bg-chalk p-5 text-ink sm:p-6 lg:col-span-5">
              <p className="app-kicker text-ink/60">Example · 4-year scholarship of ₹1,00,000 a year</p>
              <dl className="mt-3">
                {(
                  [
                    ['Scholarship you receive', rupees(EXAMPLE_SCHOLARSHIP)],
                    [`Admin fee (${ADMIN_FEE.percent}%)`, rupees(fee)],
                    [`GST (${ADMIN_FEE.gstPercent}% of the fee)`, rupees(gst)],
                  ] as const
                ).map(([k, v]) => (
                  <div key={k} className="flex justify-between gap-4 border-b border-ink/10 py-2.5">
                    <dt>{k}</dt>
                    <dd className="font-semibold">{v}</dd>
                  </div>
                ))}
                <div className="flex justify-between gap-4 border-b-2 border-ink py-2.5">
                  <dt>You pay once, only if selected</dt>
                  <dd className="font-extrabold">{rupees(fee + gst)}</dd>
                </div>
                <div className="flex justify-between gap-4 pt-3 text-xl font-extrabold">
                  <dt>You keep</dt>
                  <dd className="text-accent-600">{rupees(EXAMPLE_SCHOLARSHIP - fee - gst)}</dd>
                </div>
              </dl>
            </div>
          )}
        </div>
      </section>

      {/* ---------------------------------------------------------------- Who is behind it: SGFI and the company */}
      <section id="who" className="mx-auto max-w-7xl scroll-mt-24 px-4 pt-12 sm:px-6 lg:pt-20">
        <Heading kicker="Who is behind it" title="Supported by SGFI. Run by people you can meet." />
        <div className="mt-6 grid gap-4 lg:mt-10 lg:grid-cols-12 lg:gap-5">
          <div className="flex flex-col gap-4 rounded-[22px] bg-ink p-5 text-chalk sm:p-6 lg:col-span-5">
            <p className="app-kicker text-gold">Supported by</p>
            <div className="flex items-center gap-4 rounded-2xl bg-chalk p-4">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={SGFI_LOGO} alt="School Games Federation of India logo" width={88} height={88} className="size-16 shrink-0 rounded-full sm:size-20" />
              <span className="text-lg font-extrabold leading-tight text-ink sm:text-xl">School Games Federation of India</span>
            </div>
            <p className="text-sm leading-relaxed text-chalk/70">The federation that runs school sport competitions across India.</p>
          </div>
          <div className="flex flex-col gap-3 lg:col-span-7">
            <ul className="grid gap-3 sm:grid-cols-2">
              {COMPANY.directors.map((d) => (
                <li key={d} className="flex items-center gap-4 rounded-[18px] bg-chalk p-4 ring-1 ring-ink/[0.07]">
                  <span className="grid size-14 shrink-0 place-items-center rounded-2xl bg-ink text-xl font-extrabold text-gold" aria-hidden>
                    {initials(d)}
                  </span>
                  <span>
                    <span className="block font-extrabold leading-tight">{d}</span>
                    <span className="text-sm text-ink/60">Director</span>
                  </span>
                </li>
              ))}
            </ul>
            <div className="rounded-[18px] bg-chalk p-4 text-[0.95rem] leading-relaxed text-ink/70 ring-1 ring-ink/[0.07]">
              <span className="font-bold text-ink">{COMPANY.legalName}</span>, Mumbai · CIN {COMPANY.cin} · GSTIN {COMPANY.gstin}. Every payment gets a GST
              invoice.{' '}
              <a href={COMPANY.mapsUrl} target="_blank" rel="noopener noreferrer" className="font-bold text-brand-600 hover:text-brand-700">
                Visit our office in Kandivali East
              </a>
            </div>
          </div>
        </div>
      </section>

      {/* ---------------------------------------------------------------- Partner universities (swipe on phones and tablets) */}
      {!!universities?.length && (
        <section className="mx-auto max-w-7xl px-4 pt-12 sm:px-6 lg:pt-20">
          <Heading kicker="Partner universities" title={`One free profile. ${universities.length} ${universities.length === 1 ? 'university' : 'universities'}.`}>
            <MoreLink href="/universities">All universities</MoreLink>
          </Heading>
          <ul className="snap-row mt-6 lg:mt-10 lg:gap-5">
            {universities.slice(0, 6).map((u) => (
              <li key={u.id} className="flex">
                <UniversityCard u={u} />
              </li>
            ))}
          </ul>
        </section>
      )}

      {/* ---------------------------------------------------------------- FAQ */}
      <section className="mx-auto grid max-w-7xl grid-cols-1 gap-6 px-4 py-12 sm:px-6 lg:grid-cols-12 lg:gap-10 lg:py-20">
        <div className="lg:col-span-4">
          <Heading kicker="FAQ" title="Questions, answered" />
          <p className="mt-3 text-ink/70">
            More in our{' '}
            <Link href="/guides" className="font-bold text-brand-600 hover:text-brand-700">
              free guides
            </Link>{' '}
            or{' '}
            <Link href="/contact" className="font-bold text-brand-600 hover:text-brand-700">
              talk to our team
            </Link>
            .
          </p>
        </div>
        <div className="space-y-3 lg:col-span-8">
          {FAQS.map((f) => (
            <details key={f.q} className="faq rounded-2xl bg-chalk px-5 ring-1 ring-ink/[0.06]">
              <summary className="flex items-center justify-between gap-6 py-4 text-[1.05rem] font-bold sm:py-5 sm:text-lg">
                {f.q}
                <span className="plus" aria-hidden />
              </summary>
              <p className="max-w-2xl pb-5 pr-6 text-ink/70 sm:pr-10">{f.a}</p>
            </details>
          ))}
        </div>
      </section>

      {/* ---------------------------------------------------------------- Final sign-up */}
      <section className="mx-auto max-w-7xl px-4 pb-12 sm:px-6 lg:pb-20">
        <div className="app-hero-flat relative overflow-hidden rounded-[28px] px-5 py-10 text-chalk sm:px-10 lg:grid lg:grid-cols-12 lg:items-center lg:gap-10 lg:px-14 lg:py-14">
          <Icon name="trophy-outline" className="absolute -right-6 -top-6 size-56 text-white/[0.06]" />
          <div className="relative lg:col-span-6">
            <p className="hero-kicker flex items-center gap-3 text-gold">
              <span className="h-[2px] w-7 bg-gold" aria-hidden />1 minute to register
            </p>
            <h2 className="mt-3 text-[clamp(1.9rem,4.4vw,3.2rem)] font-extrabold leading-[1.06] tracking-[-0.03em]">
              Your sport can pay for <span className="text-gold">your degree.</span>
            </h2>
          </div>
          <div className="relative mt-6 lg:col-span-6 lg:mt-0">
            {signedIn ? (
              <a href={DASHBOARD_URL} className="hero-cta">
                Go to my dashboard <Icon name="arrow-right" className="size-5" />
              </a>
            ) : (
              <PhoneSignup signupUrl={SIGNUP_URL} source="home final" tone="dark" label="Register free" />
            )}
          </div>
        </div>
      </section>

    </>
  );
}
