'use client';
import { useEffect, useMemo, useState } from 'react';
import { SPONSORED_CTA_LABELS, SPONSORED_HEADLINE_MAX, SPONSORED_MAX_CARDS, SPONSORED_SUBLINE_MAX, SPORTS, type SponsoredKind, type SponsoredSurface, type SponsoredTarget } from '@aci/contracts';
import { apiGet, apiPatch, apiPost, date } from '@aci/web-shared';
import { mutate, useApi } from '@aci/web-shared/hooks';
import { Alert, Badge, Button, Card, Checkbox, EmptyState, Field, Input, Modal, PageHeader, PageLoader, Select, Table, Tabs, Td, Th, useToast } from '@aci/web-shared/ui';
import { ImagePicker } from '@/components/university-profile-editor';
import { useUrlState } from '@/lib/url-state';
import type { Paged, Program, University } from '@/lib/types';

type State = 'LIVE' | 'SCHEDULED' | 'PAUSED' | 'ENDED';
type Invoice = 'NOT_INVOICED' | 'INVOICE_SENT' | 'PAID';

interface Placement {
  id: string;
  kind: SponsoredKind;
  universityId: string | null;
  universityName: string | null;
  headline: string;
  subline: string | null;
  ctaLabel: string;
  target: SponsoredTarget;
  targetId: string | null;
  logoUrl: string | null;
  imageUrl: string | null;
  surfaces: SponsoredSurface[];
  sports: string[];
  startsAt: string;
  endsAt: string;
  active: boolean;
  priority: number;
  priceInr: number | null;
  invoiceStatus: Invoice;
  invoiceRef: string | null;
  state: State;
  views: number;
  clicks: number;
  applications: number;
}

const STATE_TONE: Record<State, 'green' | 'amber' | 'gray' | 'red'> = { LIVE: 'green', SCHEDULED: 'amber', PAUSED: 'gray', ENDED: 'gray' };
const STATE_LABEL: Record<State, string> = { LIVE: 'Live', SCHEDULED: 'Scheduled', PAUSED: 'Paused', ENDED: 'Ended' };
const INVOICE_LABEL: Record<Invoice, string> = { NOT_INVOICED: 'Not invoiced', INVOICE_SENT: 'Invoice sent', PAID: 'Paid' };
const INVOICE_TONE: Record<Invoice, string> = { NOT_INVOICED: 'text-slate-500', INVOICE_SENT: 'text-amber-700', PAID: 'text-accent-700' };
const TARGET_LABEL: Record<SponsoredTarget, string> = { UNIVERSITY: 'University page', PROGRAMME: 'A programme', MEMBERSHIP: 'Membership page', REWARDS: 'Invite & rewards page' };
const n = (v: number) => v.toLocaleString('en-IN');

/** yyyy-mm-dd (India) for a date input. `endOfRange` shows the last day included (the stored end is the next midnight). */
function istDate(iso: string, endOfRange = false) {
  const d = new Date(new Date(iso).getTime() + 5.5 * 3_600_000 - (endOfRange ? 86_400_000 : 0));
  return d.toISOString().slice(0, 10);
}
const fromIst = (d: string, nextDay = false) => new Date(new Date(`${d}T00:00:00+05:30`).getTime() + (nextDay ? 86_400_000 : 0)).toISOString();

interface Form {
  universityId: string;
  headline: string;
  subline: string;
  ctaLabel: string;
  target: SponsoredTarget;
  targetId: string;
  logoUrl: string | null;
  imageUrl: string | null;
  app: boolean;
  web: boolean;
  everyone: boolean;
  sports: string[];
  start: string;
  end: string;
  priority: number;
  price: string;
  invoiceStatus: Invoice;
  invoiceRef: string;
}

function blank(kind: SponsoredKind): Form {
  const today = istDate(new Date().toISOString());
  const month = istDate(new Date(Date.now() + 30 * 86_400_000).toISOString());
  return {
    universityId: '',
    headline: kind === 'CARD' ? 'Sports scholarship 2027–28' : '',
    subline: '',
    ctaLabel: kind === 'CARD' ? 'Apply now' : 'Book a slot',
    target: 'UNIVERSITY',
    targetId: '',
    logoUrl: null,
    imageUrl: null,
    app: true,
    web: true,
    everyone: true,
    sports: [],
    start: today,
    end: month,
    priority: 0,
    price: '',
    invoiceStatus: 'NOT_INVOICED',
    invoiceRef: '',
  };
}

function toForm(p: Placement): Form {
  return {
    universityId: p.universityId ?? '',
    headline: p.headline,
    subline: p.subline ?? '',
    ctaLabel: p.ctaLabel,
    target: p.target,
    targetId: p.targetId ?? '',
    logoUrl: p.logoUrl,
    imageUrl: p.imageUrl,
    app: p.surfaces.includes('APP'),
    web: p.surfaces.includes('WEB'),
    everyone: p.sports.length === 0,
    sports: p.sports,
    start: istDate(p.startsAt),
    end: istDate(p.endsAt, true),
    priority: p.priority,
    price: p.priceInr === null ? '' : String(p.priceInr),
    invoiceStatus: p.invoiceStatus,
    invoiceRef: p.invoiceRef ?? '',
  };
}

async function downloadReport(p: Placement) {
  const r = await apiGet<{ days: { day: string; views: number; clicks: number; applications: number }[] }>(`/marketing/sponsored-admin/${p.id}/report`);
  const rows = [['Date', 'Views', 'Clicks', 'Applications'], ...r.days.map((d) => [d.day, d.views, d.clicks, d.applications])];
  rows.push(['Total', p.views, p.clicks, p.applications]);
  const csv = [`${p.universityName ?? 'ACI'} — ${p.headline}`, `${istDate(p.startsAt)} to ${istDate(p.endsAt, true)}`, '', ...rows.map((r) => r.join(','))].join('\n');
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv' }));
  a.download = `sponsored-${(p.universityName ?? 'aci').toLowerCase().replace(/[^a-z0-9]+/g, '-')}-${istDate(p.startsAt)}.csv`;
  a.click();
  URL.revokeObjectURL(a.href);
}

/** The card as athletes see it in the app's "Featured universities" row. */
function CardPreview({ f, uni, kind }: { f: Form; uni?: University; kind: SponsoredKind }) {
  const logo = f.logoUrl ?? uni?.logoUrl ?? null;
  const name = uni?.name ?? 'Alumni Connect India';
  if (kind === 'POPUP') {
    return (
      <div className="w-64 rounded-[18px] border border-ink/10 bg-white p-4 shadow-lg">
        <div className="flex items-center gap-2.5">
          <div className="flex size-10 shrink-0 items-center justify-center overflow-hidden rounded-[10px] bg-brand-50">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            {logo ? <img src={logo} alt="" className="size-full object-contain" /> : <span className="text-[9px] text-brand-700">Logo</span>}
          </div>
          <div className="min-w-0">
            <p className="truncate text-xs text-slate-500">{name}</p>
            {f.universityId && <span className="eyebrow rounded-[3px] bg-slate-200 px-1 text-[8px] text-slate-700">Sponsored</span>}
          </div>
        </div>
        <p className="mt-2.5 font-extrabold leading-tight">{f.headline || 'Headline'}</p>
        {f.subline && <p className="mt-1 text-xs text-slate-500">{f.subline}</p>}
        <div className="mt-3 flex h-10 items-center justify-center rounded-lg bg-brand-600 text-sm font-extrabold text-white">{f.ctaLabel}</div>
      </div>
    );
  }
  return (
    <div className="w-[296px] rounded-2xl bg-ink p-3.5 text-paper">
      <div className="flex items-center gap-3">
        <div className="flex size-[46px] shrink-0 items-center justify-center overflow-hidden rounded-[10px] bg-white">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          {logo ? <img src={logo} alt="" className="size-full object-contain" /> : <span className="text-[9px] text-brand-700">Logo</span>}
        </div>
        <div className="min-w-0">
          <p className="truncate font-extrabold">{name}</p>
          <p className="truncate text-[12.5px] text-paper/75">{f.headline || 'Headline'}</p>
        </div>
      </div>
      <div className="mt-3 flex items-center gap-2.5">
        <span className="eyebrow min-w-0 flex-1 truncate text-[10.5px] text-[#f4c65a]">{f.subline || (f.everyone ? 'All sports' : f.sports.slice(0, 2).join(' · '))}</span>
        <span className="flex h-9 items-center rounded-lg bg-brand-600 px-3.5 text-[13px] font-extrabold text-white">{f.ctaLabel}</span>
      </div>
    </div>
  );
}

function PlacementModal({ kind, editing, onClose }: { kind: SponsoredKind; editing: Placement | null; onClose: () => void }) {
  const toast = useToast();
  const [f, setF] = useState<Form>(() => (editing ? toForm(editing) : blank(kind)));
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const { data: unis } = useApi<Paged<University>>('/universities', { pageSize: 100 });
  const { data: progs } = useApi<Paged<Program>>(f.universityId && f.target === 'PROGRAMME' ? '/programs' : null, { universityId: f.universityId, pageSize: 100 });
  const uni = unis?.items.find((u) => u.id === f.universityId);
  const set = (patch: Partial<Form>) => setF((x) => ({ ...x, ...patch }));
  const targets: SponsoredTarget[] = f.universityId ? ['UNIVERSITY', 'PROGRAMME'] : ['MEMBERSHIP', 'REWARDS'];

  useEffect(() => {
    if (!targets.includes(f.target)) set({ target: targets[0], targetId: '' });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [f.universityId]);

  const save = async () => {
    setErr(null);
    setBusy(true);
    const body = {
      kind,
      universityId: f.universityId || null,
      headline: f.headline,
      subline: f.subline || null,
      ctaLabel: f.ctaLabel,
      target: f.target,
      targetId: f.target === 'PROGRAMME' ? f.targetId || null : null,
      logoUrl: f.logoUrl,
      imageUrl: f.imageUrl,
      surfaces: [...(f.app ? ['APP'] : []), ...(f.web ? ['WEB'] : [])],
      sports: f.everyone ? [] : f.sports,
      startsAt: fromIst(f.start),
      endsAt: fromIst(f.end, true),
      active: editing?.active ?? true,
      priority: f.priority,
      priceInr: f.price.trim() === '' ? null : Number(f.price),
      invoiceStatus: f.invoiceStatus,
      invoiceRef: f.invoiceRef || null,
    };
    try {
      if (editing) await apiPatch(`/marketing/sponsored-admin/${editing.id}`, body);
      else await apiPost('/marketing/sponsored-admin', body);
      toast.success(editing ? 'Saved' : kind === 'CARD' ? 'Card added' : 'Pop-up added');
      await mutate((k) => Array.isArray(k) && String(k[0]).startsWith('/marketing/sponsored-admin'));
      onClose();
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal
      open
      size="xl"
      onClose={onClose}
      title={editing ? `Edit · ${editing.universityName ?? 'our own offer'}` : kind === 'CARD' ? 'New university card' : 'New corner pop-up'}
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button loading={busy} onClick={save} disabled={!f.headline.trim() || (kind === 'CARD' && !f.universityId) || (!f.app && !f.web)}>
            Save
          </Button>
        </>
      }
    >
      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_300px]">
        <div className="space-y-4">
          {err && <Alert tone="error">{err}</Alert>}
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="University" required={kind === 'CARD'}>
              <Select value={f.universityId} onChange={(e) => set({ universityId: e.target.value, targetId: '' })}>
                <option value="">{kind === 'CARD' ? 'Pick a university…' : '— Our own offer (no university) —'}</option>
                {unis?.items.map((u) => (
                  <option key={u.id} value={u.id}>
                    {u.name}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label={`Headline (max ${SPONSORED_HEADLINE_MAX} letters)`} required>
              <Input value={f.headline} maxLength={SPONSORED_HEADLINE_MAX} onChange={(e) => set({ headline: e.target.value })} placeholder={kind === 'CARD' ? 'Sports scholarship 2027–28' : 'Football trials close in 3 days'} />
            </Field>
            <Field label={`Second line (optional, max ${SPONSORED_SUBLINE_MAX})`} hint={kind === 'CARD' ? 'Empty: the sports it is aimed at' : undefined}>
              <Input value={f.subline} maxLength={SPONSORED_SUBLINE_MAX} onChange={(e) => set({ subline: e.target.value })} placeholder="Cricket · Football" />
            </Field>
            <Field label="Button text">
              <Select value={f.ctaLabel} onChange={(e) => set({ ctaLabel: e.target.value })}>
                {SPONSORED_CTA_LABELS.map((c) => (
                  <option key={c}>{c}</option>
                ))}
              </Select>
            </Field>
            <Field label="Opens">
              <Select value={f.target} onChange={(e) => set({ target: e.target.value as SponsoredTarget, targetId: '' })}>
                {targets.map((t) => (
                  <option key={t} value={t}>
                    {TARGET_LABEL[t]}
                  </option>
                ))}
              </Select>
            </Field>
            {f.target === 'PROGRAMME' ? (
              <Field label="Programme" required>
                <Select value={f.targetId} onChange={(e) => set({ targetId: e.target.value })}>
                  <option value="">Pick a programme…</option>
                  {progs?.items.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name}
                    </option>
                  ))}
                </Select>
              </Field>
            ) : (
              <div className="hidden sm:block" />
            )}
            <Field label="Starts">
              <Input type="date" value={f.start} onChange={(e) => set({ start: e.target.value })} />
            </Field>
            <Field label="Ends (last day shown)">
              <Input type="date" value={f.end} min={f.start} onChange={(e) => set({ end: e.target.value })} />
            </Field>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <ImagePicker label="Logo (square PNG, 512 × 512)" hint={uni?.logoUrl ? 'Empty: the university’s own logo' : 'Square logo'} value={f.logoUrl} onChange={(v) => set({ logoUrl: v })} aspect="aspect-[3/1]" />
            <ImagePicker label="Campus photo (1200 × 600)" hint={uni?.coverImageUrl ? 'Empty: the university’s cover photo' : 'Wide campus photo'} value={f.imageUrl} onChange={(v) => set({ imageUrl: v })} aspect="aspect-[3/1]" />
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-2">
              <p className="text-sm font-medium text-slate-700">Shows on</p>
              <Checkbox label={kind === 'CARD' ? 'App · Featured universities' : 'App · corner pop-up'} checked={f.app} onChange={(e) => set({ app: e.target.checked })} />
              <Checkbox label={kind === 'CARD' ? 'Website · athlete portal home' : 'Website · athlete portal'} checked={f.web} onChange={(e) => set({ web: e.target.checked })} />
              <p className="text-xs text-slate-500">The app setting also covers the portal on phones (same screens).</p>
            </div>
            <div className="space-y-2">
              <p className="text-sm font-medium text-slate-700">Who sees it</p>
              <label className="flex items-center gap-2 text-sm">
                <input type="radio" checked={f.everyone} onChange={() => set({ everyone: true })} /> All athletes
              </label>
              <label className="flex items-center gap-2 text-sm">
                <input type="radio" checked={!f.everyone} onChange={() => set({ everyone: false })} /> Only these sports
              </label>
              {!f.everyone && (
                <div className="max-h-40 space-y-1 overflow-y-auto rounded-lg border border-slate-200 p-2">
                  {SPORTS.map((s) => (
                    <Checkbox key={s} label={s} checked={f.sports.includes(s)} onChange={(e) => set({ sports: e.target.checked ? [...f.sports, s] : f.sports.filter((x) => x !== s) })} />
                  ))}
                </div>
              )}
              {!f.everyone && <p className="text-xs text-slate-500">Visitors who have not signed in only see cards for all athletes.</p>}
            </div>
          </div>

          <div className="grid gap-4 border-t border-slate-100 pt-4 sm:grid-cols-4">
            <Field label="Price (₹, before GST)">
              <Input inputMode="decimal" value={f.price} onChange={(e) => set({ price: e.target.value.replace(/[^0-9.]/g, '') })} placeholder="e.g. 25000" />
            </Field>
            <Field label="Invoice">
              <Select value={f.invoiceStatus} onChange={(e) => set({ invoiceStatus: e.target.value as Invoice })}>
                {(Object.keys(INVOICE_LABEL) as Invoice[]).map((k) => (
                  <option key={k} value={k}>
                    {INVOICE_LABEL[k]}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="Invoice no. / note">
              <Input value={f.invoiceRef} maxLength={120} onChange={(e) => set({ invoiceRef: e.target.value })} />
            </Field>
            <Field label="Order" hint="Higher shows first">
              <Input type="number" min={0} max={100} value={f.priority} onChange={(e) => set({ priority: Math.max(0, Math.min(100, Number(e.target.value) || 0)) })} />
            </Field>
          </div>
        </div>

        <div className="space-y-3">
          <p className="eyebrow text-[0.66rem] text-slate-500">Live preview · app</p>
          <CardPreview f={f} uni={uni} kind={kind} />
          {kind === 'CARD' && <p className="text-xs text-slate-500">Up to {SPONSORED_MAX_CARDS} cards show at once; athletes swipe between them. Every paid card carries the “Sponsored” tag.</p>}
          {kind === 'POPUP' && <p className="text-xs text-slate-500">Shows as a small chip in the bottom-right corner that opens to this card. One pop-up at a time; a paid university pop-up wins over our own offers. Closing it hides it for 3 days.</p>}
        </div>
      </div>
    </Modal>
  );
}

export default function SponsoredPage() {
  const toast = useToast();
  const [kind, setKind] = useUrlState<SponsoredKind>('kind', 'CARD', ['CARD', 'POPUP']);
  const { data } = useApi<Placement[]>('/marketing/sponsored-admin', { kind });
  const { data: counts } = useApi<{ CARD: number; POPUP: number }>('/marketing/sponsored-admin/counts');
  const [editing, setEditing] = useState<Placement | 'new' | null>(null);
  const live = useMemo(() => data?.filter((p) => p.state === 'LIVE') ?? [], [data]);
  const totals = live.reduce((a, p) => ({ views: a.views + p.views, clicks: a.clicks + p.clicks, applications: a.applications + p.applications }), { views: 0, clicks: 0, applications: 0 });

  const toggle = async (p: Placement) => {
    try {
      await apiPost(`/marketing/sponsored-admin/${p.id}/active`, { active: !p.active });
      toast.success(p.active ? 'Paused' : 'Running again');
      await mutate((k) => Array.isArray(k) && String(k[0]).startsWith('/marketing/sponsored-admin'));
    } catch (e) {
      toast.error((e as Error).message);
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Sponsored cards"
        subtitle="Paid university cards and corner pop-ups on the athlete app and portal"
        actions={<Button onClick={() => setEditing('new')}>{kind === 'CARD' ? '+ New card' : '+ New pop-up'}</Button>}
      />

      <Tabs
        value={kind}
        onChange={(v) => setKind(v)}
        tabs={[
          { value: 'CARD', label: 'University cards', count: counts?.CARD },
          { value: 'POPUP', label: 'Corner pop-ups', count: counts?.POPUP },
        ]}
      />

      {live.length > 0 && (
        <div className="grid grid-cols-3 gap-3 sm:max-w-xl">
          {(
            [
              ['Views', totals.views],
              ['Clicks', totals.clicks],
              ['Applications', totals.applications],
            ] as const
          ).map(([l, v]) => (
            <div key={l} className="rounded-xl border border-slate-200 bg-white p-3">
              <p className="text-xl font-extrabold tabular-nums">{n(v)}</p>
              <p className="text-xs text-slate-500">{l} · live now</p>
            </div>
          ))}
        </div>
      )}

      {!data ? (
        <PageLoader />
      ) : data.length === 0 ? (
        <Card>
          <EmptyState
            title={kind === 'CARD' ? 'No sponsored cards yet' : 'No pop-ups yet'}
            action={<Button onClick={() => setEditing('new')}>{kind === 'CARD' ? 'Add the first card' : 'Add a pop-up'}</Button>}
          >
            {kind === 'CARD'
              ? 'A university pays for a slot in the “Featured universities” row on the app Home and the athlete portal.'
              : 'A small chip in the corner that opens to an offer: a university’s (paid) or one of ours, such as membership.'}
          </EmptyState>
        </Card>
      ) : (
        <Card padded={false}>
          <Table>
            <thead>
              <tr>
                <Th>{kind === 'CARD' ? 'University' : 'Offer'}</Th>
                <Th>Dates</Th>
                <Th className="text-right">Views</Th>
                <Th className="text-right">Clicks</Th>
                <Th className="text-right">Applications</Th>
                <Th>Invoice</Th>
                <Th>Status</Th>
                <Th />
              </tr>
            </thead>
            <tbody>
              {data.map((p) => (
                <tr key={p.id} className="cursor-pointer hover:bg-slate-50" onClick={() => setEditing(p)}>
                  <Td>
                    <p className="font-semibold">{p.universityName ?? 'Our own offer'}</p>
                    <p className="text-xs text-slate-500">
                      {p.headline} · {p.surfaces.map((s) => (s === 'APP' ? 'App' : 'Website')).join(' + ')}
                      {p.sports.length ? ` · ${p.sports.length} sport${p.sports.length > 1 ? 's' : ''}` : ''}
                    </p>
                  </Td>
                  <Td className="whitespace-nowrap">
                    {date(p.startsAt)} – {date(new Date(new Date(p.endsAt).getTime() - 1).toISOString())}
                  </Td>
                  <Td className="text-right tabular-nums">{n(p.views)}</Td>
                  <Td className="text-right tabular-nums">{n(p.clicks)}</Td>
                  <Td className="text-right tabular-nums">{n(p.applications)}</Td>
                  <Td>
                    {p.universityId ? (
                      <span className={`text-sm font-semibold ${INVOICE_TONE[p.invoiceStatus]}`}>
                        {INVOICE_LABEL[p.invoiceStatus]}
                        {p.priceInr !== null && <span className="block text-xs font-normal text-slate-500">₹{n(p.priceInr)} + GST</span>}
                      </span>
                    ) : (
                      <span className="text-sm text-slate-400">—</span>
                    )}
                  </Td>
                  <Td>
                    <Badge tone={STATE_TONE[p.state]}>{STATE_LABEL[p.state]}</Badge>
                  </Td>
                  <Td>
                    <div className="flex justify-end gap-1" onClick={(e) => e.stopPropagation()}>
                      {p.state !== 'ENDED' && (
                        <Button size="sm" variant="ghost" onClick={() => toggle(p)}>
                          {p.active ? 'Pause' : 'Resume'}
                        </Button>
                      )}
                      <Button size="sm" variant="ghost" onClick={() => downloadReport(p).catch((e) => toast.error((e as Error).message))}>
                        Report
                      </Button>
                    </div>
                  </Td>
                </tr>
              ))}
            </tbody>
          </Table>
        </Card>
      )}

      <p className="text-xs text-slate-500">
        Views count once per phone or browser a day. Applications are those sent to the same university within 30 days of an athlete tapping its card or pop-up.
      </p>

      {editing && <PlacementModal kind={kind} editing={editing === 'new' ? null : editing} onClose={() => setEditing(null)} />}
    </div>
  );
}
