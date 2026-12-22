import type { Metadata } from 'next';
import Link from 'next/link';
import type { ReactNode } from 'react';
import { COMPANY } from '@aci/web-shared';
import { DraftCard } from '@/components/home/draft-card';
import { HOME_CONTENT as C } from '@/components/home/content';
import { Icon } from '@/components/icons';
import { UniversityCrest } from '@/components/university-card';
import { JsonLd } from '@/components/json-ld';
import { DASHBOARD_URL, SIGNUP_URL, START_URL } from '@/components/site';
import { guideBySlug, type Guide } from '@/lib/guides';
import { athleteSignedIn, inr, publicApi, type CatalogUniversity } from '@/lib/api';
import { DEFAULT_DESCRIPTION, pageMetadata } from '@/lib/seo';

// Rendered per request: a page pre-built during the image build (API unreachable) would show empty data after each deploy.
export const dynamic = 'force-dynamic';

export const metadata: Metadata = pageMetadata({
  title: 'Sports Scholarships in India for Athletes | Alumni Connect India',
  description: DEFAULT_DESCRIPTION,
  path: '/',
  absoluteTitle: true,
});

/** Guides linked from the homepage, so visitors and search engines reach them in one step. */
const HOME_GUIDES = ['sports-scholarships-in-india', 'sports-scholarship-eligibility', 'sports-scholarships-by-state', 'sports-scholarships-by-sport']
  .map(guideBySlug)
  .filter((g): g is Guide => Boolean(g));

const rupees = (n: number) => inr(n * 100);

const LANES = [
  { title: 'Build your card', text: 'Sport, level, age, number. One minute.' },
  { title: 'An advisor contacts you', text: 'On WhatsApp, to complete your profile. Free.' },
  { title: 'Universities see it', text: 'We recommend you. The university decides.' },
  { title: 'Selected, then sign', text: 'Accept the offer and sign your agreements online.' },
];

const FAQS = [
  { q: 'Is it really free to apply?', a: 'Yes. Building your card, creating your profile and applying cost ₹0. You pay only if a university selects you.' },
  { q: 'Who decides if I get the scholarship?', a: 'The university. We verify your profile and recommend you; the partner university makes the final decision. No one can promise you a seat.' },
  {
    q: 'Can athletes outside India register?',
    a: 'Yes. Choose your country next to your mobile number and we send the code on WhatsApp. The scholarships are at universities in India, and each university decides who can apply.',
  },
  {
    q: 'How is SGFI involved?',
    a: 'Alumni Connect India is supported by the School Games Federation of India (SGFI), the body that runs school sport competitions across India.',
  },
  {
    q: 'Do I need the membership?',
    a: 'No. Registering and applying are free without it. Membership (₹995 a year, GST included) shows your profile first and lets you apply to as many universities as you like.',
  },
  { q: 'How do I log in?', a: 'With your mobile number. We send a one-time code on WhatsApp or by SMS, so there is no password to create or forget.' },
  { q: 'I am under 18. Can I apply?', a: 'Yes, if the program’s age range includes you. We ask for a parent or guardian’s details and ID as part of your profile.' },
];

function Kicker({ children, light = false }: { children: ReactNode; light?: boolean }) {
  return <p className={`eyebrow text-[0.7rem] sm:text-xs ${light ? 'text-chalk/85' : 'text-brand-700'}`}>{children}</p>;
}

function Title({ children, className = '' }: { children: ReactNode; className?: string }) {
  return (
    <h2 className={`mt-2.5 text-[2rem] font-black uppercase leading-[0.95] [font-stretch:68%] sm:text-[clamp(2.5rem,5vw,4.5rem)] ${className}`}>{children}</h2>
  );
}

const initials = (name: string) =>
  name
    .split(' ')
    .filter(Boolean)
    .map((w) => w[0])
    .slice(0, 2)
    .join('');

/** A featured university's own logo, everybody else's crest. The name stands next to it. */
function UniversityMark({ u, className }: { u: CatalogUniversity; className: string }) {
  if (!u.featured || !u.logoUrl) return <UniversityCrest u={u} className={className} />;
  // eslint-disable-next-line @next/next/no-img-element
  return <img src={u.logoUrl} alt="" className={`shrink-0 rounded-full bg-white object-contain ${className}`} />;
}

export default async function HomePage() {
  const [universities, signedIn] = await Promise.all([publicApi<CatalogUniversity[]>('/catalog/universities'), athleteSignedIn()]);
  // Logos only of universities the team has marked featured. A wall of them needs two full rows; until then the list of names
  // stays, with the logo in place of the crest where there is one.
  const withLogo = (universities ?? []).filter((u) => u.featured && u.logoUrl);
  const partners = withLogo.length >= 6 ? withLogo.slice(0, 6) : [];
  // Every listed university, featured first.
  const allUnis = [...(universities ?? [])].sort((a, b) => Number(b.featured) - Number(a.featured) || a.name.localeCompare(b.name));
  // The office number takes calls only (its WhatsApp belongs to another company), so the button dials it.
  // When the company has its own WhatsApp number, switch back to whatsappLink() from @aci/web-shared.
  const call = `tel:${COMPANY.phone.replace(/[^\d+]/g, '')}`;
  const paper = C.paperTrail.filter((p) => p.image);

  return (
    <div className="bg-paper text-ink">
      <JsonLd
        data={{
          '@context': 'https://schema.org',
          '@type': 'FAQPage',
          mainEntity: FAQS.map((f) => ({ '@type': 'Question', name: f.q, acceptedAnswer: { '@type': 'Answer', text: f.a } })),
        }}
      />

      {/* ------------------------------------------------------------------ Hero: build your athlete card */}
      {/* Pulled up under the floating header, which turns to dark glass over it (data-dark-hero). */}
      <section id="build" data-dark-hero className="relative -mt-[68px] overflow-hidden bg-crimson pt-[68px] text-chalk lg:-mt-[84px] lg:pt-[84px]">
        {/* Always the site's own photo: the text and card are laid out for it, and no single university fronts the site. */}
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/hero-campus.jpg" alt="" className="absolute inset-x-0 top-0 h-[680px] w-full object-cover object-[60%_center] lg:inset-0 lg:h-full" fetchPriority="high" />
        {/* Dark where the text sits (top on phones, left from lg up), the photo shows through on the card side. */}
        <div className="hero-fade absolute inset-0" aria-hidden />
        <div className="absolute inset-x-0 bottom-0 h-24 bg-gradient-to-b from-transparent to-crimson" aria-hidden />
        <div className="relative mx-auto max-w-7xl px-4 pb-8 pt-5 sm:px-6 sm:pb-16 sm:pt-10 lg:pb-20 lg:pt-14">
          <DraftCard signupUrl={SIGNUP_URL} startUrl={START_URL} dashboardUrl={signedIn ? DASHBOARD_URL : undefined} />
        </div>
      </section>

      {/* ------------------------------------------------------------------ Partner names, moving */}
      {allUnis.length > 0 && (
        <section aria-label="Partner universities" className="overflow-hidden border-b border-ink/10 bg-chalk py-4">
          <div className="marquee flex w-max gap-3">
            {[0, 1].map((copy) => (
              <ul key={copy} className="flex gap-3" aria-hidden={copy === 1}>
                {allUnis.map((u) => (
                  <li key={u.id} className="flex items-center gap-2.5 whitespace-nowrap rounded-full bg-paper py-1.5 pl-1.5 pr-4 text-sm font-bold">
                    <UniversityMark u={u} className="size-8 text-[0.8rem]" />
                    {u.name}
                  </li>
                ))}
              </ul>
            ))}
          </div>
        </section>
      )}

      {/* ------------------------------------------------------------------ Numbers */}
      <section aria-label="In numbers" className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:py-14">
        <dl className="grid grid-cols-2 gap-px overflow-hidden rounded-3xl bg-ink/10 lg:grid-cols-4">
          {[
            [allUnis.length ? String(allUnis.length) : '—', 'Partner universities', '/universities'],
            ['₹0', 'To build your card and apply', null],
            ['100%', 'Of fees covered, at the most', '/scholarships'],
            ['1', 'Federation behind us: SGFI', '#trust'],
          ].map(([v, l, href]) => (
            <div key={l} className="flex flex-col-reverse bg-chalk p-5 sm:p-7">
              <dt className="mt-1 text-sm font-semibold text-ink/60">{href ? <Link href={href} className="hover:text-brand-700">{l} →</Link> : l}</dt>
              <dd className="text-5xl font-black text-brand-700 [font-stretch:68%] sm:text-7xl">{v}</dd>
            </div>
          ))}
        </dl>
      </section>

      {/* ------------------------------------------------------------------ Proof strip (each item only when real) */}
      {(C.google || C.press.length > 0) && (
        <section aria-label="Proof" className="border-b border-ink/10">
          <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-x-10 gap-y-3 px-4 py-5 sm:px-6">
            {C.google && (
              <a href={C.google.url} target="_blank" rel="noopener noreferrer" className="flex items-center gap-2.5 font-bold hover:text-brand-700">
                <span className="text-4xl font-black text-brand-700 [font-stretch:68%]">{C.google.rating}</span>
                out of 5 on Google · {C.google.count} reviews
              </a>
            )}
            {C.press.length > 0 && (
              <span className="flex flex-wrap items-center gap-x-7 gap-y-2 font-bold text-ink/70">
                <span className="eyebrow text-[0.7rem]">As seen in</span>
                {C.press.map((p) => (
                  <span key={p}>{p}</span>
                ))}
              </span>
            )}
          </div>
        </section>
      )}

      {/* ------------------------------------------------------------------ Who is behind the cards */}
      <section id="trust" className="bg-paper text-ink">
        <div className="mx-auto max-w-7xl px-4 py-14 sm:px-6 lg:py-20">
          <Kicker>Who is behind the cards</Kicker>
          <Title>{allUnis.length ? 'Real universities. A real federation. Named.' : 'A real federation. Named.'}</Title>
          <div className="mt-8 flex flex-wrap gap-4">
            <div className={`flex flex-[1_1_320px] flex-col gap-3 rounded-[20px] bg-brand-700 p-5 text-chalk sm:p-7 ${partners.length ? '' : 'max-w-xl'}`}>
              <span className="eyebrow text-[0.65rem] text-chalk/85">Supported by</span>
              <div className="flex items-center gap-4 rounded-2xl bg-chalk p-4">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={C.sgfi.logo} alt="School Games Federation of India logo" width={88} height={88} className="size-16 shrink-0 rounded-full sm:size-[88px]" />
                <span className="text-lg font-extrabold leading-tight text-ink sm:text-xl">School Games Federation of India</span>
              </div>
              <p className="mt-2 leading-relaxed text-chalk/85">
                The national body that runs school sport competitions across India. It supports Alumni Connect India in bringing school athletes to universities.
              </p>
              <ul className="mt-2 space-y-2.5">
                {[
                  ['shield-check', 'Profiles checked by our team before any university sees them'],
                  ['check-decagram', `${COMPANY.legalName}, a registered company`],
                  ['currency-inr', 'A GST invoice for every payment'],
                ].map(([icon, text]) => (
                  <li key={text} className="flex items-start gap-3 rounded-xl bg-black/15 px-3.5 py-3 text-[0.95rem] font-semibold">
                    <Icon name={icon as 'shield-check'} className="mt-0.5 size-5 shrink-0" />
                    {text}
                  </li>
                ))}
              </ul>
              <Link href="/about" className="mt-auto inline-flex items-center gap-2 self-start pt-3 font-bold text-chalk hover:text-white">
                About us <Icon name="arrow-right" className="size-4" />
              </Link>
              {C.sgfi.quote && (
                <blockquote className="text-[0.95rem] leading-relaxed text-chalk/80">
                  “{C.sgfi.quote}”
                  {C.sgfi.quoteSource && <footer className="mt-1 text-sm text-chalk/55">{C.sgfi.quoteSource}</footer>}
                </blockquote>
              )}
            </div>
            {partners.length === 0 && allUnis.length > 0 && (
              <div className="flex flex-[2_1_560px] flex-col rounded-[20px] bg-chalk p-5 ring-1 ring-ink/5 sm:p-7">
                <span className="eyebrow text-[0.65rem] text-brand-700">Supported by</span>
                <p className="mt-1 text-2xl font-black uppercase leading-none [font-stretch:68%] sm:text-4xl">
                  <span className="text-brand-600">{allUnis.length}</span> partner universities
                </p>
                <ul className="mt-5 grid grid-cols-1 gap-2 sm:grid-cols-2">
                  {allUnis.slice(0, 10).map((u) => (
                    <li key={u.id}>
                      <Link href={`/universities/${u.slug}`} className="flex items-center gap-3 rounded-xl bg-paper px-3 py-2.5 transition-colors hover:bg-paper-2">
                        <UniversityMark u={u} className="size-10 text-[0.95rem]" />
                        <span className="line-clamp-2 min-w-0 text-sm font-bold leading-snug">{u.name}</span>
                      </Link>
                    </li>
                  ))}
                </ul>
                <Link href="/universities" className="mt-4 inline-flex items-center gap-2 self-start font-bold text-brand-700 hover:text-brand-600">
                  See all {allUnis.length} universities <Icon name="arrow-right" className="size-4" />
                </Link>
              </div>
            )}
            {partners.length > 0 && (
              <ul className="grid flex-[2_1_560px] grid-cols-2 gap-3 sm:grid-cols-3">
                {partners.map((u) => (
                  <li key={u.id}>
                    <Link
                      href={`/universities/${u.slug}`}
                      className="flex h-24 items-center justify-center rounded-2xl bg-chalk p-4 ring-1 ring-ink/5 transition-transform hover:-translate-y-0.5"
                    >
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src={u.logoUrl!} alt={u.name} className="max-h-full max-w-full object-contain" />
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </div>
          {partners.length > 0 && (
            <p className="mt-4 text-sm text-ink/60">Each logo links to that university’s page with its scholarships, seats and dates.</p>
          )}

          {paper.length > 0 && (
            <>
              <h3 className="mt-10 text-xl font-extrabold sm:text-2xl">See the paper, not just the logos.</h3>
              <ul className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {paper.map((p) => (
                  <li key={p.title} className="rounded-2xl bg-chalk p-3">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={p.image} alt={p.title} className="h-44 w-full rounded-xl object-cover" />
                    <p className="mt-2.5 font-extrabold">{p.title}</p>
                    <p className="text-sm text-ink/60">{p.caption}</p>
                  </li>
                ))}
              </ul>
            </>
          )}
        </div>
      </section>

      {/* ------------------------------------------------------------------ Membership (hidden until it exists) */}
      {C.membership && (
        <section id="members" className="mx-auto max-w-7xl px-4 py-14 sm:px-6 lg:py-20">
          <div className="flex flex-wrap items-center gap-8 rounded-3xl bg-brand-600 p-6 text-chalk sm:p-10">
            <div className="flex-[1_1_420px]">
              <p className="eyebrow text-xs">Athlete membership</p>
              <Title>Members’ cards go on top of the pile.</Title>
              <ul className="mt-6 grid grid-cols-1 gap-2.5 font-bold sm:grid-cols-2">
                {C.membership.perks.map((p) => (
                  <li key={p} className="rounded-xl bg-black/20 p-3.5">
                    {p}
                  </li>
                ))}
              </ul>
            </div>
            <div className="flex-[0_1_300px] rounded-[22px] bg-chalk p-7 text-center text-ink">
              <p className="text-7xl font-black text-brand-700 [font-stretch:68%]">{rupees(C.membership.priceInr)}</p>
              <p className="mt-1 text-ink/70">a year, GST included</p>
              <p className="mt-1 text-sm text-ink/55">Optional. You do not need it to apply or to get a scholarship.</p>
              <a href="#build" className="mt-5 flex h-14 items-center justify-center rounded-xl bg-brand-600 font-extrabold text-white hover:bg-brand-700">
                Build my card, then join
              </a>
            </div>
          </div>
        </section>
      )}

      {/* ------------------------------------------------------------------ From card to campus */}
      <section id="how-it-works" className="scroll-mt-24 bg-brand-700 text-chalk">
        <div className="mx-auto max-w-7xl px-4 py-14 sm:px-6 lg:py-20">
          <Kicker light>From card to campus</Kicker>
          <Title>Four lanes. One finish line.</Title>
          <ol className="mt-8 grid grid-cols-1 gap-x-4 gap-y-6 sm:grid-cols-2 lg:grid-cols-4">
            {LANES.map((l, i) => (
              <li key={l.title} className={`border-t-4 pt-4 ${i === 0 ? 'border-chalk' : 'border-chalk/35'}`}>
                <p className={`text-5xl font-black [font-stretch:68%] ${i === 0 ? '' : 'text-chalk/80'}`}>0{i + 1}</p>
                <p className="mt-1.5 text-lg font-extrabold sm:text-xl">{l.title}</p>
                <p className="mt-1 leading-relaxed text-chalk/85">{l.text}</p>
              </li>
            ))}
          </ol>
        </div>
      </section>

      {/* ------------------------------------------------------------------ Faces */}
      <section className="bg-paper text-ink">
        <div className="mx-auto flex max-w-7xl flex-wrap gap-10 px-4 py-14 sm:px-6 lg:py-20">
          <div className="flex-[1_1_360px]">
            <Kicker>Faces, not a form</Kicker>
            <Title>The people who read your card.</Title>
            <p className="mt-4 leading-relaxed text-ink/70 sm:text-lg">
              {COMPANY.legalName}, Mumbai. CIN {COMPANY.cin} · GSTIN {COMPANY.gstin}. Every payment gets a GST invoice.
            </p>
            <a href={COMPANY.mapsUrl} target="_blank" rel="noopener noreferrer" className="mt-3 inline-block font-bold text-brand-700 hover:text-brand-600">
              Visit us in Kandivali East, Mumbai
            </a>
          </div>
          <ul className="grid flex-[2_1_560px] grid-cols-1 gap-3.5 sm:grid-cols-2">
            {COMPANY.directors.map((d) => (
              <li key={d} className="flex items-center gap-4 rounded-[18px] bg-chalk p-4">
                {C.directorPhotos[d] ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={C.directorPhotos[d]} alt={d} className="size-20 shrink-0 rounded-2xl object-cover" />
                ) : (
                  <span className="grid size-20 shrink-0 place-items-center rounded-2xl bg-brand-600 text-2xl font-black text-white" aria-hidden>
                    {initials(d)}
                  </span>
                )}
                <span>
                  <span className="block text-lg font-extrabold leading-tight">{d}</span>
                  <span className="text-ink/60">Director</span>
                </span>
              </li>
            ))}
            {C.founderVideo && (
              <li className="overflow-hidden rounded-[18px] bg-chalk sm:col-span-2">
                <iframe
                  src={C.founderVideo}
                  title="Why we started Alumni Connect India (in Hindi)"
                  className="aspect-video w-full"
                  allow="encrypted-media; picture-in-picture"
                  allowFullScreen
                  loading="lazy"
                />
              </li>
            )}
          </ul>
        </div>
      </section>

      {/* ------------------------------------------------------------------ Cards that made it (with consent only) */}
      {C.selectedAthletes.length > 0 && (
        <section className="mx-auto max-w-7xl px-4 py-14 sm:px-6 lg:py-20">
          <Kicker>Cards that made it</Kicker>
          <Title>Athletes selected so far.</Title>
          <ul className="mt-8 grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-3">
            {C.selectedAthletes.map((a) => (
              <li key={a.name} className="rounded-[18px] bg-chalk p-5 ring-1 ring-ink/5">
                <p className="eyebrow text-[0.7rem] text-brand-700">{a.sport}</p>
                <p className="mt-2 text-xl font-extrabold">{a.name}</p>
                <p className="mt-1 text-ink/65">{a.detail}</p>
              </li>
            ))}
          </ul>
        </section>
      )}

      {/* ------------------------------------------------------------------ Reviews (copied from Google, unedited) */}
      {C.reviews.length > 0 && (
        <section className="bg-paper text-ink">
          <div className="mx-auto max-w-7xl px-4 py-14 sm:px-6 lg:py-20">
            <Kicker>What families and coaches say</Kicker>
            <Title>In their own words.</Title>
            <ul className="mt-8 grid grid-cols-1 gap-3.5 md:grid-cols-2 lg:grid-cols-3">
              {C.reviews.map((r) => (
                <li key={r.name + r.quote.slice(0, 20)} className="rounded-[18px] bg-chalk p-5">
                  <p className="leading-relaxed">“{r.quote}”</p>
                  <p className="mt-3.5 font-extrabold">{r.name}</p>
                  <p className="text-sm text-ink/60">{[r.role, r.source].filter(Boolean).join(' · ')}</p>
                </li>
              ))}
            </ul>
            {C.google && (
              <a href={C.google.url} target="_blank" rel="noopener noreferrer" className="mt-4 inline-block text-sm font-bold text-brand-700">
                Read every review on Google
              </a>
            )}
          </div>
        </section>
      )}

      {/* ------------------------------------------------------------------ What a scholarship covers */}
      <section className="mx-auto max-w-7xl px-4 py-14 sm:px-6 lg:py-20">
        <Kicker>What you get</Kicker>
        <Title>What a sports scholarship can cover.</Title>
        <p className="mt-4 max-w-2xl leading-relaxed text-ink/70 sm:text-lg">Each university sets its own scholarship. Its page shows exactly what is covered and who pays it.</p>
        <ul className="mt-8 grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-4">
          {[
            ['Tuition', 'Up to 100% of the course fees, for every year of the course.', 'school'],
            ['Hostel', 'A room on campus, in many scholarships.', 'shield-check'],
            ['Food', 'Mess or meals, in many scholarships.', 'check-decagram'],
            ['Your sport', 'Ground, coach and university teams to play for.', 'trophy-outline'],
          ].map(([t, d, icon]) => (
            <li key={t} className="rounded-[18px] bg-chalk p-5 ring-1 ring-ink/5">
              <span className="grid size-10 place-items-center rounded-xl bg-brand-600 text-white">
                <Icon name={icon as 'school'} className="size-5" />
              </span>
              <p className="mt-4 text-xl font-extrabold">{t}</p>
              <p className="mt-1 leading-relaxed text-ink/65">{d}</p>
            </li>
          ))}
        </ul>
      </section>

      {/* ------------------------------------------------------------------ For parents */}
      <section className="bg-ink text-paper">
        <div className="mx-auto flex max-w-7xl flex-wrap gap-10 px-4 py-14 sm:px-6 lg:py-20">
          <div className="flex-[1_1_360px]">
            <Kicker light>For parents</Kicker>
            <Title>What a parent should know.</Title>
            <p className="mt-4 leading-relaxed text-paper/70 sm:text-lg">Under 18? A parent or guardian agrees to every step, and signs with the athlete.</p>
          </div>
          <ul className="grid flex-[2_1_560px] grid-cols-1 gap-3.5 sm:grid-cols-2">
            {[
              ['Free to apply', 'No fee to register, build the card or apply. You pay only if a university selects your child.'],
              ['The university decides', 'We check the profile and recommend it. Nobody can promise a seat, and we never do.'],
              ['Everything in writing', 'The offer and both agreements are signed online, with a copy for you.'],
              ['A registered company', `${COMPANY.legalName}, Mumbai. Every payment gets a GST invoice.`],
            ].map(([t, d]) => (
              <li key={t} className="rounded-[18px] bg-paper/[0.06] p-5 ring-1 ring-paper/10">
                <p className="text-lg font-extrabold">{t}</p>
                <p className="mt-1 leading-relaxed text-paper/70">{d}</p>
              </li>
            ))}
          </ul>
        </div>
      </section>

      {/* ------------------------------------------------------------------ FAQ */}
      <section className="mx-auto max-w-7xl px-4 py-14 sm:px-6 lg:py-20">
        <Kicker>Before you ask</Kicker>
        <Title>Straight answers.</Title>
        <div className="mt-8 max-w-3xl space-y-2.5">
          {FAQS.map((f) => (
            <details key={f.q} className="faq rounded-2xl bg-chalk px-5 ring-1 ring-ink/5">
              <summary className="flex items-center justify-between gap-6 py-4 text-base font-extrabold sm:text-lg">
                {f.q}
                <span className="plus" aria-hidden />
              </summary>
              <p className="pb-5 pr-8 leading-relaxed text-ink/70">{f.a}</p>
            </details>
          ))}
        </div>
      </section>

      {/* ------------------------------------------------------------------ Guides */}
      <section className="mx-auto max-w-7xl px-4 pb-14 sm:px-6 lg:pb-20">
        <Kicker>Know your options</Kicker>
        <Title>Sports scholarships in India, explained.</Title>
        <p className="mt-4 max-w-2xl leading-relaxed text-ink/70 sm:text-lg">
          Government, company and state schemes too, not only ours. Every figure links to its official source.
        </p>
        <ul className="mt-8 grid grid-cols-1 gap-3.5 sm:grid-cols-2">
          {HOME_GUIDES.map((g) => (
            <li key={g.slug}>
              <Link href={`/guides/${g.slug}`} className="group block h-full rounded-[18px] bg-chalk p-5 ring-1 ring-ink/5">
                <span className="block text-lg font-extrabold leading-snug group-hover:text-brand-700">{g.title}</span>
                <span className="mt-1.5 block leading-relaxed text-ink/65">{g.description}</span>
              </Link>
            </li>
          ))}
        </ul>
        <Link href="/guides" className="mt-5 inline-block font-bold text-brand-700 hover:text-brand-600">
          See all guides
        </Link>
      </section>

      {/* ------------------------------------------------------------------ Final call */}
      <section className="bg-brand-600 text-chalk">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-6 px-4 py-12 sm:px-6 lg:py-16">
          <h2 className="flex-[1_1_520px] text-[2rem] font-black uppercase leading-[0.95] [font-stretch:68%] sm:text-[clamp(2.5rem,5.4vw,5rem)]">
            Your card takes one minute. Your degree takes four years. Start now.
          </h2>
          <a href={signedIn ? DASHBOARD_URL : '#build'} className="flex h-14 items-center justify-center gap-2 rounded-2xl bg-chalk px-7 text-lg font-extrabold text-brand-700 hover:bg-white">
            {signedIn ? 'Go to my dashboard' : 'Build my athlete card'} <Icon name="arrow-right" className="size-5" />
          </a>
        </div>
      </section>

      {/* ------------------------------------------------------------------ A person on the phone */}
      <a
        href={call}
        aria-label={`Call the office on ${COMPANY.phone}`}
        title={`${COMPANY.hours}`}
        className="fixed bottom-5 right-5 z-30 hidden size-14 lg:flex w-auto items-center justify-center gap-2 rounded-full bg-accent-600 px-5 font-extrabold text-white shadow-[0_12px_30px_rgba(0,0,0,0.45)] hover:brightness-110"
      >
        <Icon name="phone" className="size-6" />
        <span>Call {COMPANY.phone}</span>
      </a>
    </div>
  );
}
