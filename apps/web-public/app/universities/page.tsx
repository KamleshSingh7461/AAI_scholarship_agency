import { OG_IMAGE } from '@/lib/seo';
import type { Metadata } from 'next';
import Link from 'next/link';
import { UniversityCard } from '@/components/university-card';
import { publicApi, type CatalogUniversity } from '@/lib/api';

export const metadata: Metadata = {
  title: 'Partner Universities Offering Sports Scholarships',
  description: 'Universities in India offering athletic scholarships through Alumni Connect India — campus details, sports facilities and open scholarships.',
  alternates: { canonical: '/universities' },
  openGraph: { title: 'Partner Universities Offering Sports Scholarships', description: 'Universities in India offering athletic scholarships through Alumni Connect India — campus details, sports facilities and open scholarships.', url: '/universities', images: [OG_IMAGE] },
};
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

      {list.length === 0 ? (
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
