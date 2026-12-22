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

/** The same university always gets the same colours. */
const CRESTS = [
  { shield: 'var(--color-ink)', rim: 'var(--color-brand-600)', text: 'var(--color-chalk)' },
  { shield: 'var(--color-brand-700)', rim: 'var(--color-chalk)', text: 'var(--color-chalk)' },
  { shield: 'var(--color-paper-2)', rim: 'var(--color-ink)', text: 'var(--color-ink)' },
  { shield: 'var(--color-accent-700)', rim: 'var(--color-chalk)', text: 'var(--color-chalk)' },
];
const crestOf = (name: string) => CRESTS[[...name].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7) % CRESTS.length];

/**
 * A shield with the university's initials. Stands in for a logo until the university allows us to show its own,
 * so the page looks finished without one.
 */
export function UniversityCrest({ u, className = 'size-16' }: { u: Pick<CatalogUniversity, 'name' | 'shortName'>; className?: string }) {
  const c = crestOf(u.name);
  const text = (u.shortName?.slice(0, 4) ?? initials(u.name)) || u.name.slice(0, 2).toUpperCase();
  return (
    <span className={`relative inline-flex shrink-0 items-center justify-center ${className}`} aria-hidden>
      <svg viewBox="0 0 64 72" className="absolute inset-0 h-full w-full drop-shadow-[0_6px_10px_rgb(18_17_16/0.18)]">
        <path d="M32 2 60 10v24c0 18-12.6 29.6-28 36C16.6 63.6 4 52 4 34V10Z" fill={c.shield} />
        <path d="M32 8.5 54 14.8V34c0 14.2-9.6 23.8-22 29.4C19.6 57.8 10 48.2 10 34V14.8Z" fill="none" stroke={c.rim} strokeWidth="1.6" opacity="0.7" />
        <path d="M14 50h36" stroke={c.rim} strokeWidth="1.2" opacity="0.45" />
      </svg>
      <span className="display relative -mt-[12%] leading-none tracking-tight" style={{ color: c.text, fontSize: text.length > 3 ? '0.7em' : '0.9em' }}>
        {text}
      </span>
    </span>
  );
}

/** The university's logo when it has one, else its crest. */
export function UniversityLogo({ u, className = 'size-16' }: { u: Pick<CatalogUniversity, 'name' | 'logoUrl' | 'shortName'>; className?: string; light?: boolean }) {
  if (u.logoUrl) {
    return (
      <span className={`flex shrink-0 items-center justify-center overflow-hidden rounded-[6px] bg-white p-1.5 ring-1 ring-ink/10 ${className}`}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={u.logoUrl} alt={`${u.name} logo`} className="h-full w-full object-contain" loading="lazy" />
      </span>
    );
  }
  return <UniversityCrest u={u} className={`${className} text-xl`} />;
}

/** Card for the university directory. Built so it looks complete with only a name; photo, place and sports show when known. */
export function UniversityCard({ u }: { u: CatalogUniversity }) {
  const place = [u.city, u.state].filter(Boolean).join(', ');
  const facts = [place, u.establishedYear ? `Est. ${u.establishedYear}` : null].filter(Boolean).join(' · ');
  return (
    <div className="group relative flex w-full flex-col overflow-hidden rounded-[14px] bg-chalk shadow-[0_0_0_1px_rgb(18_17_16/0.08)] transition-[transform,box-shadow] duration-300 hover:-translate-y-1 hover:shadow-[0_0_0_1px_rgb(18_17_16/0.14),0_24px_40px_-24px_rgb(18_17_16/0.5)]">
      {u.coverImageUrl && (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={u.coverImageUrl} alt="" className="h-28 w-full object-cover transition-transform duration-500 group-hover:scale-[1.03]" loading="lazy" />
      )}
      <span className="absolute inset-x-0 top-0 h-1 bg-brand-600 opacity-0 transition-opacity group-hover:opacity-100" aria-hidden />
      <div className="flex flex-1 flex-col p-5">
        <div className="flex items-start gap-4">
          <UniversityLogo u={u} className="size-14" />
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap gap-1.5">
              {u.featured && <span className="eyebrow rounded-[3px] bg-brand-600 px-1.5 py-0.5 text-[0.58rem] text-white">Featured</span>}
              <span className="eyebrow rounded-[3px] bg-ink/[0.06] px-1.5 py-0.5 text-[0.58rem] text-ink/70">Partner university</span>
            </div>
            <h3 className="mt-2 text-[1.05rem] font-extrabold leading-snug transition-colors group-hover:text-brand-700">
              {/* The whole card opens the profile; "Apply here" sits above this link. */}
              <Link href={`/universities/${u.slug}`} className="after:absolute after:inset-0 after:content-['']">
                {u.name}
              </Link>
            </h3>
            {facts && <p className="eyebrow mt-1 text-[0.62rem] text-ink/55">{facts}</p>}
          </div>
        </div>
        {u.tagline && <p className="mt-3 line-clamp-2 text-sm text-ink/70">{u.tagline}</p>}
        <ul className="mt-4 flex flex-wrap gap-1.5 text-xs font-semibold text-ink/70">
          {(u.sportsOffered.length ? u.sportsOffered.slice(0, 4) : ['Sports scholarships', 'Free to apply']).map((s) => (
            <li key={s} className="rounded-full border border-ink/15 px-2.5 py-1">
              {s}
            </li>
          ))}
          {u.sportsOffered.length > 4 && <li className="px-1 py-1 text-ink/50">+{u.sportsOffered.length - 4}</li>}
        </ul>
        <div className="mt-auto flex items-center justify-between gap-3 pt-5">
          <span className="text-sm font-bold">
            {u.openPrograms ? `${u.openPrograms} scholarship${u.openPrograms === 1 ? '' : 's'} open` : 'View profile'} <span className="arrow text-ink/50" aria-hidden>→</span>
          </span>
          {!u.openPrograms && (
            <a href={applyUrl(u.slug)} className="btn btn-red btn-sm relative z-10" data-track="university card: apply" aria-label={`Apply here: ${u.name}`}>
              Apply here
            </a>
          )}
        </div>
      </div>
    </div>
  );
}
