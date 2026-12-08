'use client';
import { useState } from 'react';
import Link from 'next/link';
import { ExternalLink, Globe, Plus, ShieldOff, X } from 'lucide-react';
import { apiPost, apiPut, dateTime, relative } from '@aci/web-shared';
import { useApi } from '@aci/web-shared/hooks';
import { Avatar, Badge, Input, Progress, Select, Spinner, useToast } from '@aci/web-shared/ui';
import { displayName, prettyPhone, STAGE, STATUS, type AthleteCard, type ConvStatus, type ConversationDetail, type Counts, type Staff } from './inbox-shared';

interface HistoryRow {
  id: string;
  kind: string;
  body: string | null;
  actorName: string | null;
  createdAt: string;
}

export function SidePanel({ conv, staff, counts, onChanged }: { conv: ConversationDetail; staff: Staff[]; counts?: Counts; onChanged: () => void }) {
  const toast = useToast();
  const { data: athlete, isLoading } = useApi<AthleteCard>(`/notifications/whatsapp/inbox/${conv.id}/athlete`);
  const { data: history, mutate: reloadHistory } = useApi<HistoryRow[]>(`/notifications/whatsapp/inbox/${conv.id}/history`, undefined, { refreshInterval: 15000 });
  const [tag, setTag] = useState('');
  const [busy, setBusy] = useState(false);

  const act = async (fn: () => Promise<unknown>) => {
    setBusy(true);
    try {
      await fn();
      onChanged();
      await reloadHistory();
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setBusy(false);
    }
  };
  const setTags = (tags: string[]) => act(() => apiPut(`/notifications/whatsapp/inbox/${conv.id}/tags`, { tags }));
  const addTag = () => {
    const t = tag.trim().toLowerCase();
    if (!t) return;
    setTag('');
    if (!conv.tags.includes(t)) void setTags([...conv.tags, t]);
  };
  const a = athlete && !athlete.none ? athlete : null;

  return (
    <aside className="hidden w-80 shrink-0 flex-col overflow-y-auto border-l border-slate-200 bg-white xl:flex" aria-label="Chat details">
      <div className="flex flex-col items-center border-b border-slate-100 px-5 py-5 text-center">
        <Avatar name={displayName(conv)} size={64} />
        <p className="mt-2 font-semibold text-slate-900">{a?.fullName ?? displayName(conv)}</p>
        <p className="text-sm text-slate-500">{prettyPhone(conv.phone)}</p>
        {conv.profileName && a?.fullName && conv.profileName !== a.fullName && <p className="text-xs text-slate-400">WhatsApp name: {conv.profileName}</p>}
        <div className="mt-2 flex flex-wrap justify-center gap-1.5">
          {conv.source === 'website' && (
            <Badge tone="green">
              <Globe className="size-3" /> Website
            </Badge>
          )}
          {conv.optedOut && (
            <Badge tone="red">
              <ShieldOff className="size-3" /> Opted out of broadcasts
            </Badge>
          )}
        </div>
      </div>

      {/* Athlete */}
      <section className="border-b border-slate-100 px-5 py-4">
        <h3 className="eyebrow mb-2 text-[0.62rem] text-slate-500">Athlete</h3>
        {isLoading ? (
          <Spinner />
        ) : a ? (
          <div className="space-y-2 text-sm">
            <p>
              <Badge tone={a.stage === 'VERIFIED' ? 'green' : a.stage === 'REJECTED' ? 'red' : a.stage === 'CHANGES_REQUESTED' ? 'amber' : 'blue'}>{STAGE[a.stage] ?? a.stage}</Badge>
            </p>
            {a.stage !== 'SUBMITTED' && a.stage !== 'VERIFIED' && (
              <div>
                <p className="mb-1 text-xs text-slate-500">
                  Profile steps {a.stepsCompleted} of {a.stepsTotal}
                </p>
                <Progress value={a.stepsCompleted} max={a.stepsTotal} />
              </div>
            )}
            <dl className="grid grid-cols-[6rem_1fr] gap-x-2 gap-y-1 text-slate-700">
              {a.athleteCode && (
                <>
                  <dt className="text-slate-500">Code</dt>
                  <dd>{a.athleteCode}</dd>
                </>
              )}
              {a.primarySport && (
                <>
                  <dt className="text-slate-500">Sport</dt>
                  <dd>{a.primarySport}</dd>
                </>
              )}
              {(a.age != null || a.gender) && (
                <>
                  <dt className="text-slate-500">Age</dt>
                  <dd>{[a.age, a.gender?.toLowerCase()].filter((x) => x != null).join(', ')}</dd>
                </>
              )}
              {(a.city || a.state) && (
                <>
                  <dt className="text-slate-500">Place</dt>
                  <dd>{[a.city, a.state].filter(Boolean).join(', ')}</dd>
                </>
              )}
              {a.email && (
                <>
                  <dt className="text-slate-500">Email</dt>
                  <dd className="truncate">{a.email}</dd>
                </>
              )}
              <dt className="text-slate-500">Updated</dt>
              <dd>{relative(a.updatedAt)}</dd>
            </dl>
            <Link href={`/athletes/${a.profileId}`} className="inline-flex items-center gap-1 text-sm font-semibold text-brand-700 hover:underline">
              Open athlete profile <ExternalLink className="size-3.5" />
            </Link>
          </div>
        ) : (
          <p className="text-sm text-slate-500">
            No athlete account uses this number yet.
            {conv.contact?.sport || conv.contact?.city ? ` Contact: ${[conv.contact.sport, conv.contact.city].filter(Boolean).join(', ')}.` : ''}
          </p>
        )}
      </section>

      {/* Workflow */}
      <section className="space-y-3 border-b border-slate-100 px-5 py-4">
        <h3 className="eyebrow text-[0.62rem] text-slate-500">Chat</h3>
        <label className="block text-sm">
          <span className="mb-1 block text-xs text-slate-500">Status</span>
          <Select value={conv.status} disabled={busy} onChange={(e) => void act(() => apiPost(`/notifications/whatsapp/inbox/${conv.id}/status`, { status: e.target.value as ConvStatus }))}>
            {(Object.keys(STATUS) as ConvStatus[]).map((s) => (
              <option key={s} value={s}>
                {STATUS[s].label}
              </option>
            ))}
          </Select>
        </label>
        <label className="block text-sm">
          <span className="mb-1 block text-xs text-slate-500">Assigned to</span>
          <Select value={conv.assigneeId ?? ''} disabled={busy} onChange={(e) => void act(() => apiPost(`/notifications/whatsapp/inbox/${conv.id}/assign`, { assigneeId: e.target.value || null }))}>
            <option value="">Nobody</option>
            {staff.map((s) => (
              <option key={s.id} value={s.id}>
                {s.fullName ?? prettyPhone(s.phone)}
              </option>
            ))}
            {conv.assigneeId && !staff.some((s) => s.id === conv.assigneeId) && <option value={conv.assigneeId}>{conv.assigneeName ?? 'Former staff'}</option>}
          </Select>
        </label>
        <div>
          <span className="mb-1 block text-xs text-slate-500">Tags</span>
          <div className="mb-2 flex flex-wrap gap-1.5">
            {conv.tags.length === 0 && <span className="text-xs text-slate-400">No tags</span>}
            {conv.tags.map((t) => (
              <span key={t} className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2 py-0.5 text-xs text-slate-700">
                {t}
                <button onClick={() => void setTags(conv.tags.filter((x) => x !== t))} aria-label={`Remove tag ${t}`} disabled={busy}>
                  <X className="size-3" />
                </button>
              </span>
            ))}
          </div>
          <form
            className="flex gap-1.5"
            onSubmit={(e) => {
              e.preventDefault();
              addTag();
            }}
          >
            <Input value={tag} onChange={(e) => setTag(e.target.value)} placeholder="Add a tag" list="inbox-tags" maxLength={40} className="!py-1.5" />
            <datalist id="inbox-tags">
              {(counts?.tags ?? []).map((t) => (
                <option key={t.value} value={t.value} />
              ))}
            </datalist>
            <button type="submit" className="rounded-lg px-2 text-slate-600 ring-1 ring-slate-300 hover:bg-slate-50" aria-label="Add tag" disabled={busy}>
              <Plus className="size-4" />
            </button>
          </form>
          <p className="mt-1 text-[11px] text-slate-400">Tags are copied to the WhatsApp contact, so campaigns can target them.</p>
        </div>
        <p className="text-xs text-slate-500">
          Started {dateTime(conv.createdAt)}
          {conv.lastInboundAt ? ` · last message from them ${relative(conv.lastInboundAt)}` : ''}
        </p>
      </section>

      {/* History */}
      <section className="px-5 py-4">
        <h3 className="eyebrow mb-2 text-[0.62rem] text-slate-500">History</h3>
        {!history ? (
          <Spinner />
        ) : (
          <ol className="space-y-2 border-l border-slate-200 pl-3">
            {history.map((h) => (
              <li key={h.id} className="text-xs">
                <p className={h.kind === 'note' ? 'whitespace-pre-wrap rounded bg-amber-50 px-2 py-1 text-amber-950' : 'text-slate-700'}>{h.kind === 'note' ? `Note: ${h.body}` : h.body}</p>
                <p className="text-slate-400">
                  {h.actorName ?? 'System'} · {dateTime(h.createdAt)}
                </p>
              </li>
            ))}
          </ol>
        )}
      </section>
    </aside>
  );
}
