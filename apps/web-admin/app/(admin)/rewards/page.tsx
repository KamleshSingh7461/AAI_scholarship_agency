'use client';
import { useEffect, useState } from 'react';
import { apiGet, apiPatch, apiPost, apiPut, date, dateTime, openDocument, relative } from '@aci/web-shared';
import { useApi } from '@aci/web-shared/hooks';
import { Alert, Badge, Button, Card, Checkbox, EmptyState, Field, Input, Modal, PageHeader, PageLoader, Pagination, Select, Stat, StatusBadge, Table, Tabs, Td, Textarea, Th, useToast } from '@aci/web-shared/ui';
import { activityLine, HistoryTable, lastMonths, monthLabel, MonthlyTable, SummaryCards, type PointsSummary, type ReferredRow } from '@/components/referral-points';
import { useUrlState } from '@/lib/url-state';

type Tab = 'overview' | 'members' | 'perks' | 'coins' | 'athletes' | 'employees' | 'settings';

const num = (n: number) => n.toLocaleString('en-IN');
const inr = (n: number) => `₹${n.toLocaleString('en-IN', { maximumFractionDigits: 2 })}`;

const COIN_KIND: Record<string, string> = {
  MEMBERSHIP_WELCOME: 'Membership welcome',
  REFERRAL: 'Athlete referral',
  REFERRAL_BONUS: 'Referral bonus (share)',
  REFERRAL_BOOST: 'Member referral boost',
  ADMIN_CREDIT: 'Added by admin',
  ADMIN_DEBIT: 'Removed by admin',
  EXPIRED: 'Expired',
  REDEEMED: 'Redeemed',
  REVERSAL: 'Reversed (refund)',
};

export default function RewardsPage() {
  const [tab, setTab] = useUrlState<Tab>('tab', 'overview', ['overview', 'members', 'perks', 'coins', 'athletes', 'employees', 'settings']);
  return (
    <div className="space-y-6">
      <PageHeader
        title="Membership & rewards"
        breadcrumb="Home / Membership & rewards"
        subtitle="Athlete membership, ACI Coins (athletes' rewards) and employee referral points (internal performance only — never coins). Every reward waits until the athlete's profile is complete."
      />
      <Tabs
        tabs={[
          { value: 'overview' as const, label: 'Overview' },
          { value: 'members' as const, label: 'Members & coupons' },
          { value: 'perks' as const, label: 'Perks to deliver' },
          { value: 'coins' as const, label: 'ACI Coins wallets' },
          { value: 'athletes' as const, label: 'Athlete referrals' },
          { value: 'employees' as const, label: 'Employees' },
          { value: 'settings' as const, label: 'Settings' },
        ]}
        value={tab}
        onChange={setTab}
      />
      {tab === 'overview' && <Overview />}
      {tab === 'members' && <Members />}
      {tab === 'perks' && <Perks />}
      {tab === 'coins' && <Coins />}
      {tab === 'athletes' && <AthleteReferrals />}
      {tab === 'employees' && <EmployeePoints />}
      {tab === 'settings' && <SettingsTab />}
    </div>
  );
}

// ---------------------------------------------------------------- overview

interface Overview {
  members: { active: number; sold: number; revenueInr: number; gstInr: number };
  coins: { outstanding: number; byKind: { kind: string; coins: number; entries: number }[] };
  employeePoints: { kind: string; points: number; conversions: number }[];
}

function Overview() {
  const { data, error } = useApi<Overview>('/marketing/rewards/overview');
  if (error) return <Alert tone="error" title="Could not load">{(error as Error).message}</Alert>;
  if (!data) return <PageLoader />;
  const k = (kind: string) => data.coins.byKind.find((x) => x.kind === kind)?.coins ?? 0;
  const p = (kind: string) => data.employeePoints.find((x) => x.kind === kind);
  return (
    <div className="space-y-6">
      <p className="text-sm text-slate-500">Last 30 days, except members now and coins outstanding.</p>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Stat label="Members now" value={num(data.members.active)} />
        <Stat label="Memberships sold" value={num(data.members.sold)} sub={`${inr(data.members.revenueInr)} incl. ${inr(data.members.gstInr)} GST`} />
        <Stat label="ACI Coins outstanding" value={num(data.coins.outstanding)} sub="unspent, not expired" />
        <Stat label="Employee points" value={num((p('MEMBERSHIP')?.points ?? 0) + (p('ADMIN_FEE')?.points ?? 0))} sub={`${p('MEMBERSHIP')?.conversions ?? 0} memberships · ${p('ADMIN_FEE')?.conversions ?? 0} admin fees`} />
      </div>
      <Card title="ACI Coins by source" subtitle="Membership welcome rewards and athlete referral rewards are reported separately.">
        <Table>
          <thead>
            <tr>
              <Th>Source</Th>
              <Th className="text-right">Coins</Th>
              <Th className="text-right">Entries</Th>
            </tr>
          </thead>
          <tbody>
            {['MEMBERSHIP_WELCOME', 'REFERRAL', 'REFERRAL_BONUS', 'ADMIN_CREDIT', 'ADMIN_DEBIT', 'REVERSAL', 'EXPIRED', 'REDEEMED'].map((kind) => (
              <tr key={kind}>
                <Td>{COIN_KIND[kind]}</Td>
                <Td className="text-right tabular-nums">{num(k(kind))}</Td>
                <Td className="text-right tabular-nums">{num(data.coins.byKind.find((x) => x.kind === kind)?.entries ?? 0)}</Td>
              </tr>
            ))}
          </tbody>
        </Table>
      </Card>
    </div>
  );
}

// ---------------------------------------------------------------- members & FGSN coupons

interface MemberRow {
  id: string;
  membershipNo: string;
  userId: string;
  name: string | null;
  athleteCode: string | null;
  status: string;
  amountInr: number;
  paidAt: string | null;
  startsAt: string | null;
  endsAt: string | null;
  couponCode: string | null;
  invoiceNo: string | null;
  invoiceDocumentId: string | null;
}

function Members() {
  const toast = useToast();
  const [status, setStatus] = useUrlState('memberStatus', '');
  const [page, setPage] = useUrlState('memberPage', 1);
  const { data } = useApi<{ items: MemberRow[]; total: number; pageSize: number }>('/marketing/rewards/members', { page, pageSize: 25, ...(status ? { status } : {}) });
  const [busy, setBusy] = useState(false);

  const exportCoupons = async () => {
    setBusy(true);
    try {
      const rows = await apiGet<Record<string, string | null>[]>('/marketing/rewards/coupons');
      if (!rows.length) {
        toast.error('No coupons issued yet');
        return;
      }
      const cols = ['couponCode', 'membershipNo', 'status', 'name', 'athleteCode', 'email', 'phone', 'startsAt', 'endsAt'];
      const esc = (v: unknown) => `"${String(v ?? '').replace(/"/g, '""')}"`;
      const csv = [cols.join(','), ...rows.map((r) => cols.map((c) => esc(r[c])).join(','))].join('\n');
      const a = document.createElement('a');
      a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv' }));
      a.download = `fgsn-coupons-${new Date().toISOString().slice(0, 10)}.csv`;
      a.click();
    } catch (err) {
      toast.error((err as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Card
      title="Members"
      subtitle="Each paid membership gets its own FGSN Learn coupon code. Download the list to send to FGSN — they set the discount."
      actions={
        <div className="flex gap-2">
          <Select value={status} onChange={(e) => { setStatus(e.target.value); setPage(1); }} aria-label="Status">
            <option value="">All paid</option>
            <option value="ACTIVE">Active</option>
            <option value="EXPIRED">Expired</option>
            <option value="REFUNDED">Refunded</option>
            <option value="PENDING">Unpaid attempts</option>
          </Select>
          <Button variant="secondary" loading={busy} onClick={exportCoupons}>
            Download coupons (CSV)
          </Button>
        </div>
      }
    >
      {!data ? (
        <PageLoader />
      ) : data.items.length === 0 ? (
        <EmptyState title="No members yet">Athletes buy membership from the Membership page of their portal.</EmptyState>
      ) : (
        <>
          <Table>
            <thead>
              <tr>
                <Th>Athlete</Th>
                <Th>Membership</Th>
                <Th>Status</Th>
                <Th>Valid</Th>
                <Th>FGSN coupon</Th>
                <Th>Tax invoice</Th>
                <Th className="text-right">Paid</Th>
              </tr>
            </thead>
            <tbody>
              {data.items.map((m) => (
                <tr key={m.id}>
                  <Td>
                    <p className="font-medium">{m.name ?? '—'}</p>
                    <p className="text-xs text-slate-500">{m.athleteCode ?? ''}</p>
                  </Td>
                  <Td className="font-mono text-xs">{m.membershipNo}</Td>
                  <Td>
                    <StatusBadge status={m.status} />
                  </Td>
                  <Td className="text-xs">{m.startsAt ? `${date(m.startsAt)} – ${m.endsAt ? date(m.endsAt) : ''}` : '—'}</Td>
                  <Td className="font-mono text-xs">{m.couponCode ?? '—'}</Td>
                  <Td className="text-xs">
                    {m.invoiceDocumentId ? (
                      <button type="button" className="font-semibold text-brand-700 hover:underline" onClick={() => openDocument(m.invoiceDocumentId!)}>
                        {m.invoiceNo}
                      </button>
                    ) : m.paidAt ? (
                      <span className="text-slate-500">{m.invoiceNo ?? 'Being issued'}</span>
                    ) : (
                      '—'
                    )}
                  </Td>
                  <Td className="text-right text-xs">
                    {inr(m.amountInr)}
                    <br />
                    <span className="text-slate-500">{m.paidAt ? dateTime(m.paidAt) : 'not paid'}</span>
                  </Td>
                </tr>
              ))}
            </tbody>
          </Table>
          <Pagination page={page} totalPages={Math.ceil(data.total / data.pageSize)} total={data.total} onPage={setPage} />
        </>
      )}
    </Card>
  );
}

// ---------------------------------------------------------------- member-referral perks

const PERK: Record<string, string> = { MASTERCLASS: 'FGSN masterclass coupon', GOODIE_BAG: 'Goodie bag', ELITE_BADGE: 'Elite badge' };

interface PerkRow {
  id: string;
  userId: string;
  kind: string;
  milestone: number;
  couponCode: string | null;
  status: string;
  unlockedAt: string;
  deliveredAt: string | null;
  deliveredByName: string | null;
  note: string | null;
  name: string | null;
  athleteCode: string | null;
  phone: string | null;
  email: string | null;
  address: string | null;
}

function Perks() {
  const toast = useToast();
  const [status, setStatus] = useUrlState('perkStatus', 'UNLOCKED');
  const [kind, setKind] = useUrlState('perkKind', '');
  const [page, setPage] = useUrlState('perkPage', 1);
  const { data, mutate } = useApi<{ items: PerkRow[]; total: number; pageSize: number; goodieBagsToSend: number }>('/marketing/rewards/perks', {
    page,
    pageSize: 25,
    ...(status ? { status } : {}),
    ...(kind ? { kind } : {}),
  });
  const [open, setOpen] = useState<PerkRow | null>(null);
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);

  const deliver = async () => {
    if (!open) return;
    setBusy(true);
    try {
      await apiPost(`/marketing/rewards/perks/${open.id}/deliver`, { note: note.trim() || undefined });
      toast.success(open.kind === 'GOODIE_BAG' ? 'Marked as sent' : 'Marked as used');
      setOpen(null);
      setNote('');
      await mutate();
    } catch (err) {
      toast.error((err as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const exportCsv = () => {
    if (!data?.items.length) return;
    const cols: (keyof PerkRow)[] = ['kind', 'couponCode', 'status', 'milestone', 'name', 'athleteCode', 'phone', 'email', 'address', 'unlockedAt', 'deliveredAt', 'note'];
    const esc = (v: unknown) => `"${String(v ?? '').replace(/"/g, '""')}"`;
    const csv = [cols.join(','), ...data.items.map((r) => cols.map((c) => esc(r[c])).join(','))].join('\n');
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv' }));
    a.download = `athlete-perks-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
  };

  return (
    <Card
      title="Perks to deliver"
      subtitle="Unlocked when athletes an athlete referred buy the membership: a free FGSN masterclass coupon at 3 and at 5 members, a goodie bag and the Elite badge at 10. Send the goodie bag to the address shown and mark it sent; mark a masterclass coupon used once FGSN redeems it. If members are refunded before delivery the perk is withdrawn automatically."
      actions={
        <div className="flex flex-wrap gap-2">
          <Select value={kind} onChange={(e) => { setKind(e.target.value); setPage(1); }} aria-label="Perk">
            <option value="">All perks</option>
            <option value="GOODIE_BAG">Goodie bags</option>
            <option value="MASTERCLASS">Masterclass coupons</option>
            <option value="ELITE_BADGE">Elite badges</option>
          </Select>
          <Select value={status} onChange={(e) => { setStatus(e.target.value); setPage(1); }} aria-label="Status">
            <option value="UNLOCKED">To deliver</option>
            <option value="DELIVERED">Delivered / used</option>
            <option value="REVOKED">Withdrawn</option>
            <option value="">All</option>
          </Select>
          <Button variant="secondary" onClick={exportCsv} disabled={!data?.items.length}>
            Download (CSV)
          </Button>
        </div>
      }
    >
      {data && data.goodieBagsToSend > 0 && (
        <Alert tone="warning" className="mb-4">
          {data.goodieBagsToSend} goodie bag{data.goodieBagsToSend === 1 ? '' : 's'} waiting to be sent.
        </Alert>
      )}
      {!data ? (
        <PageLoader />
      ) : data.items.length === 0 ? (
        <EmptyState title="Nothing here">Perks appear when an athlete's referrals buy the membership.</EmptyState>
      ) : (
        <>
          <Table>
            <thead>
              <tr>
                <Th>Athlete</Th>
                <Th>Perk</Th>
                <Th>Send to</Th>
                <Th>Status</Th>
                <Th className="text-right">Action</Th>
              </tr>
            </thead>
            <tbody>
              {data.items.map((p) => (
                <tr key={p.id}>
                  <Td>
                    <p className="font-medium">{p.name ?? '—'}</p>
                    <p className="text-xs text-slate-500">
                      {p.athleteCode ?? ''} {p.phone ? `· ${p.phone}` : ''}
                    </p>
                  </Td>
                  <Td>
                    <p className="font-medium">{PERK[p.kind] ?? p.kind}</p>
                    <p className="text-xs text-slate-500">
                      {p.milestone} referred members · {relative(p.unlockedAt)}
                    </p>
                    {p.couponCode && <p className="font-mono text-xs">{p.couponCode}</p>}
                  </Td>
                  <Td className="max-w-xs text-xs">{p.kind === 'GOODIE_BAG' ? (p.address ?? <span className="text-amber-700">No address on the profile — call the athlete</span>) : p.email ?? '—'}</Td>
                  <Td>
                    <Badge tone={p.status === 'UNLOCKED' ? 'amber' : p.status === 'DELIVERED' ? 'green' : 'gray'}>
                      {p.status === 'UNLOCKED' ? 'To deliver' : p.status === 'DELIVERED' ? (p.kind === 'MASTERCLASS' ? 'Used' : p.kind === 'ELITE_BADGE' ? 'Shown' : 'Sent') : 'Withdrawn'}
                    </Badge>
                    {p.deliveredAt && p.kind !== 'ELITE_BADGE' && (
                      <p className="mt-1 text-xs text-slate-500">
                        {date(p.deliveredAt)}
                        {p.deliveredByName ? ` · ${p.deliveredByName}` : ''}
                        {p.note ? ` · ${p.note}` : ''}
                      </p>
                    )}
                  </Td>
                  <Td className="text-right">
                    {p.status === 'UNLOCKED' && p.kind !== 'ELITE_BADGE' && (
                      <Button size="sm" variant="secondary" onClick={() => setOpen(p)}>
                        {p.kind === 'GOODIE_BAG' ? 'Mark sent' : 'Mark used'}
                      </Button>
                    )}
                  </Td>
                </tr>
              ))}
            </tbody>
          </Table>
          <Pagination page={page} totalPages={Math.ceil(data.total / data.pageSize)} total={data.total} onPage={setPage} />
        </>
      )}
      <Modal
        open={!!open}
        onClose={() => setOpen(null)}
        title={open?.kind === 'GOODIE_BAG' ? `Goodie bag sent to ${open?.name ?? 'athlete'}?` : `Masterclass coupon ${open?.couponCode ?? ''} used?`}
        footer={
          <>
            <Button variant="secondary" onClick={() => setOpen(null)}>
              Cancel
            </Button>
            <Button loading={busy} onClick={deliver}>
              {open?.kind === 'GOODIE_BAG' ? 'Mark sent' : 'Mark used'}
            </Button>
          </>
        }
      >
        <Field label={open?.kind === 'GOODIE_BAG' ? 'Courier and tracking number (optional)' : 'Note (optional)'}>
          <Input value={note} onChange={(e) => setNote(e.target.value)} maxLength={300} />
        </Field>
      </Modal>
    </Card>
  );
}

// ---------------------------------------------------------------- ACI Coins wallets

interface Wallet {
  userId: string;
  name: string | null;
  athleteCode: string | null;
  phone: string | null;
  profileCompletedAt: string | null;
  membership: { membershipNo: string; status: string; endsAt: string | null; couponCode: string | null } | null;
  referralCode: string | null;
  referredBy: { code: string; type: string; owner: string } | null;
  balance: number;
  nextExpiry: { at: string; coins: number } | null;
  items: { id: string; kind: string; amount: number; remaining: number; expiresAt: string | null; note: string | null; createdByName: string | null; createdAt: string }[];
  total: number;
  pageSize: number;
}

function Coins({ initialUser }: { initialUser?: string }) {
  const toast = useToast();
  const [phone, setPhone] = useState('');
  const [userId, setUserId] = useState<string | null>(initialUser ?? null);
  const [page, setPage] = useState(1);
  const { data: w, mutate } = useApi<Wallet>(userId ? `/marketing/rewards/coins/wallet/${userId}` : null, { page, pageSize: 20 });
  const [adjust, setAdjust] = useState<{ sign: 1 | -1; amount: string; reason: string } | null>(null);
  const [busy, setBusy] = useState(false);

  const find = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const r = await apiGet<{ userId: string }>('/marketing/rewards/coins/lookup', { phone });
      setUserId(r.userId);
      setPage(1);
    } catch (err) {
      toast.error((err as Error).message);
    }
  };

  const save = async () => {
    if (!adjust || !userId) return;
    const n = Math.round(Number(adjust.amount));
    if (!n || n < 1) return toast.error('Enter a whole number of coins');
    setBusy(true);
    try {
      await apiPost('/marketing/rewards/coins/adjust', { userId, amount: adjust.sign * n, reason: adjust.reason });
      toast.success(adjust.sign > 0 ? `Added ${num(n)} coins` : `Removed ${num(n)} coins`);
      setAdjust(null);
      await mutate();
    } catch (err) {
      toast.error((err as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const recheck = async () => {
    if (!userId) return;
    try {
      await apiPost(`/marketing/rewards/settle/${userId}`, {});
      toast.success('Rewards rechecked — anything owed has been credited');
      await mutate();
    } catch (err) {
      toast.error((err as Error).message);
    }
  };

  return (
    <div className="space-y-6">
      <Card title="Find an athlete's wallet">
        <form onSubmit={find} className="flex max-w-md gap-2">
          <Input value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="Athlete's mobile number" required />
          <Button type="submit">Open</Button>
        </form>
      </Card>

      {w && (
        <>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <Stat label="Balance" value={num(w.balance)} sub={w.nextExpiry ? `${num(w.nextExpiry.coins)} expire ${date(w.nextExpiry.at)}` : 'nothing expiring'} />
            <Stat label="Athlete" value={<span className="text-lg">{w.name ?? '—'}</span>} sub={`${w.athleteCode ?? ''} ${w.phone ?? ''}`} />
            <Stat label="Profile" value={<span className="text-lg">{w.profileCompletedAt ? 'Complete' : 'Not complete'}</span>} sub={w.profileCompletedAt ? date(w.profileCompletedAt) : 'rewards wait for this'} />
            <Stat
              label="Membership"
              value={<span className="text-lg">{w.membership ? w.membership.status.toLowerCase() : 'none'}</span>}
              sub={w.membership?.endsAt ? `until ${date(w.membership.endsAt)}` : undefined}
            />
          </div>
          <p className="text-sm text-slate-600">
            Referral code <strong>{w.referralCode ?? '— (created when they open Rewards)'}</strong>
            {w.referredBy && (
              <>
                {' '}
                · referred by <strong>{w.referredBy.owner}</strong> ({w.referredBy.type === 'EMPLOYEE' ? 'employee' : 'athlete'} code {w.referredBy.code})
              </>
            )}
          </p>
          <Card
            title="Coin history"
            actions={
              <div className="flex flex-wrap gap-2">
                <Button size="sm" onClick={() => setAdjust({ sign: 1, amount: '', reason: '' })}>
                  Add coins
                </Button>
                <Button size="sm" variant="secondary" onClick={() => setAdjust({ sign: -1, amount: '', reason: '' })}>
                  Remove coins
                </Button>
                <Button size="sm" variant="secondary" onClick={recheck}>
                  Recheck rewards
                </Button>
              </div>
            }
          >
            {w.items.length === 0 ? (
              <EmptyState title="No coins yet" />
            ) : (
              <>
                <Table>
                  <thead>
                    <tr>
                      <Th>When</Th>
                      <Th>What</Th>
                      <Th className="text-right">Coins</Th>
                      <Th className="text-right">Left</Th>
                      <Th>Expires</Th>
                    </tr>
                  </thead>
                  <tbody>
                    {w.items.map((e) => (
                      <tr key={e.id}>
                        <Td className="text-xs">{dateTime(e.createdAt)}</Td>
                        <Td>
                          <p className="font-medium">{COIN_KIND[e.kind] ?? e.kind}</p>
                          <p className="text-xs text-slate-500">
                            {e.note}
                            {e.createdByName ? ` · by ${e.createdByName}` : ''}
                          </p>
                        </Td>
                        <Td className={`text-right font-semibold tabular-nums ${e.amount > 0 ? 'text-green-700' : 'text-slate-600'}`}>
                          {e.amount > 0 ? '+' : ''}
                          {num(e.amount)}
                        </Td>
                        <Td className="text-right tabular-nums text-slate-500">{e.amount > 0 ? num(e.remaining) : ''}</Td>
                        <Td className="text-xs">{e.expiresAt ? date(e.expiresAt) : ''}</Td>
                      </tr>
                    ))}
                  </tbody>
                </Table>
                <Pagination page={page} totalPages={Math.ceil(w.total / w.pageSize)} total={w.total} onPage={setPage} />
              </>
            )}
          </Card>
        </>
      )}

      <Modal
        open={!!adjust}
        onClose={() => setAdjust(null)}
        title={adjust?.sign === 1 ? 'Add coins' : 'Remove coins'}
        footer={
          <>
            <Button variant="secondary" onClick={() => setAdjust(null)}>
              Cancel
            </Button>
            <Button loading={busy} onClick={save} disabled={!adjust?.reason.trim() || !adjust?.amount}>
              {adjust?.sign === 1 ? 'Add' : 'Remove'}
            </Button>
          </>
        }
      >
        {adjust && (
          <div className="space-y-4">
            <Field label="Coins" required>
              <Input type="number" min={1} value={adjust.amount} onChange={(e) => setAdjust({ ...adjust, amount: e.target.value })} />
            </Field>
            <Field label="Reason" required hint="Kept in the athlete's history and the audit log.">
              <Textarea value={adjust.reason} onChange={(e) => setAdjust({ ...adjust, reason: e.target.value })} rows={2} />
            </Field>
            {adjust.sign === -1 && <p className="text-xs text-slate-500">Coins closest to expiry are taken first. You cannot take more than the balance.</p>}
          </div>
        )}
      </Modal>
    </div>
  );
}

// ---------------------------------------------------------------- athlete referrals

interface AthleteRefs {
  leaders: { code: string; userId: string | null; name: string | null; invited: number; counted: number; held: number; coins: number; burst: boolean }[];
  items: { userId: string; name: string | null; athleteCode: string | null; referrerName: string | null; code: string; signedUpAt: string; profileComplete: boolean; review: string; reviewNote: string | null }[];
  total: number;
  pageSize: number;
}

function AthleteReferrals() {
  const toast = useToast();
  const [review, setReview] = useUrlState('referralReview', '');
  const [page, setPage] = useUrlState('referralPage', 1);
  const { data, mutate } = useApi<AthleteRefs>('/marketing/rewards/athlete-referrals', { page, pageSize: 25, ...(review ? { review } : {}) });

  const setState = async (userId: string, r: 'OK' | 'HELD' | 'REJECTED') => {
    const note = r === 'OK' ? undefined : window.prompt(r === 'HELD' ? 'Why put this on hold?' : 'Why is this referral not counted?') ?? undefined;
    if (r !== 'OK' && note === undefined) return;
    try {
      await apiPost(`/marketing/rewards/athlete-referrals/${userId}/review`, { review: r, ...(note ? { note } : {}) });
      toast.success(r === 'OK' ? 'Counted again' : r === 'HELD' ? 'On hold' : 'Not counted');
      await mutate();
    } catch (err) {
      toast.error((err as Error).message);
    }
  };

  if (!data) return <PageLoader />;
  return (
    <div className="space-y-6">
      <Card title="Top referring athletes" subtitle="A referral counts when the invited athlete completes their profile. Flagged: 5 or more sign-ups within 24 hours — check before they count.">
        {data.leaders.length === 0 ? (
          <EmptyState title="No athlete referrals yet" />
        ) : (
          <Table>
            <thead>
              <tr>
                <Th>Athlete</Th>
                <Th>Code</Th>
                <Th className="text-right">Invited</Th>
                <Th className="text-right">Counted</Th>
                <Th className="text-right">On hold</Th>
                <Th className="text-right">Coins earned</Th>
              </tr>
            </thead>
            <tbody>
              {data.leaders.map((l) => (
                <tr key={l.code}>
                  <Td>
                    {l.name ?? '—'} {l.burst && <Badge tone="red">Many sign-ups in a day</Badge>}
                  </Td>
                  <Td className="font-mono text-xs">{l.code}</Td>
                  <Td className="text-right tabular-nums">{num(l.invited)}</Td>
                  <Td className="text-right tabular-nums">{num(l.counted)}</Td>
                  <Td className="text-right tabular-nums">{num(l.held)}</Td>
                  <Td className="text-right font-semibold tabular-nums">{num(l.coins)}</Td>
                </tr>
              ))}
            </tbody>
          </Table>
        )}
      </Card>

      <Card
        title="Every athlete-to-athlete referral"
        actions={
          <Select value={review} onChange={(e) => { setReview(e.target.value); setPage(1); }} aria-label="Review state">
            <option value="">All</option>
            <option value="OK">Counted / waiting</option>
            <option value="HELD">On hold</option>
            <option value="REJECTED">Not counted</option>
          </Select>
        }
      >
        {data.items.length === 0 ? (
          <EmptyState title="Nothing here" />
        ) : (
          <>
            <Table>
              <thead>
                <tr>
                  <Th>Invited athlete</Th>
                  <Th>Invited by</Th>
                  <Th>Signed up</Th>
                  <Th>Profile</Th>
                  <Th>Review</Th>
                  <Th />
                </tr>
              </thead>
              <tbody>
                {data.items.map((r) => (
                  <tr key={r.userId}>
                    <Td>
                      <p className="font-medium">{r.name ?? 'Profile not started'}</p>
                      <p className="text-xs text-slate-500">{r.athleteCode ?? ''}</p>
                    </Td>
                    <Td>
                      {r.referrerName ?? '—'} <span className="font-mono text-xs text-slate-500">{r.code}</span>
                    </Td>
                    <Td className="text-xs">{date(r.signedUpAt)}</Td>
                    <Td>{r.profileComplete ? <Badge tone="green">Complete</Badge> : <Badge>Not yet</Badge>}</Td>
                    <Td>
                      {r.review === 'OK' ? <Badge tone="green">OK</Badge> : <Badge tone={r.review === 'HELD' ? 'amber' : 'red'}>{r.review === 'HELD' ? 'On hold' : 'Not counted'}</Badge>}
                      {r.reviewNote && <p className="mt-1 text-xs text-slate-500">{r.reviewNote}</p>}
                    </Td>
                    <Td className="whitespace-nowrap text-right">
                      {r.review !== 'OK' && (
                        <Button size="sm" variant="secondary" onClick={() => setState(r.userId, 'OK')}>
                          Count it
                        </Button>
                      )}
                      {r.review === 'OK' && (
                        <Button size="sm" variant="secondary" onClick={() => setState(r.userId, 'HELD')}>
                          Hold
                        </Button>
                      )}
                      {r.review !== 'REJECTED' && (
                        <Button size="sm" variant="secondary" className="ml-1" onClick={() => setState(r.userId, 'REJECTED')}>
                          Don't count
                        </Button>
                      )}
                    </Td>
                  </tr>
                ))}
              </tbody>
            </Table>
            <Pagination page={page} totalPages={Math.ceil(data.total / data.pageSize)} total={data.total} onPage={setPage} />
          </>
        )}
      </Card>
      <p className="text-xs text-slate-500">Holding or not counting a referral stops future rewards from it. Coins already credited stay; remove them from the wallet if needed.</p>
    </div>
  );
}

// ---------------------------------------------------------------- employee points

interface EmployeeReport {
  totals: PointsSummary;
  allTime: PointsSummary;
  monthly: ({ month: string } & PointsSummary)[];
  employees: ({
    codeId: string;
    code: string;
    ownerName: string;
    team: string | null;
    active: boolean;
    portalAccess: boolean;
    ownerPhone: string | null;
    ownerEmail: string | null;
    lastSentAt: string | null;
    createdAt: string;
    employeeId: string | null;
    designation: string | null;
    city: string | null;
    joinedOn: string | null;
    notes: string | null;
    createdByName: string | null;
  } & PointsSummary)[];
  history: (ReferredRow & { userId: string })[];
  /** Only when one employee is picked. */
  profile?: {
    signupLink: string;
    websiteLink: string;
    dashboard: { status: string; role: string; lastLoginAt: string | null } | null;
    firstReferralAt: string | null;
    lastReferralAt: string | null;
    review: { ok: number; held: number; rejected: number };
  } | null;
}

type Employee = EmployeeReport['employees'][number];

interface EmployeeForm {
  ownerName: string;
  designation: string;
  employeeId: string;
  team: string;
  city: string;
  joinedOn: string;
  ownerPhone: string;
  ownerEmail: string;
  notes: string;
}

const employeeForm = (e: Employee): EmployeeForm => ({
  ownerName: e.ownerName,
  designation: e.designation ?? '',
  employeeId: e.employeeId ?? '',
  team: e.team ?? '',
  city: e.city ?? '',
  joinedOn: e.joinedOn ? e.joinedOn.slice(0, 10) : '',
  ownerPhone: e.ownerPhone ?? '',
  ownerEmail: e.ownerEmail ?? '',
  notes: e.notes ?? '',
});

async function copyText(text: string, toast: ReturnType<typeof useToast>) {
  try {
    await navigator.clipboard.writeText(text);
    toast.success('Copied');
  } catch {
    toast.error('Copy failed — select the text and copy it by hand');
  }
}

const pct = (part: number, whole: number) => (whole ? `${Math.round((part / whole) * 100)}%` : '—');

/** Detail rows of an employee profile; empty values show a dash. */
function Detail({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="min-w-0">
      <dt className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">{label}</dt>
      <dd className="mt-0.5 break-words text-sm text-slate-900">{children || <span className="text-slate-400">—</span>}</dd>
    </div>
  );
}

/** One employee's full profile: who they are, how to reach them, their code and dashboard, and how their referrals convert. */
function EmployeeProfile({
  e,
  profile,
  allTime,
  sending,
  onInvite,
  onEdit,
  onToggle,
  onBack,
}: {
  e: Employee;
  profile: NonNullable<EmployeeReport['profile']>;
  allTime: PointsSummary;
  sending: boolean;
  onInvite: () => void;
  onEdit: () => void;
  onToggle: () => void;
  onBack: () => void;
}) {
  const toast = useToast();
  const initials = e.ownerName
    .split(' ')
    .map((w) => w[0])
    .slice(0, 2)
    .join('')
    .toUpperCase();
  const steps: [string, number, string][] = [
    ['Referred', allTime.referrals, 'signed up with the code'],
    ['Profile completed', allTime.profilesCompleted, `${pct(allTime.profilesCompleted, allTime.referrals)} of referred`],
    ['Bought membership', allTime.memberships, `${pct(allTime.memberships, allTime.profilesCompleted)} of completed profiles`],
    ['Paid admin fee', allTime.adminFees, `${pct(allTime.adminFees, allTime.profilesCompleted)} of completed profiles`],
  ];
  return (
    <div className="space-y-4">
      <button className="text-sm font-semibold text-slate-600 hover:text-slate-900" onClick={onBack}>
        ← All employees
      </button>
      <Card>
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="flex items-center gap-4">
            <div className="flex size-14 shrink-0 items-center justify-center rounded-full bg-ink text-lg font-black text-paper">{initials}</div>
            <div>
              <h2 className="text-xl font-bold text-slate-900">{e.ownerName}</h2>
              <p className="text-sm text-slate-600">{[e.designation, e.team, e.city].filter(Boolean).join(' · ') || 'No designation or team yet'}</p>
              <div className="mt-1.5 flex flex-wrap gap-1.5">
                {e.active ? <Badge tone="green" dot>Code active</Badge> : <Badge tone="gray">Code switched off</Badge>}
                {e.portalAccess ? <Badge tone="green" dot>Dashboard login</Badge> : <Badge tone="gray">No dashboard login</Badge>}
                {profile.dashboard?.status === 'DISABLED' && <Badge tone="red">Login disabled</Badge>}
              </div>
            </div>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button variant="secondary" size="sm" onClick={onEdit}>Edit profile</Button>
            <Button
              size="sm"
              loading={sending}
              disabled={!e.active || (!e.ownerPhone && !e.ownerEmail)}
              onClick={onInvite}
              title={e.ownerPhone || e.ownerEmail ? 'Send their code, sign-up link and dashboard login' : 'Add a mobile number or email first'}
            >
              {e.lastSentAt ? 'Send invite again' : 'Send invite'}
            </Button>
            <Button variant="ghost" size="sm" onClick={onToggle}>{e.active ? 'Switch code off' : 'Switch code on'}</Button>
          </div>
        </div>

        <dl className="mt-6 grid gap-x-6 gap-y-4 border-t border-slate-100 pt-5 sm:grid-cols-2 lg:grid-cols-4">
          <Detail label="Employee ID">{e.employeeId && <span className="font-mono">{e.employeeId}</span>}</Detail>
          <Detail label="Designation">{e.designation}</Detail>
          <Detail label="Team / branch">{e.team}</Detail>
          <Detail label="City">{e.city}</Detail>
          <Detail label="Mobile (WhatsApp)">{e.ownerPhone && <a className="text-brand-700 hover:underline" href={`tel:${e.ownerPhone}`}>{e.ownerPhone}</a>}</Detail>
          <Detail label="Email">{e.ownerEmail && <a className="text-brand-700 hover:underline" href={`mailto:${e.ownerEmail}`}>{e.ownerEmail}</a>}</Detail>
          <Detail label="Joined the company">{e.joinedOn && date(e.joinedOn)}</Detail>
          <Detail label="In the referral programme since">{date(e.createdAt)}{e.createdByName ? ` · added by ${e.createdByName}` : ''}</Detail>
          <Detail label="Referral code">
            <span className="font-mono font-bold">{e.code}</span>{' '}
            <button className="ml-1 text-xs font-semibold text-brand-700 hover:underline" onClick={() => copyText(e.code, toast)}>Copy</button>
          </Detail>
          <Detail label="Share links">
            <button className="text-xs font-semibold text-brand-700 hover:underline" title={profile.signupLink} onClick={() => copyText(profile.signupLink, toast)}>Copy sign-up link</button>
            <span className="mx-1.5 text-slate-300">|</span>
            <button className="text-xs font-semibold text-brand-700 hover:underline" title={profile.websiteLink} onClick={() => copyText(profile.websiteLink, toast)}>Copy website link</button>
          </Detail>
          <Detail label="Dashboard last sign-in">
            {profile.dashboard ? (profile.dashboard.lastLoginAt ? `${dateTime(profile.dashboard.lastLoginAt)} (${relative(profile.dashboard.lastLoginAt)})` : 'Never signed in') : e.ownerPhone ? 'No login yet — send the invite' : 'Add a mobile number to give them a login'}
          </Detail>
          <Detail label="Invite">{e.lastSentAt ? `Last sent ${dateTime(e.lastSentAt)}` : 'Not sent yet'}</Detail>
          <Detail label="First referral">{profile.firstReferralAt && date(profile.firstReferralAt)}</Detail>
          <Detail label="Latest referral">{profile.lastReferralAt && `${date(profile.lastReferralAt)} (${relative(profile.lastReferralAt)})`}</Detail>
          <Detail label="Referral checks">
            {allTime.referrals
              ? [`${num(profile.review.ok)} counted`, profile.review.held && `${num(profile.review.held)} on hold`, profile.review.rejected && `${num(profile.review.rejected)} not counted`].filter(Boolean).join(' · ')
              : ''}
          </Detail>
          <Detail label="Points, all time">
            <span className="font-semibold">{num(allTime.totalPoints)}</span>
            <span className="text-slate-500"> ({num(allTime.membershipPoints)} membership · {num(allTime.adminFeePoints)} admin fee)</span>
          </Detail>
        </dl>
        {e.notes && (
          <div className="mt-5 rounded-lg bg-slate-50 p-3 text-sm text-slate-700">
            <p className="mb-1 text-[11px] font-semibold uppercase tracking-wider text-slate-500">Notes</p>
            <p className="whitespace-pre-wrap">{e.notes}</p>
          </div>
        )}
      </Card>

      <Card title="Conversion, all time" subtitle="How far the athletes this employee referred have got.">
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {steps.map(([label, value, sub], i) => (
            <div key={label} className="relative rounded-xl border border-slate-200 bg-white p-4">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">{i + 1}. {label}</p>
              <p className="mt-1 text-2xl font-black tabular-nums">{num(value)}</p>
              <p className="mt-1 text-xs text-slate-500">{sub}</p>
              <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-slate-100">
                <div className="h-full rounded-full bg-brand-600" style={{ width: allTime.referrals ? `${Math.max(2, (value / allTime.referrals) * 100)}%` : '0%' }} />
              </div>
            </div>
          ))}
        </div>
      </Card>
    </div>
  );
}

/** Name, role and contact fields shared by the invite form and the edit modal. */
function EmployeeFields({ f, set, mobileRequired }: { f: EmployeeForm; set: (f: EmployeeForm) => void; mobileRequired?: boolean }) {
  return (
    <>
      <Field label="Employee name" required>
        <Input value={f.ownerName} onChange={(e) => set({ ...f, ownerName: e.target.value })} placeholder="Rahul Sharma" required minLength={2} maxLength={120} />
      </Field>
      <Field label="Mobile (WhatsApp)" required={mobileRequired} hint={mobileRequired ? 'They sign in to the dashboard with this number' : 'Their dashboard login. Leave empty to remove.'}>
        <Input type="tel" value={f.ownerPhone} onChange={(e) => set({ ...f, ownerPhone: e.target.value })} placeholder="98765 43210" required={mobileRequired} maxLength={20} />
      </Field>
      <Field label="Email" hint="Optional">
        <Input type="email" value={f.ownerEmail} onChange={(e) => set({ ...f, ownerEmail: e.target.value })} placeholder="rahul@alumniindia.com" maxLength={200} />
      </Field>
      <Field label="Designation" hint="Optional">
        <Input value={f.designation} onChange={(e) => set({ ...f, designation: e.target.value })} placeholder="Sports counsellor" maxLength={80} />
      </Field>
      <Field label="Employee ID" hint="Optional">
        <Input value={f.employeeId} onChange={(e) => set({ ...f, employeeId: e.target.value })} placeholder="ACI-0142" maxLength={40} className="font-mono" />
      </Field>
      <Field label="Team / branch" hint="Optional">
        <Input value={f.team} onChange={(e) => set({ ...f, team: e.target.value })} placeholder="Delhi sales" maxLength={80} />
      </Field>
      <Field label="City" hint="Optional">
        <Input value={f.city} onChange={(e) => set({ ...f, city: e.target.value })} placeholder="New Delhi" maxLength={80} />
      </Field>
      <Field label="Joined the company" hint="Optional">
        <Input type="date" value={f.joinedOn} onChange={(e) => set({ ...f, joinedOn: e.target.value })} max={new Date().toISOString().slice(0, 10)} />
      </Field>
    </>
  );
}

/** The profile fields as the API takes them (empty strings clear a field). */
const profileBody = (f: EmployeeForm) => ({
  designation: f.designation.trim(),
  employeeId: f.employeeId.trim(),
  city: f.city.trim(),
  joinedOn: f.joinedOn,
  team: f.team.trim(),
  notes: f.notes.trim(),
});

function EmployeePoints() {
  const [month, setMonth] = useState(lastMonths()[0]);
  const [codeId, setCodeId] = useState('');
  const toast = useToast();
  const { data: all, mutate } = useApi<EmployeeReport>('/marketing/rewards/employee-points', month ? { month } : undefined);
  const { data: one, mutate: mutateOne } = useApi<EmployeeReport>(codeId ? '/marketing/rewards/employee-points' : null, { codeId, ...(month ? { month } : {}) });
  const picked = one?.employees[0] ?? all?.employees.find((e) => e.codeId === codeId);
  const [sending, setSending] = useState<string | null>(null);
  const [edit, setEdit] = useState<{ id: string; code: string; f: EmployeeForm } | null>(null);
  const [saving, setSaving] = useState(false);

  const refresh = async () => {
    await Promise.all([mutate(), codeId ? mutateOne() : undefined]);
  };

  async function saveEdit() {
    if (!edit) return;
    setSaving(true);
    try {
      const r = await apiPatch<{ accessWarning?: string | null }>(`/marketing/referral-codes/${edit.id}`, {
        ownerName: edit.f.ownerName,
        ownerPhone: edit.f.ownerPhone.trim(),
        ownerEmail: edit.f.ownerEmail.trim(),
        ...profileBody(edit.f),
      });
      toast.success(`${edit.f.ownerName}'s profile saved`);
      if (r?.accessWarning) toast.error(r.accessWarning);
      setEdit(null);
      await refresh();
    } catch (err) {
      toast.error((err as Error).message);
    } finally {
      setSaving(false);
    }
  }

  async function toggle(e: Employee) {
    try {
      await apiPatch(`/marketing/referral-codes/${e.codeId}`, { active: !e.active });
      toast.success(e.active ? `${e.code} switched off — new sign-ups with it are no longer credited` : `${e.code} is active again`);
      await refresh();
    } catch (err) {
      toast.error((err as Error).message);
    }
  }

  async function invite(e: Employee) {
    setSending(e.codeId);
    try {
      const r = await apiPost<InviteResult & { accessWarning?: string | null }>(`/marketing/referral-codes/${e.codeId}/send`, {});
      toast.success(inviteText(e.ownerName, r));
      if (r.accessWarning) toast.error(r.accessWarning);
      await refresh();
    } catch (err) {
      toast.error((err as Error).message);
    } finally {
      setSending(null);
    }
  }

  if (!all) return <PageLoader />;
  return (
    <div className="space-y-6">
      <div className="grid gap-3 sm:flex sm:flex-wrap">
        <div className="sm:w-56">
          <Select value={month} onChange={(e) => setMonth(e.target.value)} aria-label="Month">
            <option value="">All time</option>
            {lastMonths().map((m) => (
              <option key={m} value={m}>
                {monthLabel(m)}
              </option>
            ))}
          </Select>
        </div>
        <div className="sm:w-72">
          <Select value={codeId} onChange={(e) => setCodeId(e.target.value)} aria-label="Employee">
            <option value="">All employees</option>
            {all.employees.map((e) => (
              <option key={e.codeId} value={e.codeId}>
                {e.ownerName} ({e.code})
              </option>
            ))}
          </Select>
        </div>
      </div>

      {codeId && one ? (
        <>
          {picked && one.profile && (
            <EmployeeProfile
              e={picked}
              profile={one.profile}
              allTime={one.allTime}
              sending={sending === picked.codeId}
              onInvite={() => void invite(picked)}
              onEdit={() => setEdit({ id: picked.codeId, code: picked.code, f: employeeForm(picked) })}
              onToggle={() => void toggle(picked)}
              onBack={() => setCodeId('')}
            />
          )}
          <SummaryCards s={one.totals} label={`${picked?.ownerName ?? ''} · ${month ? monthLabel(month) : 'All time'}`} />
          <Card
            title={month ? `Athletes active in ${monthLabel(month)}` : 'Athletes who signed up with this code'}
            subtitle="Who signed up, when, how far they have got and the points each one earned."
          >
            <HistoryTable rows={one.history} fullContact />
          </Card>
          <Card title="Month by month">
            <MonthlyTable rows={one.monthly} onPick={setMonth} selected={month} />
          </Card>
        </>
      ) : (
        <>
          <InviteEmployee onDone={() => void mutate()} />
          <SummaryCards s={all.totals} label={`All employees · ${month ? monthLabel(month) : 'All time'}`} />
          <Card
            title="Employees"
            subtitle="100 points per referred athlete who buys a membership, 500 when they pay the admin fee — once each, after their profile is complete. Click a row for the employee's full profile."
          >
            {all.employees.length === 0 ? (
              <p className="py-8 text-center text-sm text-slate-500">No employees yet. Invite your first one above.</p>
            ) : (
              <ul className="divide-y divide-slate-100 lg:hidden">
                {all.employees.map((e) => (
                  <li key={e.codeId}>
                    <button type="button" className="w-full py-3 text-left" onClick={() => setCodeId(e.codeId)}>
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <p className="truncate font-semibold text-slate-900">{e.ownerName}</p>
                          <p className="truncate text-xs text-slate-500">{[e.designation, e.team, e.city].filter(Boolean).join(' · ') || 'No details yet'}</p>
                          <p className="truncate font-mono text-xs text-slate-500">
                            {e.code}
                            {e.employeeId ? ` · ID ${e.employeeId}` : ''}
                          </p>
                        </div>
                        <div className="shrink-0 text-right">
                          <p className="text-lg font-black tabular-nums">{num(e.totalPoints)}</p>
                          <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">points</p>
                        </div>
                      </div>
                      <p className="mt-1.5 text-xs text-slate-600">{activityLine(e)}</p>
                      <div className="mt-1.5 flex flex-wrap gap-1.5">
                        {!e.active && <Badge tone="gray">Code off</Badge>}
                        {e.portalAccess ? <Badge tone="green" dot>Login ready</Badge> : <Badge tone="gray">No login</Badge>}
                        <span className="text-xs text-slate-400">{e.lastSentAt ? `Invite sent ${relative(e.lastSentAt)}` : 'Invite not sent'}</span>
                      </div>
                    </button>
                  </li>
                ))}
              </ul>
            )}
            <Table className="hidden lg:block">
              <thead>
                <tr>
                  <Th>Employee</Th>
                  <Th className="text-right">Referrals</Th>
                  <Th className="text-right">Profiles</Th>
                  <Th className="text-right">Memberships</Th>
                  <Th className="text-right">Admin fees</Th>
                  <Th className="text-right">Points</Th>
                  <Th>Dashboard</Th>
                  <Th>Invite</Th>
                </tr>
              </thead>
              <tbody>
                {all.employees.map((e) => (
                  <tr key={e.codeId} className="cursor-pointer hover:bg-slate-50" onClick={() => setCodeId(e.codeId)}>
                    <Td>
                      <p className="font-medium">{e.ownerName}</p>
                      <p className="text-xs text-slate-500">
                        {e.code}
                        {e.team ? ` · ${e.team}` : ''}
                        {!e.active && ' · switched off'}
                      </p>
                      {(e.designation || e.employeeId || e.city) && (
                        <p className="text-xs text-slate-500">{[e.designation, e.employeeId && `ID ${e.employeeId}`, e.city].filter(Boolean).join(' · ')}</p>
                      )}
                      {(e.ownerPhone || e.ownerEmail) && <p className="text-xs text-slate-500">{[e.ownerPhone, e.ownerEmail].filter(Boolean).join(' · ')}</p>}
                    </Td>
                    <Td className="text-right tabular-nums">{num(e.referrals)}</Td>
                    <Td className="text-right tabular-nums">{num(e.profilesCompleted)}</Td>
                    <Td className="text-right tabular-nums">{num(e.memberships)}</Td>
                    <Td className="text-right tabular-nums">{num(e.adminFees)}</Td>
                    <Td className="text-right font-semibold tabular-nums">{num(e.totalPoints)}</Td>
                    <Td>
                      {e.portalAccess ? (
                        <Badge tone="green" dot>
                          Login ready
                        </Badge>
                      ) : (
                        <span title="Add the employee's mobile number in Marketing → Referral codes">
                          <Badge tone="gray">No login</Badge>
                        </span>
                      )}
                    </Td>
                    <Td>
                      <span onClick={(ev) => ev.stopPropagation()}>
                        <Button
                          size="sm"
                          variant="secondary"
                          disabled={!e.active || (!e.ownerPhone && !e.ownerEmail)}
                          loading={sending === e.codeId}
                          onClick={() => void invite(e)}
                          title={e.ownerPhone || e.ownerEmail ? 'Send their code, sign-up link and dashboard login' : 'Add a mobile number or email first'}
                        >
                          {e.lastSentAt ? 'Send again' : 'Send invite'}
                        </Button>
                      </span>
                      <span className="mt-1 block text-xs text-slate-400">{e.lastSentAt ? `Sent ${relative(e.lastSentAt)}` : 'Not sent yet'}</span>
                    </Td>
                  </tr>
                ))}
                {all.employees.length === 0 && (
                  <tr>
                    <Td colSpan={8} className="py-8 text-center text-slate-500">
                      No employees yet. Invite your first one above.
                    </Td>
                  </tr>
                )}
              </tbody>
            </Table>
          </Card>
          <Card title="All employees, month by month">
            <MonthlyTable rows={all.monthly} onPick={setMonth} selected={month} />
          </Card>
        </>
      )}

      <Modal
        open={!!edit}
        onClose={() => setEdit(null)}
        title={edit ? `Edit ${edit.f.ownerName || 'employee'} (${edit.code})` : ''}
        footer={
          <>
            <Button variant="secondary" onClick={() => setEdit(null)}>Cancel</Button>
            <Button loading={saving} disabled={!edit || edit.f.ownerName.trim().length < 2} onClick={() => void saveEdit()}>Save</Button>
          </>
        }
      >
        {edit && (
          <div className="space-y-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <EmployeeFields f={edit.f} set={(f) => setEdit({ ...edit, f })} />
            </div>
            <Field label="Notes" hint="Only super admins see these">
              <Textarea value={edit.f.notes} onChange={(e) => setEdit({ ...edit, f: { ...edit.f, notes: e.target.value } })} rows={3} maxLength={500} />
            </Field>
            <p className="text-xs text-slate-500">The code itself cannot change, so links already shared keep working.</p>
          </div>
        )}
      </Modal>
    </div>
  );
}

interface InviteResult {
  channels: string[];
  dashboard?: boolean;
  dashboardSent?: boolean;
}

const channelText = (channels: string[]) => channels.map((c) => (c === 'WHATSAPP' ? 'WhatsApp' : 'email')).join(' and ');
const inviteText = (name: string, r: InviteResult) =>
  `Invite sent to ${name} by ${channelText(r.channels)}${r.dashboard ? ' with their dashboard login' : ''}`;

/** Adds an employee to the referral programme: a code, a staff-portal login (My referrals) on their mobile, and the invite. */
function InviteEmployee({ onDone }: { onDone: () => void }) {
  const toast = useToast();
  const blank: EmployeeForm = { ownerName: '', designation: '', employeeId: '', team: '', city: '', joinedOn: '', ownerPhone: '', ownerEmail: '', notes: '' };
  const [form, setForm] = useState(blank);
  const [code, setCode] = useState('');
  const [saving, setSaving] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    try {
      const p = profileBody(form);
      const r = await apiPost<{ code: string; ownerName: string; sent: InviteResult | null; sendError?: string; accessWarning?: string | null }>('/marketing/referral-codes', {
        ownerName: form.ownerName,
        ownerPhone: form.ownerPhone.trim(),
        ...(form.ownerEmail.trim() ? { ownerEmail: form.ownerEmail.trim() } : {}),
        // Only filled-in profile fields on create.
        ...Object.fromEntries(Object.entries(p).filter(([, v]) => v)),
        ...(code.trim() ? { code: code.trim() } : {}),
        send: true,
      });
      if (r.sent) toast.success(`${r.ownerName} added with code ${r.code}. ${inviteText(r.ownerName, r.sent)}.`);
      else toast.success(`${r.ownerName} added with code ${r.code}`);
      if (r.sendError) toast.error(`Invite not sent: ${r.sendError}`);
      if (r.accessWarning) toast.error(r.accessWarning);
      setForm(blank);
      setCode('');
      onDone();
    } catch (err) {
      toast.error((err as Error).message);
    } finally {
      setSaving(false);
    }
  }

  return (
    <Card
      title="Invite an employee"
      subtitle="Gives them a referral code and a login to the staff portal with their mobile number, where they only see their own referrals and points. The invite goes by WhatsApp, and by email if you add one."
    >
      <form onSubmit={submit} className="grid grid-cols-1 gap-4 md:grid-cols-3 md:items-start">
        <EmployeeFields f={form} set={setForm} mobileRequired />
        <Field label="Code" hint="Leave empty to make one">
          <Input value={code} onChange={(e) => setCode(e.target.value.toUpperCase().replace(/[^A-Z0-9_-]/g, ''))} placeholder="RAHUL245" maxLength={40} className="font-mono" />
        </Field>
        <div className="md:pt-7">
          <Button type="submit" loading={saving} className="w-full">
            Add and send invite
          </Button>
        </div>
      </form>
    </Card>
  );
}

// ---------------------------------------------------------------- settings

interface Settings {
  membership: { enabled: boolean; priceInr: number; gstBps: number; durationMonths: number; welcomeCoins: number; couponPrefix: string };
  limits: { nonMemberUniversities: number | null; nonMemberOpenApplications: number | null };
  athleteReferral: {
    enabled: boolean;
    tiers: { at: number; coins: number }[];
    afterLastTier: number;
    parentBonusPct: number;
    memberBoosts: { members: number; step: number; multiplier: number; perks: string[] }[];
  };
  employeePoints: { membership: number; adminFee: number };
  coins: { expiryDays: number };
}

function SettingsTab() {
  const toast = useToast();
  const { data, mutate } = useApi<Settings>('/marketing/rewards/settings');
  const [s, setS] = useState<Settings | null>(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (data) setS(structuredClone(data));
  }, [data]);
  if (!s) return <PageLoader />;

  const n = (v: string) => (v === '' ? 0 : Number(v));
  const lim = (v: string) => (v.trim() === '' ? null : Number(v));
  const save = async () => {
    setBusy(true);
    try {
      await apiPut('/marketing/rewards/settings', { settings: s });
      toast.success('Saved. Changes apply from now on; rewards already credited stay as they are.');
      await mutate();
    } catch (err) {
      toast.error((err as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-6">
      <Card title="Membership">
        <div className="grid gap-4 sm:grid-cols-3">
          <Field label="Price (₹, GST included)">
            <Input type="number" min={1} value={s.membership.priceInr} onChange={(e) => setS({ ...s, membership: { ...s.membership, priceInr: n(e.target.value) } })} />
          </Field>
          <Field label="GST inside the price (%)">
            <Input type="number" min={0} step="0.01" value={s.membership.gstBps / 100} onChange={(e) => setS({ ...s, membership: { ...s.membership, gstBps: Math.round(n(e.target.value) * 100) } })} />
          </Field>
          <Field label="Length (months)">
            <Input type="number" min={1} value={s.membership.durationMonths} onChange={(e) => setS({ ...s, membership: { ...s.membership, durationMonths: n(e.target.value) } })} />
          </Field>
          <Field label="Welcome ACI Coins">
            <Input type="number" min={0} value={s.membership.welcomeCoins} onChange={(e) => setS({ ...s, membership: { ...s.membership, welcomeCoins: n(e.target.value) } })} />
          </Field>
          <Field label="FGSN coupon starts with">
            <Input value={s.membership.couponPrefix} onChange={(e) => setS({ ...s, membership: { ...s.membership, couponPrefix: e.target.value } })} maxLength={10} />
          </Field>
        </div>
        <Checkbox className="mt-4" label="Athletes can buy membership" checked={s.membership.enabled} onChange={(e) => setS({ ...s, membership: { ...s.membership, enabled: e.target.checked } })} />
      </Card>

      <Card title="Without a membership" subtitle="Leave empty for no limit. Staff awarding scholarships on an athlete's behalf are not limited.">
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Universities an athlete can apply to">
            <Input type="number" min={0} value={s.limits.nonMemberUniversities ?? ''} onChange={(e) => setS({ ...s, limits: { ...s.limits, nonMemberUniversities: lim(e.target.value) } })} />
          </Field>
          <Field label="Open applications at a time">
            <Input type="number" min={0} value={s.limits.nonMemberOpenApplications ?? ''} onChange={(e) => setS({ ...s, limits: { ...s.limits, nonMemberOpenApplications: lim(e.target.value) } })} />
          </Field>
        </div>
      </Card>

      <Card title="Athlete referral rewards (ACI Coins)" subtitle="An invited athlete counts once they complete their profile. The athlete who invited them must have a complete profile too.">
        <div className="space-y-3">
          {s.athleteReferral.tiers.map((t, i) => (
            <div key={i} className="flex flex-wrap items-end gap-3">
              <Field label="At this many athletes">
                <Input type="number" min={1} value={t.at} onChange={(e) => setS({ ...s, athleteReferral: { ...s.athleteReferral, tiers: s.athleteReferral.tiers.map((x, j) => (j === i ? { ...x, at: n(e.target.value) } : x)) } })} />
              </Field>
              <Field label="Coins">
                <Input type="number" min={0} value={t.coins} onChange={(e) => setS({ ...s, athleteReferral: { ...s.athleteReferral, tiers: s.athleteReferral.tiers.map((x, j) => (j === i ? { ...x, coins: n(e.target.value) } : x)) } })} />
              </Field>
              <Button variant="secondary" size="sm" onClick={() => setS({ ...s, athleteReferral: { ...s.athleteReferral, tiers: s.athleteReferral.tiers.filter((_, j) => j !== i) } })}>
                Remove
              </Button>
            </div>
          ))}
          <Button
            variant="secondary"
            size="sm"
            onClick={() => setS({ ...s, athleteReferral: { ...s.athleteReferral, tiers: [...s.athleteReferral.tiers, { at: (s.athleteReferral.tiers.at(-1)?.at ?? 0) + 1, coins: 0 }] } })}
          >
            Add a milestone
          </Button>
        </div>
        <div className="mt-4 grid gap-4 sm:grid-cols-2">
          <Field label="Coins for every athlete after the last milestone">
            <Input type="number" min={0} value={s.athleteReferral.afterLastTier} onChange={(e) => setS({ ...s, athleteReferral: { ...s.athleteReferral, afterLastTier: n(e.target.value) } })} />
          </Field>
          <Field label="Bonus share for the first inviter (%)" hint="A invites B, B invites others: A gets this share of the referral coins B earns.">
            <Input type="number" min={0} max={100} value={s.athleteReferral.parentBonusPct} onChange={(e) => setS({ ...s, athleteReferral: { ...s.athleteReferral, parentBonusPct: n(e.target.value) } })} />
          </Field>
        </div>
        <Checkbox className="mt-4" label="Athlete referral rewards are on" checked={s.athleteReferral.enabled} onChange={(e) => setS({ ...s, athleteReferral: { ...s.athleteReferral, enabled: e.target.checked } })} />
      </Card>

      <Card
        title="Bigger rewards when referred athletes become members"
        subtitle="Counts referred athletes with a complete profile who paid for the membership and were not refunded. When reached, that milestone pays the multiplier times its coins and the perks unlock. Refunds before delivery take them back."
      >
        <div className="space-y-3">
          {(s.athleteReferral.memberBoosts ?? []).map((b, i) => {
            const setB = (patch: Partial<typeof b>) =>
              setS({ ...s, athleteReferral: { ...s.athleteReferral, memberBoosts: s.athleteReferral.memberBoosts.map((x, j) => (j === i ? { ...x, ...patch } : x)) } });
            return (
              <div key={i} className="flex flex-wrap items-end gap-3 rounded-lg border border-slate-200 p-3">
                <Field label="When this many are members">
                  <Input type="number" min={1} value={b.members} onChange={(e) => setB({ members: n(e.target.value) })} />
                </Field>
                <Field label="Multiply">
                  <Select value={b.step} onChange={(e) => setB({ step: n(e.target.value) })}>
                    {s.athleteReferral.tiers.map((t) => (
                      <option key={t.at} value={t.at}>
                        the {t.at}-athlete milestone ({num(t.coins)} coins)
                      </option>
                    ))}
                    <option value={0}>every athlete after the last milestone ({num(s.athleteReferral.afterLastTier)} each)</option>
                  </Select>
                </Field>
                <Field label="By (x)">
                  <Input type="number" min={1} max={100} value={b.multiplier} onChange={(e) => setB({ multiplier: n(e.target.value) })} />
                </Field>
                <div className="flex flex-wrap gap-3 pb-2">
                  {Object.entries(PERK).map(([k, label]) => (
                    <Checkbox
                      key={k}
                      label={label}
                      checked={b.perks.includes(k)}
                      onChange={(e) => setB({ perks: e.target.checked ? [...b.perks, k] : b.perks.filter((x) => x !== k) })}
                    />
                  ))}
                </div>
                <Button variant="secondary" size="sm" onClick={() => setS({ ...s, athleteReferral: { ...s.athleteReferral, memberBoosts: s.athleteReferral.memberBoosts.filter((_, j) => j !== i) } })}>
                  Remove
                </Button>
              </div>
            );
          })}
          <Button
            variant="secondary"
            size="sm"
            onClick={() => setS({ ...s, athleteReferral: { ...s.athleteReferral, memberBoosts: [...(s.athleteReferral.memberBoosts ?? []), { members: 1, step: 0, multiplier: 2, perks: [] }] } })}
          >
            Add a member milestone
          </Button>
        </div>
      </Card>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card title="Employee points" subtitle="Internal performance only. Once per referred athlete for each.">
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Membership bought">
              <Input type="number" min={0} value={s.employeePoints.membership} onChange={(e) => setS({ ...s, employeePoints: { ...s.employeePoints, membership: n(e.target.value) } })} />
            </Field>
            <Field label="Admin fee paid">
              <Input type="number" min={0} value={s.employeePoints.adminFee} onChange={(e) => setS({ ...s, employeePoints: { ...s.employeePoints, adminFee: n(e.target.value) } })} />
            </Field>
          </div>
        </Card>
        <Card title="ACI Coins">
          <Field label="Coins expire after (days)" hint="0 = never. Applies to coins credited from now on.">
            <Input type="number" min={0} value={s.coins.expiryDays} onChange={(e) => setS({ ...s, coins: { expiryDays: n(e.target.value) } })} />
          </Field>
        </Card>
      </div>

      <Button loading={busy} onClick={save}>
        Save settings
      </Button>
    </div>
  );
}
