'use client';
import clsx from 'clsx';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import { apiPost, date, type ApiError } from '@aci/web-shared';
import { useApi } from '@aci/web-shared/hooks';
import { Button, EmptyState, useToast } from '@aci/web-shared/ui';
import { freeLimitFull, useMembership, useUniversityRequests, useUsage, type UniversityRequestView } from './membership-promo';

interface CatalogUniversity {
  id: string;
  slug: string;
  name: string;
  shortName: string | null;
  city: string | null;
  state: string | null;
  logoUrl: string | null;
  sportsOffered: string[];
  openPrograms: number;
}

const ACTIVE = ['NEW', 'IN_REVIEW'];
const LABEL: Record<string, string> = { NEW: 'Applied', IN_REVIEW: 'Our team is checking', CLOSED: 'Closed', WITHDRAWN: 'Withdrawn' };
const initials = (u: CatalogUniversity) =>
  u.shortName ??
  u.name
    .split(/\s+/)
    .filter((w) => /^[A-Z]/.test(w))
    .slice(0, 3)
    .map((w) => w[0])
    .join('');

/**
 * Partner universities without a scholarship listed yet, each with "Apply here". It sends the athlete's profile to our
 * team, who take it up with the university; it counts towards the free limits like a scholarship application.
 */
export function UniversityApplySection({ q, sport }: { q: string; sport: string }) {
  const { data: universities } = useApi<CatalogUniversity[]>('/catalog/universities');
  const { data: requests, mutate } = useUniversityRequests();
  const { data: m } = useMembership();
  const usage = useUsage();
  const toast = useToast();
  const [busy, setBusy] = useState<string | null>(null);
  const [needMember, setNeedMember] = useState(false);
  // "Apply here" on the public website opens /programs?university=<slug>: that university comes first, in view.
  const chosen = useSearchParams().get('university');
  const top = useRef<HTMLElement>(null);
  const ready = !!universities && !!requests;
  useEffect(() => {
    if (ready && chosen) top.current?.scrollIntoView({ block: 'start' });
  }, [ready, chosen]);

  if (!universities || !requests) return null;
  const term = q.trim().toLowerCase();
  const list = universities.filter(
    (u) =>
      u.openPrograms === 0 &&
      (!term || [u.name, u.shortName, u.city, u.state].some((x) => x?.toLowerCase().includes(term))) &&
      // Most profiles do not list their sports yet; leave those in rather than hide them.
      (!sport || u.sportsOffered.length === 0 || u.sportsOffered.includes(sport)),
  );
  if (chosen) list.sort((a, b) => Number(b.slug === chosen) - Number(a.slug === chosen));
  const byUniversity = new Map(requests.items.map((r) => [r.universityId, r]));
  const full = needMember || freeLimitFull(m, usage);

  const run = async (id: string, fn: () => Promise<unknown>, done: string) => {
    setBusy(id);
    try {
      await fn();
      setNeedMember(false);
      toast.success(done);
    } catch (e) {
      const err = e as ApiError;
      if (err.body?.code === 'MEMBERSHIP_REQUIRED') setNeedMember(true);
      toast.error(err.message);
    } finally {
      await mutate();
      setBusy(null);
    }
  };

  return (
    <section ref={top} aria-labelledby="apply-universities" className="mt-12 scroll-mt-24 border-t-2 border-ink pt-8">
      <h2 id="apply-universities" className="display text-4xl">
        Apply to a university
      </h2>
      <p className="mt-3 max-w-2xl text-slate-600">
        These partner universities have no scholarship listed here yet. Apply and our team will check your profile and contact you about what is possible. This does not
        confirm a scholarship or a seat.
      </p>
      {list.length === 0 ? (
        <div className="mt-6">
          <EmptyState title="No match">No universities match your filters.</EmptyState>
        </div>
      ) : (
        <>
          <p className="eyebrow mb-4 mt-6 text-slate-500">
            {list.length} universit{list.length === 1 ? 'y' : 'ies'}
          </p>
          <ul className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
            {list.map((u) => {
              const r = byUniversity.get(u.id);
              const applied = !!r && ACTIVE.includes(r.status);
              return (
                <li key={u.id} className={clsx('flex flex-col gap-4 rounded-[6px] border-2 bg-chalk p-5', u.slug === chosen ? 'border-brand-600' : applied ? 'border-ink' : 'border-ink/15')}>
                  <div className="flex items-start gap-4">
                    <span className="display grid size-12 shrink-0 place-items-center overflow-hidden rounded-[4px] bg-brand-600 text-lg text-white" aria-hidden>
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      {u.logoUrl ? <img src={u.logoUrl} alt="" className="size-full bg-white object-contain" /> : initials(u)}
                    </span>
                    <div className="min-w-0">
                      <h3 className="font-semibold leading-snug">{u.name}</h3>
                      <p className="mt-0.5 text-sm text-slate-500">{[u.city, u.state].filter(Boolean).join(', ') || 'India'}</p>
                    </div>
                  </div>
                  <div className="mt-auto flex min-h-11 items-center justify-between gap-3">
                    {applied ? (
                      <>
                        <p className="text-sm font-bold text-ink">✓ {LABEL[r.status]}</p>
                        <button
                          type="button"
                          className="text-sm text-slate-500 underline hover:text-ink disabled:opacity-50"
                          disabled={busy !== null}
                          aria-label={`Withdraw from ${u.name}`}
                          onClick={() => run(u.id, () => apiPost(`/applications/mine/university-requests/${r.id}/withdraw`), 'Withdrawn')}
                        >
                          Withdraw
                        </button>
                      </>
                    ) : full ? (
                      <Link href="/membership" className="text-sm font-bold text-brand-600 hover:underline">
                        Become a member to apply <span className="arrow">→</span>
                      </Link>
                    ) : (
                      <Button
                        loading={busy === u.id}
                        disabled={busy !== null}
                        aria-label={`Apply here: ${u.name}`}
                        onClick={() => run(u.id, () => apiPost('/applications/mine/university-requests', { universityId: u.id }), 'Applied. Our team will check your profile and contact you.')}
                      >
                        Apply here
                      </Button>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
        </>
      )}
    </section>
  );
}

/** The athlete's university requests, for My applications. */
export function UniversityRequestList({ items }: { items: UniversityRequestView[] }) {
  if (!items.length) return null;
  return (
    <section aria-labelledby="my-universities" className="mt-10">
      <h2 id="my-universities" className="display text-3xl">
        Universities
      </h2>
      <p className="mt-2 text-sm text-slate-600">Our team checks these by hand and contacts you. You can withdraw from Find scholarships.</p>
      <ul className="mt-3">
        {items.map((r) => (
          <li key={r.id} className="flex flex-wrap items-center justify-between gap-x-6 gap-y-1 border-b border-ink/15 py-4">
            <span className="min-w-0">
              <span className="block font-semibold">{r.universityName}</span>
              <span className="text-sm text-slate-500">{date(r.requestedAt)}</span>
            </span>
            <span className={clsx('text-sm font-bold', ACTIVE.includes(r.status) ? 'text-ink' : 'text-slate-500')}>{LABEL[r.status] ?? r.status}</span>
          </li>
        ))}
      </ul>
    </section>
  );
}
