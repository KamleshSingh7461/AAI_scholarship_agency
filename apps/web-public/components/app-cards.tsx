import Link from 'next/link';
import { inr, type CatalogProgram } from '@/lib/api';
import { Icon } from './icons';

const daysLeft = (iso: string | null) => (iso ? Math.ceil((new Date(iso).getTime() - Date.now()) / 86_400_000) : null);

function UniLogo({ p, className = 'size-11' }: { p: CatalogProgram; className?: string }) {
  const u = p.university;
  return (
    <span className={`grid shrink-0 place-items-center overflow-hidden rounded-xl bg-white p-1.5 ring-1 ring-ink/10 ${className}`}>
      {u?.logoUrl ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={u.logoUrl} alt="" className="h-full w-full object-contain" loading="lazy" />
      ) : (
        <span className="text-xs font-extrabold text-ink/60">{(u?.shortName ?? u?.name ?? '?').slice(0, 3)}</span>
      )}
    </span>
  );
}

/** Gold "121d left" pill, as in the app. */
function DaysPill({ iso }: { iso: string | null }) {
  const d = daysLeft(iso);
  if (d == null || d < 0) return null;
  return (
    <span className="inline-flex items-center gap-1 rounded-full bg-[#f8ecd4] px-2.5 py-1 text-xs font-bold text-[#7a4b00]">
      <Icon name="clock-outline" className="size-3.5" />
      {d === 0 ? 'Closes today' : `${d}d left`}
    </span>
  );
}

/** Scholarship card in the mobile app's style: university row, name, pink value panel, chips, seats bar. */
export function AppProgramCard({ p }: { p: CatalogProgram }) {
  const place = [p.university?.city, p.university?.state].filter(Boolean).join(', ');
  const seatPct = p.seatsTotal ? Math.round((p.seatsLeft / p.seatsTotal) * 100) : 0;
  const tuition = Math.round(p.tuitionCoverageBps / 100);
  return (
    <Link
      href={`/scholarships/${p.slug}`}
      className="group flex h-full flex-col rounded-[22px] bg-chalk p-5 shadow-[0_14px_40px_-24px_rgba(18,17,16,0.45)] ring-1 ring-ink/[0.07] transition-[transform,box-shadow] hover:-translate-y-1 hover:shadow-[0_24px_50px_-24px_rgba(18,17,16,0.5)]"
    >
      <div className="flex items-center gap-3">
        <UniLogo p={p} />
        <div className="min-w-0">
          <p className="truncate font-bold">{p.university?.name}</p>
          <p className="truncate text-sm text-ink/55">{place || 'India'}</p>
        </div>
      </div>
      <h3 className="mt-4 text-lg font-extrabold leading-snug tracking-tight">{p.name}</h3>

      <div className="mt-4 flex items-start justify-between gap-3 rounded-2xl bg-brand-50 px-4 py-3.5">
        <div>
          <p className="text-[0.68rem] font-semibold uppercase tracking-[0.16em] text-ink/55">Total value</p>
          <p className="text-[1.9rem] font-extrabold leading-tight tracking-tight text-brand-600">{inr(p.benefitsInr.totalValue)}</p>
          <p className="text-sm font-medium text-ink/60">
            {inr(p.benefitsInr.annualValue)}/yr × {p.durationYears} years
          </p>
        </div>
        {p.isOpen && (
          <span className="mt-1 inline-flex items-center gap-1.5 text-sm font-bold text-accent-600">
            <span className="size-2 rounded-full bg-accent-500" aria-hidden /> Open
          </span>
        )}
      </div>

      <div className="mt-4 flex flex-wrap gap-2 text-sm font-bold">
        <span className="rounded-full bg-ink px-3 py-1.5 text-chalk">{p.durationYears}-year award</span>
        <span className="rounded-full bg-paper-2/70 px-3 py-1.5">{tuition === 100 ? 'Full tuition' : `${tuition}% tuition`}</span>
        <span className="rounded-full bg-paper-2/70 px-3 py-1.5">Intake {p.academicYear}</span>
      </div>

      <div className="mt-auto pt-5">
        <div className="flex items-end justify-between gap-3 border-t border-ink/10 pt-4">
          <div className="min-w-0 flex-1">
            <p className="text-sm font-bold">
              {p.seatsLeft} of {p.seatsTotal} seats left
            </p>
            <span className="mt-2 block h-1.5 overflow-hidden rounded-full bg-ink/10">
              <span className="block h-full rounded-full bg-accent-500" style={{ width: `${seatPct}%` }} />
            </span>
          </div>
          <DaysPill iso={p.applicationClosesAt} />
          <span className="grid size-10 shrink-0 place-items-center rounded-full bg-ink text-chalk transition-colors group-hover:bg-brand-600">
            <Icon name="arrow-right" className="size-5" />
          </span>
        </div>
      </div>
    </Link>
  );
}

/** Stacked scholarship cards for the hero, like the app's hero deck. */
export function HeroDeck({ items }: { items: CatalogProgram[] }) {
  const top = [...items].sort((a, b) => b.tuitionCoverageBps - a.tuitionCoverageBps || b.benefitsInr.totalValue - a.benefitsInr.totalValue).slice(0, 3);
  if (!top.length) return null;
  const [first] = top;
  return (
    <div className="hero-deck relative mx-auto w-full max-w-[26rem] pb-16 pt-4">
      {top.slice(1).map((p, i) => (
        <div
          key={p.id}
          aria-hidden
          className="absolute inset-x-6 top-4 h-[85%] rounded-[24px] bg-chalk/90 shadow-xl"
          style={{ transform: `rotate(${i === 0 ? 4 : -5}deg) translateY(${(i + 1) * 10}px)`, opacity: i === 0 ? 0.75 : 0.5 }}
        />
      ))}
      <Link
        href={`/scholarships/${first.slug}`}
        className="relative block rounded-[24px] bg-chalk p-6 text-ink shadow-[0_30px_70px_-25px_rgba(0,0,0,0.65)] transition-transform hover:-translate-y-1"
      >
        <div className="flex items-center gap-3">
          <UniLogo p={first} className="size-12" />
          <div className="min-w-0 flex-1">
            <p className="truncate text-lg font-extrabold">{first.university?.shortName ?? first.university?.name}</p>
            <p className="truncate font-mono text-[0.7rem] uppercase tracking-[0.16em] text-ink/55">
              Scholarship · {first.durationYears} yrs
            </p>
          </div>
          <DaysPill iso={first.applicationClosesAt} />
        </div>
        <p className="mt-5 text-[3.2rem] font-extrabold leading-none tracking-tight text-brand-600">{inr(first.benefitsInr.totalValue, true)}</p>
        <p className="mt-2 font-semibold">{first.name}</p>
        <div className="mt-5 flex items-center justify-between gap-3 border-t border-ink/10 pt-4">
          <span className="text-sm font-bold text-accent-600">
            {Math.round(first.tuitionCoverageBps / 100) === 100 ? '100% tuition covered' : `${Math.round(first.tuitionCoverageBps / 100)}% tuition covered`}
          </span>
          <span className="grid size-10 place-items-center rounded-full bg-ink text-chalk">
            <Icon name="arrow-right" className="size-5" />
          </span>
        </div>
      </Link>
      <div className="hero-float absolute -left-4 -bottom-1 flex items-center gap-3 rounded-2xl bg-chalk px-4 py-3 text-ink shadow-[0_20px_40px_-20px_rgba(0,0,0,0.6)] sm:-left-10">
        <span className="grid size-10 place-items-center rounded-full bg-accent-50 text-accent-600">
          <Icon name="check-decagram" className="size-6" />
        </span>
        <div>
          <p className="text-lg font-extrabold leading-tight">Free to apply</p>
          <p className="text-xs text-ink/60">Pay only after approval</p>
        </div>
      </div>
    </div>
  );
}
