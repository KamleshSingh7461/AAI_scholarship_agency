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

/** Before the short form: what is left before applying. After it: how complete the profile our team checks is. */
export function ApplyProgress({ me, children }: { me: MeResponse; children?: React.ReactNode }) {
  const { progress, apply, isMinor } = me.completeness;
  const status = me.profile.status;
  if (status === 'REJECTED') return null;
  const total = isMinor ? 8 : 7;
  const percent = apply.ready ? progress.percent : Math.round(((total - apply.remaining.length) / total) * 100);
  const remaining = apply.ready ? progress.remaining : apply.remaining;
  const title = !apply.ready
    ? `${remaining.length} quick answer${remaining.length === 1 ? '' : 's'} and you can apply`
    : percent === 100
      ? 'Your profile is complete'
      : remaining.length === 0
        ? 'All filled in. Submit it for checking'
        : 'You can apply now';
  return (
    <section className="scoreboard p-5 sm:p-6" aria-label="Your progress">
      <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-2">
        <p role="heading" aria-level={2} className="display text-[clamp(1.75rem,3.5vw,2.75rem)] leading-none">{title}</p>
        <span className="display text-3xl text-accent-300 tabular-nums">{percent}%</span>
      </div>
      <div className="mt-4 h-3 overflow-hidden rounded-full bg-paper/15" role="progressbar" aria-valuenow={percent} aria-valuemin={0} aria-valuemax={100} aria-label={title}>
        <div className="h-full rounded-full bg-accent-500 transition-[width] duration-700" style={{ width: `${percent}%` }} />
      </div>
      {remaining.length > 0 && (
        <p className="mt-3 text-sm text-paper/70">
          {apply.ready ? 'Needed before a university gets your details: ' : 'Still needed: '}
          {remaining.map((r) => r.label).join(' · ')}
        </p>
      )}
      {children}
    </section>
  );
}
