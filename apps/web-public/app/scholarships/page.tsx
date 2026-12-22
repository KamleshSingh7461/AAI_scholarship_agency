import type { Metadata } from 'next';
import { CatalogSwitch } from '@/components/catalog-switch';
import { JsonLd } from '@/components/json-ld';
import { GuideLinks } from '@/components/guide-links';
import { abs, breadcrumbLd, pageMetadata } from '@/lib/seo';
import Link from 'next/link';
import { ProgramCard, SIGNUP_URL } from '@/components/site';
import { UniversityCard } from '@/components/university-card';
import { publicApi, type CatalogProgram, type CatalogStats, type CatalogUniversity } from '@/lib/api';

/** The title says "open now" only while something is open; between intakes it invites athletes to register instead. */
export async function generateMetadata(): Promise<Metadata> {
  const stats = await publicApi<CatalogStats>('/catalog/stats');
  const noneOpen = stats !== null && stats.openPrograms === 0;
  return pageMetadata({
    title: noneOpen ? 'University Sports Scholarships: Next Intake' : 'Sports Scholarships Open Now',
    description: noneOpen
      ? 'University sports scholarships in India through Alumni Connect India. No programme is open today: register free for the next intake, and see other schemes.'
      : 'Open sports scholarships for athletes at partner universities in India: tuition waiver, hostel and food cover, eligible sports and closing dates. Free to apply.',
    path: '/scholarships',
  });
}
export const dynamic = 'force-dynamic';

const field = 'h-12 w-full rounded-[4px] border border-ink/25 bg-chalk px-4 text-[15px] outline-none transition-colors focus:border-ink';

export default async function ScholarshipsPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const sp = await searchParams;
  const qs = new URLSearchParams();
  for (const k of ['q', 'sport', 'durationYears', 'page']) if (sp[k]) qs.set(k, sp[k]!);
  qs.set('pageSize', '12');
  const [data, stats, universities] = await Promise.all([
    publicApi<{ items: CatalogProgram[]; total: number; page: number; totalPages: number }>(`/catalog/programs?${qs}`),
    publicApi<CatalogStats>('/catalog/stats'),
    publicApi<CatalogUniversity[]>('/catalog/universities'),
  ]);
  const direct = (universities ?? []).filter((u) => u.openPrograms === 0);
  const page = data?.page ?? 1;
  const filtered = Boolean(sp.q || sp.sport || sp.durationYears);
  const link = (p: number) => {
    const n = new URLSearchParams(qs);
    n.set('page', String(p));
    n.delete('pageSize');
    return `/scholarships?${n}`;
  };

  return (
    <div className="mx-auto max-w-7xl px-4 pb-16 pt-8 sm:px-6 sm:pb-28 sm:pt-12">
      <JsonLd
        data={[
          breadcrumbLd([
            { name: 'Home', path: '/' },
            { name: 'Scholarships', path: '/scholarships' },
          ]),
          ...(data?.items.length
            ? [
                {
                  '@context': 'https://schema.org',
                  '@type': 'ItemList',
                  name: 'Sports scholarships open now',
                  itemListElement: data.items.map((p, i) => ({ '@type': 'ListItem', position: i + 1, url: abs(`/scholarships/${p.slug}`), name: p.name })),
                },
              ]
            : []),
        ]}
      />
      <CatalogSwitch active="scholarships" open={stats?.openPrograms} universities={universities?.length} />
      <div className="grid grid-cols-1 gap-3 border-b-2 border-ink pb-6 sm:gap-6 sm:pb-10 lg:grid-cols-12 lg:items-end">
        <div className="lg:col-span-8">
          <p className="eyebrow text-brand-600">Catalogue</p>
          <h1 className="display mt-3 text-[clamp(2.6rem,9vw,7.5rem)]">Sports scholarships</h1>
        </div>
        <p className="text-ink/70 lg:col-span-4">
          Each scholarship shows what it pays every year, in rupees. Applying is free. You pay the admin fee only if a university selects you.
        </p>
      </div>

      <form className="mt-6 grid grid-cols-2 gap-2.5 sm:mt-8 sm:gap-3 md:grid-cols-[minmax(0,1fr)_13rem_11rem_auto]" action="/scholarships" role="search">
        <label className="col-span-2 md:col-span-1">
          <span className="sr-only">Search university or program</span>
          <input name="q" defaultValue={sp.q} placeholder="Search university or program" className={field} />
        </label>
        <label>
          <span className="sr-only">Sport</span>
          <select name="sport" defaultValue={sp.sport ?? ''} className={field}>
            <option value="">All sports</option>
            {stats?.sports.map((s) => (
              <option key={s}>{s}</option>
            ))}
          </select>
        </label>
        <label>
          <span className="sr-only">Length</span>
          <select name="durationYears" defaultValue={sp.durationYears ?? ''} className={field}>
            <option value="">Any length</option>
            <option value="4">4-year</option>
            <option value="3">3-year</option>
            <option value="2">2-year</option>
          </select>
        </label>
        <button className="btn btn-ink col-span-2 h-12 md:col-span-1">Search</button>
      </form>

      {!data ? (
        <div className="mt-12 rounded-[6px] border-2 border-ink p-8">
          <p className="eyebrow text-brand-600">Timeout called</p>
          <p className="mt-2 text-xl font-semibold">Scholarships are temporarily unavailable.</p>
          <p className="mt-1 text-ink/65">Please try again in a minute.</p>
        </div>
      ) : data.items.length === 0 ? (
        <div className="mt-12 rounded-[10px] border-2 border-dashed border-ink/25 p-10 text-center">
          <p className="display text-6xl text-ink/20">{filtered ? 'No match' : 'Between intakes'}</p>
          <p className="mt-4 text-ink/65">
            {filtered
              ? 'No scholarships match your search.'
              : direct.length
                ? 'No scholarship is listed today. You can already apply to our partner universities below.'
                : 'No partner university programme is open today. Register free so you can apply when the next one opens, and check the other schemes below.'}
          </p>
          {filtered ? (
            <Link href="/scholarships" className="link-underline mt-4 inline-block font-semibold">
              Clear filters
            </Link>
          ) : (
            <a href={SIGNUP_URL} className="btn btn-ink mt-6 inline-flex">
              Register free <span className="arrow">→</span>
            </a>
          )}
        </div>
      ) : (
        <>
          <div className="eyebrow mt-10 flex items-center justify-between text-ink/60">
            <p>
              {data.total} scholarship{data.total === 1 ? '' : 's'}
            </p>
            {filtered && (
              <Link href="/scholarships" className="link-grow text-ink">
                Clear filters
              </Link>
            )}
          </div>
          <div className="mt-6 grid grid-cols-1 gap-x-8 gap-y-12 md:grid-cols-2 lg:grid-cols-3">
            {data.items.map((p) => (
              <ProgramCard key={p.id} p={p} />
            ))}
          </div>
          {data.totalPages > 1 && (
            <nav className="eyebrow mt-16 flex items-center justify-center gap-6" aria-label="Pagination">
              {page > 1 && (
                <Link href={link(page - 1)} className="btn btn-sm border border-ink">
                  ← Previous
                </Link>
              )}
              <span className="text-ink/60">
                Page {page} of {data.totalPages}
              </span>
              {page < data.totalPages && (
                <Link href={link(page + 1)} className="btn btn-sm btn-ink">
                  Next →
                </Link>
              )}
            </nav>
          )}
        </>
      )}

      {!filtered && page === 1 && direct.length > 0 && (
        <section aria-labelledby="apply-universities" className="mt-16 border-t-2 border-ink pt-8">
          <h2 id="apply-universities" className="display text-[clamp(2rem,5vw,3.5rem)]">
            Apply to a university
          </h2>
          <p className="mt-3 max-w-2xl text-ink/70">
            These partner universities have no scholarship listed here yet. Apply and our team checks your profile and contacts you about what is possible. This does not confirm a
            scholarship or a seat.
          </p>
          <ul className="mt-8 grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {direct.slice(0, 9).map((u) => (
              <li key={u.id} className="flex">
                <UniversityCard u={u} />
              </li>
            ))}
          </ul>
          {direct.length > 9 && (
            <Link href="/universities" className="btn btn-ink mt-8 inline-flex">
              See all universities <span className="arrow">→</span>
            </Link>
          )}
        </section>
      )}

      <GuideLinks
        className="mt-12"
        title="Other sports scholarships in India"
        slugs={['sports-scholarships-in-india', 'sports-scholarships-by-state', 'sports-scholarships-by-sport', 'sports-scholarship-eligibility']}
      />
    </div>
  );
}
