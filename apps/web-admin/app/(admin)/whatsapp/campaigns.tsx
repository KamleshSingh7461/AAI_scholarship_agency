'use client';
import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { apiDelete, apiPost, apiPut, dateTime, relative } from '@aci/web-shared';
import { useApi } from '@aci/web-shared/hooks';
import { Alert, Badge, Button, Card, Checkbox, EmptyState, Field, Input, Modal, PageLoader, Pagination, Select, Stat, Table, Td, Textarea, Th, useToast } from '@aci/web-shared/ui';
import type { Paged } from '@/lib/types';

// ------------------------------------------------------------------ types (mirror notification-service)

type HeaderFormat = 'TEXT' | 'IMAGE' | 'VIDEO' | 'DOCUMENT' | 'LOCATION';
interface CTemplate {
  name: string;
  language: string;
  category: string;
  status: string;
  paramFormat: 'POSITIONAL' | 'NAMED';
  header: { format: HeaderFormat; text: string | null; params: string[] } | null;
  body: string;
  bodyParams: string[];
  footer: string | null;
  buttons: { index: number; type: string; text: string; url: string | null; dynamic: boolean }[];
  localSample?: boolean;
}
type FieldKey = 'firstName' | 'fullName' | 'sport' | 'city' | 'state';
type Source = { kind: 'fixed'; text: string } | { kind: 'field'; field: FieldKey; fallback: string };
interface Params {
  header?: { kind: 'text'; value: Source } | { kind: 'media'; link: string };
  body: Source[];
  buttons: { index: number; value: string; utm: boolean }[];
}
interface Audience {
  athletes: { enabled: boolean; sports: string[]; states: string[]; genders: string[]; statuses: string[]; joinedFrom: string; joinedTo: string; adultsOnly: boolean };
  numbers: string;
}
interface Stats {
  queued: number;
  accepted: number;
  failed: number;
  cancelled: number;
  delivered: number;
  read: number;
  notDelivered: number;
}
interface CampaignRow {
  id: string;
  name: string;
  slug: string;
  templateName: string;
  templateCategory: string | null;
  audience: Audience;
  status: 'DRAFT' | 'SCHEDULED' | 'SENDING' | 'SENT' | 'CANCELLED';
  scheduledAt: string | null;
  startedAt: string | null;
  finishedAt: string | null;
  recipientCount: number;
  skippedCount: number;
  createdByName: string | null;
  createdAt: string;
  stats: Stats;
}
interface CampaignFull extends CampaignRow {
  template: CTemplate;
  params: Params;
  errors: { reason: string; count: number }[];
  preview: string;
  utmCampaign: string;
}
interface Options {
  total: number;
  sports: { value: string; count: number }[];
  states: { value: string; count: number }[];
  genders: { value: string; count: number }[];
  statuses: { value: string; count: number }[];
}
interface Preview {
  total: number;
  athletes: number;
  numbers: number;
  invalid: number;
  duplicate: number;
  optedOut: number;
  sample: { name: string | null; phone: string; sport: string | null; city: string | null }[];
}
interface RecipientRow {
  id: string;
  recipient: string;
  status: string;
  error: string | null;
  deliveryStatus: string | null;
  deliveryError: string | null;
  sentAt: string | null;
  deliveredAt: string | null;
  readAt: string | null;
  createdAt: string;
}
interface MarketingRow {
  campaign: string;
  landings: number;
  visitors: number;
  signups: number;
  applications: number;
}

const FIELD_LABEL: Record<FieldKey, string> = { firstName: 'First name', fullName: 'Full name', sport: 'Sport', city: 'City', state: 'State' };
const STATUS: Record<CampaignRow['status'], { label: string; tone: 'gray' | 'amber' | 'blue' | 'green' | 'red' }> = {
  DRAFT: { label: 'Draft', tone: 'gray' },
  SCHEDULED: { label: 'Scheduled', tone: 'amber' },
  SENDING: { label: 'Sending', tone: 'blue' },
  SENT: { label: 'Sent', tone: 'green' },
  CANCELLED: { label: 'Cancelled', tone: 'red' },
};
const PROFILE_STATUS: Record<string, string> = { DRAFT: 'Profile not submitted', SUBMITTED: 'Submitted, in review', VERIFIED: 'Verified', CHANGES_REQUESTED: 'Changes requested', REJECTED: 'Rejected' };

const num = (v: number) => v.toLocaleString('en-IN');
const count = (v: number, word: string) => `${num(v)} ${word}${v === 1 ? '' : 's'}`;
const pct = (a: number, b: number) => (b ? `${Math.round((a / b) * 100)}%` : '—');
const blankAudience = (): Audience => ({
  athletes: { enabled: true, sports: [], states: [], genders: [], statuses: [], joinedFrom: '', joinedTo: '', adultsOnly: false },
  numbers: '',
});

function paramsFor(t: CTemplate, old?: Params): Params {
  const body: Source[] = t.bodyParams.map((_, i) => old?.body[i] ?? (i === 0 ? { kind: 'field', field: 'firstName', fallback: 'Athlete' } : { kind: 'fixed', text: '' }));
  const header: Params['header'] =
    t.header?.format === 'TEXT' && t.header.params.length
      ? old?.header?.kind === 'text'
        ? old.header
        : { kind: 'text', value: { kind: 'fixed', text: '' } }
      : t.header && ['IMAGE', 'VIDEO', 'DOCUMENT'].includes(t.header.format)
        ? old?.header?.kind === 'media'
          ? old.header
          : { kind: 'media', link: '' }
        : undefined;
  const buttons = t.buttons.filter((b) => b.dynamic).map((b) => old?.buttons.find((x) => x.index === b.index) ?? { index: b.index, value: b.type === 'COPY_CODE' ? '' : 'scholarships', utm: b.type !== 'COPY_CODE' });
  return { header, body, buttons };
}

/** The message filled with sample values, as WhatsApp shows it. */
function fill(t: CTemplate, p: Params, slug = 'your-campaign') {
  const sample: Record<FieldKey, string> = { firstName: 'Aarav', fullName: 'Aarav Sharma', sport: 'Athletics', city: 'Pune', state: 'Maharashtra' };
  const val = (s?: Source) => (!s ? '…' : s.kind === 'fixed' ? s.text || '…' : sample[s.field]);
  const sub = (text: string, keys: string[], src: (Source | undefined)[]) => text.replace(/\{\{\s*([A-Za-z0-9_]+)\s*\}\}/g, (m, k: string) => (keys.includes(k) ? val(src[keys.indexOf(k)]) : m));
  const header = t.header?.format === 'TEXT' && t.header.text ? sub(t.header.text, t.header.params, [p.header?.kind === 'text' ? p.header.value : undefined]) : null;
  const media = t.header && t.header.format !== 'TEXT' ? t.header.format : null;
  const buttons = t.buttons.map((b) => {
    const v = p.buttons.find((x) => x.index === b.index);
    let url = b.url ?? '';
    if (b.dynamic && b.type === 'URL') {
      const raw = (v?.value ?? '').replace(/^\/+/, '');
      const utm = v?.utm ? `${raw.includes('?') ? '&' : '?'}utm_source=whatsapp&utm_medium=broadcast&utm_campaign=wa-${slug}` : '';
      url = url.replace(/\{\{\s*[A-Za-z0-9_]+\s*\}\}/, raw + utm);
    }
    return { text: b.text, url, code: b.type === 'COPY_CODE' ? v?.value ?? '' : null };
  });
  return { header, media, body: sub(t.body, t.bodyParams, p.body), footer: t.footer, buttons };
}

function Bubble({ t, p, slug }: { t: CTemplate; p: Params; slug?: string }) {
  const m = fill(t, p, slug);
  const parts = m.body.split(/(\*[^*\n]+\*)/g);
  return (
    <div className="rounded-xl bg-[#e7ddd3] p-4">
      <div className="max-w-sm rounded-lg rounded-tl-none bg-white p-3 text-sm text-slate-800 shadow-sm">
        {m.media && (
          <div className="mb-2 flex h-28 items-center justify-center rounded-md bg-slate-100 text-xs uppercase tracking-wider text-slate-400">
            {p.header?.kind === 'media' && p.header.link && m.media === 'IMAGE' ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={p.header.link} alt="" className="h-full w-full rounded-md object-cover" />
            ) : (
              m.media.toLowerCase()
            )}
          </div>
        )}
        {m.header && <p className="mb-1.5 font-bold">{m.header}</p>}
        <p className="whitespace-pre-line">{parts.map((x, i) => (x.startsWith('*') && x.endsWith('*') ? <strong key={i}>{x.slice(1, -1)}</strong> : x))}</p>
        {m.footer && <p className="mt-2 text-xs text-slate-400">{m.footer}</p>}
        {m.buttons.map((b) => (
          <p key={b.text} className="mt-2 border-t border-slate-100 pt-2 text-center text-sm font-semibold text-sky-600" title={b.url || undefined}>
            {b.text}
            {b.code ? <span className="ml-1 font-mono text-xs text-slate-500">({b.code})</span> : null}
          </p>
        ))}
      </div>
      {m.buttons.some((b) => b.url) && (
        <div className="mt-3 space-y-1">
          {m.buttons
            .filter((b) => b.url)
            .map((b) => (
              <p key={b.text} className="break-all font-mono text-[11px] text-slate-600">
                {b.text}: {b.url}
              </p>
            ))}
        </div>
      )}
    </div>
  );
}

// ------------------------------------------------------------------ list

export function Campaigns() {
  const toast = useToast();
  const { data, error, mutate } = useApi<CampaignRow[]>('/notifications/whatsapp/campaigns', undefined, { refreshInterval: 10_000 });
  const [editing, setEditing] = useState<CampaignFull | 'new' | null>(null);
  const [open, setOpen] = useState<string | null>(null);

  if (error) return <Alert tone="error" title="Could not load campaigns">{(error as Error).message}</Alert>;
  if (!data) return <PageLoader />;

  return (
    <div className="space-y-6">
      <Card
        padded={false}
        title="Broadcast campaigns"
        subtitle="Send an approved WhatsApp template to a group of athletes or a list of numbers, now or at a set time. Link clicks are tracked in Marketing."
        actions={<Button onClick={() => setEditing('new')}>New campaign</Button>}
      >
        {data.length === 0 ? (
          <EmptyState title="No campaigns yet">Create one to send a WhatsApp message to many athletes at once.</EmptyState>
        ) : (
          <Table>
            <thead>
              <tr>
                <Th>Campaign</Th>
                <Th>Status</Th>
                <Th className="text-right">Recipients</Th>
                <Th className="text-right">Delivered</Th>
                <Th className="text-right">Read</Th>
                <Th className="text-right">Failed</Th>
                <Th>When</Th>
              </tr>
            </thead>
            <tbody>
              {data.map((c) => {
                const s = c.stats;
                const failed = s.failed + s.notDelivered;
                return (
                  <tr key={c.id} className="cursor-pointer hover:bg-slate-50" onClick={() => setOpen(c.id)}>
                    <Td>
                      <p className="font-medium text-slate-900">{c.name}</p>
                      <p className="text-xs text-slate-500">
                        {c.templateName}
                        {c.templateCategory ? ` · ${c.templateCategory.toLowerCase()}` : ''}
                      </p>
                    </Td>
                    <Td>
                      <Badge tone={STATUS[c.status].tone} dot>
                        {STATUS[c.status].label}
                      </Badge>
                    </Td>
                    <Td className="text-right tabular-nums">{c.status === 'DRAFT' || c.status === 'SCHEDULED' ? '—' : num(c.recipientCount)}</Td>
                    <Td className="text-right tabular-nums">{c.recipientCount ? `${num(s.delivered)} · ${pct(s.delivered, c.recipientCount)}` : '—'}</Td>
                    <Td className="text-right tabular-nums">{c.recipientCount ? `${num(s.read)} · ${pct(s.read, c.recipientCount)}` : '—'}</Td>
                    <Td className={`text-right tabular-nums ${failed ? 'text-red-600' : ''}`}>{c.recipientCount ? num(failed) : '—'}</Td>
                    <Td className="text-xs text-slate-500">
                      {c.status === 'SCHEDULED' && c.scheduledAt
                        ? `Sends ${dateTime(c.scheduledAt)}`
                        : c.startedAt
                          ? `Sent ${relative(c.startedAt)}`
                          : `Created ${relative(c.createdAt)}`}
                    </Td>
                  </tr>
                );
              })}
            </tbody>
          </Table>
        )}
      </Card>

      <OptOuts />

      {editing && (
        <Editor
          initial={editing === 'new' ? null : editing}
          onClose={() => setEditing(null)}
          onSaved={(c) => {
            setEditing(null);
            void mutate();
            setOpen(c.id);
            toast.success('Campaign saved as a draft. Send yourself a test before sending it.');
          }}
        />
      )}
      {open && !editing && (
        <Detail
          id={open}
          onClose={() => setOpen(null)}
          onEdit={(c) => setEditing(c)}
          onChanged={() => void mutate()}
        />
      )}
    </div>
  );
}

// ------------------------------------------------------------------ editor

function MultiPick({ label, options, value, onChange, format }: { label: string; options: { value: string; count: number }[]; value: string[]; onChange: (v: string[]) => void; format?: (v: string) => string }) {
  if (!options.length) return null;
  return (
    <Field label={label} hint={value.length ? `${value.length} selected` : 'Any'}>
      <div className="flex max-h-32 flex-wrap gap-1.5 overflow-y-auto">
        {options.map((o) => {
          const on = value.includes(o.value);
          return (
            <button
              key={o.value}
              type="button"
              onClick={() => onChange(on ? value.filter((x) => x !== o.value) : [...value, o.value])}
              className={`rounded-full px-2.5 py-1 text-xs ring-1 ring-inset ${on ? 'bg-slate-900 text-white ring-slate-900' : 'bg-white text-slate-700 ring-slate-200 hover:bg-slate-50'}`}
            >
              {format ? format(o.value) : o.value} <span className={on ? 'text-slate-300' : 'text-slate-400'}>{num(o.count)}</span>
            </button>
          );
        })}
      </div>
    </Field>
  );
}

function SourceInput({ value, onChange }: { value: Source; onChange: (s: Source) => void }) {
  return (
    <div className="grid gap-2 sm:grid-cols-[170px_1fr]">
      <Select
        value={value.kind === 'fixed' ? 'fixed' : value.field}
        onChange={(e) => {
          const v = e.target.value;
          onChange(v === 'fixed' ? { kind: 'fixed', text: value.kind === 'fixed' ? value.text : '' } : { kind: 'field', field: v as FieldKey, fallback: value.kind === 'field' ? value.fallback : v === 'firstName' || v === 'fullName' ? 'Athlete' : '' });
        }}
      >
        <option value="fixed">Fixed text</option>
        {(Object.keys(FIELD_LABEL) as FieldKey[]).map((f) => (
          <option key={f} value={f}>
            Athlete's {FIELD_LABEL[f].toLowerCase()}
          </option>
        ))}
      </Select>
      {value.kind === 'fixed' ? (
        <Input value={value.text} onChange={(e) => onChange({ kind: 'fixed', text: e.target.value })} placeholder="Text for everyone" maxLength={900} />
      ) : (
        <Input value={value.fallback} onChange={(e) => onChange({ ...value, fallback: e.target.value })} placeholder="If missing, use…" maxLength={200} />
      )}
    </div>
  );
}

function Editor({ initial, onClose, onSaved }: { initial: CampaignFull | null; onClose: () => void; onSaved: (c: CampaignFull) => void }) {
  const toast = useToast();
  const { data: tpl } = useApi<{ items: CTemplate[]; error: string | null; connected: boolean }>('/notifications/whatsapp/campaigns/templates');
  const { data: opts } = useApi<Options>('/notifications/whatsapp/campaigns/audience/options');
  const [name, setName] = useState(initial?.name ?? '');
  const [tname, setTname] = useState(initial?.templateName ?? '');
  const t = useMemo(() => tpl?.items.find((x) => x.name === tname) ?? (initial && initial.templateName === tname ? initial.template : null), [tpl, tname, initial]);
  const [params, setParams] = useState<Params>(initial?.params ?? { body: [], buttons: [] });
  const [aud, setAud] = useState<Audience>(() => {
    const a = initial?.audience;
    return a ? { athletes: { ...blankAudience().athletes, ...(a.athletes ?? { enabled: false }) }, numbers: a.numbers ?? '' } : blankAudience();
  });
  const [busy, setBusy] = useState(false);
  const [preview, setPreview] = useState<Preview | null>(null);
  const [previewErr, setPreviewErr] = useState<string | null>(null);

  // Keep the variable inputs in line with the chosen template.
  useEffect(() => {
    if (t) setParams((old) => paramsFor(t, initial?.templateName === t.name ? initial.params : old.body.length || old.buttons.length ? old : undefined));
  }, [t?.name]); // eslint-disable-line react-hooks/exhaustive-deps

  // Live audience count (debounced).
  useEffect(() => {
    const h = setTimeout(async () => {
      if (!aud.athletes.enabled && !aud.numbers.trim()) {
        setPreview(null);
        return;
      }
      try {
        setPreview(await apiPost<Preview>('/notifications/whatsapp/campaigns/audience/preview', { audience: aud }));
        setPreviewErr(null);
      } catch (err) {
        setPreviewErr((err as Error).message);
      }
    }, 400);
    return () => clearTimeout(h);
  }, [aud]);

  const setA = (patch: Partial<Audience['athletes']>) => setAud((a) => ({ ...a, athletes: { ...a.athletes, ...patch } }));

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      const body = { name, templateName: tname, params, audience: aud };
      const c = initial ? await apiPut<CampaignFull>(`/notifications/whatsapp/campaigns/${initial.id}`, body) : await apiPost<CampaignFull>('/notifications/whatsapp/campaigns', body);
      // Friendly name in Marketing → Campaigns for the link clicks this campaign brings.
      await apiPut('/marketing/campaign-names', { campaign: c.utmCampaign, name: `WhatsApp · ${c.name}` }).catch(() => undefined);
      onSaved(c);
    } catch (err) {
      toast.error((err as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const marketing = tpl?.items.filter((x) => x.category === 'MARKETING') ?? [];
  const other = tpl?.items.filter((x) => x.category !== 'MARKETING') ?? [];

  return (
    <Modal open onClose={onClose} title={initial ? `Edit ${initial.name}` : 'New WhatsApp campaign'} size="xl">
      <form onSubmit={save} className="grid gap-6 lg:grid-cols-[1fr_340px]">
        <div className="space-y-6">
          {tpl && !tpl.connected && (
            <Alert tone="warning" title="Not connected to Meta on this server">
              These are local sample templates so the screen can be tried out. Messages are written to the server log, not sent.
            </Alert>
          )}
          {tpl?.error && <Alert tone="error" title="Could not read templates from Meta">{tpl.error}</Alert>}

          <Field label="Campaign name" required hint="For your team. Also used to label its link clicks in Marketing.">
            <Input value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. December scholarships, Punjab athletes" maxLength={120} required />
          </Field>

          <Field
            label="Message template"
            required
            hint="Only templates Meta has approved can be broadcast. Promotions must use a Marketing template; Meta charges per message delivered."
          >
            <Select value={tname} onChange={(e) => setTname(e.target.value)} required>
              <option value="">Choose a template…</option>
              {marketing.length > 0 && (
                <optgroup label="Marketing">
                  {marketing.map((x) => (
                    <option key={x.name} value={x.name}>
                      {x.name}
                    </option>
                  ))}
                </optgroup>
              )}
              {other.length > 0 && (
                <optgroup label="Utility (updates, not promotions)">
                  {other.map((x) => (
                    <option key={x.name} value={x.name}>
                      {x.name}
                    </option>
                  ))}
                </optgroup>
              )}
            </Select>
          </Field>

          {t && (t.bodyParams.length > 0 || params.header || params.buttons.length > 0) && (
            <div className="space-y-4 rounded-xl border border-slate-200 p-4">
              <p className="text-sm font-semibold text-slate-900">Fill in the template</p>
              {params.header?.kind === 'text' && (
                <Field label="Header variable">
                  <SourceInput value={params.header.value} onChange={(s) => setParams((p) => ({ ...p, header: { kind: 'text', value: s } }))} />
                </Field>
              )}
              {params.header?.kind === 'media' && (
                <Field label={`Header ${t.header?.format.toLowerCase()}`} hint="A public https link to the file. Meta downloads it once per message.">
                  <Input type="url" value={params.header.link} onChange={(e) => setParams((p) => ({ ...p, header: { kind: 'media', link: e.target.value } }))} placeholder="https://…" />
                </Field>
              )}
              {params.body.map((s, i) => (
                <Field key={i} label={`Message variable {{${t.bodyParams[i]}}}`}>
                  <SourceInput value={s} onChange={(v) => setParams((p) => ({ ...p, body: p.body.map((x, j) => (j === i ? v : x)) }))} />
                </Field>
              ))}
              {params.buttons.map((b) => {
                const def = t.buttons.find((x) => x.index === b.index);
                if (!def) return null;
                const setB = (patch: Partial<Params['buttons'][number]>) => setParams((p) => ({ ...p, buttons: p.buttons.map((x) => (x.index === b.index ? { ...x, ...patch } : x)) }));
                return def.type === 'COPY_CODE' ? (
                  <Field key={b.index} label={`"${def.text}" code`}>
                    <Input value={b.value} onChange={(e) => setB({ value: e.target.value })} placeholder="e.g. ACI2026" maxLength={15} />
                  </Field>
                ) : (
                  <Field key={b.index} label={`"${def.text}" button link`} hint={<span className="break-all">{def.url}</span>}>
                    <Input value={b.value} onChange={(e) => setB({ value: e.target.value })} placeholder="scholarships" />
                    <Checkbox className="mt-2" checked={b.utm} onChange={(e) => setB({ utm: e.target.checked })} label="Add tracking (UTM) so clicks, sign-ups and applications show in Marketing" />
                  </Field>
                );
              })}
            </div>
          )}

          <div className="space-y-4 rounded-xl border border-slate-200 p-4">
            <p className="text-sm font-semibold text-slate-900">Who gets it</p>
            <Checkbox checked={aud.athletes.enabled} onChange={(e) => setA({ enabled: e.target.checked })} label={`Athletes on the platform${opts ? ` (${num(opts.total)} in all)` : ''}`} />
            {aud.athletes.enabled && opts && (
              <div className="space-y-4 border-l-2 border-slate-100 pl-4">
                <MultiPick label="Sport" options={opts.sports} value={aud.athletes.sports} onChange={(v) => setA({ sports: v })} />
                <MultiPick label="State" options={opts.states} value={aud.athletes.states} onChange={(v) => setA({ states: v })} />
                <MultiPick label="Gender" options={opts.genders} value={aud.athletes.genders} onChange={(v) => setA({ genders: v })} format={(v) => v.charAt(0) + v.slice(1).toLowerCase()} />
                <MultiPick label="Profile" options={opts.statuses} value={aud.athletes.statuses} onChange={(v) => setA({ statuses: v })} format={(v) => PROFILE_STATUS[v] ?? v} />
                <div className="grid gap-3 sm:grid-cols-2">
                  <Field label="Joined from">
                    <Input type="date" value={aud.athletes.joinedFrom} onChange={(e) => setA({ joinedFrom: e.target.value })} />
                  </Field>
                  <Field label="Joined until">
                    <Input type="date" value={aud.athletes.joinedTo} onChange={(e) => setA({ joinedTo: e.target.value })} />
                  </Field>
                </div>
                <Checkbox checked={aud.athletes.adultsOnly} onChange={(e) => setA({ adultsOnly: e.target.checked })} label="Only athletes aged 18 or over (date of birth on file)" />
              </div>
            )}
            <Field label="Other numbers" hint="One per line or separated by commas. Indian numbers can be entered without +91. At most 10,000.">
              <Textarea rows={3} value={aud.numbers} onChange={(e) => setAud((a) => ({ ...a, numbers: e.target.value }))} placeholder={'98765 43210\n+91 91234 56789'} />
            </Field>
          </div>
        </div>

        <div className="space-y-4 lg:sticky lg:top-20 lg:self-start">
          <Card title="Preview" subtitle="With sample values">
            {t ? <Bubble t={t} p={params} slug={initial?.slug} /> : <p className="text-sm text-slate-500">Choose a template to see the message.</p>}
          </Card>
          <Card title="Audience">
            {previewErr ? (
              <p className="text-sm text-red-600">{previewErr}</p>
            ) : preview ? (
              <div className="space-y-2 text-sm">
                <p className="text-2xl font-bold tabular-nums text-slate-900">{num(preview.total)}</p>
                <p className="text-xs text-slate-500">will get the message</p>
                <ul className="space-y-0.5 text-xs text-slate-600">
                  {aud.athletes.enabled && <li>{count(preview.athletes, 'matching athlete')}</li>}
                  {preview.numbers > 0 && <li>{count(preview.numbers, 'number')} entered</li>}
                  {preview.duplicate > 0 && <li>{count(preview.duplicate, 'duplicate')} left out</li>}
                  {preview.invalid > 0 && <li className="text-amber-700">{count(preview.invalid, 'invalid number')} left out</li>}
                  {preview.optedOut > 0 && <li>{num(preview.optedOut)} opted out, left out</li>}
                </ul>
                {preview.sample.length > 0 && (
                  <div className="border-t border-slate-100 pt-2 text-xs text-slate-500">
                    {preview.sample.map((s) => (
                      <p key={s.phone}>
                        {s.name ?? 'Unnamed'} · {s.phone}
                        {s.sport ? ` · ${s.sport}` : ''}
                      </p>
                    ))}
                  </div>
                )}
              </div>
            ) : (
              <p className="text-sm text-slate-500">Choose who gets it.</p>
            )}
          </Card>
          <div className="flex gap-2">
            <Button type="submit" loading={busy} disabled={!t}>
              {initial ? 'Save changes' : 'Save draft'}
            </Button>
            <Button type="button" variant="secondary" onClick={onClose}>
              Close
            </Button>
          </div>
          <p className="text-xs text-slate-500">Nothing is sent yet. After saving you can send yourself a test, then send or schedule it.</p>
        </div>
      </form>
    </Modal>
  );
}

// ------------------------------------------------------------------ detail

function Detail({ id, onClose, onEdit, onChanged }: { id: string; onClose: () => void; onEdit: (c: CampaignFull) => void; onChanged: () => void }) {
  const toast = useToast();
  const { data: c, error, mutate } = useApi<CampaignFull>(`/notifications/whatsapp/campaigns/${id}`, undefined, { refreshInterval: (d) => (d?.status === 'SENDING' || d?.status === 'SCHEDULED' ? 5000 : 0) });
  const { data: overview } = useApi<{ meta: { phone: { ok: boolean; data?: { messagingLimit?: string } } } | null }>('/notifications/whatsapp/overview');
  const [testPhone, setTestPhone] = useState('');
  const [when, setWhen] = useState('');
  const [confirm, setConfirm] = useState<'now' | 'later' | null>(null);
  const [count, setCount] = useState<Preview | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [filter, setFilter] = useState('');
  const [page, setPage] = useState(1);
  const { data: rec } = useApi<Paged<RecipientRow>>(c && c.status !== 'DRAFT' && c.status !== 'SCHEDULED' ? `/notifications/whatsapp/campaigns/${id}/recipients` : null, { page, pageSize: 20, ...(filter ? { filter } : {}) }, { refreshInterval: c?.status === 'SENDING' ? 5000 : 0 });
  const from = c?.startedAt ? new Date(new Date(c.startedAt).getTime() + 5.5 * 3_600_000).toISOString().slice(0, 10) : null;
  const { data: mk } = useApi<{ rows: MarketingRow[] }>(from ? '/marketing/reports/campaigns' : null, from ? { from, groupBy: 'campaign', model: 'last' } : undefined);
  const site = mk?.rows.find((r) => r.campaign === c?.utmCampaign);

  if (error) return <Modal open onClose={onClose} title="Campaign"><Alert tone="error" title="Could not load the campaign">{(error as Error).message}</Alert></Modal>;
  if (!c) return <Modal open onClose={onClose} title="Campaign"><PageLoader /></Modal>;

  const act = async (key: string, fn: () => Promise<unknown>, ok: string) => {
    setBusy(key);
    try {
      await fn();
      toast.success(ok);
      await mutate();
      onChanged();
    } catch (err) {
      toast.error((err as Error).message);
    } finally {
      setBusy(null);
    }
  };
  const askSend = async (mode: 'now' | 'later') => {
    if (mode === 'later' && !when) return toast.error('Choose a date and time');
    setConfirm(mode);
    setCount(null);
    try {
      setCount(await apiPost<Preview>('/notifications/whatsapp/campaigns/audience/preview', { audience: c.audience }));
    } catch (err) {
      toast.error((err as Error).message);
    }
  };
  const limit = overview?.meta?.phone.ok ? overview.meta.phone.data?.messagingLimit : undefined;
  const limitN = limit ? Number(limit.replace(/\D/g, '').replace(/^1$/, '')) * (limit.includes('K') ? 1000 : 1) : NaN;
  const s = c.stats;
  const n = c.recipientCount;

  return (
    <Modal open onClose={onClose} title={c.name} size="xl">
      <div className="space-y-6">
        <div className="flex flex-wrap items-center gap-2 text-sm text-slate-600">
          <Badge tone={STATUS[c.status].tone} dot>
            {STATUS[c.status].label}
          </Badge>
          <span>
            {c.templateName}
            {c.templateCategory ? ` · ${c.templateCategory.toLowerCase()}` : ''}
          </span>
          <span className="text-slate-400">·</span>
          <span>
            Created by {c.createdByName ?? 'an admin'} {relative(c.createdAt)}
          </span>
          {c.status === 'SCHEDULED' && c.scheduledAt && <span className="font-medium text-amber-700">Sends {dateTime(c.scheduledAt)}</span>}
        </div>

        {c.template.localSample && (
          <Alert tone="warning" title="Local sample template">
            This server is not connected to Meta, so messages go to the server log only.
          </Alert>
        )}

        {(c.status === 'SENDING' || c.status === 'SENT' || (c.status === 'CANCELLED' && n > 0)) && (
          <>
            <div className="grid grid-cols-2 gap-3 md:grid-cols-5">
              <Stat label="Recipients" value={num(n)} sub={c.skippedCount ? `${num(c.skippedCount)} left out` : undefined} />
              <Stat label="Sent to Meta" value={num(s.accepted)} sub={s.queued ? `${num(s.queued)} waiting` : pct(s.accepted, n)} />
              <Stat label="Delivered" value={num(s.delivered)} sub={pct(s.delivered, n)} tone="green" />
              <Stat label="Read" value={num(s.read)} sub={pct(s.read, n)} tone="green" />
              <Stat label="Failed" value={num(s.failed + s.notDelivered)} sub={s.cancelled ? `${num(s.cancelled)} not sent (cancelled)` : pct(s.failed + s.notDelivered, n)} tone={s.failed + s.notDelivered ? 'red' : 'default'} />
            </div>
            <Card title="On the website" subtitle={`People who opened the link (utm_campaign ${c.utmCampaign}), and what they did after.`}>
              {site ? (
                <div className="grid grid-cols-2 gap-3 text-sm md:grid-cols-4">
                  <Metric label="Visits" value={site.landings} />
                  <Metric label="Visitors" value={site.visitors} />
                  <Metric label="Sign-ups" value={site.signups} />
                  <Metric label="Applications" value={site.applications} />
                </div>
              ) : (
                <p className="text-sm text-slate-500">No visits from this campaign yet. Clicks appear here once people open the link (needs the tracking option on the button).</p>
              )}
            </Card>
            {c.errors.length > 0 && (
              <Card title="Why messages failed">
                <ul className="space-y-1 text-sm">
                  {c.errors.map((e) => (
                    <li key={e.reason} className="flex justify-between gap-4">
                      <span className="text-slate-700">{e.reason}</span>
                      <span className="tabular-nums text-slate-500">{num(e.count)}</span>
                    </li>
                  ))}
                </ul>
              </Card>
            )}
          </>
        )}

        <div className="grid gap-6 lg:grid-cols-[1fr_340px]">
          <div className="space-y-4">
            {c.status === 'DRAFT' && (
              <Card title="Send" subtitle="Send yourself a test first: it shows exactly what people will get.">
                <div className="space-y-4">
                  <div className="flex flex-wrap items-end gap-2">
                    <Field label="Test to my WhatsApp" className="flex-1">
                      <Input type="tel" value={testPhone} onChange={(e) => setTestPhone(e.target.value)} placeholder="98765 43210" />
                    </Field>
                    <Button variant="secondary" loading={busy === 'test'} onClick={() => act('test', () => apiPost(`/notifications/whatsapp/campaigns/${id}/test`, { phone: testPhone }), 'Test queued. It arrives within a few seconds.')}>
                      Send test
                    </Button>
                  </div>
                  <div className="flex flex-wrap items-end gap-2 border-t border-slate-100 pt-4">
                    <Button onClick={() => askSend('now')}>Send now…</Button>
                    <span className="px-1 text-xs text-slate-400">or</span>
                    <Field label="Schedule for" className="min-w-[200px]">
                      <Input type="datetime-local" value={when} onChange={(e) => setWhen(e.target.value)} />
                    </Field>
                    <Button variant="secondary" onClick={() => askSend('later')}>
                      Schedule…
                    </Button>
                  </div>
                  {confirm && (
                    <Alert tone="warning" title={confirm === 'now' ? 'Send this campaign now?' : `Schedule for ${when ? dateTime(new Date(when).toISOString()) : ''}?`}>
                      <div className="space-y-3">
                        <p>
                          {count ? (
                            <>
                              <strong>{num(count.total)}</strong> people will get this message
                              {confirm === 'later' ? ' (counted again at send time)' : ''}. It cannot be unsent once delivered.
                            </>
                          ) : (
                            'Counting recipients…'
                          )}
                        </p>
                        {count && Number.isFinite(limitN) && count.total > limitN && (
                          <p className="text-red-700">
                            Your WhatsApp number can message {limit} new people per day. Meta will reject the rest; split the audience or wait until Meta raises the limit.
                          </p>
                        )}
                        <div className="flex gap-2">
                          <Button
                            variant="danger"
                            disabled={!count || count.total === 0}
                            loading={busy === 'send'}
                            onClick={() =>
                              act(
                                'send',
                                () => apiPost(`/notifications/whatsapp/campaigns/${id}/send`, confirm === 'later' ? { scheduledAt: new Date(when).toISOString() } : {}),
                                confirm === 'now' ? 'Sending started.' : 'Scheduled.',
                              ).then(() => setConfirm(null))
                            }
                          >
                            {confirm === 'now' ? `Yes, send to ${count ? num(count.total) : '…'}` : 'Yes, schedule'}
                          </Button>
                          <Button variant="secondary" onClick={() => setConfirm(null)}>
                            Not yet
                          </Button>
                        </div>
                      </div>
                    </Alert>
                  )}
                </div>
              </Card>
            )}

            {rec && (
              <Card
                padded={false}
                title="Recipients"
                actions={
                  <Select value={filter} onChange={(e) => { setFilter(e.target.value); setPage(1); }} className="h-8 text-xs">
                    <option value="">All</option>
                    <option value="queued">Waiting</option>
                    <option value="delivered">Delivered</option>
                    <option value="read">Read</option>
                    <option value="failed">Failed to send</option>
                    <option value="notDelivered">Not delivered</option>
                    <option value="cancelled">Cancelled</option>
                  </Select>
                }
              >
                {rec.items.length === 0 ? (
                  <EmptyState title="Nobody here" />
                ) : (
                  <Table>
                    <thead>
                      <tr>
                        <Th>Number</Th>
                        <Th>State</Th>
                        <Th>Time</Th>
                      </tr>
                    </thead>
                    <tbody>
                      {rec.items.map((r) => (
                        <tr key={r.id}>
                          <Td className="font-mono text-xs">{r.recipient}</Td>
                          <Td>
                            <RecipientState r={r} />
                          </Td>
                          <Td className="text-xs text-slate-500">{dateTime(r.readAt ?? r.deliveredAt ?? r.sentAt ?? r.createdAt)}</Td>
                        </tr>
                      ))}
                    </tbody>
                  </Table>
                )}
                <Pagination page={rec.page} totalPages={rec.totalPages} total={rec.total} onPage={setPage} />
              </Card>
            )}
          </div>

          <div className="space-y-4">
            <Card title="Message" subtitle="With sample values">
              <Bubble t={c.template} p={c.params} slug={c.slug} />
            </Card>
            <AudienceSummary a={c.audience} />
            <div className="flex flex-wrap gap-2">
              {c.status === 'DRAFT' && (
                <>
                  <Button variant="secondary" onClick={() => onEdit(c)}>
                    Edit
                  </Button>
                  <Button
                    variant="ghost"
                    loading={busy === 'delete'}
                    onClick={() => {
                      if (window.confirm('Delete this draft?')) void act('delete', () => apiDelete(`/notifications/whatsapp/campaigns/${id}`), 'Draft deleted.').then(onClose);
                    }}
                  >
                    Delete
                  </Button>
                </>
              )}
              {(c.status === 'SCHEDULED' || c.status === 'SENDING') && (
                <Button
                  variant="danger"
                  loading={busy === 'cancel'}
                  onClick={() => {
                    if (window.confirm(c.status === 'SENDING' ? 'Stop sending? Messages already sent cannot be taken back.' : 'Cancel the scheduled send?'))
                      void act('cancel', () => apiPost(`/notifications/whatsapp/campaigns/${id}/cancel`), 'Cancelled.');
                  }}
                >
                  {c.status === 'SENDING' ? 'Stop sending' : 'Cancel schedule'}
                </Button>
              )}
              {c.status === 'CANCELLED' && !c.startedAt && (
                <Button variant="secondary" loading={busy === 'reopen'} onClick={() => act('reopen', () => apiPost(`/notifications/whatsapp/campaigns/${id}/reopen`), 'Back to draft.')}>
                  Back to draft
                </Button>
              )}
            </div>
          </div>
        </div>
      </div>
    </Modal>
  );
}

function Metric({ label, value }: { label: string; value: number }) {
  return (
    <div>
      <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">{label}</p>
      <p className="mt-1 text-xl font-bold tabular-nums text-slate-900">{num(value)}</p>
    </div>
  );
}

function RecipientState({ r }: { r: RecipientRow }) {
  let tone: 'gray' | 'green' | 'red' | 'amber' | 'blue' = 'gray';
  let label = 'Waiting';
  let detail: ReactNode = null;
  if (r.status === 'SKIPPED') {
    label = r.error === 'Opted out of broadcasts' ? 'Opted out' : 'Not sent';
  } else if (r.status === 'FAILED') {
    tone = 'red';
    label = 'Failed to send';
    detail = r.error;
  } else if (r.deliveryStatus === 'failed') {
    tone = 'red';
    label = 'Not delivered';
    detail = r.deliveryError;
  } else if (r.deliveryStatus === 'read') {
    tone = 'green';
    label = 'Read';
  } else if (r.deliveryStatus === 'delivered') {
    tone = 'green';
    label = 'Delivered';
  } else if (r.status === 'SENT') {
    tone = 'blue';
    label = 'Sent';
  }
  return (
    <div>
      <Badge tone={tone} dot>
        {label}
      </Badge>
      {detail && <p className="mt-1 max-w-md text-xs text-red-600">{detail}</p>}
    </div>
  );
}

function AudienceSummary({ a }: { a: Audience }) {
  const f = a.athletes;
  const parts: string[] = [];
  if (f?.enabled) {
    if (f.sports?.length) parts.push(f.sports.join(', '));
    if (f.states?.length) parts.push(f.states.join(', '));
    if (f.genders?.length) parts.push(f.genders.map((g) => g.toLowerCase()).join(', '));
    if (f.statuses?.length) parts.push(f.statuses.map((s) => PROFILE_STATUS[s] ?? s).join(', '));
    if (f.joinedFrom || f.joinedTo) parts.push(`joined ${f.joinedFrom || '…'} to ${f.joinedTo || 'now'}`);
    if (f.adultsOnly) parts.push('18+');
  }
  const numbers = (a.numbers ?? '').split(/[\r\n,;]+/).filter((x) => x.trim()).length;
  return (
    <Card title="Audience">
      <ul className="space-y-1 text-sm text-slate-700">
        {f?.enabled && <li>Athletes{parts.length ? `: ${parts.join(' · ')}` : ': all'}</li>}
        {numbers > 0 && <li>{num(numbers)} other numbers</li>}
      </ul>
    </Card>
  );
}

// ------------------------------------------------------------------ opt-outs

function OptOuts() {
  const toast = useToast();
  const { data, mutate } = useApi<{ phone: string; source: string; note: string | null; createdAt: string }[]>('/notifications/whatsapp/opt-outs');
  const [phone, setPhone] = useState('');
  const [busy, setBusy] = useState(false);
  const SRC: Record<string, string> = { reply: 'Replied STOP', meta: 'Blocked marketing (Meta)', admin: 'Added by admin' };
  return (
    <Card
      padded={false}
      title="Opted out of broadcasts"
      subtitle="These numbers are left out of every campaign. People are added when they reply STOP or Meta reports they stopped marketing messages; START removes them. Application updates and login codes still reach them."
    >
      <form
        className="flex flex-wrap items-end gap-2 border-b border-slate-100 px-5 py-4"
        onSubmit={async (e) => {
          e.preventDefault();
          setBusy(true);
          try {
            await apiPost('/notifications/whatsapp/opt-outs', { phone });
            setPhone('');
            await mutate();
            toast.success('Number opted out.');
          } catch (err) {
            toast.error((err as Error).message);
          } finally {
            setBusy(false);
          }
        }}
      >
        <Field label="Add a number" className="min-w-[220px]">
          <Input type="tel" value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="98765 43210" required />
        </Field>
        <Button type="submit" variant="secondary" loading={busy}>
          Opt out
        </Button>
      </form>
      {!data ? null : data.length === 0 ? (
        <p className="px-5 py-4 text-sm text-slate-500">Nobody has opted out.</p>
      ) : (
        <Table>
          <tbody>
            {data.map((o) => (
              <tr key={o.phone}>
                <Td className="font-mono text-xs">{o.phone}</Td>
                <Td className="text-xs text-slate-600">{SRC[o.source] ?? o.source}</Td>
                <Td className="text-xs text-slate-500">{relative(o.createdAt)}</Td>
                <Td className="text-right">
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={async () => {
                      if (!window.confirm(`Let ${o.phone} receive broadcasts again? Only do this if they asked.`)) return;
                      await apiDelete(`/notifications/whatsapp/opt-outs/${encodeURIComponent(o.phone)}`).catch((err) => toast.error((err as Error).message));
                      await mutate();
                    }}
                  >
                    Remove
                  </Button>
                </Td>
              </tr>
            ))}
          </tbody>
        </Table>
      )}
    </Card>
  );
}
