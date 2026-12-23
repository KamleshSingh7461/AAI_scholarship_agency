'use client';
import { useEffect, useMemo, useState } from 'react';
import { apiDelete, apiPost, apiPut, dateTime, relative } from '@aci/web-shared';
import { useApi } from '@aci/web-shared/hooks';
import { Alert, Badge, Button, Card, Checkbox, EmptyState, Field, Input, Modal, PageLoader, Pagination, Stat, Table, Td, Th, useToast } from '@aci/web-shared/ui';
import type { Paged } from '@/lib/types';
import {
  AudienceEditor,
  AudienceSummary,
  Bubble,
  hasAudience,
  MessageState,
  Metric,
  normalizeAudience,
  num,
  ParamsEditor,
  paramsFor,
  pct,
  STAGE_LABEL,
  TemplateSelect,
  type Audience,
  type CTemplate,
  type MessageRow,
  type RetryInfo,
  retryLeftOut,
  type Options,
  type Params,
  type Stats,
} from './wa-shared';

interface Timing {
  waitDays: number;
  repeatEveryDays: number;
  maxSends: number;
  onlyWithMatches: boolean;
  dailyLimit: number;
}
interface Recipe extends Omit<Timing, 'dailyLimit'> {
  recipe: string;
  name: string;
  description: string;
  templateName: string;
  params: Params;
  audience: Partial<Audience>;
}
interface AutomationRow extends Timing {
  id: string;
  name: string;
  slug: string;
  enabled: boolean;
  recipe: string | null;
  audience: Partial<Audience>;
  templateName: string;
  templateCategory: string | null;
  params: Params;
  lastRunAt: string | null;
  lastRunSent: number;
  lastRunNote: string | null;
  createdAt: string;
  createdByName: string | null;
  stats: Stats;
  last7Days: Stats;
  people: number;
}
interface AutomationFull extends AutomationRow {
  template: CTemplate;
  errors: { reason: string; count: number }[];
  retry: RetryInfo;
  results: { people: number; movedOn: number | null; movedOnLabel: string | null; byStage: { stage: string; count: number }[] };
  utmCampaign: string;
}
interface RunPreview {
  matched: number;
  noMatch: number;
  alreadySent: number;
  recent: number;
  overLimit: number;
  willSend: number;
  sample: { name: string | null; phone: string; stage: string | null; scholarships: number | null }[];
}
interface Recipes {
  recipes: Recipe[];
  sendWindow: { fromHour: number; untilHour: number };
  quietHours: number;
}

const days = (n: number) => `${n} day${n === 1 ? '' : 's'}`;
function timing(a: Timing & { audience: Partial<Audience> }) {
  const contacts = !a.audience.athletes?.enabled && a.audience.contacts?.enabled;
  const first = a.waitDays ? `${days(a.waitDays)} after ${contacts ? 'being added' : 'their last profile change'}` : 'as soon as they match';
  const again = a.repeatEveryDays && a.maxSends > 1 ? `, then every ${days(a.repeatEveryDays)} while they still match (up to ${a.maxSends})` : ', once';
  return first + again;
}

/** WhatsApp automations: approved templates that go out by themselves to people at a profile stage or with a tag. */
export function Automations() {
  const toast = useToast();
  const { data, error, mutate } = useApi<AutomationRow[]>('/notifications/whatsapp/automations', undefined, { refreshInterval: 30_000 });
  const { data: rec } = useApi<Recipes>('/notifications/whatsapp/automations/recipes');
  const [picking, setPicking] = useState(false);
  const [editing, setEditing] = useState<{ base: Recipe | AutomationFull | null } | null>(null);
  const [open, setOpen] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);

  if (error) return <Alert tone="error" title="Could not load automations">{(error as Error).message}</Alert>;
  if (!data || !rec) return <PageLoader />;

  const toggle = async (a: AutomationRow) => {
    setBusy(a.id);
    try {
      await apiPost(`/notifications/whatsapp/automations/${a.id}/enabled`, { enabled: !a.enabled });
      toast.success(a.enabled ? 'Paused.' : `On. It checks every hour between ${rec.sendWindow.fromHour}:00 and ${rec.sendWindow.untilHour}:00.`);
      await mutate();
    } catch (err) {
      toast.error((err as Error).message);
    } finally {
      setBusy(null);
    }
  };

  return (
    <div className="space-y-6">
      <Card
        padded={false}
        title="Automations"
        subtitle={`Messages that go out by themselves when someone matches: signed up but stuck on their profile, verified and eligible for scholarships, a lead who hasn't signed up… Each one checks hourly between ${rec.sendWindow.fromHour}:00 and ${rec.sendWindow.untilHour}:00 India time, and nobody gets more than one promotion every ${rec.quietHours} hours.`}
        actions={<Button onClick={() => setPicking(true)}>New automation</Button>}
      >
        {data.length === 0 ? (
          <div className="p-5">
            <RecipeGrid recipes={rec.recipes} onPick={(r) => setEditing({ base: r })} />
          </div>
        ) : (
          <Table>
            <thead>
              <tr>
                <Th>Automation</Th>
                <Th>On</Th>
                <Th className="text-right">Sent, 7 days</Th>
                <Th className="text-right">Delivered</Th>
                <Th className="text-right">Read</Th>
                <Th className="text-right">People</Th>
                <Th>Last check</Th>
              </tr>
            </thead>
            <tbody>
              {data.map((a) => {
                const sent = a.stats.accepted;
                return (
                  <tr key={a.id} className="cursor-pointer hover:bg-slate-50" onClick={() => setOpen(a.id)}>
                    <Td>
                      <p className="font-medium text-slate-900">{a.name}</p>
                      <p className="max-w-md text-xs text-slate-500">
                        {a.templateName} · {timing(a)}
                      </p>
                    </Td>
                    <Td>
                      <button
                        type="button"
                        role="switch"
                        aria-checked={a.enabled}
                        aria-label={a.enabled ? 'Pause' : 'Turn on'}
                        disabled={busy === a.id}
                        onClick={(e) => {
                          e.stopPropagation();
                          void toggle(a);
                        }}
                        className={`relative inline-flex h-6 w-11 items-center rounded-full transition ${a.enabled ? 'bg-emerald-600' : 'bg-slate-300'} disabled:opacity-50`}
                      >
                        <span className={`inline-block h-5 w-5 rounded-full bg-white shadow transition ${a.enabled ? 'translate-x-5' : 'translate-x-0.5'}`} />
                      </button>
                    </Td>
                    <Td className="text-right tabular-nums">{num(a.last7Days.accepted + a.last7Days.queued)}</Td>
                    <Td className="text-right tabular-nums">{sent ? `${num(a.stats.delivered)} · ${pct(a.stats.delivered, sent)}` : '—'}</Td>
                    <Td className="text-right tabular-nums">{sent ? `${num(a.stats.read)} · ${pct(a.stats.read, sent)}` : '—'}</Td>
                    <Td className="text-right tabular-nums">{num(a.people)}</Td>
                    <Td className="max-w-xs text-xs text-slate-500">
                      {a.lastRunAt ? (
                        <>
                          {relative(a.lastRunAt)}
                          {a.lastRunNote && <span className="block truncate text-slate-400" title={a.lastRunNote}>{a.lastRunNote}</span>}
                        </>
                      ) : a.enabled ? (
                        'Waiting for the next check'
                      ) : (
                        'Not started'
                      )}
                    </Td>
                  </tr>
                );
              })}
            </tbody>
          </Table>
        )}
      </Card>

      {picking && (
        <Modal open onClose={() => setPicking(false)} title="New automation" size="xl">
          <RecipeGrid
            recipes={rec.recipes}
            onPick={(r) => {
              setPicking(false);
              setEditing({ base: r });
            }}
          />
        </Modal>
      )}
      {editing && (
        <Editor
          base={editing.base}
          onClose={() => setEditing(null)}
          onSaved={(a, created) => {
            setEditing(null);
            void mutate();
            setOpen(a.id);
            toast.success(created ? 'Saved, switched off. Check who it would reach, then turn it on.' : 'Saved.');
          }}
        />
      )}
      {open && !editing && <Detail id={open} onClose={() => setOpen(null)} onEdit={(a) => setEditing({ base: a })} onChanged={() => void mutate()} />}
    </div>
  );
}

function RecipeGrid({ recipes, onPick }: { recipes: Recipe[]; onPick: (r: Recipe | null) => void }) {
  return (
    <div className="space-y-3">
      <p className="text-sm text-slate-600">Start from a ready-made automation. You can change the wording, timing and audience before it starts.</p>
      <div className="grid gap-3 md:grid-cols-2">
        {recipes.map((r) => (
          <button key={r.recipe} type="button" onClick={() => onPick(r)} className="rounded-xl border border-slate-200 bg-white p-4 text-left transition hover:border-slate-400 hover:shadow-sm">
            <p className="font-semibold text-slate-900">{r.name}</p>
            <p className="mt-1 text-sm text-slate-600">{r.description}</p>
            <p className="mt-2 text-xs text-slate-500">
              {r.templateName} · {timing({ ...r, dailyLimit: 0 })}
            </p>
          </button>
        ))}
        <button type="button" onClick={() => onPick(null)} className="rounded-xl border border-dashed border-slate-300 p-4 text-left hover:border-slate-400">
          <p className="font-semibold text-slate-900">Start from scratch</p>
          <p className="mt-1 text-sm text-slate-600">Any approved template, any audience: athletes by stage, sport or state, or contacts by tag.</p>
        </button>
      </div>
    </div>
  );
}

// ------------------------------------------------------------------ editor

function Editor({ base, onClose, onSaved }: { base: Recipe | AutomationFull | null; onClose: () => void; onSaved: (a: AutomationFull, created: boolean) => void }) {
  const toast = useToast();
  const saved = base && 'id' in base ? base : null;
  const { data: tpl } = useApi<{ items: CTemplate[]; error: string | null; connected: boolean }>('/notifications/whatsapp/campaigns/templates');
  const { data: opts } = useApi<Options>('/notifications/whatsapp/campaigns/audience/options');
  const [name, setName] = useState(base?.name ?? '');
  const [tname, setTname] = useState(base?.templateName ?? '');
  const t = useMemo(() => tpl?.items.find((x) => x.name === tname) ?? (saved && saved.templateName === tname ? saved.template : null), [tpl, tname, saved]);
  const [params, setParams] = useState<Params>(base?.params ?? { body: [], buttons: [] });
  const [aud, setAud] = useState<Audience>(() => normalizeAudience(base?.audience));
  const [tm, setTm] = useState<Timing>({
    waitDays: base?.waitDays ?? 1,
    repeatEveryDays: base?.repeatEveryDays ?? 0,
    maxSends: base?.maxSends ?? 1,
    onlyWithMatches: base?.onlyWithMatches ?? false,
    dailyLimit: saved?.dailyLimit ?? 500,
  });
  const [busy, setBusy] = useState(false);
  const [preview, setPreview] = useState<RunPreview | null>(null);
  const [previewErr, setPreviewErr] = useState<string | null>(null);
  const missing = !!tname && !!tpl && !t;

  useEffect(() => {
    if (t) setParams((old) => paramsFor(t, base?.templateName === t.name ? base.params : old.body.length || old.buttons.length ? old : undefined));
  }, [t?.name]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    const h = setTimeout(async () => {
      if (!hasAudience(aud)) return setPreview(null);
      try {
        setPreview(await apiPost<RunPreview>('/notifications/whatsapp/automations/preview', { audience: aud, params, ...tm, ...(saved ? { id: saved.id } : {}) }));
        setPreviewErr(null);
      } catch (err) {
        setPreviewErr((err as Error).message);
      }
    }, 500);
    return () => clearTimeout(h);
  }, [aud, params, tm, saved]);

  const setT = (patch: Partial<Timing>) => setTm((x) => ({ ...x, ...patch }));
  const int = (v: string) => Math.max(0, Math.floor(Number(v) || 0));
  const contactsOnly = !aud.athletes.enabled && aud.contacts.enabled;

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      const body = { name, recipe: base && 'recipe' in base ? base.recipe ?? undefined : undefined, templateName: tname, params, audience: { ...aud, numbers: '' }, ...tm };
      const a = saved ? await apiPut<AutomationFull>(`/notifications/whatsapp/automations/${saved.id}`, body) : await apiPost<AutomationFull>('/notifications/whatsapp/automations', body);
      await apiPut('/marketing/campaign-names', { campaign: a.utmCampaign, name: `WhatsApp automation · ${a.name}` }).catch(() => undefined);
      onSaved(a, !saved);
    } catch (err) {
      toast.error((err as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal open onClose={onClose} title={saved ? `Edit ${saved.name}` : 'New automation'} size="xl">
      <form onSubmit={save} className="grid gap-6 lg:grid-cols-[1fr_340px]">
        <div className="space-y-6">
          {tpl && !tpl.connected && (
            <Alert tone="warning" title="Not connected to Meta on this server">
              These are local sample templates so the screen can be tried out. Messages are written to the server log, not sent.
            </Alert>
          )}
          {missing && (
            <Alert tone="warning" title={`${tname} is not approved yet`}>
              Submit it for Meta's review on the Meta templates tab (it is one of ours, ready to submit). Once Meta approves it, come back and save this automation.
            </Alert>
          )}
          <Field label="Name" required>
            <Input value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Profile half done" maxLength={120} required />
          </Field>
          <Field label="Message template" required hint="Promotions must use a Marketing template. Each message delivered is charged by Meta.">
            <TemplateSelect items={tpl?.items ?? []} value={t ? tname : ''} onChange={setTname} />
          </Field>
          {t && <ParamsEditor t={t} params={params} setParams={setParams} />}
          <AudienceEditor value={aud} onChange={setAud} opts={opts} allowNumbers={false} />

          <div className="space-y-4 rounded-xl border border-slate-200 p-4">
            <p className="text-sm font-semibold text-slate-900">When</p>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label={contactsOnly ? 'Days after being added' : 'Days with no profile change'} hint={contactsOnly ? '0 = straight away' : 'Give them time to finish on their own. 0 = as soon as they match.'}>
                <Input type="number" min={0} max={365} value={tm.waitDays} onChange={(e) => setT({ waitDays: int(e.target.value) })} />
              </Field>
              <Field label="Send again every (days)" hint="While they still match. 0 = only once.">
                <Input type="number" min={0} max={365} value={tm.repeatEveryDays} onChange={(e) => setT({ repeatEveryDays: int(e.target.value), ...(int(e.target.value) === 0 ? { maxSends: 1 } : {}) })} />
              </Field>
              <Field label="Most messages per person">
                <Input type="number" min={1} max={20} value={tm.maxSends} disabled={!tm.repeatEveryDays} onChange={(e) => setT({ maxSends: Math.max(1, int(e.target.value)) })} />
              </Field>
              <Field label="Most messages per day" hint="Keeps you inside Meta's daily limit and your budget.">
                <Input type="number" min={1} max={100000} value={tm.dailyLimit} onChange={(e) => setT({ dailyLimit: Math.max(1, int(e.target.value)) })} />
              </Field>
            </div>
            <Checkbox checked={tm.onlyWithMatches} onChange={(e) => setT({ onlyWithMatches: e.target.checked })} label="Only people with at least one open scholarship that fits their sport, gender and age" />
          </div>
        </div>

        <div className="space-y-4 lg:sticky lg:top-20 lg:self-start">
          <Card title="Message" subtitle="With sample values">
            {t ? <Bubble t={t} p={params} slug={saved?.slug ?? 'auto-your-automation'} /> : <p className="text-sm text-slate-500">Choose a template to see the message.</p>}
          </Card>
          <Card title="If it ran now">
            {previewErr ? <p className="text-sm text-red-600">{previewErr}</p> : preview ? <RunCounts p={preview} /> : <p className="text-sm text-slate-500">Choose who gets it.</p>}
          </Card>
          <div className="flex gap-2">
            <Button type="submit" loading={busy} disabled={!t}>
              {saved ? 'Save changes' : 'Save'}
            </Button>
            <Button type="button" variant="secondary" onClick={onClose}>
              Close
            </Button>
          </div>
          {!saved && <p className="text-xs text-slate-500">It is saved switched off. Nothing is sent until you turn it on.</p>}
        </div>
      </form>
    </Modal>
  );
}

function RunCounts({ p }: { p: RunPreview }) {
  return (
    <div className="space-y-2 text-sm">
      <p className="text-2xl font-bold tabular-nums text-slate-900">{num(p.willSend)}</p>
      <p className="text-xs text-slate-500">would get it in the next check</p>
      <ul className="space-y-0.5 text-xs text-slate-600">
        <li>{num(p.matched)} match the audience and timing</li>
        {p.noMatch > 0 && <li>{num(p.noMatch)} have no scholarship that fits</li>}
        {p.alreadySent > 0 && <li>{num(p.alreadySent)} already messaged as often as allowed</li>}
        {p.recent > 0 && <li>{num(p.recent)} had a promotion recently</li>}
        {p.overLimit > 0 && <li>{num(p.overLimit)} over today's limit (sent on later days)</li>}
      </ul>
      {p.sample.length > 0 && (
        <div className="border-t border-slate-100 pt-2 text-xs text-slate-500">
          {p.sample.map((s, i) => (
            // Numbers arrive masked, so two people can look alike: key by position.
            <p key={i}>
              {s.name ?? 'Unnamed'} · {s.phone}
              {s.stage ? ` · ${STAGE_LABEL[s.stage] ?? s.stage}` : ''}
              {s.scholarships ? ` · ${s.scholarships} fit` : ''}
            </p>
          ))}
        </div>
      )}
    </div>
  );
}

// ------------------------------------------------------------------ detail

function Detail({ id, onClose, onEdit, onChanged }: { id: string; onClose: () => void; onEdit: (a: AutomationFull) => void; onChanged: () => void }) {
  const toast = useToast();
  const { data: a, error, mutate } = useApi<AutomationFull>(`/notifications/whatsapp/automations/${id}`, undefined, { refreshInterval: 15_000 });
  const [page, setPage] = useState(1);
  const { data: msgs, mutate: reloadMsgs } = useApi<Paged<MessageRow>>(`/notifications/whatsapp/automations/${id}/messages`, { page, pageSize: 20 }, { refreshInterval: 15_000 });
  const from = a ? new Date(new Date(a.createdAt).getTime() + 5.5 * 3_600_000).toISOString().slice(0, 10) : null;
  const { data: mk } = useApi<{ rows: { campaign: string; landings: number; visitors: number; signups: number; applications: number }[] }>(from ? '/marketing/reports/campaigns' : null, from ? { from, groupBy: 'campaign', model: 'last' } : undefined);
  const site = mk?.rows.find((r) => r.campaign === a?.utmCampaign);
  const [busy, setBusy] = useState<string | null>(null);

  if (error) return <Modal open onClose={onClose} title="Automation"><Alert tone="error" title="Could not load the automation">{(error as Error).message}</Alert></Modal>;
  if (!a) return <Modal open onClose={onClose} title="Automation"><PageLoader /></Modal>;

  const act = async (key: string, fn: () => Promise<unknown>, ok: string | ((r: any) => string)) => {
    setBusy(key);
    try {
      const r = await fn();
      toast.success(typeof ok === 'function' ? ok(r) : ok);
      await Promise.all([mutate(), reloadMsgs()]);
      onChanged();
    } catch (err) {
      toast.error((err as Error).message);
    } finally {
      setBusy(null);
    }
  };
  const s = a.stats;
  const sent = s.accepted + s.failed + s.queued;
  const res = a.results;

  return (
    <Modal open onClose={onClose} title={a.name} size="xl">
      <div className="space-y-6">
        <div className="flex flex-wrap items-center gap-2 text-sm text-slate-600">
          <Badge tone={a.enabled ? 'green' : 'gray'} dot>
            {a.enabled ? 'On' : 'Off'}
          </Badge>
          <span>
            {a.templateName}
            {a.templateCategory ? ` · ${a.templateCategory.toLowerCase()}` : ''}
          </span>
          <span className="text-slate-400">·</span>
          <span>{timing(a)}</span>
          {a.onlyWithMatches && <Badge tone="blue">Only with a fitting scholarship</Badge>}
        </div>
        {a.template.localSample && (
          <Alert tone="warning" title="Local sample template">
            This server is not connected to Meta, so messages go to the server log only.
          </Alert>
        )}
        {a.lastRunAt && (
          <p className="text-sm text-slate-600">
            Last check {relative(a.lastRunAt)} ({dateTime(a.lastRunAt)}): {a.lastRunNote ?? `sent ${a.lastRunSent}`}
          </p>
        )}

        <div className="grid grid-cols-2 gap-3 md:grid-cols-5">
          <Stat label="People messaged" value={num(res.people)} sub={`${num(a.last7Days.accepted + a.last7Days.queued)} messages in 7 days`} />
          <Stat label="Delivered" value={num(s.delivered)} sub={pct(s.delivered, sent)} tone="green" />
          <Stat label="Read" value={num(s.read)} sub={pct(s.read, sent)} tone="green" />
          <Stat label="Failed" value={num(s.failed + s.notDelivered)} sub={pct(s.failed + s.notDelivered, sent)} tone={s.failed + s.notDelivered ? 'red' : 'default'} />
          <Stat label={res.movedOnLabel ?? 'Moved on'} value={res.movedOn === null ? '—' : num(res.movedOn)} sub={res.movedOn === null ? 'Not measured for this audience' : `${pct(res.movedOn, res.people)} of people messaged`} tone="green" />
        </div>

        {res.byStage.length > 0 && (
          <Card title="Where the people messaged are now">
            <div className="flex flex-wrap gap-2">
              {res.byStage.map((b) => (
                <Badge key={b.stage} tone={b.stage === 'VERIFIED' ? 'green' : b.stage === 'SUBMITTED' || b.stage === 'READY' ? 'blue' : 'gray'}>
                  {STAGE_LABEL[b.stage] ?? b.stage}: {num(b.count)}
                </Badge>
              ))}
            </div>
          </Card>
        )}

        <Card title="On the website" subtitle={`People who opened the link (utm_campaign ${a.utmCampaign}), and what they did after.`}>
          {site ? (
            <div className="grid grid-cols-2 gap-3 text-sm md:grid-cols-4">
              <Metric label="Visits" value={site.landings} />
              <Metric label="Visitors" value={site.visitors} />
              <Metric label="Sign-ups" value={site.signups} />
              <Metric label="Applications" value={site.applications} />
            </div>
          ) : (
            <p className="text-sm text-slate-500">No visits from this automation yet.</p>
          )}
        </Card>

        {a.errors.length > 0 && (
          <Card
            title="Why messages failed"
            actions={
              a.retry.now > 0 ? (
                <Button
                  size="sm"
                  variant="secondary"
                  loading={busy === 'retry'}
                  onClick={() => {
                    if (window.confirm(`Try failed messages again (${num(a.retry.now)})? Those who still match get the message at the next hourly check${a.enabled ? '' : ', once the automation is on'}.`))
                      void act('retry', () => apiPost<{ released: number }>(`/notifications/whatsapp/automations/${id}/retry`), (r) => `${num(r.released)} will be tried again at the next check${a.enabled ? '' : ' once it is on'}.`);
                  }}
                >
                  Retry failed ({num(a.retry.now)})
                </Button>
              ) : undefined
            }
          >
            <p className="mb-3 text-sm text-slate-600">
              {a.retry.later ? `Held back by Meta in the last 24 hours: ${num(a.retry.later)}, which can be retried from ${dateTime(a.retry.laterFrom!)}. ` : ''}
              {retryLeftOut(a.retry)}
            </p>
            <p className="mb-3 text-xs text-slate-500">Messages Meta held back (131049) are tried again by themselves, at 10:00 and 16:00, once 24 hours have passed: up to 5 times each.</p>
            <ul className="space-y-1 text-sm">
              {a.errors.map((e) => (
                <li key={e.reason} className="flex justify-between gap-4">
                  <span className="text-slate-700">{e.reason}</span>
                  <span className="tabular-nums text-slate-500">{num(e.count)}</span>
                </li>
              ))}
            </ul>
          </Card>
        )}

        <div className="grid gap-6 lg:grid-cols-[1fr_340px]">
          <Card padded={false} title="Messages sent">
            {!msgs ? (
              <PageLoader />
            ) : msgs.items.length === 0 ? (
              <EmptyState title="Nothing sent yet">{a.enabled ? 'It sends at the next hourly check when someone matches.' : 'Turn it on to start.'}</EmptyState>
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
                  {msgs.items.map((r) => (
                    <tr key={r.id}>
                      <Td className="font-mono text-xs">{r.recipient}</Td>
                      <Td>
                        <MessageState r={r} />
                      </Td>
                      <Td className="text-xs text-slate-500">{dateTime(r.readAt ?? r.deliveredAt ?? r.sentAt ?? r.createdAt)}</Td>
                    </tr>
                  ))}
                </tbody>
              </Table>
            )}
            {msgs && msgs.total > 0 && <Pagination page={msgs.page} totalPages={msgs.totalPages} total={msgs.total} onPage={setPage} />}
          </Card>

          <div className="space-y-4">
            <Card title="Message" subtitle="With sample values">
              <Bubble t={a.template} p={a.params} slug={a.slug} />
            </Card>
            <AudienceSummary a={a.audience} title="Who" />
            <div className="flex flex-wrap gap-2">
              <Button
                variant={a.enabled ? 'secondary' : 'primary'}
                loading={busy === 'toggle'}
                onClick={() => act('toggle', () => apiPost(`/notifications/whatsapp/automations/${id}/enabled`, { enabled: !a.enabled }), a.enabled ? 'Paused.' : 'On.')}
              >
                {a.enabled ? 'Pause' : 'Turn on'}
              </Button>
              {a.enabled && (
                <Button
                  variant="secondary"
                  loading={busy === 'run'}
                  onClick={() => {
                    if (window.confirm('Run it now? Everyone who matches gets the message now, even outside the daytime window.'))
                      void act('run', () => apiPost<{ sent: number; note: string }>(`/notifications/whatsapp/automations/${id}/run`), (r) => r.note);
                  }}
                >
                  Run now
                </Button>
              )}
              <Button variant="ghost" onClick={() => onEdit(a)}>
                Edit
              </Button>
              {!a.enabled && (
                <Button
                  variant="ghost"
                  loading={busy === 'delete'}
                  onClick={() => {
                    if (window.confirm('Delete this automation? Its sent messages stay in the message log.')) void act('delete', () => apiDelete(`/notifications/whatsapp/automations/${id}`), 'Deleted.').then(onClose);
                  }}
                >
                  Delete
                </Button>
              )}
            </div>
          </div>
        </div>
      </div>
    </Modal>
  );
}
