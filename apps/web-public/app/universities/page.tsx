import type { Metadata } from 'next';
import { JsonLd } from '@/components/json-ld';
import { abs, breadcrumbLd, pageMetadata } from '@/lib/seo';
import Link from 'next/link';
import { SignupButton } from '@/components/signup-sheet';
import { INTAKE, SIGNUP_URL, START_URL } from '@/components/site';
import { UniversityCard } from '@/components/university-card';
import { publicApi, type CatalogUniversity } from '@/lib/api';

export const metadata: Metadata = pageMetadata({
  title: 'Universities with Sports Scholarships in India',
  description: 'Partner universities in India that offer sports scholarships through Alumni Connect India: campus, sports, facilities and the scholarships open now.',
  path: '/universities',
});
// Rendered per request: a page pre-built during the image build (API unreachable) would show empty data after each deploy.
export const dynamic = 'force-dynamic';

const field = 'h-12 w-full rounded-[4px] border border-ink/25 bg-chalk px-4 text-[15px] outline-none transition-colors focus:border-ink';

export default async function UniversitiesPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const sp = await searchParams;
  const all = (await publicApi<CatalogUniversity[]>('/catalog/universities')) ?? [];
  const q = (sp.q ?? '').trim().toLowerCase();
  const sport = sp.sport ?? '';
  const list = all.filter(
    (u) =>
      (!q || [u.name, u.shortName, u.city, u.state].some((v) => v?.toLowerCase().includes(q))) &&
      (!sport || u.sportsOffered.some((s) => s.toLowerCase() === sport.toLowerCase())),
  );
  const sports = [...new Set(all.flatMap((u) => u.sportsOffered))].sort();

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
      <div className="grid grid-cols-1 gap-3 border-b-2 border-ink pb-6 sm:gap-6 sm:pb-10 lg:grid-cols-12 lg:items-end">
        <div className="lg:col-span-8">
          <p className="eyebrow text-brand-600">Partners</p>
          <h1 className="display mt-3 text-[clamp(2.6rem,9vw,7.5rem)]">Universities</h1>
        </div>
        <p className="text-ink/70 lg:col-span-4">
          Universities that offer athletic scholarships through Alumni Connect India. Open a university to see its campus, sports facilities and the scholarships
          it offers.
        </p>
      </div>

      {all.length > 0 && (
      <form className="mt-6 grid grid-cols-[minmax(0,1fr)_auto] gap-2.5 sm:mt-8 sm:gap-3 md:grid-cols-[minmax(0,1fr)_14rem_auto]" action="/universities" role="search">
        <label className="col-span-2 md:col-span-1">
          <span className="sr-only">Search by name or city</span>
          <input name="q" defaultValue={sp.q} placeholder="Search by name or city" className={field} />
        </label>
        <label>
          <span className="sr-only">Sport</span>
          <select name="sport" defaultValue={sport} className={field}>
            <option value="">All sports</option>
            {sports.map((s) => (
              <option key={s}>{s}</option>
            ))}
          </select>
        </label>
        <button className="btn btn-ink h-12">Search</button>
      </form>
      )}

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
      ) : list.length === 0 ? (
        <div className="mt-16 text-center">
          <p className="display text-4xl">No universities found</p>
          {(q || sport) && (
            <Link href="/universities" className="link-underline mt-4 inline-block font-semibold">
              Show all universities
            </Link>
          )}
        </div>
      ) : (
        <>
          <p className="eyebrow mt-10 text-ink/55">
            {list.length} {list.length === 1 ? 'university' : 'universities'}
          </p>
          <ul className="mt-5 grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {list.map((u) => (
              <li key={u.id} className="flex">
                <UniversityCard u={u} />
              </li>
            ))}
          </ul>
        </>
      )}
    </div>
  );
}
