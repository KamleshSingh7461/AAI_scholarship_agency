'use client';
// Employee referral points: summary cards and tables shared by "My referrals" (employees) and Membership & rewards (admin).
import { date } from '@aci/web-shared';
import { Badge, EmptyState, Table, Td, Th } from '@aci/web-shared/ui';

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
    ['Referrals', s.referrals, 'signed up with your code'],
    ['Profiles completed', s.profilesCompleted],
    ['Memberships bought', s.memberships, `${num(s.membershipPoints)} points`],
    ['Admin fees paid', s.adminFees, `${num(s.adminFeePoints)} points`],
    ['Total points', s.totalPoints],
  ];
  return (
    <div>
      <p className="mb-2 text-xs font-semibold uppercase tracking-wider text-slate-500">{label}</p>
      <div className="grid gap-3 sm:grid-cols-3 lg:grid-cols-5">
        {cards.map(([t, v, sub]) => (
          <div key={t} className={`rounded-xl border p-4 ${t === 'Total points' ? 'border-ink bg-ink text-paper' : 'border-slate-200 bg-white'}`}>
            <p className={`text-[11px] font-semibold uppercase tracking-wider ${t === 'Total points' ? 'text-paper/70' : 'text-slate-500'}`}>{t}</p>
            <p className="mt-1 text-2xl font-black tabular-nums">{num(v)}</p>
            {sub && <p className={`mt-1 text-xs ${t === 'Total points' ? 'text-paper/70' : 'text-slate-500'}`}>{sub}</p>}
          </div>
        ))}
      </div>
    </div>
  );
}

export function MonthlyTable({ rows, onPick }: { rows: ({ month: string } & PointsSummary)[]; onPick?: (m: string) => void }) {
  return (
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
      <tbody>
        {rows.map((r) => (
          <tr key={r.month} className={onPick ? 'cursor-pointer hover:bg-slate-50' : ''} onClick={() => onPick?.(r.month)}>
            <Td>{monthLabel(r.month)}</Td>
            <Td className="text-right tabular-nums">{num(r.referrals)}</Td>
            <Td className="text-right tabular-nums">{num(r.profilesCompleted)}</Td>
            <Td className="text-right tabular-nums">{num(r.memberships)}</Td>
            <Td className="text-right tabular-nums">{num(r.adminFees)}</Td>
            <Td className="text-right font-semibold tabular-nums">{num(r.totalPoints)}</Td>
          </tr>
        ))}
      </tbody>
    </Table>
  );
}

export function HistoryTable({ rows }: { rows: ReferredRow[] }) {
  if (!rows.length) return <EmptyState title="No referrals here">Athletes who sign up with the code appear here.</EmptyState>;
  const d = (v: string | null) => (v ? date(v) : '—');
  return (
    <Table>
      <thead>
        <tr>
          <Th>Athlete</Th>
          <Th>Signed up</Th>
          <Th>Profile completed</Th>
          <Th>Membership</Th>
          <Th>Admin fee</Th>
          <Th className="text-right">Points</Th>
        </tr>
      </thead>
      <tbody>
        {rows.map((r, i) => (
          <tr key={i}>
            <Td>
              <p className="font-medium">{r.name ?? 'Profile not started'}</p>
              <p className="text-xs text-slate-500">
                {r.code}
                {r.review !== 'OK' && (
                  <Badge tone="amber" className="ml-2">
                    {r.review === 'HELD' ? 'On hold' : 'Not counted'}
                  </Badge>
                )}
              </p>
            </Td>
            <Td>{d(r.signedUpAt)}</Td>
            <Td>{r.profileCompletedAt ? d(r.profileCompletedAt) : <span className="text-slate-400">Not yet</span>}</Td>
            <Td>{r.membershipAt ? `${d(r.membershipAt)} · ${r.membershipPoints} pts` : '—'}</Td>
            <Td>{r.adminFeeAt ? `${d(r.adminFeeAt)} · ${r.adminFeePoints} pts` : '—'}</Td>
            <Td className="text-right font-semibold tabular-nums">{num(r.membershipPoints + r.adminFeePoints)}</Td>
          </tr>
        ))}
      </tbody>
    </Table>
  );
}

