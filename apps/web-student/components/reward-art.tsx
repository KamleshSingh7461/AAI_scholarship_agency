'use client';
import clsx from 'clsx';
import type { ReactNode } from 'react';
import { Coin } from './membership-promo';

/** Simple line icons for rewards and membership (24×24, currentColor). */
const PATHS: Record<string, ReactNode> = {
  coin: (
    <>
      <circle cx="12" cy="12" r="8.5" />
      <path d="M9.5 9.2h4a1.8 1.8 0 010 3.6h-3.2a1.8 1.8 0 000 3.6h4M12 7.5v1.7M12 16.4v1.6" />
    </>
  ),
  percent: (
    <>
      <path d="M7 17L17 7" />
      <circle cx="8" cy="8" r="1.8" />
      <circle cx="16" cy="16" r="1.8" />
    </>
  ),
  cap: (
    <>
      <path d="M2.5 9.5L12 5l9.5 4.5L12 14 2.5 9.5z" />
      <path d="M6.5 11.5v4c0 1.4 2.5 2.8 5.5 2.8s5.5-1.4 5.5-2.8v-4M21.5 9.5v5" />
    </>
  ),
  gift: (
    <>
      <rect x="3.5" y="9" width="17" height="11" rx="1" />
      <path d="M2.5 9h19v-.5M12 9v11M12 9c-1.5-3.5-5.5-4-5.5-1.5S10 9 12 9zm0 0c1.5-3.5 5.5-4 5.5-1.5S14 9 12 9z" />
    </>
  ),
  shield: (
    <>
      <path d="M12 3l7.5 3v5.5c0 4.5-3.2 8-7.5 9.5-4.3-1.5-7.5-5-7.5-9.5V6L12 3z" />
      <path d="M12 8l1.3 2.6 2.9.4-2.1 2 .5 2.9L12 14.6l-2.6 1.3.5-2.9-2.1-2 2.9-.4L12 8z" />
    </>
  ),
  star: <path d="M12 3.5l2.6 5.4 5.9.8-4.3 4.1 1 5.8L12 16.8l-5.2 2.8 1-5.8-4.3-4.1 5.9-.8L12 3.5z" />,
  rocket: (
    <>
      <path d="M14 4c3-1 5.5-1 6-.5.5.5.5 3-.5 6L13 16l-5-5 6-7z" />
      <path d="M8 11l-3.5.5L3 14l4 1M13 16l-.5 3.5L10 21l-1-4M15.5 8.5a.5.5 0 100-1 .5.5 0 000 1z" />
    </>
  ),
  headset: (
    <>
      <path d="M4.5 14v-2a7.5 7.5 0 0115 0v2" />
      <rect x="3.5" y="13" width="4" height="6" rx="1.2" />
      <rect x="16.5" y="13" width="4" height="6" rx="1.2" />
      <path d="M18.5 19c0 1.2-2 2-5 2" />
    </>
  ),
  bell: (
    <>
      <path d="M6 16V11a6 6 0 0112 0v5l1.5 2h-15L6 16z" />
      <path d="M10 20.5a2 2 0 004 0" />
    </>
  ),
  school: (
    <>
      <path d="M3 10l9-5 9 5-9 5-9-5z" />
      <path d="M6 12v6h12v-6M12 15v6" />
    </>
  ),
  ticket: (
    <>
      <path d="M3.5 7.5h17v3a1.5 1.5 0 000 3v3h-17v-3a1.5 1.5 0 000-3v-3z" />
      <path d="M14 7.5v9" strokeDasharray="1.6 1.6" />
    </>
  ),
  lock: (
    <>
      <rect x="5" y="10.5" width="14" height="9.5" rx="1.5" />
      <path d="M8 10.5V8a4 4 0 018 0v2.5" />
    </>
  ),
};

export type IconName = keyof typeof PATHS;

export function Icon({ name, className }: { name: IconName; className?: string }) {
  return (
    <svg viewBox="0 0 24 24" aria-hidden className={clsx('size-5 shrink-0', className)} fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round">
      {PATHS[name]}
    </svg>
  );
}

/** Round red medallion that sits on the top edge of a benefit card. */
export function Medallion({ icon, className }: { icon: IconName; className?: string }) {
  if (icon === 'coin')
    return (
      <span className={clsx('grid size-12 place-items-center rounded-full shadow-[0_0_0_4px_var(--color-ink),0_6px_18px_rgb(208_38_46/0.45)]', className)}>
        <Coin size={48} />
      </span>
    );
  return (
    <span className={clsx('grid size-12 place-items-center rounded-full bg-brand-600 text-white shadow-[0_0_0_4px_var(--color-ink),0_6px_18px_rgb(208_38_46/0.45)]', className)}>
      <Icon name={icon} className="size-6" />
    </span>
  );
}

/**
 * "— Member benefits —" panel: one wide card then a grid, each with a medallion icon on its top edge.
 * Built for the dark ink panel.
 */
export function BenefitCards({ title, items }: { title: string; items: { icon: IconName; title: string; body: string; tag?: string }[] }) {
  const [first, ...rest] = items;
  return (
    <section className="scoreboard relative px-5 pb-8 pt-7 sm:px-8" aria-label={title}>
      <div className="flex items-center gap-4">
        <span className="h-px flex-1 bg-paper/25" />
        <h2 className="display text-2xl text-paper sm:text-3xl">{title}</h2>
        <span className="h-px flex-1 bg-paper/25" />
      </div>
      <div className="mt-10 grid gap-x-4 gap-y-10 sm:grid-cols-2">
        {first && <Benefit {...first} wide />}
        {rest.map((b) => (
          <Benefit key={b.title} {...b} />
        ))}
      </div>
    </section>
  );
}

function Benefit({ icon, title, body, tag, wide }: { icon: IconName; title: string; body: string; tag?: string; wide?: boolean }) {
  return (
    <div className={clsx('relative', wide && 'sm:col-span-2')}>
      <div className="relative flex h-full flex-col items-center rounded-[14px] border border-paper/25 bg-ink px-5 pb-6 pt-10 text-center">
        <Medallion icon={icon} className="absolute -top-6 left-1/2 -translate-x-1/2" />
        <p className={clsx('display text-paper', wide ? 'text-[clamp(1.6rem,3.5vw,2.25rem)]' : 'text-2xl')}>{title}</p>
        <p className="mt-2 max-w-sm text-[15px] text-paper/80">{body}</p>
      </div>
      {tag && <p className="eyebrow -mt-2 rounded-b-[14px] bg-paper/15 px-3 pb-1.5 pt-3 text-center text-[0.6rem] text-paper/70">{tag}</p>}
    </div>
  );
}

/**
 * Milestone tracker (dots on a line, like a progress road): each stop shows what a sign-up pays and what it pays when
 * the athletes are members. Two fills: sign-ups (ink) and members (brand red).
 */
export function MilestoneTrack({
  stops,
  signups,
  members,
}: {
  stops: { at: number; signup: string; member: string; extra?: string }[];
  signups: number;
  members: number;
}) {
  const fill = (c: number) => {
    const m = stops.length;
    if (!m) return 0;
    let prev = 0;
    for (let i = 0; i < m; i++) {
      const at = stops[i].at;
      if (c < at) return ((i + (c - prev) / Math.max(1, at - prev)) / m) * 100;
      prev = at;
    }
    return 100;
  };
  return (
    <div className="relative">
      {/* line + fills */}
      <div className="absolute left-0 right-0 top-[7px] h-1.5 rounded-full bg-ink/10" aria-hidden>
        <span className="absolute inset-y-0 left-0 rounded-full bg-ink/35 transition-[width] duration-700" style={{ width: `${fill(signups)}%` }} />
        <span className="absolute inset-y-0 left-0 rounded-full bg-brand-600 transition-[width] duration-700" style={{ width: `${fill(members)}%` }} />
      </div>
      <ol className="relative grid" style={{ gridTemplateColumns: `repeat(${stops.length}, minmax(0, 1fr))` }}>
        {stops.map((s) => {
          const doneS = signups >= s.at;
          const doneM = members >= s.at;
          return (
            <li key={s.at} className="flex flex-col items-end text-right">
              <span
                className={clsx(
                  'size-5 rounded-full border-[3px]',
                  doneM ? 'border-brand-600 bg-brand-600' : doneS ? 'border-ink bg-chalk' : 'border-ink/25 bg-chalk',
                )}
                aria-hidden
              />
              <p className="mt-3 text-[13px] text-slate-500">{s.at} athletes</p>
              <p className="display flex items-center gap-1.5 text-xl tabular-nums text-ink sm:text-2xl">
                <Coin size={18} className="hidden sm:inline-block" />
                {s.signup}
              </p>
              <p className="mt-1 text-[12px] font-semibold leading-tight text-brand-700 sm:text-[13px]">
                Members: {s.member}
              </p>
              {s.extra && <p className="mt-0.5 text-[11px] leading-tight text-slate-500 sm:text-[12px]">{s.extra}</p>}
            </li>
          );
        })}
      </ol>
    </div>
  );
}

/** A coupon/prize tile: coloured stub with an icon on the left, details on the right (like a tear-off ticket). */
export function PrizeTile({
  icon,
  stub,
  title,
  children,
  action,
  locked,
}: {
  icon: IconName;
  stub: 'red' | 'ink';
  title: string;
  children?: ReactNode;
  action?: ReactNode;
  locked?: boolean;
}) {
  const stubCls = { red: 'bg-brand-600 text-white', ink: 'bg-ink text-paper' }[stub];
  return (
    <div className={clsx('relative flex min-h-[7.5rem] overflow-hidden rounded-[14px] border bg-chalk', locked ? 'border-dashed border-ink/25' : 'border-ink/15')}>
      <div className={clsx('relative grid w-20 shrink-0 place-items-center sm:w-24', locked ? 'bg-paper-2 text-slate-400' : stubCls)}>
        <span className="grid size-12 place-items-center rounded-full bg-white/20">
          <Icon name={locked ? 'lock' : icon} className="size-6" />
        </span>
        {/* tear-off notches */}
        <span className="absolute -right-2 top-3 size-4 rounded-full bg-chalk" aria-hidden />
        <span className="absolute -right-2 bottom-3 size-4 rounded-full bg-chalk" aria-hidden />
      </div>
      <div className="flex min-w-0 flex-1 flex-col justify-center gap-1 px-4 py-3">
        <p className={clsx('text-lg font-bold leading-tight', locked ? 'text-slate-500' : 'text-ink')}>{title}</p>
        <div className="text-sm text-slate-600">{children}</div>
        {action && <div className="mt-1">{action}</div>}
      </div>
    </div>
  );
}
