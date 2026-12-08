'use client';
// Employee referral points: summary cards, months and referred athletes, shared by "My referrals" (employees) and
// Membership & rewards → Employees (super admin). Every view works as a table on wide screens and as cards on phones.
import clsx from 'clsx';
import { useMemo, useState } from 'react';
import { date, dateTime, statusLabel } from '@aci/web-shared';
import { Badge, EmptyState, Input, Table, Td, Th } from '@aci/web-shared/ui';

export interface PointsSummary {
  referrals: number;
  profilesCompleted: number;
  memberships: number;
  adminFees: number;
  membershipPoints: number;
  adminFeePoints: number;
  totalPoints: number;
}

export interface ReferredRow {
  name: string | null;
  athleteCode?: string | null;
  /** NOT_STARTED, DRAFT, SUBMITTED, APPROVED, ... */
  profileStatus?: string;
  sport?: string | null;
  city?: string | null;
  state?: string | null;
  gender?: string | null;
  age?: number | null;
  /** Full number for super admins; masked (+91 ••••• 3210) on the employee's own page. */
  phone?: string | null;
  /** Super admins only. */
  email?: string | null;
  code: string;
  signedUpAt: string;
  profileCompletedAt: string | null;
  membershipAt: string | null;
  adminFeeAt: string | null;
  membershipPoints: number;
  adminFeePoints: number;
  review: string;
}

const num = (n: number) => n.toLocaleString('en-IN');
/** "1 member", "3 members" */
const plural = (n: number, one: string, many = `${one}s`) => `${num(n)} ${n === 1 ? one : many}`;
/** One line of a month or an employee: 5 referred · 3 profiles · 2 members · 1 fee paid */
export const activityLine = (r: PointsSummary) =>
  `${num(r.referrals)} referred · ${plural(r.profilesCompleted, 'profile')} · ${plural(r.memberships, 'member')} · ${plural(r.adminFees, 'fee paid', 'fees paid')}`;

export function monthLabel(m: string) {
  const [y, mo] = m.split('-').map(Number);
  return new Date(Date.UTC(y, mo - 1, 1)).toLocaleDateString('en-IN', { month: 'long', year: 'numeric', timeZone: 'UTC' });
}

/** Last 12 months as 'YYYY-MM' (India time), newest first. */
export function lastMonths(n = 12) {
  const now = new Date(Date.now() + 5.5 * 3_600_000);
  return Array.from({ length: n }, (_, i) => new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - i, 1)).toISOString().slice(0, 7));
}

export function SummaryCards({ s, label }: { s: PointsSummary; label: string }) {
  const cards: [string, number, string?][] = [
    ['Referrals', s.referrals, 'signed up with the code'],
    ['Profiles completed', s.profilesCompleted, s.referrals ? `${Math.round((s.profilesCompleted / s.referrals) * 100)}% of referrals` : undefined],
    ['Memberships', s.memberships, `${num(s.membershipPoints)} points`],
    ['Admin fees paid', s.adminFees, `${num(s.adminFeePoints)} points`],
  ];
  return (
    <div>
      <p className="mb-2 text-xs font-semibold uppercase tracking-wider text-slate-500">{label}</p>
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
        <div className="col-span-2 flex items-center justify-between rounded-xl bg-ink p-4 text-paper lg:order-last lg:col-span-1 lg:block">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-paper/70">Total points</p>
          <p className="text-3xl font-black tabular-nums lg:mt-1 lg:text-2xl">{num(s.totalPoints)}</p>
        </div>
        {cards.map(([t, v, sub]) => (
          <div key={t} className="min-w-0 rounded-xl border border-slate-200 bg-white p-3.5 sm:p-4">
            <p className="text-[11px] font-semibold uppercase leading-tight tracking-wider text-slate-500">{t}</p>
            <p className="mt-1 text-2xl font-black tabular-nums">{num(v)}</p>
            {sub && <p className="mt-0.5 truncate text-xs text-slate-500">{sub}</p>}
          </div>
        ))}
      </div>
    </div>
  );
}

/** Last 12 months. Months with no activity are folded away until asked for. */
export function MonthlyTable({ rows, onPick, selected }: { rows: ({ month: string } & PointsSummary)[]; onPick?: (m: string) => void; selected?: string }) {
  const [showEmpty, setShowEmpty] = useState(false);
  const busy = (r: PointsSummary) => r.referrals + r.profilesCompleted + r.memberships + r.adminFees > 0;
  const shown = showEmpty ? rows : rows.filter(busy);
  const hidden = rows.length - rows.filter(busy).length;
  return (
    <div>
      {shown.length === 0 ? (
        <p className="px-1 py-6 text-center text-sm text-slate-500">No referral activity in the last 12 months.</p>
      ) : (
        <>
          {/* phones */}
          <ul className="divide-y divide-slate-100 md:hidden">
            {shown.map((r) => (
              <li key={r.month}>
                <button
                  type="button"
                  disabled={!onPick}
                  onClick={() => onPick?.(r.month)}
                  className={clsx('flex w-full items-center justify-between gap-3 px-1 py-3 text-left', selected === r.month && 'bg-brand-50/60')}
                >
                  <div className="min-w-0">
                    <p className="font-semibold text-slate-900">{monthLabel(r.month)}</p>
                    <p className="text-xs text-slate-500">{activityLine(r)}</p>
                  </div>
                  <span className="shrink-0 text-right">
                    <span className="block text-lg font-black tabular-nums">{num(r.totalPoints)}</span>
                    <span className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">points</span>
                  </span>
                </button>
              </li>
            ))}
          </ul>
          {/* wide screens */}
          <div className="hidden md:block">
            <Table>
              <thead>
                <tr>
                  <Th>Month</Th>
                  <Th className="text-right">Referrals</Th>
                  <Th className="text-right">Profiles completed</Th>
                  <Th className="text-right">Memberships</Th>
                  <Th className="text-right">Admin fees</Th>
                  <Th className="text-right">Points</Th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {shown.map((r) => (
                  <tr
                    key={r.month}
                    className={clsx(onPick && 'cursor-pointer hover:bg-slate-50', selected === r.month && 'bg-brand-50/60', !busy(r) && 'text-slate-400')}
                    onClick={() => onPick?.(r.month)}
                  >
                    <Td className="font-medium">{monthLabel(r.month)}</Td>
                    <Td className="text-right tabular-nums">{num(r.referrals)}</Td>
                    <Td className="text-right tabular-nums">{num(r.profilesCompleted)}</Td>
                    <Td className="text-right tabular-nums">{num(r.memberships)}</Td>
                    <Td className="text-right tabular-nums">{num(r.adminFees)}</Td>
                    <Td className="text-right font-semibold tabular-nums">{num(r.totalPoints)}</Td>
                  </tr>
                ))}
              </tbody>
            </Table>
          </div>
        </>
      )}
      {hidden > 0 && (
        <button type="button" className="mt-2 px-1 text-xs font-semibold text-brand-700 hover:underline" onClick={() => setShowEmpty((v) => !v)}>
          {showEmpty ? 'Hide months with no activity' : `Show ${hidden} month${hidden === 1 ? '' : 's'} with no activity`}
        </button>
      )}
    </div>
  );
}

// ---------------------------------------------------------------- referred athletes

type Stage = 'NOT_STARTED' | 'IN_PROGRESS' | 'COMPLETE' | 'MEMBER' | 'FEE_PAID';

const STAGE: Record<Stage, { label: string; tone: 'gray' | 'amber' | 'blue' | 'green' }> = {
  NOT_STARTED: { label: 'Profile not started', tone: 'gray' },
  IN_PROGRESS: { label: 'Filling profile', tone: 'amber' },
  COMPLETE: { label: 'Profile complete', tone: 'blue' },
  MEMBER: { label: 'Member', tone: 'green' },
  FEE_PAID: { label: 'Admin fee paid', tone: 'green' },
};

function stageOf(r: ReferredRow): Stage {
  if (r.adminFeeAt) return 'FEE_PAID';
  if (r.membershipAt) return 'MEMBER';
  if (r.profileCompletedAt) return 'COMPLETE';
  return !r.profileStatus || r.profileStatus === 'NOT_STARTED' ? 'NOT_STARTED' : 'IN_PROGRESS';
}

function profileText(s?: string) {
  if (!s || s === 'NOT_STARTED') return 'No profile yet';
  if (s === 'DRAFT') return 'Profile in draft';
  return `Profile ${statusLabel(s).toLowerCase()}`;
}

const GENDER: Record<string, string> = { MALE: 'Male', FEMALE: 'Female', OTHER: 'Other' };

/** Sport · City, State · Female, 17 */
function aboutLine(r: ReferredRow) {
  const place = [r.city, r.state].filter(Boolean).join(', ');
  const who = [r.gender ? GENDER[r.gender] ?? r.gender : null, r.age != null ? `${r.age} yrs` : null].filter(Boolean).join(', ');
  return [r.sport, place, who].filter(Boolean).join(' · ');
}

/** Signed up → Profile → Membership → Admin fee, with the date each step happened. */
function Progress({ r }: { r: ReferredRow }) {
  const steps: [string, string | null][] = [
    ['Signed up', r.signedUpAt],
    ['Profile', r.profileCompletedAt],
    ['Member', r.membershipAt],
    ['Admin fee', r.adminFeeAt],
  ];
  return (
    <ol className="grid grid-cols-4 gap-1">
      {steps.map(([label, at], i) => (
        <li key={label} className="min-w-0" title={at ? `${label}: ${dateTime(at)}` : `${label}: not yet`}>
          <div className="flex items-center">
            <span className={clsx('size-2.5 shrink-0 rounded-full', at ? 'bg-emerald-500' : 'bg-slate-200 ring-1 ring-inset ring-slate-300')} />
            {i < steps.length - 1 && <span className={clsx('h-0.5 flex-1', steps[i + 1][1] ? 'bg-emerald-500' : 'bg-slate-200')} />}
          </div>
          <p className={clsx('mt-1 truncate text-[11px] font-semibold', at ? 'text-slate-700' : 'text-slate-400')}>{label}</p>
          <p className="truncate text-[10px] text-slate-500">{at ? date(at, { day: 'numeric', month: 'short' }) : '—'}</p>
        </li>
      ))}
    </ol>
  );
}

function ReviewBadge({ review }: { review: string }) {
  if (review === 'OK') return null;
  return <Badge tone={review === 'HELD' ? 'amber' : 'red'}>{review === 'HELD' ? 'On hold' : 'Not counted'}</Badge>;
}

function Contact({ r, full }: { r: ReferredRow; full: boolean }) {
  if (!r.phone && !r.email) return <span className="text-slate-400">—</span>;
  return (
    <div className="min-w-0 space-y-0.5 text-xs">
      {r.phone && (full ? <a href={`tel:${r.phone}`} className="block whitespace-nowrap font-medium text-brand-700 hover:underline">{r.phone}</a> : <p className="whitespace-nowrap font-mono text-slate-600">{r.phone}</p>)}
      {full && r.email && <a href={`mailto:${r.email}`} className="block truncate text-brand-700 hover:underline">{r.email}</a>}
    </div>
  );
}

/**
 * Everyone who signed up with the code: who they are, how far they have got, and the points they brought.
 * `fullContact` (super admins) shows phone and email; employees see a masked phone only.
 */
export function HistoryTable({ rows, fullContact = false }: { rows: ReferredRow[]; fullContact?: boolean }) {
  const [q, setQ] = useState('');
  const [stage, setStage] = useState<Stage | ''>('');
  const counts = useMemo(() => {
    const c: Partial<Record<Stage, number>> = {};
    for (const r of rows) c[stageOf(r)] = (c[stageOf(r)] ?? 0) + 1;
    return c;
  }, [rows]);
  const filtered = useMemo(() => {
    const needle = q.trim().toLowerCase();
    return rows.filter(
      (r) =>
        (!stage || stageOf(r) === stage) &&
        (!needle || [r.name, r.athleteCode, r.sport, r.city, r.state, r.phone, r.email, r.code].some((v) => v?.toLowerCase().includes(needle))),
    );
  }, [rows, q, stage]);

  if (!rows.length) return <EmptyState title="No referrals here yet">Athletes who sign up with the code appear here, with how far they have got.</EmptyState>;

  return (
    <div className="space-y-3">
      <div className="flex flex-col gap-2 lg:flex-row lg:items-center">
        <div className="shrink-0 lg:w-72">
          <Input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search name, athlete ID, sport, city…" aria-label="Search referrals" />
        </div>
        <div className="-mx-1 flex gap-1.5 overflow-x-auto px-1 pb-1 sm:flex-wrap sm:overflow-visible sm:pb-0">
          <Chip active={!stage} onClick={() => setStage('')}>All {rows.length}</Chip>
          {(Object.keys(STAGE) as Stage[])
            .filter((s) => counts[s])
            .map((s) => (
              <Chip key={s} active={stage === s} onClick={() => setStage(stage === s ? '' : s)}>
                {STAGE[s].label} {counts[s]}
              </Chip>
            ))}
        </div>
      </div>

      {filtered.length === 0 ? (
        <p className="py-6 text-center text-sm text-slate-500">No referrals match.</p>
      ) : (
        <>
          {/* phones and tablets */}
          <ul className="space-y-3 lg:hidden">
            {filtered.map((r, i) => {
              const st = STAGE[stageOf(r)];
              const pts = r.membershipPoints + r.adminFeePoints;
              return (
                <li key={`${r.athleteCode ?? r.name ?? ''}-${r.signedUpAt}-${i}`} className="rounded-xl border border-slate-200 bg-white p-4">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="truncate font-semibold text-slate-900">{r.name ?? 'Name not given yet'}</p>
                      {r.athleteCode && <p className="mt-0.5 font-mono text-xs text-slate-500">{r.athleteCode}</p>}
                      <p className="text-xs text-slate-500">Signed up {dateTime(r.signedUpAt)}</p>
                    </div>
                    <div className="shrink-0 text-right">
                      <p className="text-lg font-black tabular-nums">{num(pts)}</p>
                      <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">points</p>
                    </div>
                  </div>
                  {aboutLine(r) && <p className="mt-2 text-sm text-slate-700">{aboutLine(r)}</p>}
                  <div className="mt-2 flex flex-wrap items-center gap-1.5">
                    <Badge tone={st.tone} dot>{st.label}</Badge>
                    <ReviewBadge review={r.review} />
                    <span className="text-xs text-slate-500">{profileText(r.profileStatus)}</span>
                  </div>
                  <div className="mt-3 border-t border-slate-100 pt-3">
                    <Progress r={r} />
                  </div>
                  {(r.phone || r.email) && (
                    <div className="mt-3 border-t border-slate-100 pt-3">
                      <Contact r={r} full={fullContact} />
                    </div>
                  )}
                </li>
              );
            })}
          </ul>

          {/* wide screens */}
          <div className="hidden lg:block">
            <Table>
              <thead>
                <tr>
                  <Th>Athlete</Th>
                  <Th>{fullContact ? 'Contact' : 'Mobile'}</Th>
                  <Th>Signed up</Th>
                  <Th className="w-[19rem]">Progress</Th>
                  <Th className="text-right">Points</Th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filtered.map((r, i) => {
                  const st = STAGE[stageOf(r)];
                  return (
                    <tr key={`${r.athleteCode ?? r.name ?? ''}-${r.signedUpAt}-${i}`} className="align-top">
                      <Td>
                        <p className="font-semibold text-slate-900">{r.name ?? <span className="font-normal text-slate-400">Name not given yet</span>}</p>
                        {r.athleteCode && <p className="font-mono text-xs text-slate-500">{r.athleteCode}</p>}
                        {aboutLine(r) && <p className="mt-0.5 text-xs text-slate-600">{aboutLine(r)}</p>}
                        <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                          <Badge tone={st.tone} dot>{st.label}</Badge>
                          <ReviewBadge review={r.review} />
                        </div>
                      </Td>
                      <Td>
                        <Contact r={r} full={fullContact} />
                      </Td>
                      <Td className="whitespace-nowrap text-xs text-slate-700">
                        {dateTime(r.signedUpAt)}
                        <span className="block font-mono text-[11px] text-slate-400">code {r.code}</span>
                      </Td>
                      <Td>
                        <Progress r={r} />
                      </Td>
                      <Td className="text-right">
                        <p className="font-bold tabular-nums">{num(r.membershipPoints + r.adminFeePoints)}</p>
                        {(r.membershipPoints > 0 || r.adminFeePoints > 0) && (
                          <p className="whitespace-nowrap text-[11px] text-slate-500">
                            {[r.membershipPoints && `${num(r.membershipPoints)} membership`, r.adminFeePoints && `${num(r.adminFeePoints)} fee`].filter(Boolean).join(' · ')}
                          </p>
                        )}
                      </Td>
                    </tr>
                  );
                })}
              </tbody>
            </Table>
          </div>
        </>
      )}
    </div>
  );
}

function Chip({ active, onClick, children }: { active: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      className={clsx(
        'shrink-0 whitespace-nowrap rounded-full px-3 py-1.5 text-xs font-semibold ring-1 ring-inset transition',
        active ? 'bg-ink text-paper ring-ink' : 'bg-white text-slate-600 ring-slate-300 hover:bg-slate-50',
      )}
    >
      {children}
    </button>
  );
}
