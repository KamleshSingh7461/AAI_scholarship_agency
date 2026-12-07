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
import { GUIDES } from '@/lib/guides';
import { athleteSignedIn, inr, publicApi, type CatalogProgram, type CatalogStats, type CatalogUniversity } from '@/lib/api';

/** Homepage banner when no university has a cover photo (public/hero-campus.jpg). */
const DEFAULT_HERO_IMAGE = '/hero-campus.jpg';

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
  const heroUni = universities?.find((u) => u.featured && u.coverImageUrl) ?? universities?.find((u) => u.coverImageUrl);
  // A university's cover photo when one has it, else the site's own campus photo, so the banner never goes blank.
  const heroImage = heroUni?.coverImageUrl ?? DEFAULT_HERO_IMAGE;
  const heroStats: [string, string][] = [
    [`${PARTNER_UNIVERSITIES}+`, 'Partner universities'],
    [stats ? String(stats.openPrograms) : '–', 'Open now'],
    [stats ? String(stats.seatsLeft) : '–', 'Seats left'],
    [stats ? inr(stats.availableValueInr, true) : '–', 'On offer'],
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
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={heroImage} alt="" className="app-hero-photo absolute inset-0 h-full w-full object-cover" fetchPriority="high" />
        <div className="app-hero-shade absolute inset-0" aria-hidden />
        <div className="relative mx-auto grid max-w-7xl grid-cols-1 gap-12 px-4 pb-20 pt-10 sm:px-6 lg:grid-cols-12 lg:items-center lg:pb-28 lg:pt-16">
          <div className="lg:col-span-7">
            <HomeHero
              sports={sports}
              programs={eligibility}
              stats={heroStats}
              ctaUrl={cta}
              ctaLabel={signedIn ? 'Go to my dashboard' : 'Create free profile'}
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
            <Tile href="/scholarships" icon="trophy-outline" value={stats ? String(stats.openPrograms) : undefined} title="Scholarships" sub="open now" from="#d0262e" to="#7f1218" />
            <Tile href="/universities" icon="school" value={`${PARTNER_UNIVERSITIES}+`} title="Universities" sub="partners across India" from="#4c1d95" to="#1e2540" />
            <Tile href={cta} icon="whatsapp" title={signedIn ? 'My dashboard' : 'Create profile'} sub="Mobile + one-time code" from="#16913c" to="#0b5e2a" />
            <Tile href="/pricing" icon="currency-inr" title="Free to apply" sub="Pay only after approval" from="#e08a00" to="#b4400b" />
          </div>
        </section>

        <section className="mx-auto max-w-7xl px-4 py-16 sm:px-6 lg:py-20">
          <AppHeading kicker="Open now" title="Scholarships you can apply for" sub="Real seats at partner universities, with the full value shown up front.">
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
                <p className="text-xl font-extrabold">New scholarships are being added.</p>
                <p className="mt-1 text-ink/65">Create your profile now so you are ready to apply the day they open.</p>
              </div>
              <a href={SIGNUP_URL} className="inline-flex h-12 items-center gap-2 rounded-xl bg-brand-600 px-5 font-bold text-white hover:bg-brand-700">
                Create free profile <Icon name="arrow-right" className="size-5" />
              </a>
            </div>
          )}
        </section>
      </div>

      {/* ---------------------------------------------------------------- How it works */}
      <section id="how-it-works" className="bg-chalk">
        <div className="mx-auto max-w-7xl px-4 py-16 sm:px-6 lg:py-20">
          <AppHeading kicker="How it works" title="From your phone to campus in five steps" sub="Everything happens online. The portal always tells you what comes next." />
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
                Before you apply, each scholarship shows what it covers every year, who pays for each part, and the admin fee you pay only if you are awarded.
                This one is straight from today’s catalogue.
              </p>
              <ul className="mt-8 space-y-3">
                {['Tuition, room, food and other costs listed separately', 'Free to apply; admin fee only if you are awarded', 'Signed agreements you can download any time'].map((t) => (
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
        <AppHeading kicker="Our promise" title="Six rules we play by" />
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
              <AppHeading kicker="Before you start" title="Keep these documents ready" />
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
        <section className="mx-auto max-w-7xl px-4 pt-16 sm:px-6 lg:pt-20">
          <AppHeading kicker="Partner universities" title={`${PARTNER_UNIVERSITIES}+ universities, one profile`}>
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
        <AppHeading kicker="Guides" title="Know the game off the field">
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
                Talk to our athlete support team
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
            15 minutes to start
          </p>
          <h2 className="mt-4 max-w-3xl text-[clamp(2rem,4.6vw,3.4rem)] font-extrabold leading-[1.08] tracking-[-0.03em]">
            Your sport can pay for <span className="text-gold">your degree.</span>
          </h2>
          <p className="mt-4 max-w-xl text-lg text-chalk/75">
            One free athlete profile, {PARTNER_UNIVERSITIES}+ partner universities. Log in with a WhatsApp or SMS code — no passwords.
          </p>
          <div className="mt-8 flex flex-col gap-3 sm:flex-row">
            <a href={cta} className="hero-cta">
              {signedIn ? 'Go to my dashboard' : 'Create free profile'} <Icon name="arrow-right" className="size-5" />
            </a>
            <a href="#eligibility" className="hero-ghost">
              Check eligibility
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
              <span className="block truncate font-extrabold text-ink">Create your free athlete profile</span>
              <span className="block truncate text-xs text-ink/60">Up to 100% scholarship · {PARTNER_UNIVERSITIES}+ universities</span>
            </span>
            <Icon name="arrow-right" className="size-5 shrink-0 text-brand-600" />
          </a>
          <div className="h-24 md:hidden" aria-hidden />
        </>
      )}
    </>
  );
}
