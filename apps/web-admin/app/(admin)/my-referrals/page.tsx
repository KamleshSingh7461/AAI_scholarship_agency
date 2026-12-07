'use client';
import clsx from 'clsx';
import { useState } from 'react';
import { date, dateTime } from '@aci/web-shared';
import { useApi } from '@aci/web-shared/hooks';
import { Alert, Badge, Card, EmptyState, PageLoader, useToast } from '@aci/web-shared/ui';
import { HistoryTable, lastMonths, monthLabel, MonthlyTable, SummaryCards, type PointsSummary, type ReferredRow } from '@/components/referral-points';

interface Mine {
  links: { code: string; active: boolean; signupLink: string; websiteLink: string }[];
  me: {
    name: string;
    designation: string | null;
    employeeId: string | null;
    team: string | null;
    city: string | null;
    joinedOn: string | null;
    phone: string | null;
    email: string | null;
    addedBy: string | null;
    addedOn: string;
    lastInviteAt: string | null;
  } | null;
  allTime: PointsSummary | null;
  period: PointsSummary | null;
  monthly: ({ month: string } & PointsSummary)[];
  history: ReferredRow[];
}

/** 'Dec 26' */
const shortMonth = (m: string) => {
  const [y, mo] = m.split('-').map(Number);
  return new Date(Date.UTC(y, mo - 1, 1)).toLocaleDateString('en-IN', { month: 'short', year: '2-digit', timeZone: 'UTC' });
};

export default function MyReferralsPage() {
  const toast = useToast();
  const [month, setMonth] = useState('');
  const { data, error } = useApi<Mine>('/marketing/my-referrals', month ? { month } : undefined);

  if (error) return <Alert tone="error" title="Could not load your referrals">{(error as Error).message}</Alert>;
  if (!data) return <PageLoader />;

  const copy = async (t: string, what: string) => {
    try {
      await navigator.clipboard.writeText(t);
      toast.success(`${what} copied`);
    } catch {
      toast.error('Copy failed — press and hold the text to copy it');
    }
  };

  if (!data.links.length) {
    return (
      <div className="mx-auto max-w-xl py-10">
        <EmptyState title="No referral code on this number">Ask your manager to add this mobile number to your referral code in Membership &amp; rewards → Employees.</EmptyState>
      </div>
    );
  }

  const me = data.me;
  const firstName = (me?.name ?? '').split(' ')[0];
  const all = data.allTime;

  return (
    <div className="space-y-6 sm:space-y-8">
      {/* Greeting and the all-time headline */}
      <section className="overflow-hidden rounded-2xl bg-ink text-paper">
        <div className="flex flex-col gap-5 p-5 sm:p-7 lg:flex-row lg:items-end lg:justify-between">
          <div className="min-w-0">
            <p className="eyebrow text-[0.62rem] text-paper/55">My referrals</p>
            <h1 className="mt-1 text-2xl font-black tracking-tight sm:text-3xl">{firstName ? `Hi ${firstName}` : 'Your referrals'}</h1>
            <p className="mt-1 max-w-xl text-sm text-paper/70">
              Athletes who signed up with your code, how far they have got, and the points you earned. Points count once the athlete&apos;s profile is complete.
            </p>
          </div>
          {all && (
            <div className="grid shrink-0 grid-cols-3 gap-2 text-center sm:gap-3">
              {(
                [
                  ['Referred', all.referrals],
                  ['Paid', all.memberships + all.adminFees],
                  ['Points', all.totalPoints],
                ] as const
              ).map(([label, v]) => (
                <div key={label} className="rounded-xl bg-paper/10 px-3 py-2.5 sm:px-5">
                  <p className="text-xl font-black tabular-nums sm:text-2xl">{v.toLocaleString('en-IN')}</p>
                  <p className="text-[10px] font-semibold uppercase tracking-wider text-paper/60">{label}</p>
                </div>
              ))}
            </div>
          )}
        </div>
      </section>

      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,22rem)] lg:gap-6">
        {/* Code and links to share */}
        <div className="min-w-0 space-y-4">
          {data.links.map((l) => {
            const message = `Join Alumni Connect India and apply for sports scholarships. Sign up with my referral code ${l.code}: ${l.signupLink}`;
            return (
              <Card key={l.code} title="Share your code" subtitle={l.active ? 'Athletes who sign up with it are credited to you.' : 'This code is switched off — new sign-ups are not credited. Ask your manager.'}>
                <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border-2 border-dashed border-slate-300 bg-slate-50 px-4 py-3">
                  <div className="min-w-0">
                    <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">Your referral code</p>
                    <p className="break-all font-mono text-2xl font-black tracking-wider text-slate-900 sm:text-3xl">{l.code}</p>
                  </div>
                  <div className="flex items-center gap-2">
                    {l.active ? <Badge tone="green" dot>Active</Badge> : <Badge tone="gray">Off</Badge>}
                    <button type="button" onClick={() => copy(l.code, 'Code')} className="rounded-lg bg-white px-3 py-2 text-sm font-semibold ring-1 ring-inset ring-slate-300 hover:bg-slate-100">
                      Copy code
                    </button>
                  </div>
                </div>
                <div className="mt-4 grid gap-2 sm:grid-cols-2">
                  <a
                    href={`https://wa.me/?text=${encodeURIComponent(message)}`}
                    target="_blank"
                    rel="noreferrer"
                    aria-disabled={!l.active}
                    className={clsx('flex h-11 items-center justify-center rounded-lg bg-emerald-600 px-4 text-sm font-semibold text-white hover:bg-emerald-700', !l.active && 'pointer-events-none opacity-50')}
                  >
                    Share on WhatsApp
                  </a>
                  <button type="button" onClick={() => copy(message, 'Message')} className="h-11 rounded-lg px-4 text-sm font-semibold ring-1 ring-inset ring-slate-300 hover:bg-slate-50">
                    Copy invite message
                  </button>
                </div>
                <div className="mt-4 space-y-3 border-t border-slate-100 pt-4">
                  <LinkRow label="Sign-up link" hint="Opens sign-up with your code filled in" url={l.signupLink} onCopy={() => copy(l.signupLink, 'Sign-up link')} />
                  <LinkRow label="Website link" hint="Our website; your code is kept if they sign up later" url={l.websiteLink} onCopy={() => copy(l.websiteLink, 'Website link')} />
                </div>
              </Card>
            );
          })}
        </div>

        {/* Who I am in the programme */}
        {me && (
          <Card title="My profile" subtitle="As your manager has it. Ask them to correct anything.">
            <dl className="grid grid-cols-2 gap-x-4 gap-y-3 text-sm">
              <Item label="Name">{me.name}</Item>
              <Item label="Designation">{me.designation}</Item>
              <Item label="Employee ID">{me.employeeId && <span className="font-mono">{me.employeeId}</span>}</Item>
              <Item label="Team / branch">{me.team}</Item>
              <Item label="City">{me.city}</Item>
              <Item label="Joined">{me.joinedOn && date(me.joinedOn)}</Item>
              <Item label="Mobile (login)">{me.phone}</Item>
              <Item label="Email" wide>
                {me.email}
              </Item>
              <Item label="In the programme since" wide>
                {date(me.addedOn)}
                {me.addedBy ? ` · added by ${me.addedBy}` : ''}
              </Item>
              {me.lastInviteAt && (
                <Item label="Last invite sent" wide>
                  {dateTime(me.lastInviteAt)}
                </Item>
              )}
            </dl>
          </Card>
        )}
      </div>

      {/* Period */}
      <section className="space-y-4">
        <h2 className="text-lg font-bold text-slate-900">{month ? monthLabel(month) : 'All time'}</h2>
        <div className="-mx-4 flex gap-1.5 overflow-x-auto px-4 pb-1 sm:mx-0 sm:flex-wrap sm:px-0">
          <MonthChip active={!month} onClick={() => setMonth('')}>
            All time
          </MonthChip>
          {lastMonths().map((m) => (
            <MonthChip key={m} active={month === m} onClick={() => setMonth(m)}>
              {shortMonth(m)}
            </MonthChip>
          ))}
        </div>
        {data.period && <SummaryCards s={data.period} label={month ? `In ${monthLabel(month)}` : 'Since you started'} />}
      </section>

      <Card
        title={month ? `Athletes active in ${monthLabel(month)}` : 'Athletes who signed up with your code'}
        subtitle="Who they are, how far they have got and the points each one earned you. Mobile numbers are partly hidden to protect athletes."
      >
        <HistoryTable rows={data.history} />
      </Card>

      <Card title="Month by month" subtitle="Tap a month to see just that month.">
        <MonthlyTable rows={data.monthly} onPick={setMonth} selected={month} />
      </Card>
    </div>
  );
}

function Item({ label, children, wide }: { label: string; children: React.ReactNode; wide?: boolean }) {
  return (
    <div className={clsx('min-w-0', wide && 'col-span-2')}>
      <dt className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">{label}</dt>
      <dd className="mt-0.5 break-words text-slate-900">{children || <span className="text-slate-400">—</span>}</dd>
    </div>
  );
}

function MonthChip({ active, onClick, children }: { active: boolean; onClick: () => void; children: React.ReactNode }) {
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

function LinkRow({ label, hint, url, onCopy }: { label: string; hint: string; url: string; onCopy: () => void }) {
  return (
    <div className="flex items-center justify-between gap-3">
      <div className="min-w-0">
        <p className="text-xs font-semibold text-slate-800">{label}</p>
        <p className="truncate font-mono text-xs text-slate-500" title={url}>
          {url}
        </p>
        <p className="text-[11px] text-slate-400">{hint}</p>
      </div>
      <button type="button" onClick={onCopy} className="shrink-0 rounded-lg px-3 py-2 text-xs font-semibold ring-1 ring-inset ring-slate-300 hover:bg-slate-50">
        Copy
      </button>
    </div>
  );
}
