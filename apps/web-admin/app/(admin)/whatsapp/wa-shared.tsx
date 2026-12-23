'use client';
/** Pieces shared by WhatsApp campaigns, automations and contacts: template filling, message preview, audience picker. */
import { useState, type ReactNode } from 'react';
import { Badge, Card, Checkbox, Field, Input, Select, Textarea } from '@aci/web-shared/ui';

// ------------------------------------------------------------------ types (mirror notification-service)

export type HeaderFormat = 'TEXT' | 'IMAGE' | 'VIDEO' | 'DOCUMENT' | 'LOCATION';
export interface CTemplate {
  name: string;
  language: string;
  category: string;
  status: string;
  paramFormat: 'POSITIONAL' | 'NAMED';
  header: { format: HeaderFormat; text: string | null; params: string[] } | null;
  body: string;
  bodyParams: string[];
  footer: string | null;
  buttons: { index: number; type: string; text: string; url: string | null; dynamic: boolean; sample?: string | null }[];
  localSample?: boolean;
}
export type FieldKey = 'firstName' | 'fullName' | 'sport' | 'city' | 'state' | 'scholarshipCount' | 'topScholarship' | 'stepsLeft';
export type Source = { kind: 'fixed'; text: string } | { kind: 'field'; field: FieldKey; fallback: string };
export interface Params {
  header?: { kind: 'text'; value: Source } | { kind: 'media'; link: string };
  body: Source[];
  buttons: { index: number; value: string; utm: boolean }[];
}
export interface Audience {
  athletes: { enabled: boolean; sports: string[]; states: string[]; genders: string[]; statuses: string[]; stages: string[]; joinedFrom: string; joinedTo: string; adultsOnly: boolean; notMembers: boolean; applied: boolean };
  contacts: { enabled: boolean; tags: string[]; notSignedUp: boolean };
  excludeTags: string[];
  numbers: string;
}
export interface Stats {
  queued: number;
  accepted: number;
  failed: number;
  cancelled: number;
  delivered: number;
  read: number;
  notDelivered: number;
}
export type Count = { value: string; count: number };
export interface Options {
  total: number;
  sports: Count[];
  states: Count[];
  genders: Count[];
  statuses: Count[];
  stages?: Count[];
  tags?: Count[];
  contacts?: number;
}
export interface AudiencePreview {
  total: number;
  athletes: number;
  contacts?: number;
  numbers: number;
  invalid: number;
  duplicate: number;
  optedOut: number;
  excluded?: number;
  sample: { name: string | null; phone: string; sport: string | null; city: string | null }[];
}
/** What "Retry failed" would do now */
export interface RetryInfo {
  now: number;
  later: number;
  laterFrom: string | null;
  optedOut: number;
  unreachable: number;
}

export interface MessageRow {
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

// ------------------------------------------------------------------ labels & helpers

export const FIELD_LABEL: Record<FieldKey, string> = {
  firstName: "Athlete's first name",
  fullName: "Athlete's full name",
  sport: "Athlete's sport",
  city: "Athlete's city",
  state: "Athlete's state",
  scholarshipCount: 'Open scholarships that fit them',
  topScholarship: 'Best-fitting scholarship',
  stepsLeft: 'Profile steps left',
};
const SAMPLE: Record<FieldKey, string> = {
  firstName: 'Aarav',
  fullName: 'Aarav Sharma',
  sport: 'Athletics',
  city: 'Pune',
  state: 'Maharashtra',
  scholarshipCount: '6',
  topScholarship: 'Athletics Excellence Scholarship (LPU)',
  stepsLeft: '2',
};

/** Where an athlete is with their profile */
export const STAGES = ['NOT_STARTED', 'IN_PROGRESS', 'READY', 'SUBMITTED', 'CHANGES_REQUESTED', 'VERIFIED', 'REJECTED'] as const;
export const STAGE_LABEL: Record<string, string> = {
  NOT_STARTED: 'Signed up, nothing filled',
  IN_PROGRESS: 'Profile half done',
  READY: 'Complete, not submitted',
  SUBMITTED: 'Submitted, in review',
  CHANGES_REQUESTED: 'Changes requested',
  VERIFIED: 'Verified',
  REJECTED: 'Rejected',
};
export const PROFILE_STATUS: Record<string, string> = { DRAFT: 'Profile not submitted', SUBMITTED: 'Submitted, in review', VERIFIED: 'Verified', CHANGES_REQUESTED: 'Changes requested', REJECTED: 'Rejected' };

export const num = (v: number) => v.toLocaleString('en-IN');
export const count = (v: number, word: string) => `${num(v)} ${word}${v === 1 ? '' : 's'}`;
export const pct = (a: number, b: number) => (b ? `${Math.round((a / b) * 100)}%` : '—');

export const blankAudience = (): Audience => ({
  athletes: { enabled: true, sports: [], states: [], genders: [], statuses: [], stages: [], joinedFrom: '', joinedTo: '', adultsOnly: false, notMembers: false, applied: false },
  contacts: { enabled: false, tags: [], notSignedUp: false },
  excludeTags: [],
  numbers: '',
});

/** A saved audience (possibly from before contacts and stages existed) with every field present. */
export function normalizeAudience(a: Partial<Audience> | null | undefined, athletesOnByDefault = true): Audience {
  const b = blankAudience();
  if (!a) return { ...b, athletes: { ...b.athletes, enabled: athletesOnByDefault } };
  return {
    athletes: { ...b.athletes, ...(a.athletes ?? { enabled: false }) },
    contacts: { ...b.contacts, ...(a.contacts ?? {}) },
    excludeTags: a.excludeTags ?? [],
    numbers: a.numbers ?? '',
  };
}

export const hasAudience = (a: Audience) => a.athletes.enabled || a.contacts.enabled || !!a.numbers.trim();

export function paramsFor(t: CTemplate, old?: Params): Params {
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
  const buttons = t.buttons.filter((b) => b.dynamic).map((b) => old?.buttons.find((x) => x.index === b.index) ?? { index: b.index, value: b.type === 'COPY_CODE' ? '' : (b.sample ?? 'scholarships'), utm: b.type !== 'COPY_CODE' });
  return { header, body, buttons };
}

/** The message filled with sample values, as WhatsApp shows it. */
export function fill(t: CTemplate, p: Params, slug = 'your-campaign') {
  const val = (s?: Source) => (!s ? '…' : s.kind === 'fixed' ? s.text || '…' : SAMPLE[s.field]);
  const sub = (text: string, keys: string[], src: (Source | undefined)[]) => text.replace(/\{\{\s*([A-Za-z0-9_]+)\s*\}\}/g, (m, k: string) => (keys.includes(k) ? val(src[keys.indexOf(k)]) : m));
  const header = t.header?.format === 'TEXT' && t.header.text ? sub(t.header.text, t.header.params, [p.header?.kind === 'text' ? p.header.value : undefined]) : null;
  const media = t.header && t.header.format !== 'TEXT' ? t.header.format : null;
  const medium = slug.startsWith('auto-') ? 'automation' : 'broadcast';
  const buttons = t.buttons.map((b) => {
    const v = p.buttons.find((x) => x.index === b.index);
    let url = b.url ?? '';
    if (b.dynamic && b.type === 'URL') {
      const raw = (v?.value ?? '').replace(/^\/+/, '');
      const utm = v?.utm ? `${raw.includes('?') ? '&' : '?'}utm_source=whatsapp&utm_medium=${medium}&utm_campaign=wa-${slug}` : '';
      url = url.replace(/\{\{\s*[A-Za-z0-9_]+\s*\}\}/, raw + utm);
    }
    return { text: b.text, url, code: b.type === 'COPY_CODE' ? v?.value ?? '' : null };
  });
  return { header, media, body: sub(t.body, t.bodyParams, p.body), footer: t.footer, buttons };
}

// ------------------------------------------------------------------ message preview

export function Bubble({ t, p, slug }: { t: CTemplate; p: Params; slug?: string }) {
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

// ------------------------------------------------------------------ inputs

export function MultiPick({ label, options, value, onChange, format, hint }: { label: string; options: Count[]; value: string[]; onChange: (v: string[]) => void; format?: (v: string) => string; hint?: ReactNode }) {
  if (!options.length) return null;
  return (
    <Field label={label} hint={hint ?? (value.length ? `${value.length} selected` : 'Any')}>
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

export function SourceInput({ value, onChange }: { value: Source; onChange: (s: Source) => void }) {
  return (
    <div className="grid gap-2 sm:grid-cols-[210px_1fr]">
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
            {FIELD_LABEL[f]}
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

export const cleanTag = (t: string) =>
  t
    .trim()
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .replace(/[^\p{L}\p{N} _:.-]/gu, '')
    .slice(0, 40)
    .trim();

/** Tags as chips; type and press Enter or comma to add. `suggestions` are tags already in use. */
export function TagInput({ value, onChange, suggestions = [], placeholder = 'Type a tag and press Enter' }: { value: string[]; onChange: (v: string[]) => void; suggestions?: Count[]; placeholder?: string }) {
  const [draft, setDraft] = useState('');
  const add = (raw: string) => {
    const t = cleanTag(raw);
    if (t && !value.includes(t)) onChange([...value, t]);
    setDraft('');
  };
  const free = suggestions.filter((s) => !value.includes(s.value)).slice(0, 12);
  return (
    <div className="space-y-2">
      <div className="flex min-h-10 flex-wrap items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-2 py-1.5 focus-within:ring-2 focus-within:ring-slate-900/10">
        {value.map((t) => (
          <span key={t} className="inline-flex items-center gap-1 rounded-full bg-slate-900 px-2 py-0.5 text-xs text-white">
            {t}
            <button type="button" aria-label={`Remove ${t}`} className="text-slate-300 hover:text-white" onClick={() => onChange(value.filter((x) => x !== t))}>
              ×
            </button>
          </span>
        ))}
        <input
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ',') {
              e.preventDefault();
              add(draft);
            } else if (e.key === 'Backspace' && !draft && value.length) onChange(value.slice(0, -1));
          }}
          onBlur={() => draft.trim() && add(draft)}
          placeholder={value.length ? '' : placeholder}
          className="min-w-[140px] flex-1 border-0 bg-transparent p-0.5 text-sm outline-none focus:ring-0"
        />
      </div>
      {free.length > 0 && (
        <div className="flex flex-wrap gap-1">
          {free.map((s) => (
            <button key={s.value} type="button" onClick={() => add(s.value)} className="rounded-full bg-slate-100 px-2 py-0.5 text-xs text-slate-600 hover:bg-slate-200">
              + {s.value} <span className="text-slate-400">{num(s.count)}</span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

export function TagChips({ tags }: { tags: string[] }) {
  if (!tags?.length) return <span className="text-xs text-slate-400">—</span>;
  return (
    <div className="flex flex-wrap gap-1">
      {tags.map((t) => (
        <Badge key={t} tone="gray">
          {t}
        </Badge>
      ))}
    </div>
  );
}

// ------------------------------------------------------------------ template

export function TemplateSelect({ items, value, onChange }: { items: CTemplate[]; value: string; onChange: (v: string) => void }) {
  const marketing = items.filter((x) => x.category === 'MARKETING');
  const other = items.filter((x) => x.category !== 'MARKETING');
  return (
    <Select value={value} onChange={(e) => onChange(e.target.value)} required>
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
  );
}

export function ParamsEditor({ t, params, setParams }: { t: CTemplate; params: Params; setParams: (fn: (p: Params) => Params) => void }) {
  if (!(t.bodyParams.length > 0 || params.header || params.buttons.length > 0)) return null;
  return (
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
            <Input value={b.value} onChange={(e) => setB({ value: e.target.value })} placeholder={def.sample ?? 'scholarships'} />
            <Checkbox className="mt-2" checked={b.utm} onChange={(e) => setB({ utm: e.target.checked })} label="Add tracking (UTM) so clicks, sign-ups and applications show in Marketing" />
          </Field>
        );
      })}
    </div>
  );
}

// ------------------------------------------------------------------ audience

/**
 * Who gets the message: athletes (by profile stage, sport, state …), saved contacts (by tag), pasted numbers, and tags
 * to leave out. `allowNumbers` is off for automations (they work from athletes and saved contacts only).
 */
export function AudienceEditor({ value: aud, onChange, opts, allowNumbers = true }: { value: Audience; onChange: (fn: (a: Audience) => Audience) => void; opts: Options | undefined; allowNumbers?: boolean }) {
  const setA = (patch: Partial<Audience['athletes']>) => onChange((a) => ({ ...a, athletes: { ...a.athletes, ...patch } }));
  const setC = (patch: Partial<Audience['contacts']>) => onChange((a) => ({ ...a, contacts: { ...a.contacts, ...patch } }));
  const stages = opts?.stages ?? [];
  return (
    <div className="space-y-4 rounded-xl border border-slate-200 p-4">
      <p className="text-sm font-semibold text-slate-900">Who gets it</p>
      <Checkbox checked={aud.athletes.enabled} onChange={(e) => setA({ enabled: e.target.checked })} label={`Athletes on the platform${opts ? ` (${num(opts.total)} in all)` : ''}`} />
      {aud.athletes.enabled && opts && (
        <div className="space-y-4 border-l-2 border-slate-100 pl-4">
          <MultiPick
            label="Profile stage"
            options={STAGES.map((s) => ({ value: s, count: stages.find((x) => x.value === s)?.count ?? 0 }))}
            value={aud.athletes.stages}
            onChange={(v) => setA({ stages: v })}
            format={(v) => STAGE_LABEL[v] ?? v}
          />
          <MultiPick label="Sport" options={opts.sports} value={aud.athletes.sports} onChange={(v) => setA({ sports: v })} />
          <MultiPick label="State" options={opts.states} value={aud.athletes.states} onChange={(v) => setA({ states: v })} />
          <MultiPick label="Gender" options={opts.genders} value={aud.athletes.genders} onChange={(v) => setA({ genders: v })} format={(v) => v.charAt(0) + v.slice(1).toLowerCase().replace(/_/g, ' ')} />
          {aud.athletes.statuses.length > 0 && (
            <MultiPick label="Review status (older filter)" options={opts.statuses} value={aud.athletes.statuses} onChange={(v) => setA({ statuses: v })} format={(v) => PROFILE_STATUS[v] ?? v} />
          )}
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Joined from">
              <Input type="date" value={aud.athletes.joinedFrom} onChange={(e) => setA({ joinedFrom: e.target.value })} />
            </Field>
            <Field label="Joined until">
              <Input type="date" value={aud.athletes.joinedTo} onChange={(e) => setA({ joinedTo: e.target.value })} />
            </Field>
          </div>
          <Checkbox checked={aud.athletes.adultsOnly} onChange={(e) => setA({ adultsOnly: e.target.checked })} label="Only athletes aged 18 or over (date of birth on file)" />
          <Checkbox checked={aud.athletes.applied} onChange={(e) => setA({ applied: e.target.checked })} label="Only athletes who applied to a university or scholarship" />
          <Checkbox checked={aud.athletes.notMembers} onChange={(e) => setA({ notMembers: e.target.checked })} label="Leave out members (for membership messages)" />
        </div>
      )}

      <Checkbox checked={aud.contacts.enabled} onChange={(e) => setC({ enabled: e.target.checked })} label={`Saved contacts${opts?.contacts !== undefined ? ` (${num(opts.contacts)} in all)` : ''}`} />
      {aud.contacts.enabled && (
        <div className="space-y-4 border-l-2 border-slate-100 pl-4">
          <Field label="With any of these tags" hint="Leave empty for every contact.">
            <TagInput value={aud.contacts.tags} onChange={(v) => setC({ tags: v })} suggestions={opts?.tags} placeholder="e.g. punjab trial camp" />
          </Field>
          <Checkbox checked={aud.contacts.notSignedUp} onChange={(e) => setC({ notSignedUp: e.target.checked })} label="Only contacts who have not signed up yet" />
        </div>
      )}

      {allowNumbers && (
        <Field label="Other numbers" hint="One per line or separated by commas. Indian numbers can be entered without +91. At most 10,000.">
          <Textarea rows={3} value={aud.numbers} onChange={(e) => onChange((a) => ({ ...a, numbers: e.target.value }))} placeholder={'98765 43210\n+91 91234 56789'} />
        </Field>
      )}

      <Field label="Leave out contacts tagged" hint="Anyone whose contact has one of these tags is skipped, e.g. already-applied, staff.">
        <TagInput value={aud.excludeTags} onChange={(v) => onChange((a) => ({ ...a, excludeTags: v }))} suggestions={opts?.tags} placeholder="e.g. already applied" />
      </Field>
    </div>
  );
}

export function AudienceSummary({ a, title = 'Audience' }: { a: Partial<Audience>; title?: string }) {
  const n = normalizeAudience(a, false);
  const f = n.athletes;
  const parts: string[] = [];
  if (f.enabled) {
    if (f.stages.length) parts.push(f.stages.map((s) => STAGE_LABEL[s] ?? s).join(', '));
    if (f.sports.length) parts.push(f.sports.join(', '));
    if (f.states.length) parts.push(f.states.join(', '));
    if (f.genders.length) parts.push(f.genders.map((g) => g.toLowerCase()).join(', '));
    if (f.statuses.length) parts.push(f.statuses.map((s) => PROFILE_STATUS[s] ?? s).join(', '));
    if (f.joinedFrom || f.joinedTo) parts.push(`joined ${f.joinedFrom || '…'} to ${f.joinedTo || 'now'}`);
    if (f.adultsOnly) parts.push('18+');
    if (f.applied) parts.push('applied');
    if (f.notMembers) parts.push('not a member');
  }
  const numbers = n.numbers.split(/[\r\n,;]+/).filter((x) => x.trim()).length;
  return (
    <Card title={title}>
      <ul className="space-y-1 text-sm text-slate-700">
        {f.enabled && <li>Athletes{parts.length ? `: ${parts.join(' · ')}` : ': all'}</li>}
        {n.contacts.enabled && (
          <li>
            Contacts{n.contacts.tags.length ? ` tagged ${n.contacts.tags.join(', ')}` : ': all'}
            {n.contacts.notSignedUp ? ' (not signed up yet)' : ''}
          </li>
        )}
        {numbers > 0 && <li>{num(numbers)} other numbers</li>}
        {n.excludeTags.length > 0 && <li className="text-slate-500">Leaving out: {n.excludeTags.join(', ')}</li>}
      </ul>
    </Card>
  );
}

/** "will get the message" count with the breakdown of who was left out. */
export function AudienceCounts({ preview, aud, label = 'will get the message' }: { preview: AudiencePreview; aud: Audience; label?: string }) {
  return (
    <div className="space-y-2 text-sm">
      <p className="text-2xl font-bold tabular-nums text-slate-900">{num(preview.total)}</p>
      <p className="text-xs text-slate-500">{label}</p>
      <ul className="space-y-0.5 text-xs text-slate-600">
        {aud.athletes.enabled && <li>{count(preview.athletes, 'matching athlete')}</li>}
        {aud.contacts.enabled && <li>{count(preview.contacts ?? 0, 'matching contact')}</li>}
        {preview.numbers > 0 && <li>{count(preview.numbers, 'number')} entered</li>}
        {preview.duplicate > 0 && <li>{count(preview.duplicate, 'duplicate')} counted once</li>}
        {preview.invalid > 0 && <li className="text-amber-700">{count(preview.invalid, 'invalid number')} left out</li>}
        {preview.optedOut > 0 && <li>{num(preview.optedOut)} opted out, left out</li>}
        {(preview.excluded ?? 0) > 0 && <li>{num(preview.excluded ?? 0)} left out by tag</li>}
      </ul>
      {preview.sample.length > 0 && (
        <div className="border-t border-slate-100 pt-2 text-xs text-slate-500">
          {preview.sample.map((s, i) => (
            // Numbers arrive masked, so two people can look alike: key by position.
            <p key={i}>
              {s.name ?? 'Unnamed'} · {s.phone}
              {s.sport ? ` · ${s.sport}` : ''}
            </p>
          ))}
        </div>
      )}
    </div>
  );
}

// ------------------------------------------------------------------ results

export function Metric({ label, value }: { label: string; value: number }) {
  return (
    <div>
      <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">{label}</p>
      <p className="mt-1 text-xl font-bold tabular-nums text-slate-900">{num(value)}</p>
    </div>
  );
}

/** Who a retry leaves out, in words; empty when nobody. */
export function retryLeftOut(r: RetryInfo) {
  const parts = [r.unreachable ? `${num(r.unreachable)} whose number cannot get it` : '', r.optedOut ? `${num(r.optedOut)} who opted out` : ''].filter(Boolean);
  return parts.length ? `Left out: ${parts.join(', ')}.` : '';
}

export function MessageState({ r }: { r: MessageRow }) {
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
