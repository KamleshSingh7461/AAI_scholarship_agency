import type { Metadata } from 'next';
import Link from 'next/link';
import { JsonLd } from '@/components/json-ld';
import { SIGNUP_URL } from '@/components/site';
import { hiddenGuideSlugs } from '@/lib/guide-gate';
import { GUIDES } from '@/lib/guides';
import { abs, breadcrumbLd, pageMetadata } from '@/lib/seo';

const title = 'Sports Scholarship Guides for Student-Athletes in India';
const description =
  'Free guides for Indian student-athletes and parents: how to get a sports scholarship, sports quota admission, documents checklist, sports certificate levels and building a winning athlete profile.';

export const metadata: Metadata = pageMetadata({
  title,
  description,
  path: '/guides',
});

export default async function GuidesPage() {
  // A guide about a university that is not listed yet stays off the list (lib/guide-gate.ts).
  const hidden = await hiddenGuideSlugs();
  const guides = GUIDES.filter((g) => !hidden.has(g.slug));
  return (
    <div className="mx-auto max-w-7xl px-4 pb-16 pt-8 sm:px-6 sm:pb-28 sm:pt-12">
      <JsonLd
        data={[
          {
            '@context': 'https://schema.org',
            '@type': 'CollectionPage',
            name: title,
            description,
            url: abs('/guides'),
            mainEntity: {
              '@type': 'ItemList',
              itemListElement: guides.map((g, i) => ({ '@type': 'ListItem', position: i + 1, url: abs(`/guides/${g.slug}`), name: g.title })),
            },
          },
          breadcrumbLd([
            { name: 'Home', path: '/' },
            { name: 'Guides', path: '/guides' },
          ]),
        ]}
      />
      <header className="border-b-2 border-ink pb-10">
        <p className="eyebrow text-brand-600">Guides</p>
        <h1 className="display mt-3 max-w-5xl text-[clamp(3rem,8vw,6.5rem)]">Scholarship guides for athletes</h1>
        <p className="mt-6 max-w-2xl text-lg leading-relaxed text-ink/70">
          Plain-English guides to sports scholarships, sports quota admission and applying to universities in India — for athletes and their parents.
        </p>
      </header>

      <ul className="mt-4 grid grid-cols-1 md:grid-cols-2">
        {guides.map((g, i) => (
          <li key={g.slug} className={`border-b border-ink/15 ${i % 2 === 0 ? 'md:border-r md:pr-10' : 'md:pl-10'}`}>
            <Link href={`/guides/${g.slug}`} className="group block py-10">
              <p className="eyebrow text-[0.7rem] text-ink/55">
                {g.category} · {g.minutes} min read
              </p>
              <h2 className="mt-3 text-2xl font-extrabold leading-snug tracking-tight transition-colors group-hover:text-brand-600 sm:text-3xl">{g.title}</h2>
              <p className="mt-3 text-ink/70">{g.description}</p>
              <p className="eyebrow mt-5 text-[0.7rem] font-semibold text-ink">
                Read guide <span className="arrow">→</span>
              </p>
            </Link>
          </li>
        ))}
      </ul>

      <div className="mt-16 grid grid-cols-1 items-center gap-6 rounded-[8px] bg-ink p-8 text-paper sm:p-10 md:grid-cols-[1fr_auto]">
        <div>
          <p className="text-2xl font-extrabold">Ready to apply?</p>
          <p className="mt-2 text-paper/70">Create your free athlete profile and apply to every scholarship you are eligible for.</p>
        </div>
        <a href={SIGNUP_URL} className="btn btn-paper">
          Create athlete profile <span className="arrow">→</span>
        </a>
      </div>
    </div>
  );
}
