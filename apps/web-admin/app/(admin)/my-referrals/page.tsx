'use client';
import { useState } from 'react';
import { useApi } from '@aci/web-shared/hooks';
import { Alert, Card, EmptyState, PageHeader, PageLoader, Select, useToast } from '@aci/web-shared/ui';
import { HistoryTable, lastMonths, monthLabel, MonthlyTable, SummaryCards, type PointsSummary, type ReferredRow } from '@/components/referral-points';

interface Mine {
  links: { code: string; active: boolean; signupLink: string; websiteLink: string }[];
  allTime: PointsSummary | null;
  period: PointsSummary | null;
  monthly: ({ month: string } & PointsSummary)[];
  history: ReferredRow[];
}

export default function MyReferralsPage() {
  const toast = useToast();
  const [month, setMonth] = useState('');
  const { data, error } = useApi<Mine>('/marketing/my-referrals', month ? { month } : undefined);

  if (error) return <Alert tone="error" title="Could not load your referrals">{(error as Error).message}</Alert>;
  if (!data) return <PageLoader />;

  const copy = (t: string) => navigator.clipboard?.writeText(t).then(() => toast.success('Copied'));

  return (
    <div className="space-y-8">
      <PageHeader
        title="My referrals"
        breadcrumb="Home / My referrals"
        subtitle="Athletes who signed up with your code, and the points you earned. Points count once the athlete's profile is complete: membership bought and admin fee paid. Points are for performance tracking only."
      />

      {!data.links.length ? (
        <EmptyState title="No referral code on this number">Ask your manager to add this mobile number to your referral code.</EmptyState>
      ) : (
        <>
          <div className="grid gap-4 lg:grid-cols-2">
            {data.links.map((l) => (
              <Card key={l.code} title={`Code ${l.code}`} subtitle={l.active ? 'Active' : 'Switched off — new sign-ups are not credited'}>
                <div className="space-y-2 text-sm">
                  <LinkRow label="Sign-up link" url={l.signupLink} onCopy={copy} />
                  <LinkRow label="Website link" url={l.websiteLink} onCopy={copy} />
                </div>
              </Card>
            ))}
          </div>

          <div className="flex flex-wrap items-end gap-3">
            <div className="w-56">
              <Select value={month} onChange={(e) => setMonth(e.target.value)} aria-label="Month">
                <option value="">All time</option>
                {lastMonths().map((m) => (
                  <option key={m} value={m}>
                    {monthLabel(m)}
                  </option>
                ))}
              </Select>
            </div>
          </div>

          {data.period && <SummaryCards s={data.period} label={month ? monthLabel(month) : 'All time'} />}

          <Card title="Month by month" subtitle="Click a month to filter.">
            <MonthlyTable rows={data.monthly} onPick={setMonth} />
          </Card>

          <Card title={month ? `Referral activity in ${monthLabel(month)}` : 'All referrals'}>
            <HistoryTable rows={data.history} />
          </Card>
        </>
      )}
    </div>
  );
}

function LinkRow({ label, url, onCopy }: { label: string; url: string; onCopy: (t: string) => void }) {
  return (
    <div className="flex items-center justify-between gap-3">
      <div className="min-w-0">
        <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">{label}</p>
        <p className="truncate font-mono text-xs text-slate-700">{url}</p>
      </div>
      <button type="button" onClick={() => onCopy(url)} className="shrink-0 rounded-lg px-3 py-1.5 text-xs font-semibold ring-1 ring-inset ring-slate-300">
        Copy
      </button>
    </div>
  );
}
