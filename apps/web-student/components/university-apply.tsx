'use client';
import clsx from 'clsx';
import Link from 'next/link';
import { useState } from 'react';
import { OPEN_REQUEST_STATUSES, UNIVERSITY_REQUEST_LABEL } from '@aci/contracts';
import { apiPost, date } from '@aci/web-shared';
import { useApi } from '@aci/web-shared/hooks';
import { Button, EmptyState, Modal, useToast } from '@aci/web-shared/ui';
import type { CatalogUniversity } from '@/lib/catalog';
import { useUniversityRequests, type UniversityRequestView } from './membership-promo';

const initials = (u: Pick<CatalogUniversity, 'name' | 'shortName'>) =>
  u.shortName ??
  u.name
    .split(/\s+/)
    .filter((w) => /^[A-Z]/.test(w))
    .slice(0, 3)
    .map((w) => w[0])
    .join('');

export function UniversityLogo({ u }: { u: Pick<CatalogUniversity, 'name' | 'shortName' | 'logoUrl'> }) {
  return (
    <span className="display grid size-12 shrink-0 place-items-center overflow-hidden rounded-[4px] bg-brand-600 text-lg text-white" aria-hidden>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      {u.logoUrl ? <img src={u.logoUrl} alt="" className="size-full bg-white object-contain" /> : initials(u)}
    </span>
  );
}

/** Every partner university, each with Apply (or where the athlete's application there stands). */
export function UniversityApplySection({ q, sport }: { q: string; sport: string }) {
  const { data: universities } = useApi<CatalogUniversity[]>('/catalog/universities');
  const { data: requests } = useUniversityRequests();
  if (!universities || !requests) return null;
  const term = q.trim().toLowerCase();
  const list = universities.filter(
    (u) =>
      (!term || [u.name, u.shortName, u.city, u.state].some((x) => x?.toLowerCase().includes(term))) &&
      // Most profiles do not list their sports yet; leave those in rather than hide them.
      (!sport || u.sportsOffered.length === 0 || u.sportsOffered.includes(sport)),
  );
  const byUniversity = new Map(requests.items.map((r) => [r.universityId, r]));

  return (
    <section aria-labelledby="apply-universities">
      <h2 id="apply-universities" className="display text-4xl">
        Universities
      </h2>
      <p className="mt-3 max-w-2xl text-slate-600">Apply to any of these. Our team checks your application and takes it up with the university.</p>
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
              const applied = !!r && OPEN_REQUEST_STATUSES.includes(r.status);
              return (
                <li key={u.id} className={clsx('flex flex-col gap-4 rounded-[6px] border-2 bg-chalk p-5', applied ? 'border-ink' : 'border-ink/15')}>
                  <div className="flex items-start gap-4">
                    <UniversityLogo u={u} />
                    <div className="min-w-0">
                      <h3 className="font-semibold leading-snug">{u.name}</h3>
                      <p className="mt-0.5 text-sm text-slate-500">{[u.city, u.state].filter(Boolean).join(', ') || 'India'}</p>
                    </div>
                  </div>
                  <div className="mt-auto flex min-h-11 items-center justify-between gap-3">
                    {applied ? (
                      <>
                        <p className="text-sm font-bold text-ink">✓ {UNIVERSITY_REQUEST_LABEL[r.status]}</p>
                        <Link href="/applications" className="text-sm font-semibold underline underline-offset-4" aria-label={`See your application to ${u.name}`}>
                          See it
                        </Link>
                      </>
                    ) : (
                      <>
                        <Link href={`/universities/${u.slug}/apply`} aria-label={`Apply to ${u.name}`} data-track="find scholarships: apply to university">
                          <Button tabIndex={-1}>Apply</Button>
                        </Link>
                        {u.openPrograms > 0 && <span className="text-sm font-semibold text-accent-700">{u.openPrograms} open</span>}
                      </>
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

const WHAT_NOW: Partial<Record<UniversityRequestView['status'], string>> = {
  NEW: 'We have it and will check it soon.',
  IN_REVIEW: 'Our team is checking your profile and documents.',
  SENT: 'We will message you on WhatsApp when the university replies.',
  NOT_SELECTED: 'You can apply to other universities.',
};

/** The athlete's applications to universities, for My applications: status, the next step and Withdraw. */
export function UniversityRequestList({ items, needsDocuments }: { items: UniversityRequestView[]; needsDocuments: boolean }) {
  const { mutate } = useUniversityRequests();
  const toast = useToast();
  const [leaving, setLeaving] = useState<UniversityRequestView | null>(null);
  const [busy, setBusy] = useState(false);
  if (!items.length) return null;
  const withdraw = async () => {
    if (!leaving) return;
    setBusy(true);
    try {
      await apiPost(`/applications/mine/university-requests/${leaving.id}/withdraw`);
      toast.success('Application withdrawn');
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      await mutate();
      setBusy(false);
      setLeaving(null);
    }
  };
  return (
    <section aria-labelledby="my-universities" className="mt-10">
      <h2 id="my-universities" className="display text-3xl">
        Universities
      </h2>
      <ul className="mt-3">
        {items.map((r) => {
          const open = OPEN_REQUEST_STATUSES.includes(r.status);
          return (
            <li key={r.id} className="grid grid-cols-1 items-center gap-x-6 gap-y-3 border-b border-ink/15 py-5 md:grid-cols-[minmax(0,1fr)_auto]">
              <div className="min-w-0">
                <p className="text-lg font-semibold leading-snug">{r.universityName}</p>
                <p className={clsx('mt-1 text-sm font-bold', r.status === 'INTERESTED' ? 'text-accent-700' : open ? 'text-ink' : 'text-slate-500')}>
                  {UNIVERSITY_REQUEST_LABEL[r.status]}
                  <span className="font-normal text-slate-500"> · applied {date(r.requestedAt)}</span>
                </p>
                <p className="mt-1 text-sm text-slate-600">
                  {open && needsDocuments ? 'To process it, we still need your documents. Add them and submit your profile.' : r.status === 'INTERESTED' ? 'Our team will contact you with the next step.' : WHAT_NOW[r.status]}
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-4">
                {open && needsDocuments && (
                  <Link href="/onboarding">
                    <Button tabIndex={-1}>Add my documents</Button>
                  </Link>
                )}
                {r.status === 'CONVERTED' && r.applicationId && (
                  <Link href={`/applications/${r.applicationId}`} className="text-sm font-semibold underline underline-offset-4">
                    See the scholarship application
                  </Link>
                )}
                {open && (
                  <button type="button" className="min-h-11 text-sm text-slate-600 underline underline-offset-4 hover:text-ink" aria-label={`Withdraw from ${r.universityName}`} onClick={() => setLeaving(r)}>
                    Withdraw
                  </button>
                )}
              </div>
            </li>
          );
        })}
      </ul>
      <Modal
        open={!!leaving}
        onClose={() => setLeaving(null)}
        title="Withdraw this application?"
        size="sm"
        footer={
          <>
            <Button variant="secondary" onClick={() => setLeaving(null)}>Keep it</Button>
            <Button loading={busy} onClick={withdraw}>Withdraw</Button>
          </>
        }
      >
        <p className="text-slate-700">Your application to {leaving?.universityName} will stop. You can apply again later.</p>
      </Modal>
    </section>
  );
}
