'use client';
import { useEffect, useMemo, useState } from 'react';
import { apiGet, apiPost, apiPut, dateTime, relative } from '@aci/web-shared';
import { useApi } from '@aci/web-shared/hooks';
import { Alert, Badge, Button, Card, Field, Input, PageLoader, Stat, Textarea, useToast } from '@aci/web-shared/ui';
import { num } from './wa-shared';

interface Interactive {
  type: 'list' | 'button';
  header?: { text: string };
  body: { text: string };
  footer?: { text: string };
  action: { button?: string; sections?: { rows: { id: string; title: string; description: string }[] }[]; buttons?: { reply: { id: string; title: string } }[] };
}
type Reply = { interactive: Interactive; text?: undefined } | { text: string; interactive?: undefined };
interface BotField {
  key: string;
  label: string;
  group: string;
  max: number;
  multiline?: boolean;
  help?: string;
}
interface BotData {
  enabled: boolean;
  texts: Record<string, string>;
  saved: Record<string, string>;
  defaults: Record<string, string>;
  fields: BotField[];
  commands: { name: string; description: string }[];
  pushedAt: string | null;
  updatedByName: string | null;
  updatedAt: string | null;
  provider: string;
  onMeta: boolean;
  previews: Record<string, Reply>;
  stats: { replies: number; chats: number; handovers: number; waiting: number };
}
interface Components {
  onMeta: { enable_welcome_message?: boolean; prompts?: string[]; commands?: { command_name: string; command_description: string }[] } | null;
  ours: { enable_welcome_message: boolean; prompts: string[]; commands: { command_name: string; command_description: string }[] };
}

const PREVIEWS: [string, string][] = [
  ['welcome', 'Welcome and topics'],
  ['how', 'How it works'],
  ['open', 'Open scholarships (live)'],
  ['openNone', 'Open scholarships (none open)'],
  ['register', 'Register free'],
  ['fees', 'Fees & membership'],
  ['docs', 'Documents needed'],
  ['status', 'My application'],
  ['handoverOpen', 'Talk to our team (in hours)'],
  ['handoverClosed', 'Talk to our team (after hours)'],
  ['fallback', 'Not understood'],
  ['stop', 'Reply to STOP'],
  ['start', 'Reply to START'],
];

function Rich({ text }: { text: string }) {
  const parts = text.split(/(\*[^*\n]+\*)/g);
  return <p className="whitespace-pre-line break-words">{parts.map((x, i) => (x.startsWith('*') && x.endsWith('*') && x.length > 2 ? <strong key={i}>{x.slice(1, -1)}</strong> : x))}</p>;
}

/** One auto-reply as WhatsApp shows it. */
export function BotBubble({ reply }: { reply: Reply }) {
  const m = reply.interactive;
  return (
    <div className="rounded-xl bg-[#e7ddd3] p-3">
      <div className="max-w-sm rounded-lg rounded-tl-none bg-white p-3 text-sm text-slate-800 shadow-sm">
        {m?.header && <p className="mb-1.5 font-bold">{m.header.text}</p>}
        <Rich text={m ? m.body.text : reply.text!} />
        {m?.footer && <p className="mt-2 text-xs text-slate-400">{m.footer.text}</p>}
        {m?.type === 'list' && <p className="mt-2 border-t border-slate-100 pt-2 text-center font-semibold text-sky-600">☰ {m.action.button}</p>}
        {m?.type === 'button' &&
          m.action.buttons?.map((b) => (
            <p key={b.reply.id} className="mt-2 border-t border-slate-100 pt-2 text-center font-semibold text-sky-600">
              {b.reply.title}
            </p>
          ))}
      </div>
      {m?.type === 'list' && (
        <ol className="mt-2 max-w-sm space-y-1 rounded-lg bg-white/80 p-2 text-xs text-slate-700">
          {m.action.sections?.[0]?.rows.map((r, i) => (
            <li key={r.id}>
              <span className="font-semibold">
                {i + 1}. {r.title}
              </span>
              <span className="block text-slate-500">{r.description}</span>
            </li>
          ))}
        </ol>
      )}
    </div>
  );
}

/**
 * Admin → WhatsApp → Auto-reply: the menu that answers people who write to our WhatsApp number, hands them to the
 * team on request, and the ice breakers Meta shows before the first message. Super admins only (like the whole page).
 */
export function AutoReply() {
  const toast = useToast();
  const { data, error, mutate } = useApi<BotData>('/notifications/whatsapp/bot');
  const [draft, setDraft] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);
  const [pushing, setPushing] = useState(false);
  const [preview, setPreview] = useState('welcome');
  const [tryText, setTryText] = useState('');
  const [tried, setTried] = useState<{ action: { kind: string; topic?: string; reason?: string }; reply: Reply | null } | null>(null);
  const [components, setComponents] = useState<Components | null>(null);

  useEffect(() => {
    if (data) setDraft(data.texts);
  }, [data]);

  const dirty = useMemo(() => !!data && Object.keys(draft).some((k) => (draft[k] ?? '') !== (data.texts[k] ?? '')), [draft, data]);

  if (error) return <Alert tone="error" title="Could not load the auto-reply">{(error as Error).message}</Alert>;
  if (!data) return <PageLoader label="Loading the auto-reply…" />;

  const groups = [...new Set(data.fields.map((f) => f.group))];
  const iceChanged = [1, 2, 3, 4].some((n) => data.texts[`ice.${n}`] !== (draft[`ice.${n}`] ?? ''));

  const save = async (body: { enabled?: boolean; texts?: Record<string, string> }, done: string) => {
    setSaving(true);
    try {
      const r = await apiPut<BotData>('/notifications/whatsapp/bot', body);
      await mutate(r, { revalidate: false });
      toast.success(done);
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setSaving(false);
    }
  };

  const push = async () => {
    setPushing(true);
    try {
      const r = await apiPost<{ onMeta: Components['onMeta']; pushed: Components['ours'] }>('/notifications/whatsapp/bot/components');
      setComponents({ onMeta: r.onMeta, ours: r.pushed });
      await mutate();
      toast.success('Ice breakers and commands sent to WhatsApp');
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setPushing(false);
    }
  };

  const loadComponents = async () => {
    try {
      setComponents(await apiGet<Components>('/notifications/whatsapp/bot/components'));
    } catch (e) {
      toast.error((e as Error).message);
    }
  };

  const tryIt = async () => {
    if (!tryText.trim()) return;
    try {
      setTried(await apiPost('/notifications/whatsapp/bot/simulate', { text: tryText }));
    } catch (e) {
      toast.error((e as Error).message);
    }
  };

  const shown = data.previews[preview] ?? data.previews.welcome;

  return (
    <div className="space-y-6">
      <Card
        title="WhatsApp auto-reply"
        subtitle="Answers anyone who writes to our WhatsApp number with a menu of topics, and hands the chat to the team when they ask. It only replies to a message the person just sent, and stays quiet in chats staff are handling."
        actions={
          <Button variant={data.enabled ? 'secondary' : 'success'} loading={saving} onClick={() => save({ enabled: !data.enabled }, data.enabled ? 'Auto-reply switched off' : 'Auto-reply switched on')}>
            {data.enabled ? 'Switch off' : 'Switch on'}
          </Button>
        }
      >
        <div className="flex flex-wrap items-center gap-3 text-sm">
          {data.enabled ? (
            <Badge tone="green" dot>
              On
            </Badge>
          ) : (
            <Badge tone="gray" dot>
              Off
            </Badge>
          )}
          <span className="text-slate-500">
            Provider: {data.provider}
            {data.updatedAt && (
              <>
                {' '}
                · last changed {relative(data.updatedAt)}
                {data.updatedByName ? ` by ${data.updatedByName}` : ''}
              </>
            )}
          </span>
        </div>
        <ul className="mt-3 list-disc space-y-1 pl-5 text-sm text-slate-600">
          <li>&quot;Talk to our team&quot;, typing agent / help, a photo or document, or two questions the bot cannot answer: the chat gets the <strong>needs-reply</strong> tag in the WhatsApp inbox and the bot stops replying there.</li>
          <li>When staff reply or assign the chat, the bot stays quiet too. Resolving the chat gives it back to the bot.</li>
          <li>STOP / Stop promotions still opt the number out of broadcasts; the bot confirms it.</li>
        </ul>
      </Card>

      <div className="grid gap-4 sm:grid-cols-4">
        <Stat label="Auto-replies · 7 days" value={num(data.stats.replies)} />
        <Stat label="Chats answered · 7 days" value={num(data.stats.chats)} />
        <Stat label="Handed to the team · 7 days" value={num(data.stats.handovers)} />
        <Stat label="Waiting for a reply now" value={num(data.stats.waiting)} tone={data.stats.waiting ? 'amber' : 'default'} sub="Inbox, tag needs-reply" />
      </div>

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_380px]">
        <div className="space-y-6">
          {groups.map((g) => (
            <Card key={g} title={g === 'Ice breakers' ? 'Ice breakers (shown before the first message)' : g}>
              <div className="space-y-4">
                {data.fields
                  .filter((f) => f.group === g)
                  .map((f) => {
                    const v = draft[f.key] ?? '';
                    const over = v.length > f.max;
                    const changed = v !== data.defaults[f.key];
                    return (
                      <Field
                        key={f.key}
                        label={
                          <span className="flex items-center justify-between gap-2">
                            <span>{f.label}</span>
                            <span className="flex items-center gap-2 text-xs font-normal">
                              <span className={over ? 'text-red-600' : 'text-slate-400'}>
                                {v.length}/{f.max}
                              </span>
                              {changed && (
                                <button type="button" className="text-sky-600 hover:underline" onClick={() => setDraft((d) => ({ ...d, [f.key]: data.defaults[f.key] }))}>
                                  Reset
                                </button>
                              )}
                            </span>
                          </span>
                        }
                        hint={f.help}
                        error={over ? `At most ${f.max} characters` : null}
                      >
                        {f.multiline ? (
                          <Textarea rows={Math.min(12, Math.max(3, v.split('\n').length + 1))} value={v} onChange={(e) => setDraft((d) => ({ ...d, [f.key]: e.target.value }))} />
                        ) : (
                          <Input value={v} onChange={(e) => setDraft((d) => ({ ...d, [f.key]: e.target.value }))} />
                        )}
                      </Field>
                    );
                  })}
                {g === 'Ice breakers' && (
                  <div className="space-y-3 border-t border-slate-100 pt-4 text-sm">
                    <p className="text-slate-600">
                      Meta shows these as tappable questions when someone opens a chat with us for the first time, with the commands{' '}
                      {data.commands.map((c) => `/${c.name}`).join(', ')}. Save your changes, then send them to WhatsApp.
                    </p>
                    <div className="flex flex-wrap items-center gap-2">
                      <Button size="sm" loading={pushing} disabled={!data.onMeta || dirty} onClick={push}>
                        Push to WhatsApp
                      </Button>
                      <Button size="sm" variant="secondary" disabled={!data.onMeta} onClick={loadComponents}>
                        Check what WhatsApp has
                      </Button>
                      <span className="text-xs text-slate-500">{data.pushedAt ? `Last pushed ${dateTime(data.pushedAt)}` : 'Never pushed from here'}</span>
                    </div>
                    {!data.onMeta && <Alert tone="warning">This server is not connected to Meta, so the ice breakers cannot be sent from here.</Alert>}
                    {dirty && iceChanged && <Alert tone="info">Save first; the push sends the saved texts.</Alert>}
                    {components && (
                      <div className="rounded-lg bg-slate-50 p-3 text-xs text-slate-700">
                        <p className="font-semibold">On WhatsApp now</p>
                        {components.onMeta ? (
                          <>
                            <p>Welcome event: {components.onMeta.enable_welcome_message ? 'on' : 'off'}</p>
                            <p>Ice breakers: {(components.onMeta.prompts ?? []).join(' · ') || 'none'}</p>
                            <p>Commands: {(components.onMeta.commands ?? []).map((c) => `/${c.command_name}`).join(', ') || 'none'}</p>
                          </>
                        ) : (
                          <p>Nothing set.</p>
                        )}
                      </div>
                    )}
                  </div>
                )}
              </div>
            </Card>
          ))}
          <div className="sticky bottom-4 flex justify-end gap-2 rounded-2xl bg-white/90 p-3 shadow-sm ring-1 ring-slate-200 backdrop-blur">
            <Button variant="ghost" disabled={!dirty || saving} onClick={() => setDraft(data.texts)}>
              Discard changes
            </Button>
            <Button loading={saving} disabled={!dirty || data.fields.some((f) => (draft[f.key] ?? '').length > f.max)} onClick={() => save({ texts: draft }, 'Auto-reply texts saved')}>
              Save texts
            </Button>
          </div>
        </div>

        <div className="space-y-6 lg:sticky lg:top-4 lg:max-h-[calc(100vh-2rem)] lg:self-start lg:overflow-y-auto">
          <Card title="Preview" subtitle={dirty ? 'Shows the saved texts. Save to preview your changes.' : 'As the person sees it (sample name Aarav).'}>
            <select className="mb-3 block w-full rounded-lg border-0 py-2 text-sm ring-1 ring-inset ring-slate-300" value={preview} onChange={(e) => setPreview(e.target.value)}>
              {PREVIEWS.filter(([k]) => data.previews[k]).map(([k, l]) => (
                <option key={k} value={k}>
                  {l}
                </option>
              ))}
            </select>
            <BotBubble reply={shown} />
          </Card>
          <Card title="Try it" subtitle="Type what someone might send. Nothing is sent.">
            <div className="flex gap-2">
              <Input value={tryText} placeholder="e.g. what are the fees?" onChange={(e) => setTryText(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && tryIt()} />
              <Button variant="secondary" onClick={tryIt}>
                Try
              </Button>
            </div>
            {tried && (
              <div className="mt-3 space-y-2">
                <p className="text-xs text-slate-500">
                  {tried.action.kind === 'answer'
                    ? `Answers: ${data.texts[`label.${tried.action.topic}`]}`
                    : tried.action.kind === 'handover'
                      ? `Hands the chat to the team (${tried.action.reason})`
                      : tried.action.kind === 'welcome'
                        ? 'Sends the welcome and topics'
                        : tried.action.kind === 'fallback'
                          ? 'Says sorry and shows the menu (a second time goes to the team)'
                          : tried.action.kind === 'opt'
                            ? 'Opt-out / opt-in'
                            : 'No reply'}
                </p>
                {tried.reply && <BotBubble reply={tried.reply} />}
              </div>
            )}
          </Card>
        </div>
      </div>
    </div>
  );
}
