import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { JsonLd } from '@/components/json-ld';
import { ProgramCard, SIGNUP_URL } from '@/components/site';
import { publicApi, type CatalogProgram, type CatalogUniversity } from '@/lib/api';
import { guideUniversity, hiddenGuideSlugs } from '@/lib/guide-gate';
import { guideBySlug, longDate, type Guide } from '@/lib/guides';
import { abs, breadcrumbLd, OG_IMAGE, pageMetadata, SITE_NAME, SITE_URL } from '@/lib/seo';

// Rendered per request: some guides show live scholarships from the catalogue.
export const dynamic = 'force-dynamic';

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const g = guideBySlug((await params).slug);
  if (!g) return { title: 'Guide' };
  // A guide about a university that is not listed yet stays out of search until it is (lib/guide-gate.ts).
  const hidden = (await hiddenGuideSlugs()).has(g.slug);
  return pageMetadata({
    title: g.metaTitle,
    absoluteTitle: true,
    description: g.description,
    path: `/guides/${g.slug}`,
    type: 'article',
    ...(hidden ? { robots: { index: false, follow: true } } : {}),
    openGraph: { publishedTime: g.published, modifiedTime: g.updated, section: g.category },
  });
}

async function liveScholarships(g: Guide): Promise<{ university: CatalogUniversity; programs: CatalogProgram[] } | null> {
  if (!g.liveUniversity) return null;
  const university = guideUniversity(g, (await publicApi<CatalogUniversity[]>('/catalog/universities')) ?? []);
  if (!university) return null;
  const programs = (await publicApi<{ items: CatalogProgram[] }>(`/catalog/programs?university=${encodeURIComponent(university.slug)}&pageSize=12`))?.items ?? [];
  return { university, programs };
}

export default async function GuidePage({ params }: { params: Promise<{ slug: string }> }) {
  const g = guideBySlug((await params).slug);
  if (!g) notFound();
  const [live, hidden] = await Promise.all([liveScholarships(g), hiddenGuideSlugs()]);
  const related = g.related.map(guideBySlug).filter((r): r is Guide => Boolean(r) && !hidden.has(r!.slug));

  return (
    <article className="mx-auto max-w-7xl px-4 pb-28 pt-10 sm:px-6">
      <JsonLd
        data={[
          {
            '@context': 'https://schema.org',
            '@type': 'Article',
            headline: g.title,
            description: g.description,
            image: abs(OG_IMAGE.url),
            datePublished: g.published,
            dateModified: g.updated,
            inLanguage: 'en-IN',
            articleSection: g.category,
            mainEntityOfPage: abs(`/guides/${g.slug}`),
            author: { '@type': 'Organization', name: SITE_NAME, url: SITE_URL },
            publisher: { '@id': `${SITE_URL}/#organization` },
            ...(g.sources ? { citation: g.sources.map((s) => s.url) } : {}),
          },
          {
            '@context': 'https://schema.org',
            '@type': 'FAQPage',
            mainEntity: g.faqs.map((f) => ({ '@type': 'Question', name: f.q, acceptedAnswer: { '@type': 'Answer', text: f.a } })),
          },
          breadcrumbLd([
            { name: 'Home', path: '/' },
            { name: 'Guides', path: '/guides' },
            { name: g.title, path: `/guides/${g.slug}` },
          ]),
        ]}
      />

      <nav aria-label="Breadcrumb" className="eyebrow text-[0.7rem] text-ink/60">
        <Link href="/" className="link-grow">Home</Link>
        <span className="mx-2">/</span>
        <Link href="/guides" className="link-grow">Guides</Link>
      </nav>

      <header className="mt-8 border-b-2 border-ink pb-10">
        <p className="eyebrow text-brand-600">{g.category}</p>
        <h1 className="display mt-3 max-w-5xl text-[clamp(2.5rem,6.5vw,5.5rem)]">{g.title}</h1>
        <p className="eyebrow mt-6 text-[0.7rem] text-ink/55">
          {g.minutes} min read · Updated {longDate(g.updated)} · By the {SITE_NAME} athlete team
        </p>
      </header>

      <div className="mt-10 grid grid-cols-1 gap-14 lg:grid-cols-[minmax(0,1fr)_18rem]">
        <div className="prose-ac max-w-3xl space-y-5 text-[17px] leading-8 text-ink/75">
          <div className="text-lg leading-8 text-ink/85">{g.intro}</div>

          {live && (
            <section aria-labelledby="live-scholarships" className="pt-4">
              <h2 id="live-scholarships">{g.liveUniversity!.heading}</h2>
              {live.programs.length ? (
                <div className="mt-6 grid grid-cols-1 gap-8 sm:grid-cols-2">
                  {live.programs.map((p) => (
                    <ProgramCard key={p.id} p={p} />
                  ))}
                </div>
              ) : (
                <p>No programmes are open right now. Create your profile so you are ready when the next intake opens.</p>
              )}
              <p className="mt-6">
                See the full <Link href={`/universities/${live.university.slug}`}>{live.university.name} profile</Link>.
              </p>
            </section>
          )}

          {g.sections.map((s) => (
            <section key={s.id} aria-labelledby={s.id} className="space-y-5">
              <h2 id={s.id} className="scroll-mt-28">
                {s.heading}
              </h2>
              {s.body}
            </section>
          ))}

          <section aria-labelledby="faq" className="pt-2">
            <h2 id="faq" className="scroll-mt-28">
              Frequently asked questions
            </h2>
            <div className="mt-4 border-t-2 border-ink">
              {g.faqs.map((f) => (
                <details key={f.q} className="faq border-b border-ink/15">
                  <summary className="flex items-center justify-between gap-6 py-5 text-lg font-semibold text-ink">
                    {f.q}
                    <span className="plus" aria-hidden />
                  </summary>
                  <p className="pb-6 pr-10">{f.a}</p>
                </details>
              ))}
            </div>
          </section>

          {g.sources && (
            <section aria-labelledby="sources" className="space-y-5">
              <h2 id="sources" className="scroll-mt-28">
                Official sources
              </h2>
              <p>
                We read these pages on {longDate(g.updated)}. Schemes change every year, so check the official page before you apply. If you spot a mistake,{' '}
                <Link href="/contact">tell us</Link> and we will correct it.
              </p>
              <ul className="[overflow-wrap:anywhere]">
                {g.sources.map((s) => (
                  <li key={s.url}>
                    <a href={s.url} target="_blank" rel="noopener noreferrer">
                      {s.label}
                    </a>
                  </li>
                ))}
              </ul>
            </section>
          )}
        </div>

        <aside className="lg:sticky lg:top-28 lg:self-start">
          <p className="eyebrow text-[0.7rem] text-ink/55">On this page</p>
          <ol className="mt-4 space-y-2.5 border-l-2 border-ink/15 pl-4 text-sm">
            {live && (
              <li>
                <a href="#live-scholarships" className="text-ink/70 hover:text-ink">{g.liveUniversity!.heading}</a>
              </li>
            )}
            {g.sections.map((s) => (
              <li key={s.id}>
                <a href={`#${s.id}`} className="text-ink/70 hover:text-ink">{s.heading}</a>
              </li>
            ))}
            <li>
              <a href="#faq" className="text-ink/70 hover:text-ink">Frequently asked questions</a>
            </li>
            {g.sources && (
              <li>
                <a href="#sources" className="text-ink/70 hover:text-ink">Official sources</a>
              </li>
            )}
          </ol>
          <div className="mt-10 rounded-[8px] bg-paper-2 p-6">
            <p className="font-extrabold text-ink">Apply for free</p>
            <p className="mt-2 text-sm text-ink/70">One athlete profile. Every scholarship you are eligible for. Pay only if you are awarded.</p>
            <a href={SIGNUP_URL} className="btn btn-red btn-sm mt-5 w-full">
              Create profile <span className="arrow">→</span>
            </a>
          </div>
        </aside>
      </div>

      {related.length > 0 && (
        <section aria-labelledby="related" className="mt-20 border-t-2 border-ink pt-10">
          <h2 id="related" className="eyebrow text-brand-600">Keep reading</h2>
          <ul className="mt-6 grid grid-cols-1 gap-8 md:grid-cols-3">
            {related.map((r) => (
              <li key={r.slug}>
                <Link href={`/guides/${r.slug}`} className="group block">
                  <p className="eyebrow text-[0.68rem] text-ink/55">
                    {r.category} · {r.minutes} min read
                  </p>
                  <p className="mt-2 text-xl font-extrabold leading-snug transition-colors group-hover:text-brand-600">{r.title}</p>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}
    </article>
  );
}
