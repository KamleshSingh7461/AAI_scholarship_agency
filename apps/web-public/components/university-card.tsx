import Link from 'next/link';
import { applyUrl, type CatalogUniversity } from '@/lib/api';

/** Initials shown when a university has not uploaded a logo yet. */
export function initials(name: string) {
  return name
    .replace(/[^A-Za-z ]/g, ' ')
    .split(/\s+/)
    .filter((w) => w.length > 2 || /^[A-Z]{2,}$/.test(w))
    .slice(0, 3)
    .map((w) => w[0])
    .join('')
    .toUpperCase();
}

export function UniversityLogo({ u, className = 'size-16', light = false }: { u: Pick<CatalogUniversity, 'name' | 'logoUrl' | 'shortName'>; className?: string; light?: boolean }) {
  if (u.logoUrl) {
    return (
      <span className={`flex shrink-0 items-center justify-center overflow-hidden rounded-[6px] bg-white p-1.5 ring-1 ring-ink/10 ${className}`}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={u.logoUrl} alt={`${u.name} logo`} className="h-full w-full object-contain" loading="lazy" />
      </span>
    );
  }
  return (
    <span
      className={`display flex shrink-0 items-center justify-center rounded-[6px] text-xl ${light ? 'bg-paper text-ink' : 'bg-ink text-paper'} ${className}`}
      aria-hidden
    >
      {u.shortName?.slice(0, 4) ?? initials(u.name)}
    </span>
  );
}

/** Card for the university directory and the homepage. */
export function UniversityCard({ u }: { u: CatalogUniversity }) {
  const place = [u.city, u.state].filter(Boolean).join(', ');
  return (
    <div
      className="group relative flex w-full flex-col overflow-hidden rounded-[10px] bg-chalk shadow-[0_0_0_1px_rgb(18_17_16/0.08)] transition-[transform,box-shadow] duration-300 hover:-translate-y-1 hover:shadow-[0_0_0_1px_rgb(18_17_16/0.12),0_22px_36px_-22px_rgb(18_17_16/0.45)]"
    >
      <div className="relative h-36 bg-ink">
        {u.coverImageUrl ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={u.coverImageUrl} alt="" className="h-full w-full object-cover opacity-90 transition-transform duration-500 group-hover:scale-[1.03]" loading="lazy" />
        ) : (
          <div className="track h-full w-full opacity-90" aria-hidden />
        )}
        {u.featured && <span className="eyebrow absolute right-3 top-3 rounded-[3px] bg-paper px-2 py-1 text-[0.6rem] text-ink">Featured partner</span>}
        <div className="absolute -bottom-7 left-5">
          <UniversityLogo u={u} className="size-16 shadow-md" light />
        </div>
      </div>
      <div className="flex flex-1 flex-col px-5 pb-5 pt-10">
        <h3 className="text-lg font-bold leading-snug transition-colors group-hover:text-brand-600">
          {/* The whole card opens the profile; "Apply here" sits above this link. */}
          <Link href={`/universities/${u.slug}`} className="after:absolute after:inset-0 after:content-['']">
            {u.name}
          </Link>
        </h3>
        <p className="eyebrow mt-1 text-[0.66rem] text-ink/55">{place || 'India'}{u.establishedYear ? ` · Est. ${u.establishedYear}` : ''}</p>
        {u.tagline && <p className="mt-3 line-clamp-2 text-sm text-ink/70">{u.tagline}</p>}
        {u.sportsOffered.length > 0 && (
          <p className="mt-3 line-clamp-1 text-xs text-ink/55">{u.sportsOffered.slice(0, 5).join(' · ')}</p>
        )}
        <div className="mt-auto flex items-center justify-between border-t border-dashed border-ink/15 pt-4">
          <span className="text-sm font-semibold">{u.openPrograms ? `${u.openPrograms} scholarship${u.openPrograms === 1 ? '' : 's'} open` : 'View profile'}</span>
          {u.openPrograms ? (
            <span className="arrow text-ink/60" aria-hidden>→</span>
          ) : (
            <a href={applyUrl(u.slug)} className="btn btn-red btn-sm relative z-10" data-track="university card: apply" aria-label={`Apply here: ${u.name}`}>
              Apply here
            </a>
          )}
        </div>
      </div>
    </div>
  );
}
