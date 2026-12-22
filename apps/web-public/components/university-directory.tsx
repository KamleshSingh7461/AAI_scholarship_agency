'use client';
import { useMemo, useState } from 'react';
import type { CatalogUniversity } from '@/lib/api';
import { UniversityCard } from '@/components/university-card';

const field = 'h-12 w-full rounded-[10px] border border-ink/20 bg-chalk px-4 text-[15px] outline-none transition-colors focus:border-ink';
const letterOf = (name: string) => (/^[a-z]/i.test(name) ? name[0].toUpperCase() : '#');

/**
 * Search, sport filter and A–Z for the university list. Filters as you type; the URL's ?q= and ?sport= still set the
 * first state, so old links and search engines keep working.
 */
export function UniversityDirectory({ all, q: q0 = '', sport: sport0 = '' }: { all: CatalogUniversity[]; q?: string; sport?: string }) {
  const [q, setQ] = useState(q0);
  const [sport, setSport] = useState(sport0);
  const sports = useMemo(() => [...new Set(all.flatMap((u) => u.sportsOffered))].sort(), [all]);
  const needle = q.trim().toLowerCase();
  const list = all
    .filter(
      (u) =>
        (!needle || [u.name, u.shortName, u.city, u.state].some((v) => v?.toLowerCase().includes(needle))) &&
        (!sport || u.sportsOffered.some((s) => s.toLowerCase() === sport.toLowerCase())),
    )
    .sort((a, b) => Number(b.featured) - Number(a.featured) || a.name.localeCompare(b.name));
  const featured = needle || sport ? [] : list.filter((u) => u.featured);
  const rest = list.filter((u) => !featured.includes(u));
  const groups = rest.reduce<Record<string, CatalogUniversity[]>>((g, u) => ((g[letterOf(u.name)] ??= []).push(u), g), {});
  const letters = Object.keys(groups).sort();
  const filtered = !!(needle || sport);

  return (
    <div>
      <div className="sticky top-[72px] z-20 -mx-4 border-b border-ink/10 bg-paper px-4 py-3 sm:-mx-6 sm:px-6 lg:top-[88px]">
        <form className="grid grid-cols-1 gap-2.5 sm:grid-cols-[minmax(0,1fr)_14rem]" role="search" onSubmit={(e) => e.preventDefault()}>
          <label>
            <span className="sr-only">Search by name or city</span>
            <input value={q} onChange={(e) => setQ(e.target.value)} placeholder={`Search ${all.length} universities by name or city`} className={field} type="search" />
          </label>
          {sports.length > 0 && (
            <label>
              <span className="sr-only">Sport</span>
              <select value={sport} onChange={(e) => setSport(e.target.value)} className={field}>
                <option value="">All sports</option>
                {sports.map((s) => (
                  <option key={s}>{s}</option>
                ))}
              </select>
            </label>
          )}
        </form>
        {!filtered && letters.length > 4 && (
          <nav aria-label="Jump to letter" className="mt-2.5 flex gap-1 overflow-x-auto pb-0.5 [scrollbar-width:none]">
            {letters.map((l) => (
              <a key={l} href={`#letter-${l}`} className="grid size-8 shrink-0 place-items-center rounded-[6px] text-sm font-bold text-ink/70 hover:bg-ink hover:text-paper">
                {l}
              </a>
            ))}
          </nav>
        )}
      </div>

      <p className="eyebrow mt-8 text-ink/55" aria-live="polite">
        {filtered ? `${list.length} of ${all.length} universities` : `${all.length} partner universities`}
      </p>

      {list.length === 0 && (
        <div className="mt-10 rounded-2xl border border-dashed border-ink/20 p-10 text-center">
          <p className="display text-3xl">No university matches “{q || sport}”</p>
          <button type="button" onClick={() => (setQ(''), setSport(''))} className="link-underline mt-3 font-semibold">
            Show all universities
          </button>
        </div>
      )}

      {featured.length > 0 && (
        <section aria-labelledby="featured" className="mt-5">
          <h2 id="featured" className="sr-only">Featured partners</h2>
          <ul className="grid grid-cols-1 gap-5 sm:grid-cols-2">
            {featured.map((u) => (
              <li key={u.id} className="flex">
                <UniversityCard u={u} />
              </li>
            ))}
          </ul>
        </section>
      )}

      {filtered ? (
        <ul className="mt-5 grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {rest.map((u) => (
            <li key={u.id} className="flex">
              <UniversityCard u={u} />
            </li>
          ))}
        </ul>
      ) : (
        letters.map((l) => (
          <section key={l} id={`letter-${l}`} className="mt-10 scroll-mt-48" aria-label={`Universities starting with ${l}`}>
            <div className="flex items-center gap-4">
              <span className="display text-4xl text-brand-600">{l}</span>
              <span className="h-px flex-1 bg-ink/15" />
              <span className="eyebrow text-[0.62rem] text-ink/45">{groups[l].length}</span>
            </div>
            <ul className="mt-4 grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
              {groups[l].map((u) => (
                <li key={u.id} className="flex">
                  <UniversityCard u={u} />
                </li>
              ))}
            </ul>
          </section>
        ))
      )}
    </div>
  );
}
