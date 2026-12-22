'use client';
import Link from 'next/link';
import { useState } from 'react';
import { apiGet, dateTime, money, statusLabel } from '@aci/web-shared';
import { useApi } from '@aci/web-shared/hooks';
import { Alert, Button, Card, Field, PageHeader, PageLoader, Select, useToast } from '@aci/web-shared/ui';
import { activityWords } from '@/lib/activity-words';
import type { Paged } from '@/lib/types';
import { useUrlState } from '@/lib/url-state';

interface Line {
  id: string;
  actorId: string;
  actorName: string | null;
  action: string;
  entityType: string;
  entityId: string;
  details: Record<string, string | number | boolean>;
  createdAt: string;
}
interface Log {
  items: Line[];
  next: string | null;
  missing: string[];
}

const KINDS: [string, string][] = [
  ['', 'Everything'],
  ['document.,profile.,identity.', 'IDs and profiles'],
  ['university.,program.,agreement.,allocation.', 'Universities and scholarships'],
  ['application.,award.,university_request.,envelope.', 'Applications and awards'],
  ['payment.,disbursement.,fx.', 'Money'],
  ['whatsapp.,notification.,template.', 'Chats and messages'],
  ['user.,phone.', 'Staff and phones'],
  ['marketing.,rewards.', 'Marketing and rewards'],
];
const DETAIL: Record<string, string> = { approvedAlone: 'Approved alone', noAllocationReason: 'No allocation', verificationStatus: 'Decision', refundNo: 'Refund' };
const LINK: Record<string, string> = { AthleteProfile: '/athletes', University: '/universities', ScholarshipProgram: '/programs', PaymentOrder: '/payments', Application: '/applications' };

const show = (k: string, v: string | number | boolean) => (k === 'amount' ? money(Number(v), 'INR') : /tatus$|decision/.test(k) ? statusLabel(String(v)) : String(v));

/** Who did what, from the audit logs of the whole platform. */
export default function ActivityPage() {
  const toast = useToast();
  const [who, setWho] = useUrlState('who', '');
  const [kind, setKind] = useUrlState('kind', '');
  const query = { actorId: who || undefined, actions: kind || undefined };
  const { data: people } = useApi<Paged<{ id: string; fullName: string | null; phone: string }>>('/auth/users', { kind: 'staff', pageSize: 100 });
  const { data, error } = useApi<Log>('/auth/audit', query);
  const [older, setOlder] = useState<{ key: string; items: Line[]; next: string | null }>({ key: '', items: [], next: null });
  const [busy, setBusy] = useState(false);

  // Older pages belong to one choice of person and kind
  const key = `${who}|${kind}|${data?.items[0]?.id ?? ''}`;
  const more = older.key === key ? older : null;
  const next = more ? more.next : data?.next;
  const items = [...(data?.items ?? []), ...(more?.items ?? [])];
  const load = async () => {
    setBusy(true);
    try {
      const r = await apiGet<Log>('/auth/audit', { ...query, before: next! });
      setOlder({ key, items: [...(more?.items ?? []), ...r.items], next: r.next });
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div>
      <PageHeader title="Activity log" breadcrumb="Home / Activity log" subtitle="Who opened, changed or approved what. Nobody can edit or delete these entries here." />
      <Card padded={false}>
        <div className="grid gap-4 border-b border-slate-100 p-4 sm:grid-cols-2">
          <Field label="Person">
            <Select value={who} onChange={(e) => setWho(e.target.value)}>
              <option value="">Everybody</option>
              {people?.items.map((p) => <option key={p.id} value={p.id}>{p.fullName || p.phone}</option>)}
            </Select>
          </Field>
          <Field label="What">
            <Select value={kind} onChange={(e) => setKind(e.target.value)}>
              {KINDS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
            </Select>
          </Field>
        </div>
        {!!data?.missing.length && <div className="p-4"><Alert tone="warning" title="This list is not complete">These parts did not answer: {data.missing.join(', ')}. Reload the page in a moment.</Alert></div>}
        {error ? (
          <div className="p-4"><Alert tone="error" title="Could not load the activity">{(error as Error).message}</Alert></div>
        ) : !data ? (
          <PageLoader />
        ) : (
          <ul className="divide-y divide-slate-100">
            {items.map((a) => (
              <li key={a.id} className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-0.5 px-5 py-3 text-sm">
                <span className="min-w-0 text-slate-700">
                  <strong className="font-semibold text-slate-900">{a.actorName ?? 'Deleted account'}</strong> {activityWords(a.action)}
                  {LINK[a.entityType] && <> · <Link href={`${LINK[a.entityType]}/${a.entityId}`} className="font-semibold text-brand-700 hover:underline">Open</Link></>}
                  {Object.keys(a.details).length > 0 && (
                    <span className="block text-xs text-slate-500 [overflow-wrap:anywhere]">
                      {Object.entries(a.details).map(([k, v]) => `${DETAIL[k] ?? statusLabel(k.toUpperCase())}: ${show(k, v)}`).join(' · ')}
                    </span>
                  )}
                </span>
                <span className="whitespace-nowrap text-xs text-slate-500">{dateTime(a.createdAt)}</span>
              </li>
            ))}
            {!items.length && <li className="px-5 py-6 text-sm text-slate-500">Nothing here yet.</li>}
          </ul>
        )}
        {next && <div className="border-t border-slate-100 p-4 text-center"><Button variant="secondary" loading={busy} onClick={load}>Show older</Button></div>}
      </Card>
    </div>
  );
}
