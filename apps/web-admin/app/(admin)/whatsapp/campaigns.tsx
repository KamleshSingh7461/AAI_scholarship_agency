'use client';
import { useEffect, useMemo, useState } from 'react';
import { apiDelete, apiPost, apiPut, dateTime, relative } from '@aci/web-shared';
import { useApi } from '@aci/web-shared/hooks';
import { Alert, Badge, Button, Card, EmptyState, Field, Input, Modal, PageLoader, Pagination, Select, Stat, Table, Td, Th, useToast } from '@aci/web-shared/ui';
import type { Paged } from '@/lib/types';
import {
  AudienceCounts,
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
  TemplateSelect,
  type Audience,
  type AudiencePreview,
  type CTemplate,
  type MessageRow,
  type Options,
  type Params,
  type Stats,
} from './wa-shared';

// ------------------------------------------------------------------ types (mirror notification-service)

interface CampaignRow {
  id: string;
  name: string;
  slug: string;
  templateName: string;
  templateCategory: string | null;
  audience: Audience;
  status: 'DRAFT' | 'SCHEDULED' | 'SENDING' | 'PAUSED' | 'SENT' | 'CANCELLED';
  /** At most this many people a day; null = everyone at once */
  dailyLimit: number | null;
  pauseReason: string | null;
  pausedAt: string | null;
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
  /** Messages waiting for a later day or a retry, and when the next goes out */
  waiting: number;
  nextBatchAt: string | null;
  /** Sent again because Meta held the first try back (131049) */
  retries: number;
}
interface MarketingRow {
  campaign: string;
  landings: number;
  visitors: number;
  signups: number;
  applications: number;
}

const STATUS: Record<CampaignRow['status'], { label: string; tone: 'gray' | 'amber' | 'blue' | 'green' | 'red' }> = {
  DRAFT: { label: 'Draft', tone: 'gray' },
  SCHEDULED: { label: 'Scheduled', tone: 'amber' },
  SENDING: { label: 'Sending', tone: 'blue' },
  PAUSED: { label: 'Paused', tone: 'amber' },
  SENT: { label: 'Sent', tone: 'green' },
  CANCELLED: { label: 'Cancelled', tone: 'red' },
};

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

function Editor({ initial, onClose, onSaved }: { initial: CampaignFull | null; onClose: () => void; onSaved: (c: CampaignFull) => void }) {
  const toast = useToast();
  const { data: tpl } = useApi<{ items: CTemplate[]; error: string | null; connected: boolean }>('/notifications/whatsapp/campaigns/templates');
  const { data: opts } = useApi<Options>('/notifications/whatsapp/campaigns/audience/options');
  const [name, setName] = useState(initial?.name ?? '');
  const [tname, setTname] = useState(initial?.templateName ?? '');
  const t = useMemo(() => tpl?.items.find((x) => x.name === tname) ?? (initial && initial.templateName === tname ? initial.template : null), [tpl, tname, initial]);
  const [params, setParams] = useState<Params>(initial?.params ?? { body: [], buttons: [] });
  const [aud, setAud] = useState<Audience>(() => normalizeAudience(initial?.audience));
  const [daily, setDaily] = useState(initial ? (initial.dailyLimit ? String(initial.dailyLimit) : '') : '1000');
  const [busy, setBusy] = useState(false);
  const [preview, setPreview] = useState<AudiencePreview | null>(null);
  const [previewErr, setPreviewErr] = useState<string | null>(null);

  // Keep the variable inputs in line with the chosen template.
  useEffect(() => {
    if (t) setParams((old) => paramsFor(t, initial?.templateName === t.name ? initial.params : old.body.length || old.buttons.length ? old : undefined));
  }, [t?.name]); // eslint-disable-line react-hooks/exhaustive-deps

  // Live audience count (debounced).
  useEffect(() => {
    const h = setTimeout(async () => {
      if (!hasAudience(aud)) {
        setPreview(null);
        return;
      }
      try {
        setPreview(await apiPost<AudiencePreview>('/notifications/whatsapp/campaigns/audience/preview', { audience: aud }));
        setPreviewErr(null);
      } catch (err) {
        setPreviewErr((err as Error).message);
      }
    }, 400);
    return () => clearTimeout(h);
  }, [aud]);

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      const body = { name, templateName: tname, params, audience: aud, dailyLimit: daily.trim() ? Number(daily) : null };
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

          <Field label="Message template" required hint="Only templates Meta has approved can be broadcast. Promotions must use a Marketing template; Meta charges per message delivered.">
            <TemplateSelect items={tpl?.items ?? []} value={tname} onChange={setTname} />
          </Field>

          {t && <ParamsEditor t={t} params={params} setParams={setParams} />}

          <AudienceEditor value={aud} onChange={setAud} opts={opts} />

          <Field
            label="People per day"
            hint="Large broadcasts go out over several days, a day's share every 24 hours between 10:00 and 20:00, so Meta does not see a sudden burst. Leave empty to send to everyone at once."
          >
            <Input type="number" min={10} max={100000} step={10} value={daily} onChange={(e) => setDaily(e.target.value)} placeholder="No limit" className="max-w-[12rem]" />
          </Field>
          {preview && daily.trim() && Number(daily) > 0 && preview.total > Number(daily) && (
            <p className="-mt-4 text-xs text-slate-500">
              {num(preview.total)} people at {num(Number(daily))} a day: about {Math.ceil(preview.total / Number(daily))} days.
            </p>
          )}
        </div>

        <div className="space-y-4 lg:sticky lg:top-20 lg:self-start">
          <Card title="Preview" subtitle="With sample values">
            {t ? <Bubble t={t} p={params} slug={initial?.slug} /> : <p className="text-sm text-slate-500">Choose a template to see the message.</p>}
          </Card>
          <Card title="Audience">
            {previewErr ? <p className="text-sm text-red-600">{previewErr}</p> : preview ? <AudienceCounts preview={preview} aud={aud} /> : <p className="text-sm text-slate-500">Choose who gets it.</p>}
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
  const { data: c, error, mutate } = useApi<CampaignFull>(`/notifications/whatsapp/campaigns/${id}`, undefined, { refreshInterval: (d) => (d?.status === 'SENDING' || d?.status === 'SCHEDULED' || d?.status === 'PAUSED' ? 5000 : 0) });
  const { data: overview } = useApi<{ meta: { phone: { ok: boolean; data?: { messagingLimit?: string } } } | null }>('/notifications/whatsapp/overview');
  const [testPhone, setTestPhone] = useState('');
  const [when, setWhen] = useState('');
  const [confirm, setConfirm] = useState<'now' | 'later' | null>(null);
  const [count, setCount] = useState<AudiencePreview | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [filter, setFilter] = useState('');
  const [page, setPage] = useState(1);
  const { data: rec } = useApi<Paged<MessageRow>>(c && c.status !== 'DRAFT' && c.status !== 'SCHEDULED' ? `/notifications/whatsapp/campaigns/${id}/recipients` : null, { page, pageSize: 20, ...(filter ? { filter } : {}) }, { refreshInterval: c?.status === 'SENDING' ? 5000 : 0 });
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
      setCount(await apiPost<AudiencePreview>('/notifications/whatsapp/campaigns/audience/preview', { audience: c.audience }));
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

        {c.status === 'PAUSED' && (
          <Alert tone="warning" title={`Paused${c.pausedAt ? ` ${relative(c.pausedAt)}` : ''}`}>
            {c.pauseReason ?? 'Paused.'} Messages not sent yet are on hold; resume to send them (still within the daily limit), or cancel.
          </Alert>
        )}
        {(c.status === 'SENDING' || c.status === 'SENT') && (c.waiting > 0 || c.retries > 0 || c.dailyLimit) && (
          <p className="text-sm text-slate-600">
            {c.dailyLimit ? `${num(c.dailyLimit)} people a day. ` : ''}
            {c.waiting > 0 && c.nextBatchAt ? `${num(c.waiting)} waiting; next batch ${dateTime(c.nextBatchAt)}. ` : ''}
            {c.retries > 0 ? `${num(c.retries)} sent again after Meta held them back (131049).` : ''}
          </p>
        )}

        {c.template.localSample && (
          <Alert tone="warning" title="Local sample template">
            This server is not connected to Meta, so messages go to the server log only.
          </Alert>
        )}

        {(c.status === 'SENDING' || c.status === 'PAUSED' || c.status === 'SENT' || (c.status === 'CANCELLED' && n > 0)) && (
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
                            Your WhatsApp number can message {limit} new people per day.{' '}
                            {c.dailyLimit && c.dailyLimit <= limitN
                              ? `This campaign sends ${num(c.dailyLimit)} a day, so it stays within that.`
                              : 'Meta will reject the rest: edit the draft and set People per day to this limit or less.'}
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
                            <MessageState r={r} />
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
              {c.status === 'SENDING' && (
                <Button variant="secondary" loading={busy === 'pause'} onClick={() => act('pause', () => apiPost(`/notifications/whatsapp/campaigns/${id}/pause`), 'Paused. Nothing more goes out until you resume.')}>
                  Pause
                </Button>
              )}
              {c.status === 'PAUSED' && (
                <Button loading={busy === 'resume'} onClick={() => act('resume', () => apiPost(`/notifications/whatsapp/campaigns/${id}/resume`), 'Resumed.')}>
                  Resume
                </Button>
              )}
              {(c.status === 'SCHEDULED' || c.status === 'SENDING' || c.status === 'PAUSED') && (
                <Button
                  variant="danger"
                  loading={busy === 'cancel'}
                  onClick={() => {
                    if (window.confirm(c.status !== 'SCHEDULED' ? 'Stop sending? Messages already sent cannot be taken back.' : 'Cancel the scheduled send?'))
                      void act('cancel', () => apiPost(`/notifications/whatsapp/campaigns/${id}/cancel`), 'Cancelled.');
                  }}
                >
                  {c.status === 'SCHEDULED' ? 'Cancel schedule' : 'Stop sending'}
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
