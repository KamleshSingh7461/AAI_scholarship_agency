import Link from 'next/link';
import type { ReactNode } from 'react';
import { AppProgramCard, HeroDeck } from '@/components/app-cards';
import { HomeHero, type EligibilityProgram } from '@/components/home-hero';
import { Icon, type IconName } from '@/components/icons';
import { KitList } from '@/components/kit-list';
import { Receipt } from '@/components/receipt';
import { DASHBOARD_URL, SIGNUP_URL } from '@/components/site';
import { UniversityCard } from '@/components/university-card';
import { JsonLd } from '@/components/json-ld';
import { SPORTS } from '@aci/contracts';
import { GUIDES } from '@/lib/guides';
import { athleteSignedIn, inr, publicApi, type CatalogProgram, type CatalogStats, type CatalogUniversity } from '@/lib/api';

// Rendered per request: a page pre-built during the image build (API unreachable) would show empty data after each deploy.
export const dynamic = 'force-dynamic';

/** Partner network size used in the headline claims (signed partners, not only those with programs listed online). */
const PARTNER_UNIVERSITIES = 45;

/** Section title in the app's style: small red kicker, sentence-case title, short red rule. */
function AppHeading({ kicker, title, sub, light = false, children }: { kicker: string; title: ReactNode; sub?: ReactNode; light?: boolean; children?: ReactNode }) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-4">
      <div className="max-w-2xl">
        <p className={`app-kicker ${light ? 'text-gold' : 'text-brand-600'}`}>{kicker}</p>
        <h2 className={`mt-2 text-[clamp(1.75rem,3.6vw,2.6rem)] font-extrabold leading-[1.1] tracking-[-0.03em] ${light ? 'text-chalk' : ''}`}>{title}</h2>
        <span className="mt-3 block h-1 w-10 rounded-full bg-brand-600" aria-hidden />
        {sub && <p className={`mt-4 text-lg ${light ? 'text-chalk/75' : 'text-ink/65'}`}>{sub}</p>}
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

/** Gradient shortcut tile, as on the app's Home. */
function Tile({ href, icon, title, value, sub, from, to }: { href: string; icon: IconName; title: string; value?: string; sub: string; from: string; to: string }) {
  return (
    <a
      href={href}
      className="group relative flex min-h-[8.5rem] flex-col justify-between overflow-hidden rounded-[22px] p-4 text-white shadow-[0_16px_34px_-22px_rgba(18,17,16,0.7)] transition-transform hover:-translate-y-1 sm:p-5"
      style={{ background: `linear-gradient(135deg, ${from}, ${to})` }}
    >
      <Icon name={icon} className="absolute -bottom-3 -right-3 size-24 text-white/10 transition-transform group-hover:scale-110" />
      <span className="grid size-10 place-items-center rounded-xl bg-white/15">
        <Icon name={icon} className="size-6" />
      </span>
      <span>
        <span className="block font-extrabold leading-tight">
          {value && <span className="mr-1.5 text-2xl">{value}</span>}
          {title}
        </span>
        <span className="block text-sm text-white/75">{sub}</span>
      </span>
    </a>
  );
}

const LANES = [
  { title: 'Register free', text: 'Enter your mobile number and the code we send on WhatsApp or SMS. Then add your sport, studies and documents.' },
  { title: 'Apply free', text: 'Pick a scholarship that fits your sport and age. We send your profile to the university.' },
  { title: 'Get selected', text: 'We check your profile and recommend you. The university makes the final choice.' },
  { title: 'Pay & sign', text: 'Only if you are selected: pay the one-time admin fee and sign online. Your scholarship starts.' },
  { title: 'Renew each year', text: 'Confirm you are still studying and sign again once a year. We remind you on WhatsApp.' },
];

const RULES = [
  { title: 'No fee unless you are selected.', text: 'Registering and applying are free. The admin fee is due only after a university approves your scholarship.' },
  { title: 'You see the money first.', text: 'Every scholarship shows what it pays each year — fees, hostel, food — before you apply.' },
  { title: 'The university decides.', text: 'We check your profile and recommend you. The university chooses. Nobody can promise you a seat — be careful of anyone who does.' },
  { title: 'No passwords to forget.', text: 'You log in with a code sent on WhatsApp or SMS. Nothing to remember, nothing to steal.' },
  { title: 'Your documents are safe.', text: 'They are stored encrypted. Only our review team and the universities you apply to can see them.' },
  { title: 'Everything in writing.', text: 'You sign your agreements online and can download them any time. We remind you 30 days before each yearly renewal.' },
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
    q: 'How do I log in?',
    a: 'With your mobile number. We send a code on WhatsApp or SMS. There is no password.',
  },
  {
    q: 'What will I sign?',
    a: 'Two agreements, only after you are selected: the Scholarship Award Agreement and the Representation Agreement. You sign both online and can download them any time.',
  },
  {
    q: 'Does my scholarship renew automatically?',
    a: 'No. It runs one study year at a time. Each year you confirm you are still enrolled and sign again online. We remind you on WhatsApp 30 days before.',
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
  // Fall back to the platform sport list so the eligibility check always has sports to pick, even when nothing is open.
  const listed = stats?.sports?.length ? stats.sports : [...new Set(open.flatMap((p) => p.eligibleSports))].sort();
  const sports = listed.length ? listed : [...SPORTS];
  const live = !!stats && stats.openPrograms > 0;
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
  const heroUni = universities?.find((u) => u.featured && u.coverImageUrl) ?? universities?.find((u) => u.coverImageUrl);
  // Live counts only when something is open: a row of zeros tells a first-time visitor there is nothing here.
  const heroStats: [string, string][] = live
    ? [
        [`${PARTNER_UNIVERSITIES}+`, 'Partner universities'],
        [String(stats.openPrograms), 'Open now'],
        [String(stats.seatsLeft), 'Seats left'],
        [inr(stats.availableValueInr, true), 'On offer'],
      ]
    : [
        [`${PARTNER_UNIVERSITIES}+`, 'Partner universities'],
        ['100%', 'Top scholarship'],
        ['₹0', 'To register and apply'],
        ['1 min', 'To register'],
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

      {/* ---------------------------------------------------------------- Hero: crimson header over a campus photo, as in the app */}
      <section className="app-hero relative overflow-hidden text-chalk">
        {heroUni?.coverImageUrl && (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={heroUni.coverImageUrl} alt="" className="app-hero-photo absolute inset-0 h-full w-full object-cover" fetchPriority="high" />
        )}
        <div className="app-hero-shade absolute inset-0" aria-hidden />
        <div className="relative mx-auto grid max-w-7xl grid-cols-1 gap-12 px-4 pb-20 pt-10 sm:px-6 lg:grid-cols-12 lg:items-center lg:pb-28 lg:pt-16">
          <div className="lg:col-span-7">
            <HomeHero
              sports={sports}
              programs={eligibility}
              stats={heroStats}
              ctaUrl={cta}
              ctaLabel={signedIn ? 'Go to my dashboard' : 'Register free'}
              signupUrl={SIGNUP_URL}
              partners={PARTNER_UNIVERSITIES}
            />
          </div>
          <div className="hidden lg:col-span-5 lg:block">
            <HeroDeck items={open} />
          </div>
        </div>
      </section>

      {/* ---------------------------------------------------------------- Sheet: shortcuts + open scholarships */}
      <div className="relative -mt-8 rounded-t-[28px] bg-paper">
        <section className="mx-auto max-w-7xl px-4 pt-8 sm:px-6 lg:pt-10">
          <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
            <Tile href="/scholarships" icon="trophy-outline" value={live ? String(stats.openPrograms) : undefined} title="Scholarships" sub={live ? 'open now' : 'See what is open'} from="#d0262e" to="#7f1218" />
            <Tile href="/universities" icon="school" value={`${PARTNER_UNIVERSITIES}+`} title="Universities" sub="partners across India" from="#4c1d95" to="#1e2540" />
            <Tile href={cta} icon="whatsapp" title={signedIn ? 'My dashboard' : 'Register free'} sub="Mobile number + code · 1 min" from="#16913c" to="#0b5e2a" />
            <Tile href="/pricing" icon="currency-inr" title="Free to apply" sub="Pay only if you are selected" from="#e08a00" to="#b4400b" />
          </div>
        </section>

        <section className="mx-auto max-w-7xl px-4 py-16 sm:px-6 lg:py-20">
          <AppHeading kicker="Open now" title="Scholarships you can apply for" sub="Real seats at partner universities. You see exactly what each one pays before you apply.">
            <MoreLink href="/scholarships">All scholarships</MoreLink>
          </AppHeading>
          {featured.length ? (
            <div className="mt-10 grid grid-cols-1 gap-5 md:grid-cols-2 lg:grid-cols-3">
              {featured.map((p) => (
                <div key={p.id} className="reveal">
                  <AppProgramCard p={p} />
                </div>
              ))}
            </div>
          ) : (
            <div className="mt-10 flex flex-col items-start gap-4 rounded-[22px] bg-chalk p-6 ring-1 ring-ink/10 sm:flex-row sm:items-center">
              <div className="flex-1">
                <p className="text-xl font-extrabold">New scholarships are being added. Be first in line.</p>
                <p className="mt-1 text-ink/65">Register free today and finish your profile, so you can apply the day they open.</p>
              </div>
              <a href={SIGNUP_URL} className="inline-flex h-12 items-center gap-2 rounded-xl bg-brand-600 px-5 font-bold text-white hover:bg-brand-700">
                Register free <Icon name="arrow-right" className="size-5" />
              </a>
            </div>
          )}
        </section>
      </div>

      {/* ---------------------------------------------------------------- How it works */}
      <section id="how-it-works" className="bg-chalk">
        <div className="mx-auto max-w-7xl px-4 py-16 sm:px-6 lg:py-20">
          <AppHeading kicker="How it works" title="Five simple steps, all on your phone" sub="No office visits. The athlete portal tells you what to do next." />
          <ol className="mt-10 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-5">
            {LANES.map((l, i) => (
              <li key={l.title} className="reveal relative rounded-[22px] bg-paper p-5 ring-1 ring-ink/[0.06]">
                <span className="grid size-10 place-items-center rounded-full bg-brand-600 text-lg font-extrabold text-white">{i + 1}</span>
                <h3 className="mt-4 text-lg font-extrabold tracking-tight">{l.title}</h3>
                <p className="mt-2 text-[0.95rem] leading-relaxed text-ink/65">{l.text}</p>
              </li>
            ))}
          </ol>
        </div>
      </section>

      {/* ---------------------------------------------------------------- Transparency: the receipt */}
      {sample && (
        <section className="app-hero-flat text-chalk">
          <div className="mx-auto grid grid-cols-1 max-w-7xl gap-14 px-4 py-16 sm:px-6 lg:grid-cols-12 lg:items-center lg:py-24">
            <div className="lg:col-span-6">
              <AppHeading kicker="No small print" title={<>Every rupee, <span className="text-gold">on the record.</span></>} light />
              <p className="mt-6 max-w-lg text-lg text-chalk/75">
                Before you apply, every scholarship shows what it pays each year, who pays each part, and the admin fee — which you pay only if you are selected.
                This one is from today’s list.
              </p>
              <ul className="mt-8 space-y-3">
                {['Tuition, room, food and other costs listed separately', 'Free to apply; admin fee only if you are selected', 'Signed agreements you can download any time'].map((t) => (
                  <li key={t} className="flex items-center gap-3 font-semibold">
                    <span className="grid size-7 shrink-0 place-items-center rounded-full bg-chalk text-accent-600">
                      <Icon name="shield-check" className="size-4" />
                    </span>
                    {t}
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
      <section className="mx-auto max-w-7xl px-4 py-16 sm:px-6 lg:py-20">
        <AppHeading kicker="Our promise" title="Why athletes and parents trust us" />
        <ul className="mt-10 grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
          {RULES.map((r) => (
            <li key={r.title} className="reveal rounded-[22px] bg-chalk p-6 ring-1 ring-ink/[0.07]">
              <span className="grid size-10 place-items-center rounded-xl bg-brand-50 text-brand-600">
                <Icon name="shield-check" className="size-6" />
              </span>
              <h3 className="mt-4 text-lg font-extrabold leading-snug tracking-tight">{r.title}</h3>
              <p className="mt-2 text-ink/65">{r.text}</p>
            </li>
          ))}
        </ul>
      </section>

      {/* ---------------------------------------------------------------- Kit list */}
      <section className="bg-paper-2/60">
        <div className="mx-auto grid grid-cols-1 max-w-7xl gap-12 px-4 py-16 sm:px-6 lg:grid-cols-12 lg:py-20">
          <div className="lg:col-span-5">
            <div className="lg:sticky lg:top-28">
              <AppHeading kicker="After you register" title="Documents you will need later" />
              <p className="mt-6 max-w-md text-lg text-ink/70">
                You do not need these to register. Register first, then upload them from your phone when you are ready. Tick them off as you find them.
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
        <section className="mx-auto max-w-7xl px-4 pt-16 sm:px-6 lg:pt-20">
          <AppHeading kicker="Partner universities" title={`One free profile. ${PARTNER_UNIVERSITIES}+ universities.`}>
            <MoreLink href="/universities">All universities</MoreLink>
          </AppHeading>
          {/* Featured partners first (the API sorts them to the top), up to six. */}
          <ul className="mt-10 grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {universities.slice(0, 6).map((u) => (
              <li key={u.id} className="flex">
                <UniversityCard u={u} />
              </li>
            ))}
          </ul>
        </section>
      )}

      {/* ---------------------------------------------------------------- Guides */}
      <section className="mx-auto max-w-7xl px-4 py-16 sm:px-6 lg:py-20">
        <AppHeading kicker="Guides" title="Free guides for athletes and parents">
          <MoreLink href="/guides">All guides</MoreLink>
        </AppHeading>
        <ul className="mt-10 grid grid-cols-1 gap-4 md:grid-cols-3">
          {GUIDES.slice(0, 3).map((g) => (
            <li key={g.slug}>
              <Link href={`/guides/${g.slug}`} className="group block h-full rounded-[22px] bg-chalk p-6 ring-1 ring-ink/[0.07] transition-transform hover:-translate-y-1">
                <p className="text-xs font-bold uppercase tracking-[0.14em] text-ink/50">
                  {g.category} · {g.minutes} min read
                </p>
                <h3 className="mt-3 text-lg font-extrabold leading-snug transition-colors group-hover:text-brand-600">{g.title}</h3>
                <p className="mt-2 text-sm text-ink/65">{g.description}</p>
              </Link>
            </li>
          ))}
        </ul>
      </section>

      {/* ---------------------------------------------------------------- FAQ */}
      <section className="bg-chalk">
        <div className="mx-auto grid grid-cols-1 max-w-7xl gap-10 px-4 py-16 sm:px-6 lg:grid-cols-12 lg:py-20">
          <div className="lg:col-span-4">
            <AppHeading kicker="FAQ" title="Questions, answered" />
            <p className="mt-6 text-ink/70">
              Still unsure?{' '}
              <Link href="/contact" className="font-bold text-brand-600 hover:text-brand-700">
                Talk to our team
              </Link>
              .
            </p>
          </div>
          <div className="space-y-3 lg:col-span-8">
            {FAQS.map((f) => (
              <details key={f.q} className="faq rounded-2xl bg-paper px-5 ring-1 ring-ink/[0.06]">
                <summary className="flex items-center justify-between gap-6 py-5 text-lg font-bold">
                  {f.q}
                  <span className="plus" aria-hidden />
                </summary>
                <p className="max-w-2xl pb-6 pr-10 text-ink/70">{f.a}</p>
              </details>
            ))}
          </div>
        </div>
      </section>

      {/* ---------------------------------------------------------------- Final call */}
      <section className="mx-auto max-w-7xl px-4 py-16 sm:px-6 lg:py-20">
        <div className="app-hero-flat relative overflow-hidden rounded-[28px] px-6 py-12 text-chalk sm:px-12 lg:py-16">
          <Icon name="trophy-outline" className="absolute -right-6 -top-6 size-56 text-white/[0.06]" />
          <p className="hero-kicker flex items-center gap-3">
            <span className="h-[2px] w-7 bg-gold" aria-hidden />
            1 minute to register
          </p>
          <h2 className="mt-4 max-w-3xl text-[clamp(2rem,4.6vw,3.4rem)] font-extrabold leading-[1.08] tracking-[-0.03em]">
            Your sport can pay for <span className="text-gold">your degree.</span>
          </h2>
          <p className="mt-4 max-w-xl text-lg text-chalk/75">
            One free profile reaches {PARTNER_UNIVERSITIES}+ partner universities. Register with your mobile number. No fees to apply, no passwords.
          </p>
          <div className="mt-8 flex flex-col gap-3 sm:flex-row">
            <a href={cta} className="hero-cta">
              {signedIn ? 'Go to my dashboard' : 'Register free'} <Icon name="arrow-right" className="size-5" />
            </a>
            <a href="#eligibility" className="hero-ghost">
              See my scholarships
            </a>
          </div>
        </div>
      </section>

      {/* Floating sign-up bar on phones, like the app's */}
      {!signedIn && (
        <>
          <a href={SIGNUP_URL} className="mobile-cta md:hidden">
            <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-brand-600 text-white">
              <Icon name="whatsapp" className="size-6" />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block truncate font-extrabold text-ink">Register free in 1 minute</span>
              <span className="block truncate text-xs text-ink/60">Up to 100% scholarship · {PARTNER_UNIVERSITIES}+ universities · Free to apply</span>
            </span>
            <Icon name="arrow-right" className="size-5 shrink-0 text-brand-600" />
          </a>
          <div className="h-24 md:hidden" aria-hidden />
        </>
      )}
    </>
  );
}
