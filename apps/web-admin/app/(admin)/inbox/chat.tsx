'use client';
import { Fragment, useEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react';
import clsx from 'clsx';
import { ArrowLeft, Bot, Globe, Lock, MessageSquareText, NotebookPen, Reply, Send, X, Zap } from 'lucide-react';
import { apiPost, dateTime } from '@aci/web-shared';
import { useAuth } from '@aci/web-shared/auth';
import { useApi } from '@aci/web-shared/hooks';
import { Alert, Badge, Button, Field, Input, Modal, Select, Spinner, Textarea, useToast } from '@aci/web-shared/ui';
import type { CTemplate } from '../whatsapp/wa-shared';
import {
  bubbleTime,
  dayLabel,
  displayName,
  MediaPreview,
  newestMessage,
  prettyPhone,
  STATUS,
  Ticks,
  type ConversationDetail,
  type Message,
  type QuickReply,
  type TimelineItem,
} from './inbox-shared';

const firstName = (c: ConversationDetail) => (c.profileName ?? '').trim().split(/\s+/)[0] || '';
const fillQuick = (body: string, c: ConversationDetail) => body.replace(/\{\{\s*(first_)?name\s*\}\}/gi, firstName(c) || 'there');

export function ChatPane({ conv, onBack, onChanged }: { conv: ConversationDetail; onBack: () => void; onChanged: () => void }) {
  const toast = useToast();
  const { user } = useAuth();
  const { data: tl, mutate } = useApi<{ items: TimelineItem[]; truncated: boolean }>(`/notifications/whatsapp/inbox/${conv.id}/timeline`, undefined, { refreshInterval: 4000 });
  const { data: quick } = useApi<QuickReply[]>('/notifications/whatsapp/inbox/quick-replies');
  const [mode, setMode] = useState<'reply' | 'note'>('reply');
  const [text, setText] = useState('');
  const [replyTo, setReplyTo] = useState<Message | null>(null);
  const [sending, setSending] = useState(false);
  const [templateOpen, setTemplateOpen] = useState(false);
  const [quickOpen, setQuickOpen] = useState(false);
  const scroller = useRef<HTMLDivElement>(null);
  const box = useRef<HTMLTextAreaElement>(null);
  const lastCount = useRef(0);

  // Reset the composer when switching chats
  useEffect(() => {
    setText('');
    setReplyTo(null);
    setMode('reply');
    lastCount.current = 0;
  }, [conv.id]);

  // Keep the newest message in view when new ones arrive
  useEffect(() => {
    const n = tl?.items.length ?? 0;
    if (n !== lastCount.current && scroller.current) scroller.current.scrollTop = scroller.current.scrollHeight;
    lastCount.current = n;
  }, [tl?.items.length]);

  const newest = newestMessage(tl?.items)?.id;
  // This person has read what is on screen
  useEffect(() => {
    if (conv.unreadCount > 0 && newest) void apiPost(`/notifications/whatsapp/inbox/${conv.id}/seen`, { messageId: newest }).then(onChanged).catch(() => null);
  }, [conv.id, conv.unreadCount, newest, onChanged]);

  // The same message sent again after a lost connection keeps its id, so the person gets it once
  const sendId = useRef({ body: '', id: '' });
  const colleague = conv.assigneeId && conv.assigneeId !== user?.id ? (conv.assigneeName ?? 'A colleague') : null;
  const [taking, setTaking] = useState(false);
  const takeOver = async () => {
    setTaking(true);
    try {
      await apiPost(`/notifications/whatsapp/inbox/${conv.id}/assign`, { assigneeId: user!.id });
      await mutate();
      onChanged();
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setTaking(false);
    }
  };

  const byWamid = useMemo(() => {
    const m = new Map<string, Message>();
    for (const i of tl?.items ?? []) if (i.type === 'message' && i.providerMessageId) m.set(i.providerMessageId, i);
    return m;
  }, [tl]);

  const slash = mode === 'reply' && text.startsWith('/') && !text.includes(' ') ? text.slice(1).toLowerCase() : null;
  const suggestions = slash !== null ? (quick ?? []).filter((q) => q.shortcut.startsWith(slash) || q.title.toLowerCase().includes(slash)).slice(0, 6) : [];
  const canReply = conv.windowOpen;

  const [botBusy, setBotBusy] = useState(false);
  const setBot = async (on: boolean) => {
    setBotBusy(true);
    try {
      await apiPost(`/notifications/whatsapp/inbox/${conv.id}/bot`, { on });
      await mutate();
      onChanged();
      toast.success(on ? 'The auto-reply answers this chat again' : 'Auto-reply paused in this chat');
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setBotBusy(false);
    }
  };

  const send = async () => {
    const body = text.trim();
    if (!body || sending) return;
    setSending(true);
    try {
      if (mode === 'note') {
        await apiPost(`/notifications/whatsapp/inbox/${conv.id}/notes`, { body });
      } else {
        const key = `${conv.id}:${body}`;
        if (sendId.current.body !== key) sendId.current = { body: key, id: crypto.randomUUID() };
        const r = await apiPost<Message>(`/notifications/whatsapp/inbox/${conv.id}/reply`, { body, replyTo: replyTo?.id, clientId: sendId.current.id, seenId: newest });
        sendId.current = { body: '', id: '' };
        if (r.status === 'failed') toast.error(`WhatsApp did not accept the message: ${r.error ?? 'unknown error'}`);
      }
      setText('');
      setReplyTo(null);
      await mutate();
      onChanged();
    } catch (e) {
      toast.error((e as Error).message);
      await mutate();
      onChanged();
    } finally {
      setSending(false);
      box.current?.focus();
    }
  };

  const onKey = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
      e.preventDefault();
      if (suggestions.length) return pickQuick(suggestions[0]);
      void send();
    }
    if (e.key === 'Escape') setReplyTo(null);
  };

  const pickQuick = (q: QuickReply) => {
    setText(fillQuick(q.body, conv));
    setQuickOpen(false);
    setTimeout(() => box.current?.focus(), 0);
  };

  let lastDay = '';
  return (
    <section className="flex min-h-0 min-w-0 flex-1 flex-col bg-[#efeae2]" aria-label={`Chat with ${displayName(conv)}`}>
      {/* Header */}
      <header className="flex items-center gap-3 border-b border-slate-200 bg-[#f0f2f5] px-4 py-2.5">
        <button className="-ml-1 rounded p-1 text-slate-600 hover:bg-slate-200 lg:hidden" onClick={onBack} aria-label="Back to chats">
          <ArrowLeft className="size-5" />
        </button>
        <div className="min-w-0 flex-1">
          <p className="truncate font-semibold text-slate-900">{displayName(conv)}</p>
          <p className="truncate text-xs text-slate-500">
            {prettyPhone(conv.phone)}
            {conv.source === 'website' && (
              <span className="ml-2 inline-flex items-center gap-1 text-emerald-700">
                <Globe className="size-3" /> from the website
              </span>
            )}
          </p>
        </div>
        {conv.botEnabled &&
          (conv.botMode === 'BOT' ? (
            <Button size="sm" variant="ghost" icon={<Bot className="size-3.5" />} loading={botBusy} onClick={() => setBot(false)} title="The auto-reply menu is answering this chat. Pause it to answer yourself (replying also pauses it).">
              Auto-reply on · pause
            </Button>
          ) : (
            <Button size="sm" variant="ghost" icon={<Bot className="size-3.5" />} loading={botBusy} onClick={() => setBot(true)} title="Staff are handling this chat, so the auto-reply is quiet. Resolving the chat also hands it back.">
              Hand back to auto-reply
            </Button>
          ))}
        {conv.lastInboundAt ? <Badge tone={STATUS[conv.status].tone}>{STATUS[conv.status].label}</Badge> : <Badge tone="gray">No reply yet</Badge>}
      </header>

      {/* Messages */}
      <div ref={scroller} className="min-h-0 flex-1 space-y-1 overflow-y-auto px-3 py-4 sm:px-8">
        {!tl && (
          <div className="flex justify-center py-10">
            <Spinner />
          </div>
        )}
        {tl?.truncated && <p className="mb-3 text-center text-xs text-slate-500">Showing the latest 300 messages.</p>}
        {tl?.items.length === 0 && <p className="py-10 text-center text-sm text-slate-500">No messages yet. Start with an approved template.</p>}
        {tl?.items.map((i) => {
          const day = dayLabel(i.at);
          const sep = day !== lastDay;
          lastDay = day;
          return (
            <Fragment key={`${i.type}-${i.id}`}>
              {sep && (
                <div className="sticky top-0 z-10 flex justify-center py-2">
                  <span className="rounded-md bg-white/90 px-3 py-1 text-[11px] font-medium uppercase tracking-wide text-slate-500 shadow-sm">{day}</span>
                </div>
              )}
              <TimelineRow item={i} convId={conv.id} quoted={i.type === 'message' && i.replyToProviderId ? byWamid.get(i.replyToProviderId) : undefined} onReply={setReplyTo} />
            </Fragment>
          );
        })}
      </div>

      {/* Composer */}
      <footer className="border-t border-slate-200 bg-[#f0f2f5] px-3 py-2.5">
        <div className="mb-2 flex items-center gap-1">
          <button
            onClick={() => setMode('reply')}
            className={clsx('rounded-full px-3 py-1 text-xs font-semibold', mode === 'reply' ? 'bg-emerald-600 text-white' : 'text-slate-600 hover:bg-slate-200')}
          >
            Reply on WhatsApp
          </button>
          <button
            onClick={() => setMode('note')}
            className={clsx('inline-flex items-center gap-1 rounded-full px-3 py-1 text-xs font-semibold', mode === 'note' ? 'bg-amber-400 text-amber-950' : 'text-slate-600 hover:bg-slate-200')}
          >
            <NotebookPen className="size-3.5" /> Internal note
          </button>
          <span className="flex-1" />
          {mode === 'reply' && (
            <>
              <Button size="sm" variant="ghost" icon={<Zap className="size-3.5" />} onClick={() => setQuickOpen(true)}>
                Quick replies
              </Button>
              <Button size="sm" variant="ghost" icon={<MessageSquareText className="size-3.5" />} onClick={() => setTemplateOpen(true)}>
                Template
              </Button>
            </>
          )}
        </div>

        {mode === 'reply' && colleague ? (
          <div className="flex flex-wrap items-center gap-3 rounded-lg bg-white px-3 py-3 text-sm text-slate-700 ring-1 ring-slate-200">
            <Lock className="size-4 text-slate-500" />
            <span className="flex-1">{colleague} is answering this chat.</span>
            <Button size="sm" loading={taking} onClick={() => void takeOver()}>
              Take over
            </Button>
          </div>
        ) : mode === 'reply' && !canReply ? (
          <div className="flex flex-wrap items-center gap-3 rounded-lg bg-white px-3 py-3 text-sm text-slate-700 ring-1 ring-slate-200">
            <Lock className="size-4 text-slate-500" />
            <span className="flex-1">
              {conv.lastInboundAt
                ? 'More than 24 hours since their last message. WhatsApp only allows an approved template until they write again.'
                : 'They have not written to us yet. WhatsApp only allows an approved template to start the chat.'}
            </span>
            <Button size="sm" onClick={() => setTemplateOpen(true)}>
              Send a template
            </Button>
          </div>
        ) : (
          <>
            {replyTo && mode === 'reply' && (
              <div className="mb-2 flex items-start gap-2 rounded-lg border-l-4 border-emerald-600 bg-white px-3 py-2 text-xs text-slate-600">
                <Reply className="mt-0.5 size-3.5" />
                <p className="line-clamp-2 flex-1">{replyTo.body}</p>
                <button onClick={() => setReplyTo(null)} aria-label="Cancel reply">
                  <X className="size-3.5" />
                </button>
              </div>
            )}
            {suggestions.length > 0 && (
              <ul className="mb-2 overflow-hidden rounded-lg bg-white shadow ring-1 ring-slate-200" role="listbox" aria-label="Quick replies">
                {suggestions.map((q) => (
                  <li key={q.id}>
                    <button className="block w-full px-3 py-2 text-left text-sm hover:bg-emerald-50" onClick={() => pickQuick(q)}>
                      <span className="font-mono text-xs text-emerald-700">/{q.shortcut}</span> <span className="font-semibold">{q.title}</span>
                      <span className="block truncate text-xs text-slate-500">{q.body}</span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
            <div className="flex items-end gap-2">
              <Textarea
                ref={box}
                rows={Math.min(6, Math.max(1, text.split('\n').length))}
                value={text}
                onChange={(e) => setText(e.target.value)}
                onKeyDown={onKey}
                maxLength={mode === 'note' ? 2000 : 4096}
                placeholder={mode === 'note' ? 'Note for the team (not sent to the athlete)…' : 'Type a message, or / for quick replies'}
                className={clsx('max-h-40 resize-none', mode === 'note' && '!bg-amber-50')}
                aria-label={mode === 'note' ? 'Internal note' : 'Message'}
              />
              <Button onClick={() => void send()} loading={sending} disabled={!text.trim()} className={clsx(mode === 'note' ? '!bg-amber-500 hover:!bg-amber-600' : '!bg-emerald-600 hover:!bg-emerald-700')} aria-label={mode === 'note' ? 'Save note' : 'Send'}>
                {!sending && (mode === 'note' ? <NotebookPen className="size-4" /> : <Send className="size-4" />)}
              </Button>
            </div>
            {mode === 'reply' && conv.windowClosesAt && <p className="mt-1 text-[11px] text-slate-500">Free replies allowed until {dateTime(conv.windowClosesAt)}. Enter sends, Shift+Enter for a new line.</p>}
          </>
        )}
      </footer>

      <TemplateModal seenId={newest} open={templateOpen} onClose={() => setTemplateOpen(false)} conv={conv} onSent={() => void mutate().then(onChanged)} />
      <Modal open={quickOpen} onClose={() => setQuickOpen(false)} title="Quick replies" size="lg">
        {!quick?.length ? (
          <p className="text-sm text-slate-500">No quick replies yet. Add them from “Quick replies” above the chat list.</p>
        ) : (
          <ul className="divide-y divide-slate-100">
            {quick.map((q) => (
              <li key={q.id}>
                <button className="block w-full px-1 py-2.5 text-left hover:bg-slate-50" onClick={() => pickQuick(q)}>
                  <span className="font-semibold">{q.title}</span> <span className="font-mono text-xs text-emerald-700">/{q.shortcut}</span>
                  <span className="mt-0.5 block whitespace-pre-line text-sm text-slate-600">{fillQuick(q.body, conv)}</span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </Modal>
    </section>
  );
}

function TimelineRow({ item, convId, quoted, onReply }: { item: TimelineItem; convId: string; quoted?: Message; onReply: (m: Message) => void }) {
  if (item.type === 'event') {
    if (item.kind === 'note')
      return (
        <div className="flex justify-center py-1">
          <div className="max-w-[80%] rounded-lg bg-amber-100 px-3 py-2 text-sm text-amber-950 shadow-sm ring-1 ring-amber-200">
            <p className="mb-0.5 flex items-center gap-1 text-[11px] font-semibold uppercase tracking-wide text-amber-800">
              <NotebookPen className="size-3" /> Note · {item.actorName ?? 'Staff'} · {bubbleTime(item.at)}
            </p>
            <p className="whitespace-pre-wrap break-words">{item.body}</p>
          </div>
        </div>
      );
    if (item.kind === 'handover')
      return (
        <div className="flex justify-center py-1">
          <span className="inline-flex items-center gap-1 rounded-md bg-rose-50 px-2.5 py-1 text-[11px] font-semibold text-rose-800 ring-1 ring-rose-200">
            <Bot className="size-3" /> {item.body} · {bubbleTime(item.at)}
          </span>
        </div>
      );
    return (
      <div className="flex justify-center py-0.5">
        <span className="rounded-md bg-white/70 px-2.5 py-0.5 text-[11px] text-slate-500">
          {item.body}
          {item.actorName ? ` · ${item.actorName}` : ''} · {bubbleTime(item.at)}
        </span>
      </div>
    );
  }

  if (item.type === 'system')
    return (
      <div className="flex justify-end py-0.5">
        <div className="max-w-[75%] rounded-lg bg-[#e7f3ef] px-3 py-2 text-sm text-slate-700 shadow-sm ring-1 ring-emerald-100">
          <p className="mb-1 flex items-center gap-1 text-[11px] font-semibold uppercase tracking-wide text-emerald-800">
            <Bot className="size-3" /> {item.campaignId ? 'Broadcast' : item.automationId ? 'Automation' : 'Platform notification'} · {item.subject ?? item.templateKey}
          </p>
          <p className="whitespace-pre-wrap break-words">{item.body}</p>
          <p className="mt-1 flex items-center justify-end gap-1 text-[11px] text-slate-500">
            {bubbleTime(item.at)} <Ticks status={item.status === 'FAILED' ? 'failed' : item.deliveryStatus ?? (item.status === 'SENT' ? 'sent' : null)} error={item.deliveryError} />
          </p>
        </div>
      </div>
    );

  const m = item;
  const out = m.direction === 'OUT';
  return (
    <div className={clsx('group flex py-0.5', out ? 'justify-end' : 'justify-start')}>
      <div
        className={clsx(
          'relative max-w-[75%] rounded-lg px-2.5 py-1.5 text-sm shadow-sm',
          out ? (m.auto ? 'bg-[#e8f4fb] text-slate-900 ring-1 ring-sky-100' : 'bg-[#d9fdd3] text-slate-900') : 'bg-white text-slate-900',
          m.status === 'failed' && 'ring-1 ring-red-300',
        )}
      >
        {m.auto && (
          <p className="mb-0.5 flex items-center gap-1 text-[11px] font-semibold uppercase tracking-wide text-sky-800">
            <Bot className="size-3" /> Auto-reply
          </p>
        )}
        {quoted && (
          <div className="mb-1 rounded border-l-4 border-emerald-600 bg-black/5 px-2 py-1 text-xs text-slate-600">
            <p className="font-semibold text-emerald-700">{quoted.direction === 'OUT' ? 'You' : 'Them'}</p>
            <p className="line-clamp-2">{quoted.body}</p>
          </div>
        )}
        {m.templateName && <p className="mb-0.5 text-[11px] font-semibold uppercase tracking-wide text-emerald-800">Template · {m.templateName}</p>}
        {m.mediaId && (
          <div className="mb-1">
            <MediaPreview conversationId={convId} m={m} />
          </div>
        )}
        {(!m.mediaId || m.body !== 'Photo') && (
          <p className={clsx('whitespace-pre-wrap break-words', m.kind === 'reaction' && 'italic text-slate-500')}>
            {m.auto ? m.body.split(/(\*[^*\n]+\*)/g).map((x, i) => (x.length > 2 && x.startsWith('*') && x.endsWith('*') ? <strong key={i}>{x.slice(1, -1)}</strong> : x)) : m.body}
          </p>
        )}
        <p className="mt-0.5 flex items-center justify-end gap-1 text-[11px] text-slate-500">
          {out && m.sentByName && !m.auto && <span className="mr-1">{m.sentByName}</span>}
          {bubbleTime(m.at)}
          {out && <Ticks status={m.status} error={m.error} />}
        </p>
        {m.status === 'failed' && <p className="mt-1 text-xs text-red-700">Not delivered: {m.error ?? 'unknown error'}</p>}
        {!out && m.kind !== 'reaction' && (
          <button
            onClick={() => onReply(m)}
            className="absolute -right-8 top-1 hidden rounded-full bg-white p-1 text-slate-500 shadow group-hover:block"
            aria-label="Reply to this message"
          >
            <Reply className="size-3.5" />
          </button>
        )}
      </div>
    </div>
  );
}

// ------------------------------------------------------------------ templates

function TemplateModal({ open, onClose, conv, seenId, onSent }: { open: boolean; onClose: () => void; conv: ConversationDetail; seenId?: string; onSent: () => void }) {
  const sendId = useRef('');
  useEffect(() => {
    if (open) sendId.current = crypto.randomUUID();
  }, [open]);
  const toast = useToast();
  const { data, error } = useApi<{ items: CTemplate[]; error: string | null; connected: boolean }>(open ? '/notifications/whatsapp/inbox/templates' : null);
  const [name, setName] = useState('');
  const [body, setBody] = useState<string[]>([]);
  const [header, setHeader] = useState('');
  const [headerLink, setHeaderLink] = useState('');
  const [buttons, setButtons] = useState<Record<number, string>>({});
  const [busy, setBusy] = useState(false);
  const items = (data?.items ?? []).filter((t) => !(conv.optedOut && t.category === 'MARKETING'));
  const t = items.find((x) => x.name === name);

  const choose = (n: string) => {
    setName(n);
    const tt = items.find((x) => x.name === n);
    setBody((tt?.bodyParams ?? []).map((_, i) => (i === 0 ? firstName(conv) : '')));
    setHeader('');
    setHeaderLink('');
    setButtons({});
  };

  const fill = (text: string, keys: string[], values: string[]) => text.replace(/\{\{\s*([\w]+)\s*\}\}/g, (m, k: string) => values[keys.indexOf(k)] || m);
  const previewText = t ? [t.header?.format === 'TEXT' && t.header.text ? fill(t.header.text, t.header.params, [header]) : null, fill(t.body, t.bodyParams, body), t.footer].filter(Boolean).join('\n\n') : '';

  const send = async () => {
    if (!t) return;
    setBusy(true);
    try {
      const r = await apiPost<Message>(`/notifications/whatsapp/inbox/${conv.id}/template`, {
        templateName: t.name,
        clientId: sendId.current,
        seenId,
        body,
        header: header || undefined,
        headerLink: headerLink || undefined,
        buttons: t.buttons.filter((b) => b.dynamic).map((b) => ({ index: b.index, value: buttons[b.index] ?? '' })),
      });
      if (r.status === 'failed') toast.error(`WhatsApp did not accept the template: ${r.error ?? 'unknown error'}`);
      else toast.success('Template sent');
      onSent();
      onClose();
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Send an approved template"
      size="lg"
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button onClick={() => void send()} loading={busy} disabled={!t}>
            Send template
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        <p className="text-sm text-slate-600">WhatsApp lets a business write first, or after 24 hours of silence, only with a template Meta has approved.</p>
        {error && <Alert tone="error">{(error as Error).message}</Alert>}
        {data?.error && <Alert tone="warning">Could not refresh templates from Meta: {data.error}</Alert>}
        {data && !data.connected && <Alert tone="info">The server is not connected to Meta: these are local samples and are only written to the service log.</Alert>}
        {conv.optedOut && <Alert tone="warning">This number opted out of marketing messages, so only utility templates are listed.</Alert>}
        <Field label="Template">
          <Select value={name} onChange={(e) => choose(e.target.value)}>
            <option value="">Choose…</option>
            {items.map((x) => (
              <option key={x.name} value={x.name}>
                {x.name} ({x.category.toLowerCase()})
              </option>
            ))}
          </Select>
        </Field>
        {t && (
          <>
            {t.header?.format === 'TEXT' && t.header.params.length > 0 && (
              <Field label="Header variable">
                <Input value={header} onChange={(e) => setHeader(e.target.value)} maxLength={60} />
              </Field>
            )}
            {t.header && ['IMAGE', 'VIDEO', 'DOCUMENT'].includes(t.header.format) && (
              <Field label={`${t.header.format.toLowerCase()} link (public https)`}>
                <Input value={headerLink} onChange={(e) => setHeaderLink(e.target.value)} placeholder="https://…" />
              </Field>
            )}
            {t.bodyParams.map((p, i) => (
              <Field key={p} label={`Variable {{${p}}}`}>
                <Input value={body[i] ?? ''} onChange={(e) => setBody((b) => b.map((v, j) => (j === i ? e.target.value : v)))} maxLength={900} />
              </Field>
            ))}
            {t.buttons
              .filter((b) => b.dynamic)
              .map((b) => (
                <Field key={b.index} label={`"${b.text}" button`} hint={b.url ? `Link: ${b.url}` : undefined}>
                  <Input value={buttons[b.index] ?? ''} onChange={(e) => setButtons((x) => ({ ...x, [b.index]: e.target.value }))} placeholder={b.type === 'COPY_CODE' ? 'Code' : 'end of the link'} />
                </Field>
              ))}
            <div>
              <p className="mb-1 text-xs font-semibold uppercase tracking-wide text-slate-500">Preview</p>
              <div className="rounded-lg bg-[#efeae2] p-3">
                <div className="ml-auto max-w-[85%] whitespace-pre-wrap rounded-lg bg-[#d9fdd3] px-3 py-2 text-sm shadow-sm">{previewText}</div>
              </div>
            </div>
          </>
        )}
      </div>
    </Modal>
  );
}
