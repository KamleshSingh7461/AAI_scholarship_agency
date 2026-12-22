import type { Metadata } from 'next';
import { JsonLd } from '@/components/json-ld';
import { abs, breadcrumbLd, pageMetadata } from '@/lib/seo';
import Link from 'next/link';
import { SignupButton } from '@/components/signup-sheet';
import { INTAKE, SIGNUP_URL, START_URL } from '@/components/site';
import { UniversityDirectory } from '@/components/university-directory';
import { publicApi, type CatalogStats, type CatalogUniversity } from '@/lib/api';
import { CatalogSwitch } from '@/components/catalog-switch';

export const metadata: Metadata = pageMetadata({
  title: 'Universities with Sports Scholarships in India',
  description: 'Partner universities in India that offer sports scholarships through Alumni Connect India: campus, sports, facilities and the scholarships open now.',
  path: '/universities',
});
// Rendered per request: a page pre-built during the image build (API unreachable) would show empty data after each deploy.
export const dynamic = 'force-dynamic';

export default async function UniversitiesPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const sp = await searchParams;
  const [unis, stats] = await Promise.all([publicApi<CatalogUniversity[]>('/catalog/universities'), publicApi<CatalogStats>('/catalog/stats')]);
  const all = unis ?? [];

  return (
    <div className="mx-auto max-w-7xl px-4 pb-16 pt-8 sm:px-6 sm:pb-28 sm:pt-12">
      <JsonLd
        data={[
          breadcrumbLd([
            { name: 'Home', path: '/' },
            { name: 'Universities', path: '/universities' },
          ]),
          ...(all.length
            ? [
                {
                  '@context': 'https://schema.org',
                  '@type': 'ItemList',
                  name: 'Universities offering sports scholarships',
                  itemListElement: all.map((u, i) => ({ '@type': 'ListItem', position: i + 1, url: abs(`/universities/${u.slug}`), name: u.name })),
                },
              ]
            : []),
        ]}
      />
      {/* ---------------------------------------------------------------- Header */}
      <CatalogSwitch active="universities" open={stats?.openPrograms} universities={all.length} />
      <div className="grid grid-cols-1 gap-8 border-b-2 border-ink pb-8 sm:pb-12 lg:grid-cols-12 lg:items-end">
        <div className="lg:col-span-7">
          <p className="eyebrow text-brand-600">Partner universities · {INTAKE} intake</p>
          <h1 className="display mt-3 text-[clamp(2.8rem,8vw,6.5rem)] leading-[0.9]">
            {all.length ? `${all.length} universities.` : 'Universities.'}
            <span className="block text-brand-600">One free application.</span>
          </h1>
          <p className="mt-5 max-w-xl text-lg text-ink/70">
            Universities across India that offer athletic scholarships through Alumni Connect India. Pick one, apply free, and our team puts your profile in front of
            them.
          </p>
        </div>
        <dl className="grid grid-cols-3 gap-px overflow-hidden rounded-2xl bg-ink/10 lg:col-span-5">
          {[
            [all.length ? String(all.length) : '—', 'Partner universities'],
            ['₹0', 'To apply'],
            ['100%', 'Fees, at the most'],
          ].map(([v, l]) => (
            <div key={l} className="flex flex-col-reverse bg-chalk p-4 sm:p-5">
              <dt className="mt-1 text-xs font-semibold text-ink/60 sm:text-sm">{l}</dt>
              <dd className="display text-3xl sm:text-5xl">{v}</dd>
            </div>
          ))}
        </dl>
      </div>

      {all.length === 0 ? (
        // Nothing listed yet: say so plainly and give the visitor something to do, instead of "No universities found".
        <div className="mx-auto mt-10 max-w-xl rounded-2xl border border-ink/15 bg-paper-2/60 p-6 text-center sm:mt-14 sm:p-10">
          <p className="eyebrow text-brand-600">Registering for {INTAKE}</p>
          <p className="mt-3 text-2xl font-extrabold leading-tight tracking-tight sm:text-3xl">Our partner universities are being added here</p>
          <p className="mt-3 text-ink/70">
            Each university appears with its campus, sports and scholarships once its {INTAKE} places are confirmed. Register free now and we tell you on
            WhatsApp the day one opens for your sport.
          </p>
          <div className="mt-6 flex flex-col justify-center gap-3 sm:flex-row">
            <SignupButton href={SIGNUP_URL} track="universities: empty" className="inline-flex h-12 items-center justify-center rounded-xl bg-brand-600 px-6 font-bold text-white hover:bg-brand-700">
              Register free
            </SignupButton>
            <Link href={START_URL} className="inline-flex h-12 items-center justify-center rounded-xl border border-ink/25 px-6 font-bold hover:border-ink">
              Check my sport in 30 seconds
            </Link>
          </div>
        </div>
      ) : (
        <div className="mt-2">
          <UniversityDirectory all={all} q={sp.q ?? ''} sport={sp.sport ?? ''} />
        </div>
      )}

      {/* ---------------------------------------------------------------- How applying works */}
      <section aria-labelledby="how" className="mt-16 rounded-3xl bg-ink p-6 text-paper sm:mt-24 sm:p-10">
        <p className="eyebrow text-[0.7rem] text-brand-400">How it works</p>
        <h2 id="how" className="display mt-2 text-[clamp(2rem,5vw,3.75rem)] leading-[0.95]">From your profile to their campus</h2>
        <ol className="mt-8 grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-4">
          {[
            ['Apply here', 'Choose a university and send one short form. Free.'],
            ['We check you', 'Our team verifies your ID and sports record.'],
            ['They decide', 'We send your profile. The university picks.'],
            ['Sign and start', 'Accept the offer and sign online.'],
          ].map(([t, d], i) => (
            <li key={t} className="border-t-2 border-paper/25 pt-4">
              <p className="display text-4xl text-paper/50">0{i + 1}</p>
              <p className="mt-1 text-lg font-extrabold">{t}</p>
              <p className="mt-1 text-paper/70">{d}</p>
            </li>
          ))}
        </ol>
      </section>

      {/* ---------------------------------------------------------------- Closing */}
      <section className="mt-6 flex flex-wrap items-center justify-between gap-6 rounded-3xl bg-brand-600 p-6 text-chalk sm:p-10">
        <div className="max-w-xl">
          <h2 className="display text-[clamp(1.9rem,4vw,3rem)] leading-[0.95]">Not sure which one fits?</h2>
          <p className="mt-2 text-chalk/85">Answer four questions and see which universities take your sport, level and age.</p>
          <p className="mt-2 text-sm text-chalk/85">
            Comparing government schemes too? Read{' '}
            <Link href="/guides/sports-scholarships-in-india" className="font-bold underline underline-offset-2">
              sports scholarships in India: the main schemes compared
            </Link>
            .
          </p>
        </div>
        <div className="flex flex-col gap-3 sm:flex-row">
          <Link href={START_URL} className="inline-flex h-12 items-center justify-center rounded-xl bg-chalk px-6 font-bold text-brand-700 hover:bg-white">
            Find my match
          </Link>
          <SignupButton href={SIGNUP_URL} track="universities: closing" className="inline-flex h-12 items-center justify-center rounded-xl border border-chalk/50 px-6 font-bold text-chalk hover:border-chalk">
            Register free
          </SignupButton>
        </div>
      </section>
    </div>
  );
}
