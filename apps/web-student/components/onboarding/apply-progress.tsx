'use client';
import { Badge } from '@aci/web-shared/ui';
import type { MeResponse } from '@/lib/types';

export function AadhaarBadge() {
  return (
    <Badge tone="green" dot>
      Aadhaar verified
    </Badge>
  );
}

/** "You are only 35% away from applying", worked out by the server (completeness.progress). */
export function ApplyProgress({ me, children }: { me: MeResponse; children?: React.ReactNode }) {
  const { percent, remaining } = me.completeness.progress;
  const status = me.profile.status;
  if (status === 'REJECTED') return null;
  const left = 100 - percent;
  const title = left === 0 ? 'You can apply for scholarships' : remaining.length === 0 ? 'Everything is filled in. Submit to start applying' : percent === 0 ? 'A few steps and you can apply' : `You are only ${left}% away from applying`;
  return (
    <section className="scoreboard p-5 sm:p-6" aria-label="Progress to applying">
      <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-2">
        <p role="heading" aria-level={2} className="display text-[clamp(1.75rem,3.5vw,2.75rem)] leading-none">{title}</p>
        <span className="display text-3xl text-accent-300 tabular-nums">{percent}%</span>
      </div>
      <div className="mt-4 h-3 overflow-hidden rounded-full bg-paper/15" role="progressbar" aria-valuenow={percent} aria-valuemin={0} aria-valuemax={100} aria-label={title}>
        <div className="h-full rounded-full bg-accent-500 transition-[width] duration-700" style={{ width: `${percent}%` }} />
      </div>
      {remaining.length > 0 && left > 0 && (
        <p className="mt-3 text-sm text-paper/70">
          Still needed: {remaining.map((r) => r.label).join(' · ')}
        </p>
      )}
      {children}
    </section>
  );
}
