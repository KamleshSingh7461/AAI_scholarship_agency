import Link from 'next/link';
import type { ReactNode } from 'react';
import { ADMIN_FEE, COMPANY } from '@aci/web-shared';
import { AthleteCard } from '@/components/home/athlete-card';
import { HOME_CONTENT as C } from '@/components/home/content';
import { Icon } from '@/components/icons';
import { JsonLd } from '@/components/json-ld';
import { DASHBOARD_URL, SIGNUP_URL, START_URL } from '@/components/site';
import { athleteSignedIn, inr, publicApi, type CatalogUniversity } from '@/lib/api';

// Rendered per request: a page pre-built during the image build (API unreachable) would show empty data after each deploy.
export const dynamic = 'force-dynamic';

/** Worked fee example: a 4-year scholarship of ₹1,00,000 a year (rupees). */
const EXAMPLE_SCHOLARSHIP = 400_000;
const rupees = (n: number) => inr(n * 100);

const LANES = [
  { title: 'Build your card', text: 'Sport, level, age, number. One minute.' },
  { title: 'An advisor contacts you', text: 'On WhatsApp, to complete your profile. Free.' },
  { title: 'Universities see it', text: 'We recommend you. The university decides.' },
  { title: 'Selected, then sign', text: 'Admin fee only now. Agreements signed online.' },
];

const FAQS = [
  { q: 'Is it really free to apply?', a: 'Yes. Building your card, creating your profile and applying cost ₹0. You pay only if a university selects you.' },
  {
    q: 'What do I pay if I am selected?',
    a: `A one-time admin fee of ${ADMIN_FEE.percent}% of the scholarship, plus ${ADMIN_FEE.gstPercent}% GST, and you get a GST invoice. The exact rate is shown on every scholarship and agreed when you apply.`,
  },
  { q: 'Who decides if I get the scholarship?', a: 'The university. We verify your profile and recommend you; the partner university makes the final decision. No one can promise you a seat.' },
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
  return <p className={`eyebrow text-[0.7rem] sm:text-xs ${light ? 'text-gold' : 'text-brand-700'}`}>{children}</p>;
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

export default async function HomePage() {
  const [universities, signedIn] = await Promise.all([publicApi<CatalogUniversity[]>('/catalog/universities'), athleteSignedIn()]);
  // Only universities the team has marked featured and given a logo; the row stays hidden until there are some.
  const partners = (universities ?? []).filter((u) => u.featured && u.logoUrl).slice(0, 6);
  // A featured university's cover photo when one has it, else the site's own campus photo (public/hero-campus.jpg).
  const heroPhoto = universities?.find((u) => u.featured && u.coverImageUrl)?.coverImageUrl ?? '/hero-campus.jpg';
  const fee = Math.round((EXAMPLE_SCHOLARSHIP * ADMIN_FEE.percent) / 100);
  const gst = Math.round((fee * ADMIN_FEE.gstPercent) / 100);
  const whatsapp = `https://wa.me/${COMPANY.phone.replace(/\D/g, '')}`;
  const paper = C.paperTrail.filter((p) => p.image);

  return (
    <div className="bg-ink text-chalk">
      <JsonLd
        data={{
          '@context': 'https://schema.org',
          '@type': 'FAQPage',
          mainEntity: FAQS.map((f) => ({ '@type': 'Question', name: f.q, acceptedAnswer: { '@type': 'Answer', text: f.a } })),
        }}
      />

      {/* ------------------------------------------------------------------ Supported by SGFI */}
      <div className="bg-gold text-ink">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-start gap-x-7 gap-y-1 px-4 py-2 text-[0.8rem] font-bold sm:justify-center sm:px-6 sm:py-2.5 sm:text-sm">
          <span className="flex items-center gap-2.5">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={C.sgfi.logo} alt="" width={28} height={28} className="size-6 shrink-0 rounded-full sm:size-7" />
            Supported by the School Games Federation of India (SGFI)
          </span>
          <span className="hidden opacity-60 sm:inline" aria-hidden>
            ·
          </span>
          <span className="hidden sm:inline">Pay only if a university selects you</span>
        </div>
      </div>

      {/* ------------------------------------------------------------------ Hero: build your athlete card */}
      <section id="build" className="relative overflow-hidden">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={heroPhoto} alt="" className="absolute inset-0 h-full w-full object-cover object-[60%_center] opacity-80" fetchPriority="high" />
        {/* Dark where the text sits (top on phones, left from lg up), the photo shows through on the card side. */}
        <div className="hero-fade absolute inset-0" aria-hidden />
        <div className="absolute inset-x-0 bottom-0 h-24 bg-gradient-to-b from-transparent to-ink" aria-hidden />
        <div className="relative mx-auto max-w-7xl px-4 pb-8 pt-5 sm:px-6 sm:pb-16 sm:pt-10 lg:pb-20 lg:pt-14">
          <AthleteCard signupUrl={SIGNUP_URL} startUrl={START_URL} dashboardUrl={signedIn ? DASHBOARD_URL : undefined} goldPreview={!!C.membership} />
        </div>
      </section>

      {/* ------------------------------------------------------------------ Proof strip (each item only when real) */}
      {(C.google || C.press.length > 0) && (
        <section aria-label="Proof" className="border-y border-chalk/15">
          <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-x-10 gap-y-3 px-4 py-5 sm:px-6">
            {C.google && (
              <a href={C.google.url} target="_blank" rel="noopener noreferrer" className="flex items-center gap-2.5 font-bold hover:text-gold">
                <span className="text-4xl font-black text-gold [font-stretch:68%]">{C.google.rating}</span>
                out of 5 on Google · {C.google.count} reviews
              </a>
            )}
            {C.press.length > 0 && (
              <span className="flex flex-wrap items-center gap-x-7 gap-y-2 font-bold text-chalk/75">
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
          <Title>{partners.length ? 'Real universities. A real federation. Named.' : 'A real federation. Named.'}</Title>
          <div className="mt-8 flex flex-wrap gap-4">
            <div className={`flex flex-[1_1_320px] flex-col gap-3 rounded-[20px] bg-ink p-5 text-chalk sm:p-7 ${partners.length ? '' : 'max-w-xl'}`}>
              <span className="eyebrow text-[0.65rem] text-gold">Supported by</span>
              <div className="flex items-center gap-4 rounded-2xl bg-chalk p-4">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={C.sgfi.logo} alt="School Games Federation of India logo" width={88} height={88} className="size-16 shrink-0 rounded-full sm:size-[88px]" />
                <span className="text-lg font-extrabold leading-tight text-ink sm:text-xl">School Games Federation of India</span>
              </div>
              {C.sgfi.quote && (
                <blockquote className="text-[0.95rem] leading-relaxed text-chalk/80">
                  “{C.sgfi.quote}”
                  {C.sgfi.quoteSource && <footer className="mt-1 text-sm text-chalk/55">{C.sgfi.quoteSource}</footer>}
                </blockquote>
              )}
            </div>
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
          <div className="flex flex-wrap items-center gap-8 rounded-3xl bg-brand-600 p-6 sm:p-10">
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
            <div className="flex-[0_1_300px] rounded-[22px] bg-ink p-7 text-center">
              <p className="text-7xl font-black text-gold [font-stretch:68%]">{rupees(C.membership.priceInr)}</p>
              <p className="mt-1 text-chalk/75">a year, GST included</p>
              <p className="mt-1 text-sm text-chalk/55">Optional. You do not need it to apply or to get a scholarship.</p>
              <a href="#build" className="mt-5 flex h-14 items-center justify-center rounded-xl bg-gold font-extrabold text-ink">
                Build my card, then join
              </a>
            </div>
          </div>
        </section>
      )}

      {/* ------------------------------------------------------------------ The scholarship ledger */}
      <section id="ledger" className="mx-auto flex max-w-7xl flex-wrap items-center gap-10 px-4 py-14 sm:px-6 lg:py-20">
        <div className="flex-[1_1_380px]">
          <Kicker light>The scholarship ledger</Kicker>
          <Title>Every rupee, before you apply.</Title>
          <p className="mt-4 text-base leading-relaxed text-chalk/75 sm:text-lg">
            No fee to build your card or apply. If a university selects you, you pay a one-time admin fee of {ADMIN_FEE.percent}% of the scholarship plus GST.
            That is all.{' '}
            <Link href="/pricing" className="font-bold text-gold hover:text-chalk">
              How the fee works
            </Link>
          </p>
        </div>
        <div className="flex-[1_1_440px] rounded-[22px] bg-chalk p-5 text-ink sm:p-7 sm:text-[1.05rem]">
          <p className="eyebrow mb-3 text-[0.65rem] text-ink/60">Example · 4-year scholarship of ₹1,00,000 a year</p>
          {[
            ['Scholarship you receive', rupees(EXAMPLE_SCHOLARSHIP), true],
            [`Admin fee (${ADMIN_FEE.percent}%)`, rupees(fee), false],
            [`GST (${ADMIN_FEE.gstPercent}% of the fee)`, rupees(gst), false],
          ].map(([k, v, strong]) => (
            <div key={k as string} className="flex justify-between gap-4 border-b border-[#e3dccd] py-3">
              <span>{k}</span>
              {strong ? <strong>{v}</strong> : <span>{v}</span>}
            </div>
          ))}
          <div className="flex justify-between gap-4 border-b-2 border-ink py-3">
            <span>You pay once, only if selected</span>
            <strong>{rupees(fee + gst)}</strong>
          </div>
          <div className="flex justify-between gap-4 pt-4 text-xl sm:text-2xl">
            <strong>You keep</strong>
            <strong className="text-accent-600">{rupees(EXAMPLE_SCHOLARSHIP - fee - gst)}</strong>
          </div>
        </div>
      </section>

      {/* ------------------------------------------------------------------ From card to campus */}
      <section className="bg-[#1c1a18]">
        <div className="mx-auto max-w-7xl px-4 py-14 sm:px-6 lg:py-20">
          <Kicker light>From card to campus</Kicker>
          <Title>Four lanes. One finish line.</Title>
          <ol className="mt-8 grid grid-cols-1 gap-x-4 gap-y-6 sm:grid-cols-2 lg:grid-cols-4">
            {LANES.map((l, i) => (
              <li key={l.title} className={`border-t-4 pt-4 ${i === 0 ? 'border-gold' : 'border-chalk/30'}`}>
                <p className={`text-5xl font-black [font-stretch:68%] ${i === 0 ? 'text-gold' : ''}`}>0{i + 1}</p>
                <p className="mt-1.5 text-lg font-extrabold sm:text-xl">{l.title}</p>
                <p className="mt-1 leading-relaxed text-chalk/70">{l.text}</p>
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
                  <span className="grid size-20 shrink-0 place-items-center rounded-2xl bg-ink text-2xl font-black text-gold" aria-hidden>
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
          <Kicker light>Cards that made it</Kicker>
          <Title>Athletes selected so far.</Title>
          <ul className="mt-8 grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-3">
            {C.selectedAthletes.map((a) => (
              <li key={a.name} className="rounded-[18px] border border-chalk/20 p-5">
                <p className="eyebrow text-[0.7rem] text-gold">{a.sport}</p>
                <p className="mt-2 text-xl font-extrabold">{a.name}</p>
                <p className="mt-1 text-chalk/70">{a.detail}</p>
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

      {/* ------------------------------------------------------------------ FAQ */}
      <section className="mx-auto max-w-7xl px-4 py-14 sm:px-6 lg:py-20">
        <Kicker light>Before you ask</Kicker>
        <Title>Straight answers.</Title>
        <div className="mt-8 max-w-3xl space-y-2.5">
          {FAQS.map((f) => (
            <details key={f.q} className="faq rounded-2xl border border-chalk/20 px-5">
              <summary className="flex items-center justify-between gap-6 py-4 text-base font-extrabold sm:text-lg">
                {f.q}
                <span className="plus" aria-hidden />
              </summary>
              <p className="pb-5 pr-8 leading-relaxed text-chalk/75">{f.a}</p>
            </details>
          ))}
        </div>
      </section>

      {/* ------------------------------------------------------------------ Final call */}
      <section className="bg-gold text-ink">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-6 px-4 py-12 sm:px-6 lg:py-16">
          <h2 className="flex-[1_1_520px] text-[2rem] font-black uppercase leading-[0.95] [font-stretch:68%] sm:text-[clamp(2.5rem,5.4vw,5rem)]">
            Your card takes one minute. Your degree takes four years. Start now.
          </h2>
          <a href={signedIn ? DASHBOARD_URL : '#build'} className="flex h-14 items-center justify-center gap-2 rounded-2xl bg-ink px-7 text-lg font-extrabold text-chalk hover:bg-black">
            {signedIn ? 'Go to my dashboard' : 'Build my athlete card'} <Icon name="arrow-right" className="size-5" />
          </a>
        </div>
      </section>

      {/* ------------------------------------------------------------------ A person on WhatsApp */}
      <a
        href={whatsapp}
        target="_blank"
        rel="noopener noreferrer"
        aria-label="Talk to a person on WhatsApp"
        className="fixed bottom-5 right-5 z-30 hidden size-14 lg:flex w-auto items-center justify-center gap-2 rounded-full bg-accent-600 px-5 font-extrabold text-white shadow-[0_12px_30px_rgba(0,0,0,0.45)] hover:brightness-110"
      >
        <Icon name="whatsapp" className="size-6" />
        <span>Talk to a person</span>
      </a>
    </div>
  );
}
