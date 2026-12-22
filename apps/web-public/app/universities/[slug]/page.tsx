import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { INTAKE, ProgramCard } from '@/components/site';
import { UniversityLogo } from '@/components/university-card';
import { applyUrl, publicApi, type CatalogProgram, type UniversityProfile } from '@/lib/api';
import { JsonLd } from '@/components/json-ld';
import { GuideLinks } from '@/components/guide-links';
import { abs, breadcrumbLd, pageMetadata } from '@/lib/seo';

// Rendered per request: a page pre-built during the image build (API unreachable) would show empty data after each deploy.
export const dynamic = 'force-dynamic';

const getUniversity = (slug: string) => publicApi<UniversityProfile>(`/catalog/universities/${encodeURIComponent(slug)}`);

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const u = await getUniversity((await params).slug);
  if (!u) return { title: 'University' };
  const place = [u.city, u.state].filter(Boolean).join(', ');
  const short = u.shortName && !u.name.toLowerCase().includes(u.shortName.toLowerCase()) ? ` (${u.shortName})` : '';
  const title = `${u.name}${short} Sports Scholarships${place ? ` — ${place}` : ''}`;
  const sports = u.sportsOffered.length ? ` for ${u.sportsOffered.slice(0, 5).join(', ')}${u.sportsOffered.length > 5 ? ' and more' : ''}` : '';
  // Only what the catalogue shows: open programmes when there are some, else an invitation to register for the next intake.
  const description =
    u.openPrograms > 0
      ? `Sports scholarships at ${u.name}${place ? `, ${place}` : ''}: ${u.openPrograms} open programme${u.openPrograms === 1 ? '' : 's'}${sports}. ` +
        'See tuition waiver, eligibility and closing dates, and apply free through Alumni Connect India.'
      : `Sports scholarships at ${u.name}${place ? `, ${place}` : ''}${sports}: campus, sports and scholarship details. ` +
        'Build a free athlete card to be considered for the next intake.';
  const image = u.coverImageUrl ?? u.logoUrl;
  return pageMetadata({
    title,
    description,
    path: `/universities/${u.slug}`,
    ...(image ? { images: [{ url: abs(image), alt: `${u.name} campus` }] } : {}),
  });
}

function universityLd(u: UniversityProfile, programs: CatalogProgram[]) {
  return {
    '@context': 'https://schema.org',
    '@type': 'CollegeOrUniversity',
    name: u.name,
    ...(u.shortName ? { alternateName: u.shortName } : {}),
    url: abs(`/universities/${u.slug}`),
    ...(u.website ? { sameAs: [u.website.startsWith('http') ? u.website : `https://${u.website}`, ...Object.values(u.socialLinks ?? {}).filter(Boolean)] } : {}),
    ...(u.description ? { description: u.description.slice(0, 500) } : {}),
    ...(u.logoUrl ? { logo: abs(u.logoUrl) } : {}),
    ...(u.coverImageUrl ? { image: abs(u.coverImageUrl) } : {}),
    ...(u.establishedYear ? { foundingDate: String(u.establishedYear) } : {}),
    address: {
      '@type': 'PostalAddress',
      ...(u.address ? { streetAddress: u.address } : {}),
      ...(u.city ? { addressLocality: u.city } : {}),
      ...(u.state ? { addressRegion: u.state } : {}),
      addressCountry: 'IN',
    },
    ...(programs.length
      ? {
          hasOfferCatalog: {
            '@type': 'OfferCatalog',
            name: `Sports scholarships at ${u.name}`,
            itemListElement: programs.map((p) => ({ '@type': 'Offer', name: p.name, url: abs(`/scholarships/${p.slug}`) })),
          },
        }
      : {}),
  };
}

const SOCIAL_LABEL: Record<string, string> = { instagram: 'Instagram', facebook: 'Facebook', youtube: 'YouTube', linkedin: 'LinkedIn', x: 'X' };

function Fact({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex items-baseline justify-between gap-6 border-b border-dashed border-ink/15 py-3 last:border-0">
      <dt className="eyebrow text-[0.66rem] text-ink/55">{label}</dt>
      <dd className="min-w-0 text-right font-semibold [overflow-wrap:anywhere]">{children}</dd>
    </div>
  );
}

export default async function UniversityProfilePage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const u = await getUniversity(slug);
  if (!u) notFound();
  const programs = (await publicApi<{ items: CatalogProgram[] }>(`/catalog/programs?university=${encodeURIComponent(u.slug)}&pageSize=24`))?.items ?? [];
  const place = [u.city, u.state].filter(Boolean).join(', ');
  const social = Object.entries(u.socialLinks ?? {}).filter(([, v]) => v);
  const website = u.website ? u.website.replace(/^https?:\/\//, '').replace(/\/$/, '') : null;

  return (
    <div className="pb-28">
      <JsonLd
        data={[
          universityLd(u, programs),
          breadcrumbLd([
            { name: 'Home', path: '/' },
            { name: 'Universities', path: '/universities' },
            { name: u.name, path: `/universities/${u.slug}` },
          ]),
        ]}
      />
      {u.coverImageUrl ? (
        <>
          {/* ---------------------------------------------------------------- Cover photo */}
          <section className="relative h-[clamp(14rem,34vw,26rem)] bg-ink">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={u.coverImageUrl} alt={`${u.name} campus`} className="h-full w-full object-cover" />
            <div className="absolute inset-0 bg-gradient-to-t from-ink/70 via-ink/10 to-transparent" aria-hidden />
            <div className="absolute left-0 right-0 top-0 mx-auto max-w-7xl px-4 pt-5 sm:px-6">
              <Link href="/universities" className="eyebrow inline-block rounded-[3px] bg-paper/90 px-3 py-1.5 text-[0.66rem] text-ink hover:bg-paper">
                ← All universities
              </Link>
            </div>
          </section>
          <div className="mx-auto max-w-7xl px-4 sm:px-6">
            {/* Only the logo overlaps the cover photo; the name stays on the page background so it is readable on any photo. */}
            <div className="relative flex flex-col gap-6 sm:flex-row sm:items-end">
              <UniversityLogo u={u} className="-mt-16 size-32 shrink-0 shadow-xl sm:-mt-20 sm:size-40" />
              <div className="min-w-0 pb-1 pt-2 sm:pt-6">
                <h1 className="display text-[clamp(2.5rem,6vw,4.75rem)]">{u.name}</h1>
                {u.tagline && <p className="mt-2 text-lg text-ink/70">{u.tagline}</p>}
                <p className="eyebrow mt-3 text-[0.7rem] text-ink/55">{[place || u.country, u.establishedYear ? `Est. ${u.establishedYear}` : null].filter(Boolean).join(' · ')}</p>
              </div>
            </div>
          </div>
        </>
      ) : (
        /* ---------------------------------------------------------------- No photo: a compact header that looks finished */
        <section className="border-b border-ink/10 bg-paper-2/60">
          <div className="mx-auto max-w-7xl px-4 pb-10 pt-6 sm:px-6 sm:pb-14 sm:pt-8">
            <Link href="/universities" className="eyebrow inline-flex items-center gap-2 text-[0.66rem] text-ink/60 hover:text-ink">
              ← All universities
            </Link>
            <div className="mt-6 flex flex-col gap-6 sm:flex-row sm:items-center sm:gap-8">
              <UniversityLogo u={u} className="size-24 text-3xl sm:size-28 sm:text-4xl" />
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap gap-1.5">
                  {u.featured && <span className="eyebrow rounded-[3px] bg-brand-600 px-2 py-1 text-[0.6rem] text-white">Featured partner</span>}
                  <span className="eyebrow rounded-[3px] bg-ink/[0.07] px-2 py-1 text-[0.6rem] text-ink/70">Partner university</span>
                  <span className="eyebrow rounded-[3px] bg-ink/[0.07] px-2 py-1 text-[0.6rem] text-ink/70">{INTAKE} intake</span>
                </div>
                <h1 className="display mt-3 text-[clamp(2.4rem,6vw,4.5rem)] leading-[0.92]">{u.name}</h1>
                {u.tagline && <p className="mt-2 text-lg text-ink/70">{u.tagline}</p>}
                <p className="eyebrow mt-3 text-[0.7rem] text-ink/55">{[place || u.country, u.establishedYear ? `Est. ${u.establishedYear}` : null].filter(Boolean).join(' · ')}</p>
              </div>
              {programs.length === 0 && (
                <a href={applyUrl(u.slug)} className="btn btn-red h-12 self-start sm:self-center" data-track="university header: apply">
                  Apply here <span className="arrow">→</span>
                </a>
              )}
            </div>
          </div>
        </section>
      )}

      <div className="mx-auto max-w-7xl px-4 sm:px-6">
        <div className="mt-12 grid grid-cols-1 gap-12 lg:grid-cols-[minmax(0,1fr)_22rem]">
          <div className="min-w-0 space-y-14">
            {u.description && (
              <section>
                <h2 className="eyebrow text-brand-600">About</h2>
                <p className="mt-4 max-w-3xl whitespace-pre-line text-lg leading-relaxed text-ink/80">{u.description}</p>
              </section>
            )}

            {u.highlights.length > 0 && (
              <section>
                <h2 className="eyebrow text-brand-600">Highlights</h2>
                <ul className="square-list mt-5 grid grid-cols-1 gap-x-10 gap-y-3 sm:grid-cols-2">
                  {u.highlights.map((h) => (
                    <li key={h}>{h}</li>
                  ))}
                </ul>
              </section>
            )}

            {(u.sportsOffered.length > 0 || u.facilities.length > 0) && (
              <section className="grid grid-cols-1 gap-10 sm:grid-cols-2">
                {u.sportsOffered.length > 0 && (
                  <div>
                    <h2 className="eyebrow text-brand-600">Sports</h2>
                    <ul className="mt-5 flex flex-wrap gap-2">
                      {u.sportsOffered.map((s) => (
                        <li key={s} className="rounded-[3px] border border-ink/25 px-3 py-1.5 text-sm font-semibold">
                          {s}
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
                {u.facilities.length > 0 && (
                  <div>
                    <h2 className="eyebrow text-brand-600">Sports facilities</h2>
                    <ul className="square-list mt-5 space-y-2.5 text-ink/80">
                      {u.facilities.map((f) => (
                        <li key={f}>{f}</li>
                      ))}
                    </ul>
                  </div>
                )}
              </section>
            )}

            {u.galleryUrls.length > 0 && (
              <section>
                <h2 className="eyebrow text-brand-600">Campus</h2>
                <ul className="mt-5 grid grid-cols-2 gap-3 md:grid-cols-3">
                  {u.galleryUrls.map((src, i) => (
                    <li key={src} className={`overflow-hidden rounded-[6px] bg-paper-2 ${i === 0 ? 'col-span-2 row-span-2' : ''}`}>
                      <a href={src} target="_blank" rel="noreferrer" className="block h-full">
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img src={src} alt={`${u.name} photo ${i + 1}`} className="aspect-[4/3] h-full w-full object-cover transition-transform duration-500 hover:scale-[1.03]" loading="lazy" />
                      </a>
                    </li>
                  ))}
                </ul>
              </section>
            )}

            <section>
              <div className="flex flex-wrap items-end justify-between gap-4 border-b-2 border-ink pb-4">
                <h2 className="display text-[clamp(2rem,4vw,3rem)]">Scholarships</h2>
                <p className="eyebrow text-ink/55">{programs.length} open</p>
              </div>
              {programs.length === 0 ? (
                <div className="mt-6 space-y-6">
                  <div className="rounded-2xl bg-chalk p-6 shadow-[0_0_0_1px_rgb(18_17_16/0.08)] sm:p-8">
                    <p className="text-lg font-extrabold">No scholarship is listed here yet. You can still apply.</p>
                    <p className="mt-2 max-w-2xl text-ink/70">
                      Our team checks your profile and asks {u.shortName ?? u.name} about a place for you. This does not confirm a scholarship or a seat: the university decides.
                    </p>
                    <a href={applyUrl(u.slug)} className="btn btn-red mt-5" data-track="university: apply">
                      Apply here, free <span className="arrow">→</span>
                    </a>
                  </div>
                  <ol className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    {[
                      ['Apply here', 'One short form. Your ID documents can come later.'],
                      ['We check your profile', 'Our team verifies your ID and your sports record.'],
                      [`We ask ${u.shortName ?? 'the university'}`, 'We send your profile and tell you on WhatsApp when they answer.'],
                      ['Choose your course, sign', 'If they want you: pick your course, accept the offer and sign online.'],
                    ].map(([t, d], i) => (
                      <li key={t} className="flex gap-4 rounded-2xl border border-ink/10 p-5">
                        <span className="display text-3xl text-brand-600">0{i + 1}</span>
                        <span>
                          <span className="block font-extrabold">{t}</span>
                          <span className="mt-0.5 block text-sm text-ink/65">{d}</span>
                        </span>
                      </li>
                    ))}
                  </ol>
                </div>
              ) : (
                <ul className="mt-8 grid grid-cols-1 gap-8 md:grid-cols-2">
                  {programs.map((p) => (
                    <li key={p.id}>
                      <ProgramCard p={p} />
                    </li>
                  ))}
                </ul>
              )}
            </section>
          </div>

          {/* ---------------------------------------------------------------- Side panel */}
          <aside className="lg:sticky lg:top-8 lg:self-start">
            <div className="rounded-[10px] bg-chalk p-6 shadow-[0_0_0_1px_rgb(18_17_16/0.08)]">
              <p className="eyebrow text-[0.66rem] text-brand-600">At a glance</p>
              <dl className="mt-3">
                {place && <Fact label="Location">{place}</Fact>}
                {u.establishedYear && <Fact label="Established">{u.establishedYear}</Fact>}
                {u.accreditations && <Fact label="Approvals">{u.accreditations}</Fact>}
                <Fact label="Scholarships open">{u.openPrograms || 'Apply directly'}</Fact>
                <Fact label="To apply">Free</Fact>
                <Fact label="Intake">{INTAKE}</Fact>
              </dl>
              <a href={applyUrl(u.slug)} className="btn btn-red mt-6 w-full" data-track="university: apply panel">
                Apply as an athlete <span className="arrow">→</span>
              </a>
            </div>

            {(u.address || u.publicEmail || u.publicPhone || website || social.length > 0) && (
              <div className="mt-6 rounded-[10px] bg-chalk p-6 shadow-[0_0_0_1px_rgb(18_17_16/0.08)]">
                <p className="eyebrow text-[0.66rem] text-brand-600">Contact</p>
                <ul className="mt-4 space-y-3 text-sm">
                  {u.address && <li className="text-ink/75">{u.address}</li>}
                  {u.publicPhone && (
                    <li>
                      <a className="link-grow font-semibold" href={`tel:${u.publicPhone.replace(/\s/g, '')}`}>{u.publicPhone}</a>
                    </li>
                  )}
                  {u.publicEmail && (
                    <li>
                      <a className="link-grow font-semibold" href={`mailto:${u.publicEmail}`}>{u.publicEmail}</a>
                    </li>
                  )}
                  {website && (
                    <li>
                      <a className="link-grow font-semibold" href={u.website!} target="_blank" rel="noreferrer">{website} ↗</a>
                    </li>
                  )}
                </ul>
                {social.length > 0 && (
                  <ul className="mt-5 flex flex-wrap gap-2 border-t border-dashed border-ink/15 pt-4">
                    {social.map(([k, v]) => (
                      <li key={k}>
                        <a href={v} target="_blank" rel="noreferrer" className="eyebrow inline-block rounded-[3px] border border-ink/25 px-2.5 py-1.5 text-[0.62rem] hover:bg-ink hover:text-paper">
                          {SOCIAL_LABEL[k] ?? k}
                        </a>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            )}

            <GuideLinks
              className="mt-6"
              slugs={[
                ...(/^lpu\b|lovely professional/i.test(`${u.slug} ${u.name}`) ? ['lpu-sports-scholarship'] : []),
                'how-to-get-a-sports-scholarship-in-india',
                'sports-scholarship-documents-checklist',
              ]}
            />
          </aside>
        </div>
      </div>
    </div>
  );
}
