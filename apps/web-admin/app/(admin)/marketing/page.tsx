'use client';
import { useMemo, useState } from 'react';
import { apiPatch, apiPost, apiPut, dateTime, money, relative } from '@aci/web-shared';
import { useAuth } from '@aci/web-shared/auth';
import { mutate, useApi } from '@aci/web-shared/hooks';
import { Alert, Badge, Button, Card, Checkbox, EmptyState, Field, Input, Modal, PageHeader, PageLoader, Select, Stat, Table, Tabs, Td, Textarea, Th, useToast } from '@aci/web-shared/ui';
import { useUrlState } from '@/lib/url-state';

type Model = 'last' | 'first';
type GroupBy = 'source_medium_campaign' | 'campaign' | 'source' | 'medium' | 'source_medium';

interface Row {
  source: string;
  medium: string;
  campaign: string;
  /** Friendly name a super admin gave this campaign value, if any. */
  campaignName: string | null;
  clicks: number;
  landings: number;
  visitors: number;
  signups: number;
  profiles: number;
  applications: number;
  feesPaid: number;
  feeValueMinor: number;
  conversionRate: number | null;
}
interface FunnelStep {
  key: string;
  label: string;
  count: number;
  fromWebsite: number;
  valueMinor?: number;
  rateFromPrevious: number | null;
}
interface Link {
  id: string;
  code: string;
  name: string;
  destinationUrl: string;
  utmSource: string;
  utmMedium: string;
  utmCampaign: string;
  utmContent: string | null;
  utmTerm: string | null;
  notes: string | null;
  clickCount: number;
  createdByName: string | null;
  createdAt: string;
  archivedAt: string | null;
  fullUrl: string;
  shortUrl: string;
  conversions: Record<string, number>;
}
interface Touch {
  channel: string | null;
  source: string | null;
  medium: string | null;
  campaign: string | null;
  campaignName: string | null;
  content: string | null;
  linkCode: string | null;
  at: string | null;
}
interface CampaignEntry {
  campaign: string;
  name: string | null;
  updatedByName: string | null;
  updatedAt: string | null;
  sources: string[];
  arrivals: number;
  visitors: number;
  firstSeen: string | null;
  lastSeen: string | null;
}
interface Conversion {
  id: string;
  type: string;
  occurredAt: string;
  athleteName: string | null;
  athleteCode: string | null;
  valueMinor: number | null;
  currency: string | null;
  attributed: boolean;
  firstTouch: Touch | null;
  lastTouch: Touch | null;
}

const CONVERSION_LABEL: Record<string, string> = {
  SIGNUP: 'Signed up',
  PROFILE_COMPLETED: 'Profile completed',
  APPLICATION_SUBMITTED: 'Application submitted',
  ADMIN_FEE_PAID: 'Admin fee paid',
};

/** Refreshes every marketing view that shows campaign names. */
const refreshNamed = () =>
  mutate((key) => Array.isArray(key) && typeof key[0] === 'string' && /^\/marketing\/(reports|campaign-names)/.test(key[0]));

const istDay = (d: Date) => new Date(d.getTime() + 5.5 * 3_600_000).toISOString().slice(0, 10);
const pctText = (v: number | null) => (v == null ? '—' : `${(v * 100).toFixed(v < 0.1 ? 1 : 0)}%`);
const num = (v: number) => v.toLocaleString('en-IN');

async function copy(text: string, toast: ReturnType<typeof useToast>) {
  try {
    await navigator.clipboard.writeText(text);
    toast.success('Copied');
  } catch {
    toast.error('Copy failed — select the text and copy it by hand');
  }
}

export default function MarketingPage() {
  const { user } = useAuth();
  const [tab, setTab] = useUrlState('tab', 'report', ['report', 'names', 'referrals', 'links', 'conversions'] as const);
  const today = useMemo(() => istDay(new Date()), []);
  const [from, setFrom] = useState(() => istDay(new Date(Date.now() - 29 * 86_400_000)));
  const [to, setTo] = useState(today);
  const [model, setModel] = useState<Model>('last');

  if (user && user.role !== 'SUPER_ADMIN') {
    return (
      <div>
        <PageHeader title="Marketing" breadcrumb="Home / Marketing" />
        <Alert tone="warning" title="Super admin only">Campaign tracking is available to super admins.</Alert>
      </div>
    );
  }

  const presets: [string, number][] = [
    ['7 days', 6],
    ['30 days', 29],
    ['90 days', 89],
  ];

  return (
    <div>
      <PageHeader
        title="Marketing"
        breadcrumb="Home / Marketing"
        subtitle="Website campaign links and what they bring in: visits, signups, applications and admin fees. First-party only; the mobile app is not tracked."
      />
      <div className="mb-4 flex flex-wrap items-end gap-3">
        <Field label="From">
          <Input type="date" value={from} max={to} onChange={(e) => setFrom(e.target.value)} />
        </Field>
        <Field label="To">
          <Input type="date" value={to} min={from} max={today} onChange={(e) => setTo(e.target.value)} />
        </Field>
        <div className="flex gap-1 pb-1">
          {presets.map(([label, days]) => (
            <Button key={label} variant="ghost" size="sm" onClick={() => (setFrom(istDay(new Date(Date.now() - days * 86_400_000))), setTo(today))}>
              {label}
            </Button>
          ))}
        </div>
        <Field label="Credit conversions to" hint={model === 'last' ? 'The last campaign, ad or site before the conversion' : 'The very first visit'}>
          <Select value={model} onChange={(e) => setModel(e.target.value as Model)}>
            <option value="last">Last touch</option>
            <option value="first">First touch</option>
          </Select>
        </Field>
      </div>
      <div className="mb-4">
        <Tabs
          tabs={[
            { value: 'report', label: 'Campaign report' },
            { value: 'names', label: 'Campaign names' },
            { value: 'referrals', label: 'Referral codes' },
            { value: 'links', label: 'Campaign links' },
            { value: 'conversions', label: 'Recent conversions' },
          ]}
          value={tab}
          onChange={setTab}
        />
      </div>
      {tab === 'report' && <Report from={from} to={to} model={model} />}
      {tab === 'names' && <CampaignNames />}
      {tab === 'referrals' && <Referrals from={from} to={to} />}
      {tab === 'links' && <Links model={model} />}
      {tab === 'conversions' && <Conversions from={from} to={to} model={model} />}
    </div>
  );
}

// ------------------------------------------------------------------ report + funnel

function Report({ from, to, model }: { from: string; to: string; model: Model }) {
  const [groupBy, setGroupBy] = useState<GroupBy>('source_medium_campaign');
  const [focus, setFocus] = useState<{ source?: string; medium?: string; campaign?: string } | null>(null);
  const [focusLabel, setFocusLabel] = useState('');
  const { data, error } = useApi<{ rows: Row[]; totals: Row }>('/marketing/reports/campaigns', { from, to, model, groupBy });
  const fq = { from, to, model, ...(focus ?? {}) };
  const { data: funnel } = useApi<{ steps: FunnelStep[] }>('/marketing/reports/funnel', fq);

  if (error) return <Alert tone="error" title="Could not load the report">{(error as Error).message}</Alert>;
  if (!data) return <PageLoader />;
  const t = data.totals;
  const dimOf = (r: Row) => ({
    ...(r.source !== '*' ? { source: r.source } : {}),
    ...(r.medium !== '*' ? { medium: r.medium } : {}),
    ...(r.campaign !== '*' ? { campaign: r.campaign } : {}),
  });

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-5">
        <Stat label="Short-link clicks" value={num(t.clicks)} />
        <Stat label="Website visitors" value={num(funnel?.steps[0]?.count ?? 0)} sub={`${num(t.landings)} tracked arrivals`} />
        <Stat label="Signups" value={num(t.signups)} sub={`${pctText(t.conversionRate)} of tracked visitors`} />
        <Stat label="Applications" value={num(t.applications)} />
        <Stat label="Admin fees paid" value={num(t.feesPaid)} sub={t.feeValueMinor ? `${money(t.feeValueMinor, 'INR')} excl. GST` : undefined} tone={t.feesPaid ? 'green' : 'default'} />
      </div>

      <Card
        title="Funnel"
        subtitle={
          focus
            ? `Only ${focusLabel} — visitors who arrived through it and conversions credited to it`
            : 'All website visitors in the period. Counts are events in the date range, not one cohort followed over time.'
        }
        actions={focus && <Button variant="ghost" size="sm" onClick={() => setFocus(null)}>Show all</Button>}
      >
        {funnel ? <Funnel steps={funnel.steps} /> : <PageLoader />}
      </Card>

      <Card
        padded={false}
        title="By campaign"
        subtitle="Clicks: hits on our short links. Arrivals: visits that came from a campaign, an ad, a search engine or another site (first visits count as direct). Click a row to filter the funnel."
        actions={
          <Select value={groupBy} onChange={(e) => setGroupBy(e.target.value as GroupBy)} aria-label="Group by">
            <option value="source_medium_campaign">Source / medium / campaign</option>
            <option value="campaign">Campaign</option>
            <option value="source_medium">Source / medium</option>
            <option value="source">Source</option>
            <option value="medium">Medium</option>
          </Select>
        }
      >
        {data.rows.length === 0 ? (
          <EmptyState title="No tracked visits yet">Create a campaign link, share it, and visits will show up here.</EmptyState>
        ) : (
          <Table>
            <thead>
              <tr>
                {groupBy.includes('source') && <Th>Source</Th>}
                {groupBy.includes('medium') && <Th>Medium</Th>}
                {groupBy.includes('campaign') && <Th>Campaign</Th>}
                <Th className="text-right">Clicks</Th>
                <Th className="text-right">Arrivals</Th>
                <Th className="text-right">Visitors</Th>
                <Th className="text-right">Signups</Th>
                <Th className="text-right">Conv. rate</Th>
                <Th className="text-right">Profiles</Th>
                <Th className="text-right">Applications</Th>
                <Th className="text-right">Fees paid</Th>
              </tr>
            </thead>
            <tbody>
              {data.rows.map((r) => (
                <tr key={`${r.source}|${r.medium}|${r.campaign}`} className="cursor-pointer hover:bg-slate-50" onClick={() => (setFocus(dimOf(r)), setFocusLabel([r.source, r.medium, r.campaignName ?? r.campaign].filter((v) => v !== '*').join(' / ')))}>
                  {groupBy.includes('source') && <Td className="font-medium">{r.source}</Td>}
                  {groupBy.includes('medium') && <Td>{r.medium}</Td>}
                  {groupBy.includes('campaign') && (
                    <Td>
                      <CampaignCell campaign={r.campaign} name={r.campaignName} />
                    </Td>
                  )}
                  <Td className="text-right tabular-nums">{num(r.clicks)}</Td>
                  <Td className="text-right tabular-nums">{num(r.landings)}</Td>
                  <Td className="text-right tabular-nums">{num(r.visitors)}</Td>
                  <Td className="text-right font-semibold tabular-nums">{num(r.signups)}</Td>
                  <Td className="text-right tabular-nums">{pctText(r.conversionRate)}</Td>
                  <Td className="text-right tabular-nums">{num(r.profiles)}</Td>
                  <Td className="text-right tabular-nums">{num(r.applications)}</Td>
                  <Td className="text-right tabular-nums">{r.feesPaid ? `${num(r.feesPaid)} · ${money(r.feeValueMinor, 'INR', { compact: true })}` : '0'}</Td>
                </tr>
              ))}
            </tbody>
          </Table>
        )}
        <p className="border-t border-slate-100 px-4 py-3 text-xs text-slate-500">
          “(none)” = conversions with no website visit linked (for example signups in the mobile app, or before the athlete signed in on the website).
        </p>
      </Card>
    </div>
  );
}

/** Campaign column: the friendly name with the raw value under it, and an inline way to set or change the name. */
function CampaignCell({ campaign, name }: { campaign: string; name: string | null }) {
  const [editing, setEditing] = useState(false);
  if (campaign === '(none)') return <span className="text-slate-500">{campaign}</span>;
  if (editing) return <NameEditor campaign={campaign} name={name} onDone={() => setEditing(false)} />;
  return (
    <div className="flex items-start gap-2">
      <div className="min-w-0">
        {name ? <span className="font-medium">{name}</span> : <span className="font-mono text-xs">{campaign}</span>}
        {name && <span className="block font-mono text-xs text-slate-500">{campaign}</span>}
      </div>
      <button
        type="button"
        className="shrink-0 text-xs font-medium text-brand-700 hover:underline"
        onClick={(e) => (e.stopPropagation(), setEditing(true))}
      >
        {name ? 'Rename' : 'Name it'}
      </button>
    </div>
  );
}

/** Small inline form that saves (or, when emptied, removes) a campaign's friendly name. */
function NameEditor({ campaign, name, onDone }: { campaign: string; name: string | null; onDone?: () => void }) {
  const toast = useToast();
  const [value, setValue] = useState(name ?? '');
  const [saving, setSaving] = useState(false);
  const dirty = value.trim() !== (name ?? '');
  async function save() {
    setSaving(true);
    try {
      await apiPut('/marketing/campaign-names', { campaign, name: value.trim() });
      toast.success(value.trim() ? 'Name saved' : 'Name removed');
      await refreshNamed();
      onDone?.();
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setSaving(false);
    }
  }
  return (
    <form
      className="flex items-center gap-2"
      onClick={(e) => e.stopPropagation()}
      onSubmit={(e) => (e.preventDefault(), dirty && void save())}
    >
      <Input
        value={value}
        onChange={(e) => setValue(e.target.value)}
        placeholder="e.g. December trials – Delhi"
        maxLength={120}
        aria-label={`Name for campaign ${campaign}`}
        autoFocus={!!onDone}
        onKeyDown={(e) => e.key === 'Escape' && onDone?.()}
      />
      <Button type="submit" size="sm" disabled={!dirty || saving}>{saving ? 'Saving…' : 'Save'}</Button>
      {onDone && <Button type="button" variant="ghost" size="sm" onClick={onDone}>Cancel</Button>}
    </form>
  );
}

// ------------------------------------------------------------------ campaign names

function CampaignNames() {
  const { data, error } = useApi<CampaignEntry[]>('/marketing/campaign-names');
  if (error) return <Alert tone="error" title="Could not load campaigns">{(error as Error).message}</Alert>;
  if (!data) return <PageLoader />;
  return (
    <Card
      padded={false}
      title="Campaign names"
      subtitle="Ads from Facebook, Instagram or Google often arrive with a number instead of a name. Give each one a name and the reports show it. The tracked visits are not changed; clear a name to go back to the raw value."
    >
      {data.length === 0 ? (
        <EmptyState title="No campaigns seen yet">Campaigns appear here as soon as someone arrives through an ad or a campaign link.</EmptyState>
      ) : (
        <Table>
          <thead>
            <tr>
              <Th>Campaign value</Th>
              <Th>Seen from</Th>
              <Th className="text-right">Arrivals</Th>
              <Th className="text-right">Visitors</Th>
              <Th>Last seen</Th>
              <Th>Name</Th>
            </tr>
          </thead>
          <tbody>
            {data.map((c) => (
              <tr key={c.campaign}>
                <Td className="font-mono text-xs">{c.campaign}</Td>
                <Td>{c.sources.length ? c.sources.join(', ') : <span className="text-slate-400">—</span>}</Td>
                <Td className="text-right tabular-nums">{num(c.arrivals)}</Td>
                <Td className="text-right tabular-nums">{num(c.visitors)}</Td>
                <Td className="whitespace-nowrap text-slate-600">{c.lastSeen ? dateTime(c.lastSeen) : '—'}</Td>
                <Td className="min-w-[18rem]">
                  <NameEditor key={c.name ?? ''} campaign={c.campaign} name={c.name} />
                  {c.updatedByName && <span className="mt-1 block text-xs text-slate-500">Named by {c.updatedByName}</span>}
                </Td>
              </tr>
            ))}
          </tbody>
        </Table>
      )}
    </Card>
  );
}

/** Single-series horizontal bars; each step is labelled with its count and the share of the previous step. */
function Funnel({ steps }: { steps: FunnelStep[] }) {
  const max = Math.max(1, ...steps.map((s) => s.count));
  return (
    <ol className="space-y-3" aria-label="Funnel">
      {steps.map((s) => (
        <li key={s.key} className="grid grid-cols-[10rem_1fr_9rem] items-center gap-3 text-sm">
          <span className="text-slate-600">{s.label}</span>
          <span className="group relative h-6 rounded-[4px] bg-slate-100" title={`${s.label}: ${num(s.count)}${s.rateFromPrevious != null ? ` (${pctText(s.rateFromPrevious)} of previous step)` : ''}`}>
            <span className="absolute inset-y-0 left-0 rounded-[4px] bg-brand-600 transition-[width] group-hover:bg-brand-700" style={{ width: `${s.count ? Math.max(1, (s.count / max) * 100) : 0}%` }} />
          </span>
          <span className="tabular-nums">
            <strong>{num(s.count)}</strong>
            {s.rateFromPrevious != null && <span className="ml-2 text-slate-500">{pctText(s.rateFromPrevious)}</span>}
            {s.valueMinor ? <span className="block text-xs text-slate-500">{money(s.valueMinor, 'INR')} excl. GST</span> : null}
          </span>
        </li>
      ))}
    </ol>
  );
}

// ------------------------------------------------------------------ links

interface Destinations {
  sites: string[];
  pages: { label: string; url: string }[];
}

const SOURCE_PRESETS = ['google', 'facebook', 'instagram', 'whatsapp', 'youtube', 'linkedin', 'newsletter', 'school', 'academy'];
const MEDIUM_PRESETS = ['cpc', 'paid_social', 'social', 'messaging', 'email', 'display', 'referral', 'poster', 'qr'];

function Links({ model }: { model: Model }) {
  const toast = useToast();
  const [archived, setArchived] = useState(false);
  const { data, mutate, error } = useApi<Link[]>('/marketing/links', { archived: archived ? 'true' : 'false', model });
  const { data: dest } = useApi<Destinations>('/marketing/links/destinations');
  const [form, setForm] = useState({ name: '', page: '', customUrl: '', utmSource: '', utmMedium: '', utmCampaign: '', utmContent: '', utmTerm: '', code: '', notes: '' });
  const [saving, setSaving] = useState(false);
  const set = (k: keyof typeof form) => (e: { target: { value: string } }) => setForm((f) => ({ ...f, [k]: e.target.value }));
  const destinationUrl = form.page === 'custom' ? form.customUrl : form.page;

  const preview = useMemo(() => {
    try {
      if (!destinationUrl || !form.utmSource || !form.utmMedium || !form.utmCampaign) return '';
      const u = new URL(destinationUrl);
      const norm = (v: string) => v.trim().toLowerCase().replace(/\s+/g, '_');
      u.searchParams.set('utm_source', norm(form.utmSource));
      u.searchParams.set('utm_medium', norm(form.utmMedium));
      u.searchParams.set('utm_campaign', norm(form.utmCampaign));
      if (form.utmContent) u.searchParams.set('utm_content', norm(form.utmContent));
      if (form.utmTerm) u.searchParams.set('utm_term', norm(form.utmTerm));
      return u.toString();
    } catch {
      return '';
    }
  }, [destinationUrl, form]);

  const create = async () => {
    setSaving(true);
    try {
      const link = await apiPost<Link>('/marketing/links', {
        name: form.name,
        destinationUrl,
        utmSource: form.utmSource,
        utmMedium: form.utmMedium,
        utmCampaign: form.utmCampaign,
        ...(form.utmContent ? { utmContent: form.utmContent } : {}),
        ...(form.utmTerm ? { utmTerm: form.utmTerm } : {}),
        ...(form.code ? { code: form.code.trim().toLowerCase() } : {}),
        ...(form.notes ? { notes: form.notes } : {}),
      });
      toast.success(`Saved “${link.name}”`);
      setForm((f) => ({ ...f, name: '', utmContent: '', utmTerm: '', code: '', notes: '' }));
      setArchived(false);
      void mutate();
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setSaving(false);
    }
  };

  const toggleArchive = async (l: Link) => {
    try {
      await apiPatch(`/marketing/links/${l.id}`, { archived: !l.archivedAt });
      toast.success(l.archivedAt ? 'Link restored' : 'Link archived — its short link now goes to the home page');
      void mutate();
    } catch (e) {
      toast.error((e as Error).message);
    }
  };

  const ready = form.name.trim().length >= 2 && destinationUrl && form.utmSource && form.utmMedium && form.utmCampaign;

  return (
    <div className="space-y-6">
      <Card title="New campaign link" subtitle="Pick a page on the website, tag it, save it, then copy the link into your ad, post or message.">
        <div className="grid gap-4 md:grid-cols-2">
          <Field label="Name" required hint="For your own reference, e.g. “Instagram reels — Dec trials”">
            <Input value={form.name} onChange={set('name')} maxLength={120} />
          </Field>
          <Field label="Destination page" required>
            <Select value={form.page} onChange={set('page')}>
              <option value="">Choose a page…</option>
              {dest?.pages.map((p) => (
                <option key={p.url} value={p.url}>
                  {p.label} — {p.url.replace(/^https?:\/\//, '')}
                </option>
              ))}
              <option value="custom">Another page on our website…</option>
            </Select>
          </Field>
          {form.page === 'custom' && (
            <Field label="Page URL" required hint={dest ? `Must be on ${dest.sites.map((s) => s.replace(/^https?:\/\//, '')).join(' or ')}` : undefined} className="md:col-span-2">
              <Input value={form.customUrl} onChange={set('customUrl')} placeholder={`${dest?.sites[0] ?? 'https://'}/scholarships`} />
            </Field>
          )}
          <Field label="Source (utm_source)" required hint="Where the link is posted: google, facebook, instagram, whatsapp…">
            <Input value={form.utmSource} onChange={set('utmSource')} list="utm-sources" maxLength={100} />
          </Field>
          <Field label="Medium (utm_medium)" required hint="The type of traffic: cpc (paid ads), paid_social, social, messaging, email…">
            <Input value={form.utmMedium} onChange={set('utmMedium')} list="utm-mediums" maxLength={100} />
          </Field>
          <Field label="Campaign (utm_campaign)" required hint="The campaign name, e.g. dec_trials_2026">
            <Input value={form.utmCampaign} onChange={set('utmCampaign')} maxLength={100} />
          </Field>
          <Field label="Content (utm_content)" hint="Optional: which ad or creative, e.g. video_1">
            <Input value={form.utmContent} onChange={set('utmContent')} maxLength={100} />
          </Field>
          <Field label="Term (utm_term)" hint="Optional: the search keyword for search ads">
            <Input value={form.utmTerm} onChange={set('utmTerm')} maxLength={100} />
          </Field>
          <Field label="Short code" hint="Optional: for the short link …/go/<code>. Left empty, one is made from the campaign name.">
            <Input value={form.code} onChange={set('code')} placeholder="dec-trials" maxLength={40} />
          </Field>
          <Field label="Notes" className="md:col-span-2">
            <Textarea rows={2} value={form.notes} onChange={set('notes')} maxLength={1000} />
          </Field>
        </div>
        <datalist id="utm-sources">{SOURCE_PRESETS.map((s) => <option key={s} value={s} />)}</datalist>
        <datalist id="utm-mediums">{MEDIUM_PRESETS.map((s) => <option key={s} value={s} />)}</datalist>
        {preview && (
          <div className="mt-4 rounded-lg bg-slate-50 p-3 text-xs">
            <p className="mb-1 font-medium text-slate-600">Full URL preview</p>
            <code className="break-all">{preview}</code>
          </div>
        )}
        <div className="mt-4 flex gap-2">
          <Button onClick={create} loading={saving} disabled={!ready}>Save link</Button>
          {preview && <Button variant="secondary" onClick={() => copy(preview, toast)}>Copy full URL</Button>}
        </div>
      </Card>

      <Card
        padded={false}
        title={archived ? 'Archived links' : 'Saved links'}
        subtitle={`Clicks count hits on the short link (bots and link previews excluded). Signups and applications are credited by ${model} touch.`}
        actions={<Button variant="ghost" size="sm" onClick={() => setArchived((a) => !a)}>{archived ? 'Show active' : 'Show archived'}</Button>}
      >
        {error ? (
          <div className="p-4"><Alert tone="error">{(error as Error).message}</Alert></div>
        ) : !data ? (
          <PageLoader />
        ) : data.length === 0 ? (
          <EmptyState title={archived ? 'No archived links' : 'No campaign links yet'}>{archived ? null : 'Create one above.'}</EmptyState>
        ) : (
          <Table>
            <thead>
              <tr>
                <Th>Link</Th>
                <Th>Source / medium / campaign</Th>
                <Th className="text-right">Clicks</Th>
                <Th className="text-right">Signups</Th>
                <Th className="text-right">Applications</Th>
                <Th>Copy</Th>
                <Th />
              </tr>
            </thead>
            <tbody>
              {data.map((l) => (
                <tr key={l.id}>
                  <Td>
                    <p className="font-medium">{l.name}</p>
                    <p className="text-xs text-slate-500">
                      {l.destinationUrl.replace(/^https?:\/\//, '')} · {dateTime(l.createdAt)}
                      {l.createdByName ? ` · ${l.createdByName}` : ''}
                    </p>
                    {l.notes && <p className="text-xs text-slate-500">{l.notes}</p>}
                  </Td>
                  <Td>
                    <span className="font-mono text-xs">
                      {l.utmSource} / {l.utmMedium} / {l.utmCampaign}
                      {l.utmContent ? ` / ${l.utmContent}` : ''}
                      {l.utmTerm ? ` / ${l.utmTerm}` : ''}
                    </span>
                  </Td>
                  <Td className="text-right tabular-nums">{num(l.clickCount)}</Td>
                  <Td className="text-right tabular-nums">{num(l.conversions.SIGNUP ?? 0)}</Td>
                  <Td className="text-right tabular-nums">{num(l.conversions.APPLICATION_SUBMITTED ?? 0)}</Td>
                  <Td>
                    <div className="flex flex-col items-start gap-1">
                      <Button variant="ghost" size="sm" onClick={() => copy(l.shortUrl, toast)} title={l.shortUrl}>Short link</Button>
                      <Button variant="ghost" size="sm" onClick={() => copy(l.fullUrl, toast)} title={l.fullUrl}>Full URL</Button>
                    </div>
                  </Td>
                  <Td>
                    <Button variant="ghost" size="sm" onClick={() => toggleArchive(l)}>{l.archivedAt ? 'Restore' : 'Archive'}</Button>
                  </Td>
                </tr>
              ))}
            </tbody>
          </Table>
        )}
      </Card>
    </div>
  );
}

// ------------------------------------------------------------------ conversions

function touchText(t: Touch | null) {
  if (!t) return null;
  return [t.source, t.medium, t.campaignName ?? t.campaign].filter(Boolean).join(' / ');
}

function Conversions({ from, to, model }: { from: string; to: string; model: Model }) {
  const [type, setType] = useState('');
  const { data, error } = useApi<{ total: number; items: Conversion[] }>('/marketing/reports/conversions', { from, to, type, limit: 100 });
  if (error) return <Alert tone="error">{(error as Error).message}</Alert>;
  return (
    <Card
      padded={false}
      title="Recent conversions"
      subtitle={data ? `${num(data.total)} in the period${data.total > data.items.length ? `, latest ${data.items.length} shown` : ''}` : undefined}
      actions={
        <Select value={type} onChange={(e) => setType(e.target.value)} aria-label="Conversion type">
          <option value="">All types</option>
          {Object.entries(CONVERSION_LABEL).map(([k, v]) => (
            <option key={k} value={k}>{v}</option>
          ))}
        </Select>
      }
    >
      {!data ? (
        <PageLoader />
      ) : data.items.length === 0 ? (
        <EmptyState title="No conversions in this period" />
      ) : (
        <Table>
          <thead>
            <tr>
              <Th>When</Th>
              <Th>What</Th>
              <Th>Athlete</Th>
              <Th>{model === 'last' ? 'Credited to (last touch)' : 'Credited to (first touch)'}</Th>
              <Th>{model === 'last' ? 'First touch' : 'Last touch'}</Th>
            </tr>
          </thead>
          <tbody>
            {data.items.map((c) => {
              const main = model === 'last' ? c.lastTouch : c.firstTouch;
              const other = model === 'last' ? c.firstTouch : c.lastTouch;
              return (
                <tr key={c.id}>
                  <Td className="whitespace-nowrap">{dateTime(c.occurredAt)}</Td>
                  <Td>
                    {CONVERSION_LABEL[c.type] ?? c.type}
                    {c.valueMinor ? <span className="block text-xs text-slate-500">{money(c.valueMinor, c.currency ?? 'INR')} excl. GST</span> : null}
                  </Td>
                  <Td>
                    {c.athleteName ?? <span className="text-slate-400">Name after profile is submitted</span>}
                    {c.athleteCode && <span className="block font-mono text-xs text-slate-500">{c.athleteCode}</span>}
                  </Td>
                  <Td>
                    {main ? (
                      <>
                        <span className="font-medium">{touchText(main)}</span>
                        <span className="ml-2"><Badge tone="gray">{main.channel?.replace(/_/g, ' ')}</Badge></span>
                        {main.linkCode && <span className="block font-mono text-xs text-slate-500">/go/{main.linkCode}</span>}
                      </>
                    ) : (
                      <span className="text-slate-400">{c.attributed ? 'No visit before this' : 'No website visit linked'}</span>
                    )}
                  </Td>
                  <Td className="text-slate-600">{touchText(other) ?? '—'}</Td>
                </tr>
              );
            })}
          </tbody>
        </Table>
      )}
    </Card>
  );
}

// ------------------------------------------------------------------ referral codes (staff)

interface ReferralCode {
  id: string;
  code: string;
  ownerName: string;
  team: string | null;
  notes: string | null;
  ownerPhone: string | null;
  ownerEmail: string | null;
  lastSentAt: string | null;
  active: boolean;
  createdByName: string | null;
  createdAt: string;
  registrations: number;
  lastRegistrationAt: string | null;
  profiles: number;
  applicants: number;
  applications: number;
  feesPaid: number;
  feeValueMinor: number;
}
interface ReferralTotals {
  registrations: number;
  profiles: number;
  applicants: number;
  applications: number;
  feesPaid: number;
  feeValueMinor: number;
}
interface ReferredAthlete {
  userId: string;
  registeredAt: string;
  code: string;
  ownerName: string | null;
  matched: boolean;
  athleteName: string | null;
  athleteCode: string | null;
  profileCompleted: boolean;
  applications: number;
  feePaid: boolean;
}

function Referrals({ from, to }: { from: string; to: string }) {
  const toast = useToast();
  const { data, error, mutate } = useApi<{ items: ReferralCode[]; totals: ReferralTotals; unmatched: { code: string; registrations: number }[] }>('/marketing/referral-codes', { from, to });
  const { data: dest } = useApi<Destinations>('/marketing/links/destinations');
  const blank = { ownerName: '', code: '', team: '', ownerPhone: '', ownerEmail: '', send: true };
  const [form, setForm] = useState(blank);
  const [saving, setSaving] = useState(false);
  const [sending, setSending] = useState<string | null>(null);
  const [edit, setEdit] = useState<{ id: string; code: string; ownerName: string; team: string; ownerPhone: string; ownerEmail: string } | null>(null);
  const [selected, setSelected] = useState<{ codeId?: string; raw?: string; label: string } | null>(null);
  const [showOff, setShowOff] = useState(false);

  const publicSite = dest?.sites[0]?.replace(/\/$/, '');
  const portal = dest?.sites[1]?.replace(/\/$/, '');
  const signupLink = (code: string) => (portal ? `${portal}/login?signup=1&ref=${code}` : '');
  const siteLink = (code: string) => (publicSite ? `${publicSite}/?ref=${code}` : '');

  async function create(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    try {
      const hasContact = !!(form.ownerPhone.trim() || form.ownerEmail.trim());
      const r = await apiPost<ReferralCode & { sent: { channels: string[] } | null; sendError?: string; accessWarning?: string | null }>('/marketing/referral-codes', {
        ownerName: form.ownerName,
        ...(form.code.trim() ? { code: form.code.trim() } : {}),
        ...(form.team.trim() ? { team: form.team.trim() } : {}),
        ...(form.ownerPhone.trim() ? { ownerPhone: form.ownerPhone.trim() } : {}),
        ...(form.ownerEmail.trim() ? { ownerEmail: form.ownerEmail.trim() } : {}),
        send: form.send && hasContact,
      });
      if (r.sent) toast.success(`Code ${r.code} created and sent to ${r.ownerName} by ${channelText(r.sent.channels)}`);
      else toast.success(`Code ${r.code} created for ${r.ownerName}`);
      if (r.sendError) toast.error(`Not sent: ${r.sendError}`);
      if (r.accessWarning) toast.error(r.accessWarning);
      setForm(blank);
      await mutate();
    } catch (err) {
      toast.error((err as Error).message);
    } finally {
      setSaving(false);
    }
  }

  async function send(c: ReferralCode) {
    setSending(c.id);
    try {
      const r = await apiPost<{ channels: string[] }>(`/marketing/referral-codes/${c.id}/send`, {});
      toast.success(`Sent ${c.code} to ${c.ownerName} by ${channelText(r.channels)}`);
      await mutate();
    } catch (err) {
      toast.error((err as Error).message);
    } finally {
      setSending(null);
    }
  }

  async function saveEdit() {
    if (!edit) return;
    try {
      const r = await apiPatch<{ accessWarning?: string | null }>(`/marketing/referral-codes/${edit.id}`, {
        ownerName: edit.ownerName,
        team: edit.team,
        ownerPhone: edit.ownerPhone,
        ownerEmail: edit.ownerEmail,
      });
      toast.success(`${edit.code} updated`);
      if (r?.accessWarning) toast.error(r.accessWarning);
      setEdit(null);
      await mutate();
    } catch (err) {
      toast.error((err as Error).message);
    }
  }

  async function toggle(c: ReferralCode) {
    try {
      await apiPatch(`/marketing/referral-codes/${c.id}`, { active: !c.active });
      toast.success(c.active ? `${c.code} switched off — new sign-ups with it are no longer credited` : `${c.code} is active again`);
      await mutate();
    } catch (err) {
      toast.error((err as Error).message);
    }
  }

  if (error) return <Alert tone="error" title="Could not load referral codes">{(error as Error).message}</Alert>;
  if (!data) return <PageLoader />;
  const t = data.totals;
  const rows = data.items.filter((c) => showOff || c.active);

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <Stat label="Registrations with a code" value={num(t.registrations)} sub={`${data.items.filter((c) => c.active).length} active codes`} />
        <Stat label="Profiles completed" value={num(t.profiles)} sub={t.registrations ? `${pctText(t.profiles / t.registrations)} of registrations` : undefined} />
        <Stat label="Applied" value={num(t.applicants)} sub={t.applications ? `${num(t.applications)} applications` : undefined} />
        <Stat label="Admin fees paid" value={num(t.feesPaid)} sub={t.feeValueMinor ? `${money(t.feeValueMinor, 'INR')} excl. GST` : undefined} tone={t.feesPaid ? 'green' : 'default'} />
      </div>

      <Card title="New referral code" subtitle="One code per employee. Athletes type it on the sign-up form, or open the employee's link and it is filled in for them. Add the employee's WhatsApp number or email to send them their code and links.">
        <form onSubmit={create} className="grid grid-cols-1 gap-4 md:grid-cols-3 md:items-end">
          <Field label="Employee name" required>
            <Input value={form.ownerName} onChange={(e) => setForm({ ...form, ownerName: e.target.value })} placeholder="Rahul Sharma" required minLength={2} maxLength={120} />
          </Field>
          <Field label="Code" hint="Leave empty to make one">
            <Input
              value={form.code}
              onChange={(e) => setForm({ ...form, code: e.target.value.toUpperCase().replace(/[^A-Z0-9_-]/g, '') })}
              placeholder="RAHUL245"
              maxLength={40}
              className="font-mono"
            />
          </Field>
          <Field label="Team / branch" hint="Optional">
            <Input value={form.team} onChange={(e) => setForm({ ...form, team: e.target.value })} placeholder="Delhi sales" maxLength={80} />
          </Field>
          <Field label="Employee WhatsApp number" hint="Optional. Also their login to the staff portal, where they see their own referrals and points.">
            <Input type="tel" value={form.ownerPhone} onChange={(e) => setForm({ ...form, ownerPhone: e.target.value })} placeholder="98765 43210" maxLength={20} />
          </Field>
          <Field label="Employee email" hint="Optional">
            <Input type="email" value={form.ownerEmail} onChange={(e) => setForm({ ...form, ownerEmail: e.target.value })} placeholder="rahul@alumniindia.com" maxLength={200} />
          </Field>
          <div className="flex flex-col gap-3 md:pb-0.5">
            <Checkbox
              checked={form.send && !!(form.ownerPhone.trim() || form.ownerEmail.trim())}
              disabled={!form.ownerPhone.trim() && !form.ownerEmail.trim()}
              onChange={(e) => setForm({ ...form, send: e.target.checked })}
              label="Send the code to the employee now"
            />
            <Button type="submit" loading={saving}>
              Create code
            </Button>
          </div>
        </form>
      </Card>

      <Card
        padded={false}
        title="Referral codes"
        subtitle="Counts are athletes who registered with the code in the selected dates, and how far they have got since. Click a row to see the athletes."
        actions={
          <label className="flex items-center gap-2 text-sm text-slate-600">
            <input type="checkbox" checked={showOff} onChange={(e) => setShowOff(e.target.checked)} /> Show switched-off codes
          </label>
        }
      >
        {rows.length === 0 ? (
          <EmptyState title="No referral codes yet">Create one for each employee above, then share their code or link.</EmptyState>
        ) : (
          <Table>
            <thead>
              <tr>
                <Th>Code</Th>
                <Th>Employee</Th>
                <Th className="text-right">Registrations</Th>
                <Th className="text-right">Profiles</Th>
                <Th className="text-right">Applied</Th>
                <Th className="text-right">Fees paid</Th>
                <Th>Last sign-up</Th>
                <Th>Share</Th>
                <Th>Status</Th>
              </tr>
            </thead>
            <tbody>
              {rows.map((c) => (
                <tr
                  key={c.id}
                  className={`cursor-pointer hover:bg-slate-50 ${selected?.codeId === c.id ? 'bg-brand-50/60' : ''} ${c.active ? '' : 'opacity-60'}`}
                  onClick={() => setSelected({ codeId: c.id, label: `${c.code} · ${c.ownerName}` })}
                >
                  <Td className="font-mono font-bold">{c.code}</Td>
                  <Td>
                    {c.ownerName}
                    {c.team && <span className="block text-xs text-slate-500">{c.team}</span>}
                    {(c.ownerPhone || c.ownerEmail) && (
                      <span className="block text-xs text-slate-500">{[c.ownerPhone, c.ownerEmail].filter(Boolean).join(' · ')}</span>
                    )}
                  </Td>
                  <Td className="text-right font-semibold tabular-nums">{num(c.registrations)}</Td>
                  <Td className="text-right tabular-nums">{num(c.profiles)}</Td>
                  <Td className="text-right tabular-nums">{num(c.applicants)}</Td>
                  <Td className="text-right tabular-nums">{c.feesPaid ? `${num(c.feesPaid)} · ${money(c.feeValueMinor, 'INR', { compact: true })}` : '0'}</Td>
                  <Td className="whitespace-nowrap text-slate-600">{c.lastRegistrationAt ? dateTime(c.lastRegistrationAt) : '—'}</Td>
                  <Td>
                    <div className="flex gap-1" onClick={(e) => e.stopPropagation()}>
                      <Button size="sm" variant="ghost" onClick={() => copy(c.code, toast)}>Code</Button>
                      <Button size="sm" variant="ghost" disabled={!portal} onClick={() => copy(signupLink(c.code), toast)} title={signupLink(c.code)}>Sign-up link</Button>
                      <Button size="sm" variant="ghost" disabled={!publicSite} onClick={() => copy(siteLink(c.code), toast)} title={siteLink(c.code)}>Website link</Button>
                      <Button
                        size="sm"
                        variant="ghost"
                        disabled={!c.active || (!c.ownerPhone && !c.ownerEmail)}
                        loading={sending === c.id}
                        onClick={() => void send(c)}
                        title={c.ownerPhone || c.ownerEmail ? `Send by ${[c.ownerPhone && 'WhatsApp', c.ownerEmail && 'email'].filter(Boolean).join(' and ')}` : 'Add a WhatsApp number or email first (Edit)'}
                      >
                        {c.lastSentAt ? 'Send again' : 'Send'}
                      </Button>
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={() => setEdit({ id: c.id, code: c.code, ownerName: c.ownerName, team: c.team ?? '', ownerPhone: c.ownerPhone ?? '', ownerEmail: c.ownerEmail ?? '' })}
                      >
                        Edit
                      </Button>
                    </div>
                    {c.lastSentAt && <span className="block px-2 text-xs text-slate-400">Sent {relative(c.lastSentAt)}</span>}
                  </Td>
                  <Td>
                    <span onClick={(e) => e.stopPropagation()}>
                      <Button size="sm" variant="ghost" onClick={() => toggle(c)}>
                        {c.active ? <Badge tone="green" dot>Active</Badge> : <Badge tone="gray">Off</Badge>}
                      </Button>
                    </span>
                  </Td>
                </tr>
              ))}
            </tbody>
          </Table>
        )}
        {data.unmatched.length > 0 && (
          <div className="border-t border-slate-100 px-4 py-3 text-sm text-slate-600">
            <strong>Codes typed that don’t match an active code:</strong>{' '}
            {data.unmatched.map((u, i) => (
              <span key={u.code}>
                {i > 0 ? ', ' : ''}
                <button className="font-mono font-semibold text-brand-700 hover:underline" onClick={() => setSelected({ raw: u.code, label: `${u.code} (not matched)` })}>
                  {u.code}
                </button>{' '}
                ({u.registrations})
              </span>
            ))}
          </div>
        )}
      </Card>

      {selected && <ReferredAthletes from={from} to={to} sel={selected} onClose={() => setSelected(null)} />}

      <Modal
        open={!!edit}
        onClose={() => setEdit(null)}
        title={edit ? `Edit ${edit.code}` : ''}
        footer={
          <>
            <Button variant="secondary" onClick={() => setEdit(null)}>Cancel</Button>
            <Button onClick={() => void saveEdit()}>Save</Button>
          </>
        }
      >
        {edit && (
          <div className="space-y-4">
            <Field label="Employee name" required>
              <Input value={edit.ownerName} onChange={(e) => setEdit({ ...edit, ownerName: e.target.value })} minLength={2} maxLength={120} />
            </Field>
            <Field label="Team / branch">
              <Input value={edit.team} onChange={(e) => setEdit({ ...edit, team: e.target.value })} maxLength={80} />
            </Field>
            <Field label="WhatsApp number" hint="Leave empty to remove">
              <Input type="tel" value={edit.ownerPhone} onChange={(e) => setEdit({ ...edit, ownerPhone: e.target.value })} maxLength={20} />
            </Field>
            <Field label="Email" hint="Leave empty to remove">
              <Input type="email" value={edit.ownerEmail} onChange={(e) => setEdit({ ...edit, ownerEmail: e.target.value })} maxLength={200} />
            </Field>
            <p className="text-xs text-slate-500">The code itself cannot change, so links already shared keep working.</p>
          </div>
        )}
      </Modal>
    </div>
  );
}

const channelText = (channels: string[]) => channels.map((c) => (c === 'WHATSAPP' ? 'WhatsApp' : 'email')).join(' and ');

function ReferredAthletes({ from, to, sel, onClose }: { from: string; to: string; sel: { codeId?: string; raw?: string; label: string }; onClose: () => void }) {
  const { data, error } = useApi<{ total: number; items: ReferredAthlete[] }>('/marketing/referral-codes/athletes', {
    from,
    to,
    ...(sel.codeId ? { codeId: sel.codeId } : {}),
    ...(sel.raw ? { raw: sel.raw } : {}),
  });
  return (
    <Card
      padded={false}
      title={`Athletes referred by ${sel.label}`}
      subtitle={data ? `${num(data.total)} registered in the selected dates` : undefined}
      actions={<Button variant="ghost" size="sm" onClick={onClose}>Close</Button>}
    >
      {error ? (
        <Alert tone="error">{(error as Error).message}</Alert>
      ) : !data ? (
        <PageLoader />
      ) : data.items.length === 0 ? (
        <EmptyState title="No registrations with this code in these dates" />
      ) : (
        <Table>
          <thead>
            <tr>
              <Th>Registered</Th>
              <Th>Athlete</Th>
              <Th>Profile</Th>
              <Th>Applications</Th>
              <Th>Admin fee</Th>
            </tr>
          </thead>
          <tbody>
            {data.items.map((a) => (
              <tr key={a.userId}>
                <Td className="whitespace-nowrap">{dateTime(a.registeredAt)}</Td>
                <Td>
                  {a.athleteName ?? <span className="text-slate-400">Name after profile is submitted</span>}
                  {a.athleteCode && <span className="block font-mono text-xs text-slate-500">{a.athleteCode}</span>}
                </Td>
                <Td>{a.profileCompleted ? <Badge tone="green">Completed</Badge> : <Badge tone="gray">Not yet</Badge>}</Td>
                <Td className="tabular-nums">{a.applications || '—'}</Td>
                <Td>{a.feePaid ? <Badge tone="green">Paid</Badge> : '—'}</Td>
              </tr>
            ))}
          </tbody>
        </Table>
      )}
    </Card>
  );
}
