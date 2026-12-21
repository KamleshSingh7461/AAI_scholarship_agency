'use client';
import { Suspense, useCallback, useEffect, useState } from 'react';
import clsx from 'clsx';
import { useRouter, useSearchParams } from 'next/navigation';
import { Bot, Globe, MessageCirclePlus, Pencil, Search, Trash2, Zap } from 'lucide-react';
import { apiDelete, apiPost, apiPut } from '@aci/web-shared';
import { can } from '@aci/contracts';
import { useAuth } from '@aci/web-shared/auth';
import { useApi } from '@aci/web-shared/hooks';
import { Avatar, Badge, Button, EmptyState, Field, Input, Modal, PageLoader, Select, Spinner, Textarea, useToast } from '@aci/web-shared/ui';
import { ChatPane } from './chat';
import { SidePanel } from './side';
import { displayName, listTime, NEEDS_REPLY_TAG, STATUS, Ticks, type Conversation, type ConversationDetail, type Counts, type ListResponse, type QuickReply, type Staff } from './inbox-shared';

type StatusFilter = 'active' | 'NEW' | 'OPEN' | 'WAITING' | 'RESOLVED' | '';
const PAGE = 50;

export default function InboxPage() {
  return (
    <Suspense fallback={<PageLoader />}>
      <Inbox />
    </Suspense>
  );
}

function Inbox() {
  const { user } = useAuth();
  const router = useRouter();
  const params = useSearchParams();
  const selected = params.get('c');
  const [q, setQ] = useState('');
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState<StatusFilter>('');
  const [assignee, setAssignee] = useState('');
  const [tag, setTag] = useState('');
  const [unread, setUnread] = useState(false);
  const [pages, setPages] = useState(1);
  const [startOpen, setStartOpen] = useState(false);
  const [quickOpen, setQuickOpen] = useState(false);

  useEffect(() => {
    const t = setTimeout(() => setSearch(q.trim()), 300);
    return () => clearTimeout(t);
  }, [q]);
  useEffect(() => setPages(1), [search, status, assignee, tag, unread]);

  const allowed = can(user, 'inbox.use');
  const query = { q: search, status, assignee, tag, unread: unread || undefined, limit: PAGE * pages };
  const { data: list, mutate: reloadList, error } = useApi<ListResponse>(allowed ? '/notifications/whatsapp/inbox' : null, query, { refreshInterval: 5000, keepPreviousData: true });
  const { data: counts, mutate: reloadCounts } = useApi<Counts>(allowed ? '/notifications/whatsapp/inbox/counts' : null, undefined, { refreshInterval: 10000 });
  const { data: staff } = useApi<Staff[]>(allowed ? '/notifications/whatsapp/inbox/staff' : null);
  const { data: conv, mutate: reloadConv } = useApi<ConversationDetail>(allowed && selected ? `/notifications/whatsapp/inbox/${selected}` : null, undefined, { refreshInterval: 5000 });

  const refresh = useCallback(() => {
    void reloadList();
    void reloadCounts();
    void reloadConv();
  }, [reloadList, reloadCounts, reloadConv]);

  const open = (id: string | null) => router.replace(id ? `/inbox?c=${id}` : '/inbox', { scroll: false });

  if (user && !allowed) return <EmptyState title="Your role does not include the WhatsApp inbox" />;

  const rows = [...(list?.unread ?? []), ...(list?.items ?? [])];
  const statusTabs: { value: StatusFilter; label: string; count?: number }[] = [
    { value: '', label: 'All' },
    { value: 'active', label: 'Active' },
    { value: 'NEW', label: 'New', count: counts?.status.NEW },
    { value: 'OPEN', label: 'Open', count: counts?.status.OPEN },
    { value: 'WAITING', label: 'Waiting', count: counts?.status.WAITING },
    { value: 'RESOLVED', label: 'Resolved' },
  ];

  return (
    <div className="-mx-4 -my-6 flex h-[calc(100dvh-3.5rem)] overflow-hidden border-slate-200 bg-white sm:-mx-6 lg:-mx-10 lg:-my-9 lg:h-[100dvh]">
      {/* Chat list */}
      <section className={clsx('flex w-full min-w-0 flex-col border-r border-slate-200 lg:w-[23rem] lg:shrink-0', selected && 'hidden lg:flex')} aria-label="Chats">
        <header className="space-y-2.5 border-b border-slate-200 bg-[#f0f2f5] px-3 pb-3 pt-3">
          <div className="flex items-center gap-2">
            <h1 className="flex-1 text-lg font-bold text-slate-900">
              WhatsApp inbox
              {!!counts?.unread && <span className="ml-2 rounded-full bg-emerald-600 px-2 py-0.5 align-middle text-xs font-semibold text-white">{counts.unread}</span>}
            </h1>
            <Availability enabled={!!allowed} />
            {can(user, 'inbox.manage') && (
              <button className="rounded-full p-2 text-slate-600 hover:bg-slate-200" onClick={() => setQuickOpen(true)} title="Quick replies" aria-label="Manage quick replies">
                <Zap className="size-5" />
              </button>
            )}
            <button className="rounded-full p-2 text-slate-600 hover:bg-slate-200" onClick={() => setStartOpen(true)} title="New chat" aria-label="Start a new chat">
              <MessageCirclePlus className="size-5" />
            </button>
          </div>
          <label className="relative block">
            <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-slate-400" />
            <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search name, number or message" className="!pl-9" aria-label="Search chats" />
          </label>
          <div className="flex flex-wrap gap-1">
            {statusTabs.map((t) => (
              <button
                key={t.label}
                onClick={() => setStatus(t.value)}
                className={clsx('rounded-full px-2.5 py-1 text-xs font-semibold', status === t.value ? 'bg-emerald-100 text-emerald-800' : 'bg-white text-slate-600 hover:bg-slate-100')}
              >
                {t.label}
                {!!t.count && <span className="ml-1 text-[10px] opacity-70">{t.count}</span>}
              </button>
            ))}
            <button
              onClick={() => setUnread((u) => !u)}
              className={clsx('rounded-full px-2.5 py-1 text-xs font-semibold', unread ? 'bg-emerald-600 text-white' : 'bg-white text-slate-600 hover:bg-slate-100')}
              aria-pressed={unread}
            >
              Unread
            </button>
            <button
              onClick={() => setTag((t) => (t === NEEDS_REPLY_TAG ? '' : NEEDS_REPLY_TAG))}
              className={clsx('rounded-full px-2.5 py-1 text-xs font-semibold', tag === NEEDS_REPLY_TAG ? 'bg-rose-600 text-white' : 'bg-white text-slate-600 hover:bg-slate-100')}
              aria-pressed={tag === NEEDS_REPLY_TAG}
              title="Chats the auto-reply handed to the team"
            >
              Needs reply
              {!!counts?.needsReply && <span className="ml-1 text-[10px] opacity-80">{counts.needsReply}</span>}
            </button>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <Select value={assignee} onChange={(e) => setAssignee(e.target.value)} className="!py-1.5 !text-xs" aria-label="Filter by assignee">
              <option value="">Anyone</option>
              <option value="me">Mine{counts ? ` (${counts.mine})` : ''}</option>
              <option value="none">Unassigned{counts ? ` (${counts.unassigned})` : ''}</option>
              {(staff ?? [])
                .filter((s) => s.id !== user?.id)
                .map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.fullName ?? s.phone}
                  </option>
                ))}
            </Select>
            <Select value={tag} onChange={(e) => setTag(e.target.value)} className="!py-1.5 !text-xs" aria-label="Filter by tag">
              <option value="">Any tag</option>
              {(counts?.tags ?? []).map((t) => (
                <option key={t.value} value={t.value}>
                  {t.value} ({t.count})
                </option>
              ))}
            </Select>
          </div>
        </header>

        <div className="min-h-0 flex-1 overflow-y-auto">
          {error && <p className="p-4 text-sm text-red-700">{(error as Error).message}</p>}
          {!list && !error && (
            <div className="flex justify-center py-10">
              <Spinner />
            </div>
          )}
          {list && rows.length === 0 && (
            <div className="px-6 py-12 text-center text-sm text-slate-500">
              {search || tag || assignee || unread || status ? 'No chats match these filters.' : 'No open chats. Messages people send to the WhatsApp number appear here.'}
            </div>
          )}
          <ul>
            {rows.map((c) => (
              <ConversationRow key={c.id} c={c} active={c.id === selected} onClick={() => open(c.id)} />
            ))}
          </ul>
          {list && list.items.length < list.total && (
            <div className="p-3 text-center">
              <Button size="sm" variant="secondary" onClick={() => setPages((p) => p + 1)}>
                Load more ({list.total - list.items.length} more)
              </Button>
            </div>
          )}
        </div>
      </section>

      {/* Chat + details */}
      {selected ? (
        conv && conv.id === selected ? (
          <>
            <ChatPane conv={conv} onBack={() => open(null)} onChanged={refresh} />
            <SidePanel conv={conv} staff={staff ?? []} counts={counts} onChanged={refresh} />
          </>
        ) : (
          <div className="flex flex-1 items-center justify-center bg-[#efeae2]">
            <Spinner />
          </div>
        )
      ) : (
        <div className="hidden flex-1 flex-col items-center justify-center gap-2 bg-[#f0f2f5] text-center lg:flex">
          <p className="text-xl font-semibold text-slate-700">Alumni Connect India on WhatsApp</p>
          <p className="max-w-sm text-sm text-slate-500">Pick a chat to reply. Chats from the website’s “Talk to a person” button are tagged “website”.</p>
        </div>
      )}

      <StartChat open={startOpen} onClose={() => setStartOpen(false)} onStarted={(id) => (setStartOpen(false), refresh(), open(id))} />
      <QuickReplies open={quickOpen} onClose={() => setQuickOpen(false)} />
    </div>
  );
}

function ConversationRow({ c, active, onClick }: { c: Conversation; active: boolean; onClick: () => void }) {
  const unread = c.unreadCount > 0;
  return (
    <li>
      <button onClick={onClick} className={clsx('flex w-full items-start gap-3 border-b border-slate-100 px-3 py-3 text-left hover:bg-slate-50', active && '!bg-[#f0f2f5]')} aria-current={active ? 'true' : undefined}>
        <Avatar name={displayName(c)} size={44} />
        <div className="min-w-0 flex-1">
          <div className="flex items-baseline gap-2">
            <p className={clsx('flex-1 truncate text-[15px] text-slate-900', unread ? 'font-bold' : 'font-medium')}>{displayName(c)}</p>
            <span className={clsx('shrink-0 text-[11px]', unread ? 'font-semibold text-emerald-600' : 'text-slate-500')}>{listTime(c.lastMessageAt)}</span>
          </div>
          <div className="mt-0.5 flex items-center gap-1.5">
            {c.lastDirection === 'OUT' && <Ticks status="sent" />}
            <p className={clsx('flex-1 truncate text-sm', unread ? 'text-slate-800' : 'text-slate-500')}>{c.lastMessagePreview ?? 'No messages yet'}</p>
            {unread && <span className="grid min-w-5 place-items-center rounded-full bg-emerald-500 px-1.5 text-[11px] font-bold text-white">{c.unreadCount}</span>}
          </div>
          <div className="mt-1 flex flex-wrap items-center gap-1">
            {!c.lastInboundAt ? (
              <span className="text-[10px] font-semibold uppercase tracking-wide text-slate-400">Sent only · no reply yet</span>
            ) : c.status !== 'OPEN' && (
              <Badge tone={STATUS[c.status].tone} className="!px-1.5 !py-0 !text-[10px]">
                {STATUS[c.status].label}
              </Badge>
            )}
            {c.source === 'website' && <Globe className="size-3 text-emerald-600" aria-label="From the website" />}
            {c.tags.includes(NEEDS_REPLY_TAG) && c.status !== 'RESOLVED' && (
              <Badge tone="red" className="!px-1.5 !py-0 !text-[10px]">
                Needs reply
              </Badge>
            )}
            {c.botMode === 'BOT' && c.lastInboundAt && c.status !== 'RESOLVED' && <Bot className="size-3 text-sky-600" aria-label="The auto-reply is answering" />}
            {c.assigneeName && <span className="text-[11px] text-slate-500">· {c.assigneeName}</span>}
            {c.tags
              .filter((t) => t !== 'website' && t !== NEEDS_REPLY_TAG)
              .slice(0, 3)
              .map((t) => (
                <span key={t} className="rounded bg-slate-100 px-1.5 text-[10px] text-slate-600">
                  {t}
                </span>
              ))}
            {!c.windowOpen && c.lastInboundAt && c.status !== 'RESOLVED' && <span className="text-[10px] text-slate-400">· 24 h passed</span>}
          </div>
        </div>
      </button>
    </li>
  );
}

function StartChat({ open, onClose, onStarted }: { open: boolean; onClose: () => void; onStarted: (id: string) => void }) {
  const toast = useToast();
  const [phone, setPhone] = useState('');
  const [busy, setBusy] = useState(false);
  const go = async () => {
    setBusy(true);
    try {
      const c = await apiPost<{ id: string }>('/notifications/whatsapp/inbox/start', { phone });
      setPhone('');
      onStarted(c.id);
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
      title="New WhatsApp chat"
      size="sm"
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button onClick={() => void go()} loading={busy} disabled={!phone.trim()}>
            Open chat
          </Button>
        </>
      }
    >
      <Field label="Mobile number" hint="The chat opens with an approved template, since they have not written to us.">
        <Input value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="+91 98765 43210" inputMode="tel" autoFocus onKeyDown={(e) => e.key === 'Enter' && void go()} />
      </Field>
    </Modal>
  );
}

function QuickReplies({ open, onClose }: { open: boolean; onClose: () => void }) {
  const toast = useToast();
  const { data, mutate } = useApi<QuickReply[]>(open ? '/notifications/whatsapp/inbox/quick-replies' : null);
  const [edit, setEdit] = useState<{ id: string | null; title: string; shortcut: string; body: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const save = async () => {
    if (!edit) return;
    setBusy(true);
    try {
      const body = { title: edit.title, shortcut: edit.shortcut, body: edit.body };
      if (edit.id) await apiPut(`/notifications/whatsapp/inbox/quick-replies/${edit.id}`, body);
      else await apiPost('/notifications/whatsapp/inbox/quick-replies', body);
      setEdit(null);
      await mutate();
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setBusy(false);
    }
  };
  const remove = async (q: QuickReply) => {
    if (!window.confirm(`Delete the quick reply "${q.title}"?`)) return;
    await apiDelete(`/notifications/whatsapp/inbox/quick-replies/${q.id}`).catch((e) => toast.error((e as Error).message));
    await mutate();
  };
  return (
    <Modal open={open} onClose={onClose} title="Quick replies" size="lg">
      {edit ? (
        <div className="space-y-3">
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Title">
              <Input value={edit.title} onChange={(e) => setEdit({ ...edit, title: e.target.value })} maxLength={80} />
            </Field>
            <Field label="Shortcut" hint="Type / and this in the reply box">
              <Input value={edit.shortcut} onChange={(e) => setEdit({ ...edit, shortcut: e.target.value })} maxLength={30} placeholder="fees" />
            </Field>
          </div>
          <Field label="Message" hint="{{name}} is replaced by the person’s first name.">
            <Textarea rows={5} value={edit.body} onChange={(e) => setEdit({ ...edit, body: e.target.value })} maxLength={4096} />
          </Field>
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setEdit(null)}>
              Cancel
            </Button>
            <Button onClick={() => void save()} loading={busy}>
              Save
            </Button>
          </div>
        </div>
      ) : (
        <div className="space-y-3">
          {!data ? (
            <Spinner />
          ) : (
            <ul className="divide-y divide-slate-100">
              {data.map((q) => (
                <li key={q.id} className="flex items-start gap-3 py-2.5">
                  <div className="min-w-0 flex-1">
                    <p className="font-semibold">
                      {q.title} <span className="font-mono text-xs font-normal text-emerald-700">/{q.shortcut}</span>
                    </p>
                    <p className="whitespace-pre-line text-sm text-slate-600">{q.body}</p>
                  </div>
                  <button className="rounded p-1 text-slate-500 hover:bg-slate-100" onClick={() => setEdit({ ...q })} aria-label={`Edit ${q.title}`}>
                    <Pencil className="size-4" />
                  </button>
                  <button className="rounded p-1 text-slate-500 hover:bg-red-50 hover:text-red-700" onClick={() => void remove(q)} aria-label={`Delete ${q.title}`}>
                    <Trash2 className="size-4" />
                  </button>
                </li>
              ))}
            </ul>
          )}
          <Button variant="secondary" onClick={() => setEdit({ id: null, title: '', shortcut: '', body: '' })}>
            Add a quick reply
          </Button>
        </div>
      )}
    </Modal>
  );
}

interface MyAvailability {
  routingEnabled: boolean;
  inRotation: boolean;
  available: boolean;
}

/** The enquiry rotation's Available / Away switch, for people in the rotation. */
function Availability({ enabled }: { enabled: boolean }) {
  const toast = useToast();
  const { data, mutate } = useApi<MyAvailability>(enabled ? '/notifications/whatsapp/availability' : null);
  const [busy, setBusy] = useState(false);
  if (!data?.routingEnabled || !data.inRotation) return null;
  const toggle = async () => {
    setBusy(true);
    try {
      await mutate(await apiPut<MyAvailability>('/notifications/whatsapp/availability', { available: !data.available }), { revalidate: false });
      toast.success(data.available ? 'You are away: new enquiries go to the others' : 'You are available for new enquiries');
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setBusy(false);
    }
  };
  return (
    <button
      type="button"
      onClick={toggle}
      disabled={busy}
      aria-pressed={data.available}
      title={data.available ? 'You get new WhatsApp enquiries in turn. Click to mark yourself away.' : 'You are skipped for new enquiries. Click when you are back.'}
      className={clsx(
        'flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold',
        data.available ? 'bg-emerald-100 text-emerald-800 hover:bg-emerald-200' : 'bg-amber-100 text-amber-800 hover:bg-amber-200',
      )}
    >
      <span className={clsx('size-2 rounded-full', data.available ? 'bg-emerald-500' : 'bg-amber-500')} />
      {data.available ? 'Available' : 'Away'}
    </button>
  );
}
