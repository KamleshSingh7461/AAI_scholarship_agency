'use client';
import { useState, type ReactNode } from 'react';
import { apiPost, dateTime, relative } from '@aci/web-shared';
import { useAuth } from '@aci/web-shared/auth';
import { useApi } from '@aci/web-shared/hooks';
import { Alert, Badge, Button, Card, EmptyState, Field, Input, Modal, PageHeader, PageLoader, Pagination, Select, Stat, Table, Tabs, Td, Th, useToast } from '@aci/web-shared/ui';
import type { Paged } from '@/lib/types';
import { AutoReply } from './auto-reply';
import { Automations } from './automations';
import { Campaigns } from './campaigns';
import { Contacts } from './contacts';
import { Routing } from './routing';
import { useUrlState } from '@/lib/url-state';

type Tone = 'gray' | 'green' | 'amber' | 'red' | 'blue' | 'violet';
type Part<T> = { ok: true; data: T } | { ok: false; error: string };

interface Overview {
  providers: { whatsapp: string; sms: string; email: string };
  settings: {
    apiVersion: string;
    language: string;
    loginTemplate: string;
    fallbackTemplate: string;
    phoneNumberId: string | null;
    wabaId: string | null;
    appId: string | null;
    webhookUrl: string;
    webhookVerifyTokenSet: boolean;
    appSecretSet: boolean;
  };
  last24h: Record<string, number>;
  meta: {
    phone: Part<{
      displayPhoneNumber?: string;
      verifiedName?: string;
      qualityRating?: string;
      messagingLimit?: string;
      nameStatus?: string;
      verification?: string;
      status?: string;
      throughput?: string;
    }>;
    account: Part<{ id: string; name?: string; reviewStatus?: string; businessVerification?: string; currency?: string }>;
    token: Part<{ valid: boolean; type?: string; appName?: string; expiresAt: string | null; scopes: string[] }>;
    webhook: Part<{ subscribed: boolean; apps: string[] }>;
  } | null;
}

interface MetaStatus {
  name: string;
  status: string;
  category: string;
  reason?: string;
}
interface WaTemplate {
  kind: 'notification' | 'login' | 'marketing';
  key: string;
  name: string;
  category: string;
  header: string | null;
  body: string;
  footer: string;
  params: string[];
  samples: Record<string, string>;
  buttons: { text: string; url: string }[];
  enabled: boolean;
  overriddenBy: string | null;
  meta: MetaStatus | null;
}
interface TemplatesResponse {
  metaError: string | null;
  items: WaTemplate[];
  others: { name: string; meta: MetaStatus; usedFor: string | null }[];
  loginTemplateInUse: string;
  fallbackTemplate: string;
}

interface LogRow {
  id: string;
  userId: string | null;
  templateKey: string;
  channel: string;
  recipient: string;
  subject: string | null;
  body: string;
  status: string;
  provider: string | null;
  error: string | null;
  attempts: number;
  sentAt: string | null;
  deliveryStatus: string | null;
  deliveryError: string | null;
  deliveredAt: string | null;
  readAt: string | null;
  createdAt: string;
}
interface Summary {
  days: number;
  channels: Record<string, { total: number; sent: number; failed: number; queued: number; delivered: number; read: number; deliveryFailed: number }>;
}

const num = (v: number) => v.toLocaleString('en-IN');
const pct = (a: number, b: number) => (b ? `${Math.round((a / b) * 100)}%` : '—');

const META_TONE: Record<string, Tone> = { APPROVED: 'green', PENDING: 'amber', IN_APPEAL: 'amber', REJECTED: 'red', PAUSED: 'red', DISABLED: 'red', FLAGGED: 'red' };
const QUALITY_TONE: Record<string, Tone> = { GREEN: 'green', YELLOW: 'amber', RED: 'red' };
const LIMIT_LABEL: Record<string, string> = {
  TIER_50: '50 customers / day',
  TIER_250: '250 customers / day',
  TIER_1K: '1,000 customers / day',
  TIER_2K: '2,000 customers / day',
  TIER_10K: '10,000 customers / day',
  TIER_100K: '100,000 customers / day',
  TIER_UNLIMITED: 'Unlimited',
};

function MetaBadge({ m }: { m: MetaStatus | null }) {
  if (!m) return <Badge tone="gray">Not submitted</Badge>;
  return (
    <Badge tone={META_TONE[m.status] ?? 'gray'} dot>
      {m.status === 'APPROVED' ? 'Approved' : m.status === 'PENDING' ? 'In review' : m.status.charAt(0) + m.status.slice(1).toLowerCase().replace(/_/g, ' ')}
    </Badge>
  );
}

export default function WhatsAppPage() {
  const { user } = useAuth();
  const [tab, setTab] = useUrlState('tab', 'connection', ['connection', 'autoreply', 'routing', 'campaigns', 'automations', 'contacts', 'templates', 'log'] as const);

  if (user && user.role !== 'SUPER_ADMIN') {
    return (
      <div>
        <PageHeader title="WhatsApp & messages" breadcrumb="Home / WhatsApp & messages" />
        <Alert tone="warning" title="Super admin only">The WhatsApp connection and message log are available to super admins.</Alert>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="WhatsApp & messages"
        breadcrumb="Home / WhatsApp & messages"
        subtitle="The Meta WhatsApp Business connection, the auto-reply menu, broadcast campaigns, automations, contacts, message templates, and every WhatsApp, SMS and email the platform sends."
      />
      <Tabs
        tabs={[
          { value: 'connection' as const, label: 'Connection' },
          { value: 'autoreply' as const, label: 'Auto-reply' },
          { value: 'routing' as const, label: 'Enquiry routing' },
          { value: 'campaigns' as const, label: 'Campaigns' },
          { value: 'automations' as const, label: 'Automations' },
          { value: 'contacts' as const, label: 'Contacts' },
          { value: 'templates' as const, label: 'Meta templates' },
          { value: 'log' as const, label: 'Message log' },
        ]}
        value={tab}
        onChange={setTab}
      />
      {tab === 'connection' && <Connection />}
      {tab === 'autoreply' && <AutoReply />}
      {tab === 'routing' && <Routing />}
      {tab === 'campaigns' && <Campaigns />}
      {tab === 'automations' && <Automations />}
      {tab === 'contacts' && <Contacts />}
      {tab === 'templates' && <Templates />}
      {tab === 'log' && <MessageLog />}
    </div>
  );
}

// ------------------------------------------------------------------ connection

function Row({ label, children }: { label: ReactNode; children: ReactNode }) {
  return (
    <div className="flex items-start justify-between gap-4 border-t border-slate-100 py-2.5 text-sm first:border-t-0">
      <span className="text-slate-500">{label}</span>
      <span className="text-right font-medium text-slate-900">{children}</span>
    </div>
  );
}

function PartCard<T>({ title, part, children }: { title: string; part: Part<T> | undefined; children: (d: T) => ReactNode }) {
  return (
    <Card title={title}>
      {!part ? (
        <p className="text-sm text-slate-500">Not connected to Meta.</p>
      ) : part.ok ? (
        children(part.data)
      ) : (
        <Alert tone="error" title="Meta returned an error">{part.error}</Alert>
      )}
    </Card>
  );
}

function Connection() {
  const { data, error, mutate, isValidating } = useApi<Overview>('/notifications/whatsapp/overview', undefined, { refreshInterval: 60_000, revalidateOnFocus: true });
  if (error) return <Alert tone="error" title="Could not load the connection">{(error as Error).message}</Alert>;
  if (!data) return <PageLoader label="Asking Meta…" />;
  const s = data.settings;
  const m = data.meta;
  const sent = (data.last24h.SENT ?? 0) as number;
  const failed = (data.last24h.FAILED ?? 0) as number;
  const queued = ((data.last24h.QUEUED ?? 0) + (data.last24h.SENDING ?? 0)) as number;

  return (
    <div className="space-y-6">
      {data.providers.whatsapp !== 'meta' && (
        <Alert tone="warning" title="WhatsApp is not using Meta on this server">
          WHATSAPP_PROVIDER is <code>{data.providers.whatsapp}</code>. Messages are not sent to Meta.
        </Alert>
      )}
      {m?.token.ok && !m.token.data.valid && (
        <Alert tone="error" title="The Meta access token is no longer valid">
          No WhatsApp messages can be sent until a new token is set on the server (META_WA_ACCESS_TOKEN) and the notification service is restarted.
        </Alert>
      )}
      {m?.phone.ok && m.phone.data.qualityRating && m.phone.data.qualityRating !== 'GREEN' && (
        <Alert tone="warning" title={`Phone number quality is ${m.phone.data.qualityRating.toLowerCase()}`}>
          Meta lowers this when people block or report messages. If it turns red, Meta can limit or stop sending from this number.
        </Alert>
      )}

      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <Stat label="WhatsApp sent (24 h)" value={num(sent)} tone={sent ? 'green' : 'default'} />
        <Stat label="Not delivered (24 h)" value={num(failed)} tone={failed ? 'red' : 'default'} />
        <Stat label="Waiting to send" value={num(queued)} tone={queued > 20 ? 'amber' : 'default'} />
        <Stat label="Channels" value={<span className="text-base">WhatsApp: {data.providers.whatsapp}</span>} sub={`SMS: ${data.providers.sms} · Email: ${data.providers.email}`} />
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <PartCard title="Phone number" part={m?.phone}>
          {(p) => (
            <div>
              <Row label="Number">{p.displayPhoneNumber ?? '—'}</Row>
              <Row label="Display name">
                {p.verifiedName ?? '—'}
                {p.nameStatus && <span className="ml-2"><Badge tone={p.nameStatus === 'APPROVED' ? 'green' : 'amber'}>{p.nameStatus.toLowerCase().replace(/_/g, ' ')}</Badge></span>}
              </Row>
              <Row label="Quality rating">{p.qualityRating ? <Badge tone={QUALITY_TONE[p.qualityRating] ?? 'gray'} dot>{p.qualityRating.toLowerCase()}</Badge> : '—'}</Row>
              <Row label="Messaging limit">{p.messagingLimit ? LIMIT_LABEL[p.messagingLimit] ?? p.messagingLimit : '—'}</Row>
              <Row label="Status">{p.status ? p.status.toLowerCase() : '—'}</Row>
              <Row label="Throughput">{p.throughput ? p.throughput.toLowerCase() : '—'}</Row>
            </div>
          )}
        </PartCard>

        <PartCard title="WhatsApp Business account" part={m?.account}>
          {(a) => (
            <div>
              <Row label="Name">{a.name ?? '—'}</Row>
              <Row label="Account ID"><span className="font-mono text-xs">{a.id}</span></Row>
              <Row label="Account review">{a.reviewStatus ? <Badge tone={a.reviewStatus === 'APPROVED' ? 'green' : 'amber'}>{a.reviewStatus.toLowerCase()}</Badge> : '—'}</Row>
              <Row label="Business verification">
                {a.businessVerification ? <Badge tone={a.businessVerification === 'verified' ? 'green' : 'amber'}>{a.businessVerification.replace(/_/g, ' ')}</Badge> : '—'}
              </Row>
              <Row label="Billing currency">{a.currency ?? '—'}</Row>
            </div>
          )}
        </PartCard>

        <PartCard title="Access token" part={m?.token}>
          {(t) => (
            <div>
              <Row label="Valid">{t.valid ? <Badge tone="green" dot>Valid</Badge> : <Badge tone="red" dot>Invalid</Badge>}</Row>
              <Row label="Type">{t.type ? t.type.toLowerCase().replace(/_/g, ' ') : '—'}</Row>
              <Row label="Meta app">{t.appName ?? s.appId ?? '—'}</Row>
              <Row label="Expires">{t.expiresAt ? `${dateTime(t.expiresAt)} (${relative(t.expiresAt)})` : 'Never'}</Row>
              <Row label="Permissions">
                <span className="flex flex-wrap justify-end gap-1">
                  {['whatsapp_business_messaging', 'whatsapp_business_management'].map((sc) => (
                    <Badge key={sc} tone={t.scopes.includes(sc) ? 'green' : 'red'}>{sc.replace('whatsapp_business_', '')}</Badge>
                  ))}
                </span>
              </Row>
              <p className="mt-3 text-xs text-slate-500">The token is kept only on the server. To change it, update META_WA_ACCESS_TOKEN in the server’s .env and restart the notification service.</p>
            </div>
          )}
        </PartCard>

        <PartCard title="Delivery receipts (webhook)" part={m?.webhook}>
          {(w) => (
            <div>
              <Row label="App subscribed to this account">{w.subscribed ? <Badge tone="green" dot>Yes{w.apps.length ? ` · ${w.apps.join(', ')}` : ''}</Badge> : <Badge tone="red" dot>No</Badge>}</Row>
              <Row label="Callback URL"><span className="break-all font-mono text-xs">{s.webhookUrl}</span></Row>
              <Row label="Verify token set">{s.webhookVerifyTokenSet ? 'Yes' : <span className="text-red-600">No</span>}</Row>
              <Row label="App secret set (signature check)">{s.appSecretSet ? 'Yes' : <span className="text-red-600">No</span>}</Row>
              <p className="mt-3 text-xs text-slate-500">Meta calls this URL with “delivered”, “read” and “failed” for each message; they appear in the message log.</p>
            </div>
          )}
        </PartCard>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card title="Server settings" subtitle="Read from the server environment.">
          <Row label="Phone number ID"><span className="font-mono text-xs">{s.phoneNumberId ?? '—'}</span></Row>
          <Row label="Business account ID"><span className="font-mono text-xs">{s.wabaId ?? '—'}</span></Row>
          <Row label="Graph API version">{s.apiVersion}</Row>
          <Row label="Template language">{s.language}</Row>
          <Row label="Login code template"><span className="font-mono text-xs">{s.loginTemplate}</span></Row>
          <Row label="Fallback template"><span className="font-mono text-xs">{s.fallbackTemplate}</span></Row>
        </Card>
        <TestSend />
      </div>

      <div className="flex justify-end">
        <Button variant="secondary" loading={isValidating} onClick={() => void mutate()}>Check again</Button>
      </div>
    </div>
  );
}

function TestSend({ templates }: { templates?: WaTemplate[] }) {
  const toast = useToast();
  const { data } = useApi<TemplatesResponse>(templates ? null : '/notifications/whatsapp/templates');
  const list = (templates ?? data?.items ?? []).filter((t) => t.kind === 'notification');
  const [phone, setPhone] = useState('');
  const [key, setKey] = useState('');
  const [busy, setBusy] = useState(false);
  const send = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      const r = await apiPost<{ queued?: number; sent?: boolean }>('/notifications/whatsapp/test', { phone, ...(key ? { templateKey: key } : {}) });
      toast.success(r.sent ? 'Test message accepted by Meta. Check the phone, and the message log for delivery.' : 'Queued. It is sent within a few seconds; see the message log.');
    } catch (err) {
      toast.error((err as Error).message);
    } finally {
      setBusy(false);
    }
  };
  return (
    <Card title="Send a test message" subtitle="Sends to any WhatsApp number. Choose a notification to see the real template with sample values.">
      <form onSubmit={send} className="space-y-4">
        <Field label="WhatsApp number" required>
          <Input type="tel" value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="98765 43210" required />
        </Field>
        <Field label="Message">
          <Select value={key} onChange={(e) => setKey(e.target.value)}>
            <option value="">Plain test message (fallback template)</option>
            {list.map((t) => (
              <option key={t.key} value={t.key}>
                {t.header ?? t.key} · {t.name}
                {t.meta?.status === 'APPROVED' ? '' : ' (not approved: sends with the fallback)'}
              </option>
            ))}
          </Select>
        </Field>
        <Button type="submit" loading={busy}>Send test</Button>
      </form>
    </Card>
  );
}

// ------------------------------------------------------------------ templates

/** The template as WhatsApp shows it, with the sample values filled in. */
function Bubble({ t }: { t: WaTemplate }) {
  const text = t.body.replace(/\{\{(\d+)\}\}/g, (_, n: string) => t.samples[t.params[Number(n) - 1]] ?? `{{${n}}}`);
  const parts = text.split(/(\*[^*\n]+\*)/g);
  return (
    <div className="rounded-xl bg-[#e7ddd3] p-4">
      <div className="max-w-sm rounded-lg rounded-tl-none bg-white p-3 text-sm text-slate-800 shadow-sm">
        {t.header && <p className="mb-1.5 font-bold">{t.header}</p>}
        <p className="whitespace-pre-line">{parts.map((p, i) => (p.startsWith('*') && p.endsWith('*') ? <strong key={i}>{p.slice(1, -1)}</strong> : p))}</p>
        <p className="mt-2 text-xs text-slate-400">{t.footer}</p>
        {t.buttons.map((b) => (
          <p key={b.text} className="mt-2 border-t border-slate-100 pt-2 text-center text-sm font-semibold text-sky-600" title={b.url}>
            {b.text}
          </p>
        ))}
      </div>
    </div>
  );
}

function Templates() {
  const toast = useToast();
  const { data, error, mutate, isValidating } = useApi<TemplatesResponse>('/notifications/whatsapp/templates');
  const [busy, setBusy] = useState<string | null>(null);
  const [view, setView] = useState<WaTemplate | null>(null);

  if (error) return <Alert tone="error" title="Could not load templates">{(error as Error).message}</Alert>;
  if (!data) return <PageLoader label="Asking Meta…" />;

  const missing = data.items.filter((t) => !t.meta);
  const counts = data.items.reduce<Record<string, number>>((a, t) => {
    const k = t.meta?.status ?? 'NONE';
    a[k] = (a[k] ?? 0) + 1;
    return a;
  }, {});

  const submit = async (name?: string) => {
    setBusy(name ?? 'all');
    try {
      const r = await apiPost<{ results: { name: string; ok: boolean; status?: string; error?: string }[] }>('/notifications/whatsapp/templates/submit', name ? { name } : {});
      const ok = r.results.filter((x) => x.ok);
      const bad = r.results.filter((x) => !x.ok);
      if (!r.results.length) toast.success('Every template is already on Meta');
      if (ok.length) toast.success(`Sent ${ok.length} template${ok.length === 1 ? '' : 's'} to Meta for review`);
      for (const b of bad) toast.error(`${b.name}: ${b.error}`);
      await mutate();
    } catch (err) {
      toast.error((err as Error).message);
    } finally {
      setBusy(null);
    }
  };

  return (
    <div className="space-y-6">
      {data.metaError && <Alert tone="error" title="Could not read templates from Meta">{data.metaError}</Alert>}
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <Stat label="Approved" value={counts.APPROVED ?? 0} tone="green" />
        <Stat label="In review" value={(counts.PENDING ?? 0) + (counts.IN_APPEAL ?? 0)} tone={counts.PENDING ? 'amber' : 'default'} />
        <Stat label="Rejected or paused" value={(counts.REJECTED ?? 0) + (counts.PAUSED ?? 0) + (counts.DISABLED ?? 0)} tone={counts.REJECTED || counts.PAUSED ? 'red' : 'default'} />
        <Stat label="Not submitted" value={counts.NONE ?? 0} />
      </div>

      <Card
        padded={false}
        title="Message templates on Meta"
        subtitle="WhatsApp only delivers business messages through templates Meta has approved. Until a template is approved, that notification goes out with the fallback template instead."
        actions={
          <div className="flex gap-2">
            <Button variant="secondary" size="sm" loading={isValidating && !busy} onClick={() => void mutate()}>Refresh status</Button>
            <Button size="sm" disabled={!missing.length || !!data.metaError} loading={busy === 'all'} onClick={() => void submit()}>
              Submit {missing.length ? `${missing.length} missing` : 'missing'}
            </Button>
          </div>
        }
      >
        <Table>
          <thead>
            <tr>
              <Th>Notification</Th>
              <Th>Meta template</Th>
              <Th>Category</Th>
              <Th>Status</Th>
              <Th>Sent by the platform</Th>
              <Th />
            </tr>
          </thead>
          <tbody>
            {data.items.map((t) => (
              <tr key={t.name} className="hover:bg-slate-50">
                <Td>
                  <span className="font-medium">{t.header ?? (t.kind === 'login' ? 'Login code' : t.key)}</span>
                  <span className="block font-mono text-xs text-slate-500">{t.key}</span>
                </Td>
                <Td className="font-mono text-xs">{t.name}</Td>
                <Td className="text-xs">{(t.meta?.category ?? t.category).toLowerCase()}</Td>
                <Td>
                  <MetaBadge m={t.meta} />
                  {t.meta?.reason && t.meta.reason !== 'NONE' && <span className="mt-1 block max-w-56 text-xs text-red-600">{t.meta.reason.toLowerCase().replace(/_/g, ' ')}</span>}
                </Td>
                <Td className="text-xs">
                  {t.kind === 'marketing' ? (
                    t.meta?.status === 'APPROVED' ? <Badge tone="green">Ready for campaigns & automations</Badge> : <span className="text-slate-500">Campaigns & automations, once approved</span>
                  ) : t.kind === 'login' ? (
                    t.enabled ? <Badge tone="green">In use for login codes</Badge> : <span className="text-slate-500">Not in use (login uses {data.loginTemplateInUse})</span>
                  ) : t.overriddenBy ? (
                    <span className="text-slate-500">Overridden by {t.overriddenBy}</span>
                  ) : !t.enabled ? (
                    <Badge tone="gray">Switched off</Badge>
                  ) : t.meta?.status === 'APPROVED' ? (
                    <Badge tone="green">This template</Badge>
                  ) : (
                    <span className="text-slate-500">Fallback template for now</span>
                  )}
                </Td>
                <Td>
                  <div className="flex justify-end gap-1">
                    <Button size="sm" variant="ghost" onClick={() => setView(t)}>Preview</Button>
                    {(!t.meta || t.meta.status === 'REJECTED') && (
                      <Button size="sm" variant="ghost" disabled={!!data.metaError} loading={busy === t.name} onClick={() => void submit(t.name)}>
                        {t.meta ? 'Resubmit' : 'Submit'}
                      </Button>
                    )}
                  </div>
                </Td>
              </tr>
            ))}
          </tbody>
        </Table>
        <p className="border-t border-slate-100 px-4 py-3 text-xs text-slate-500">
          A rejected template has to be fixed in the code (wording) before resubmitting under the same name; switch a notification off or edit its fallback text in Settings → Message templates.
        </p>
      </Card>

      {data.others.length > 0 && (
        <Card padded={false} title="Other templates on the account" subtitle="Created in Meta directly, or used through the server settings.">
          <Table>
            <thead>
              <tr>
                <Th>Name</Th>
                <Th>Category</Th>
                <Th>Status</Th>
                <Th>Used for</Th>
              </tr>
            </thead>
            <tbody>
              {data.others.map((o) => (
                <tr key={o.name}>
                  <Td className="font-mono text-xs">{o.name}</Td>
                  <Td className="text-xs">{o.meta.category.toLowerCase()}</Td>
                  <Td><MetaBadge m={o.meta} /></Td>
                  <Td className="text-xs">{o.usedFor ?? <span className="text-slate-400">Not used by the platform</span>}</Td>
                </tr>
              ))}
            </tbody>
          </Table>
        </Card>
      )}

      <Modal open={!!view} onClose={() => setView(null)} title={view ? `${view.name}` : ''} size="lg">
        {view && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center gap-2">
              <MetaBadge m={view.meta} />
              <Badge tone="blue">{(view.meta?.category ?? view.category).toLowerCase()}</Badge>
              <span className="font-mono text-xs text-slate-500">{view.key}</span>
            </div>
            <Bubble t={view} />
            {view.params.length > 0 && (
              <p className="text-xs text-slate-500">
                Filled from: {view.params.map((p, i) => `{{${i + 1}}} = ${p}`).join(' · ')}
              </p>
            )}
            {view.buttons.filter((b) => b.url).map((b) => (
              <p key={b.text} className="break-all text-xs text-slate-500">
                “{b.text}” opens {b.url}
              </p>
            ))}
            {view.kind === 'notification' && <TestSend templates={[view]} />}
          </div>
        )}
      </Modal>
    </div>
  );
}

// ------------------------------------------------------------------ log

const STATUS_TONE: Record<string, Tone> = { SENT: 'green', FAILED: 'red', QUEUED: 'amber', SENDING: 'amber', SKIPPED: 'gray' };
const DELIVERY_TONE: Record<string, Tone> = { read: 'green', delivered: 'blue', sent: 'gray', failed: 'red' };
const CHANNEL_TONE: Record<string, Tone> = { WHATSAPP: 'green', SMS: 'blue', EMAIL: 'violet' };

function MessageLog() {
  const [days, setDays] = useState(7);
  const [f, setF] = useState({ channel: '', status: '', deliveryStatus: '', q: '' });
  const [q, setQ] = useState('');
  const [page, setPage] = useState(1);
  const [open, setOpen] = useState<LogRow | null>(null);
  const { data: summary } = useApi<Summary>('/notifications/logs/summary', { days });
  const query = {
    page,
    pageSize: 30,
    ...(f.channel ? { channel: f.channel } : {}),
    ...(f.status ? { status: f.status } : {}),
    ...(f.deliveryStatus ? { deliveryStatus: f.deliveryStatus } : {}),
    ...(f.q ? { q: f.q } : {}),
  };
  const { data, error } = useApi<Paged<LogRow>>('/notifications/logs', query);
  const set = (patch: Partial<typeof f>) => {
    setF({ ...f, ...patch });
    setPage(1);
  };

  const ch = summary?.channels ?? {};
  const wa = ch.WHATSAPP;

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between gap-3">
        <p className="text-sm text-slate-500">Totals for the last {days} days</p>
        <Select value={days} onChange={(e) => setDays(Number(e.target.value))} className="w-36">
          {[1, 7, 30, 90].map((d) => (
            <option key={d} value={d}>{d === 1 ? 'Last 24 hours' : `Last ${d} days`}</option>
          ))}
        </Select>
      </div>
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <Stat label="WhatsApp sent" value={num(wa?.sent ?? 0)} sub={wa ? `${num(wa.failed)} failed · ${num(wa.queued)} waiting` : undefined} tone={wa?.failed ? 'amber' : 'default'} />
        <Stat
          label="WhatsApp delivered"
          value={pct(wa?.delivered ?? 0, wa?.sent ?? 0)}
          sub={wa ? `${num(wa.delivered)} delivered · ${num(wa.read)} read${wa.deliveryFailed ? ` · ${num(wa.deliveryFailed)} not delivered` : ''}` : undefined}
          tone={wa?.deliveryFailed ? 'amber' : 'green'}
        />
        <Stat label="SMS sent" value={num(ch.SMS?.sent ?? 0)} sub={ch.SMS ? `${num(ch.SMS.failed)} failed` : undefined} />
        <Stat label="Emails sent" value={num(ch.EMAIL?.sent ?? 0)} sub={ch.EMAIL ? `${num(ch.EMAIL.failed)} failed` : undefined} />
      </div>

      <Card padded={false} title="Messages" subtitle="Newest first. Login codes are logged without the code.">
        <form
          className="grid grid-cols-2 gap-3 border-b border-slate-100 p-4 md:grid-cols-[1fr_1fr_1fr_2fr_auto]"
          onSubmit={(e) => {
            e.preventDefault();
            set({ q: q.trim() });
          }}
        >
          <Select value={f.channel} onChange={(e) => set({ channel: e.target.value })} aria-label="Channel">
            <option value="">All channels</option>
            <option value="WHATSAPP">WhatsApp</option>
            <option value="SMS">SMS</option>
            <option value="EMAIL">Email</option>
          </Select>
          <Select value={f.status} onChange={(e) => set({ status: e.target.value })} aria-label="Status">
            <option value="">Any status</option>
            <option value="SENT">Sent</option>
            <option value="FAILED">Failed</option>
            <option value="QUEUED">Waiting / retrying</option>
          </Select>
          <Select value={f.deliveryStatus} onChange={(e) => set({ deliveryStatus: e.target.value })} aria-label="WhatsApp delivery">
            <option value="">Any delivery</option>
            <option value="read">Read</option>
            <option value="delivered">Delivered</option>
            <option value="sent">Sent, not delivered yet</option>
            <option value="failed">Not delivered</option>
            <option value="none">No receipt</option>
          </Select>
          <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Number, email or template (e.g. referral_code)" />
          <Button type="submit" variant="secondary">Search</Button>
        </form>
        {error ? (
          <div className="p-4"><Alert tone="error">{(error as Error).message}</Alert></div>
        ) : !data ? (
          <PageLoader />
        ) : data.items.length === 0 ? (
          <EmptyState title="No messages match" />
        ) : (
          <>
            <Table>
              <thead>
                <tr>
                  <Th>Time</Th>
                  <Th>Channel</Th>
                  <Th>To</Th>
                  <Th>Message</Th>
                  <Th>Status</Th>
                  <Th>Delivery</Th>
                </tr>
              </thead>
              <tbody>
                {data.items.map((r) => (
                  <tr key={r.id} className="cursor-pointer hover:bg-slate-50" onClick={() => setOpen(r)}>
                    <Td className="whitespace-nowrap text-xs text-slate-600">{dateTime(r.createdAt)}</Td>
                    <Td><Badge tone={CHANNEL_TONE[r.channel] ?? 'gray'}>{r.channel === 'WHATSAPP' ? 'WhatsApp' : r.channel === 'EMAIL' ? 'Email' : r.channel}</Badge></Td>
                    <Td className="font-mono text-xs">{r.recipient}</Td>
                    <Td className="max-w-sm">
                      <span className="font-mono text-xs text-slate-500">{r.templateKey}</span>
                      <span className="block truncate text-xs text-slate-700">{r.subject ?? r.body}</span>
                    </Td>
                    <Td>
                      <Badge tone={STATUS_TONE[r.status] ?? 'gray'}>{r.status.toLowerCase()}</Badge>
                      {r.attempts > 1 && <span className="ml-1 text-xs text-slate-400">×{r.attempts}</span>}
                    </Td>
                    <Td>
                      {r.deliveryStatus ? <Badge tone={DELIVERY_TONE[r.deliveryStatus] ?? 'gray'}>{r.deliveryStatus}</Badge> : <span className="text-xs text-slate-400">—</span>}
                    </Td>
                  </tr>
                ))}
              </tbody>
            </Table>
            <Pagination page={data.page} totalPages={data.totalPages} total={data.total} onPage={setPage} />
          </>
        )}
      </Card>

      <Modal open={!!open} onClose={() => setOpen(null)} title={open ? `${open.templateKey} · ${open.channel}` : ''} size="lg">
        {open && (
          <div className="space-y-4 text-sm">
            <div className="grid grid-cols-2 gap-x-6 gap-y-1">
              <Row label="To"><span className="font-mono text-xs">{open.recipient}</span></Row>
              <Row label="Provider">{open.provider ?? '—'}</Row>
              <Row label="Created">{dateTime(open.createdAt)}</Row>
              <Row label="Sent">{open.sentAt ? dateTime(open.sentAt) : '—'}</Row>
              <Row label="Delivered">{open.deliveredAt ? dateTime(open.deliveredAt) : '—'}</Row>
              <Row label="Read">{open.readAt ? dateTime(open.readAt) : '—'}</Row>
              <Row label="Attempts">{open.attempts}</Row>
              <Row label="Status">{open.status.toLowerCase()}{open.deliveryStatus ? ` · ${open.deliveryStatus}` : ''}</Row>
            </div>
            {(open.error || open.deliveryError) && (
              <Alert tone="error" title="Error">{open.deliveryError ?? open.error}</Alert>
            )}
            {open.subject && <p className="font-semibold">{open.subject}</p>}
            <pre className="whitespace-pre-wrap rounded-lg bg-slate-50 p-3 font-sans text-sm text-slate-700">{open.body}</pre>
          </div>
        )}
      </Modal>
    </div>
  );
}
