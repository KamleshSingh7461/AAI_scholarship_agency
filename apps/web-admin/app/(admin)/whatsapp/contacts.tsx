'use client';
import { useEffect, useMemo, useState } from 'react';
import { apiDelete, apiPost, apiPut, relative } from '@aci/web-shared';
import { useApi } from '@aci/web-shared/hooks';
import { Alert, Badge, Button, Card, EmptyState, Field, Input, Modal, PageLoader, Pagination, Select, Table, Td, Textarea, Th, useToast } from '@aci/web-shared/ui';
import type { Paged } from '@/lib/types';
import { MultiPick, num, STAGE_LABEL, STAGES, TagChips, TagInput, type AudiencePreview, type Options } from './wa-shared';

interface Contact {
  phone: string;
  name: string | null;
  sport: string | null;
  city: string | null;
  state: string | null;
  source: string;
  note: string | null;
  tags: string[];
  userId: string | null;
  signedUpAt: string | null;
  lastInboundAt: string | null;
  createdAt: string;
  optedOut: boolean;
}

const SOURCE: Record<string, string> = { import: 'Imported', manual: 'Added by staff', reply: 'Wrote to us', athlete: 'Athlete (tagged)' };

/** The WhatsApp address book: leads and tagged athletes, with tags to target campaigns and automations. */
export function Contacts() {
  const toast = useToast();
  const { data: opts, mutate: reloadOpts } = useApi<Options>('/notifications/whatsapp/campaigns/audience/options');
  const [q, setQ] = useState('');
  const [search, setSearch] = useState('');
  const [tag, setTag] = useState('');
  const [signedUp, setSignedUp] = useState('');
  const [page, setPage] = useState(1);
  const query = { page, pageSize: 50, ...(search ? { q: search } : {}), ...(tag ? { tag } : {}), ...(signedUp ? { signedUp } : {}) };
  const { data, error, mutate } = useApi<Paged<Contact>>('/notifications/whatsapp/contacts', query);
  const [selected, setSelected] = useState<string[]>([]);
  const [allMatching, setAllMatching] = useState(false);
  const [bulkTags, setBulkTags] = useState<string[]>([]);
  const [busy, setBusy] = useState<string | null>(null);
  const [modal, setModal] = useState<'add' | 'import' | 'athletes' | Contact | null>(null);

  useEffect(() => {
    const h = setTimeout(() => {
      setSearch(q.trim());
      setPage(1);
    }, 300);
    return () => clearTimeout(h);
  }, [q]);
  useEffect(() => {
    setSelected([]);
    setAllMatching(false);
  }, [search, tag, signedUp, page]);

  const reload = async () => {
    await Promise.all([mutate(), reloadOpts()]);
  };
  const bulk = async (mode: 'add' | 'remove') => {
    if (!bulkTags.length) return toast.error('Type the tag first');
    setBusy(mode);
    try {
      const target = allMatching ? { filter: { q: search || undefined, tag: tag || undefined, signedUp: signedUp || undefined } } : { phones: selected };
      const r = await apiPost<{ matched: number; changed: number }>('/notifications/whatsapp/contacts/tags', { ...target, [mode]: bulkTags });
      toast.success(`${mode === 'add' ? 'Tagged' : 'Untagged'} ${num(r.changed)} contact${r.changed === 1 ? '' : 's'}.`);
      setBulkTags([]);
      setSelected([]);
      setAllMatching(false);
      await reload();
    } catch (err) {
      toast.error((err as Error).message);
    } finally {
      setBusy(null);
    }
  };

  const items = data?.items ?? [];
  const pageAll = items.length > 0 && items.every((c) => selected.includes(c.phone));
  const chosen = allMatching ? (data?.total ?? 0) : selected.length;

  return (
    <div className="space-y-6">
      <Card
        padded={false}
        title="Contacts"
        subtitle="Your WhatsApp address book: leads you import or add, athletes you tag, and people who wrote to you. Use tags to pick who gets a campaign or an automation."
        actions={
          <div className="flex flex-wrap gap-2">
            <Button variant="secondary" onClick={() => setModal('athletes')}>
              Tag athletes
            </Button>
            <Button variant="secondary" onClick={() => setModal('import')}>
              Import
            </Button>
            <Button onClick={() => setModal('add')}>Add contact</Button>
          </div>
        }
      >
        <div className="flex flex-wrap items-end gap-3 border-b border-slate-100 px-5 py-4">
          <Field label="Search" className="min-w-[220px] flex-1">
            <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Name or number" />
          </Field>
          <Field label="Tag" className="min-w-[180px]">
            <Select value={tag} onChange={(e) => { setTag(e.target.value); setPage(1); }}>
              <option value="">Any tag</option>
              {(opts?.tags ?? []).map((t) => (
                <option key={t.value} value={t.value}>
                  {t.value} ({num(t.count)})
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Signed up" className="min-w-[160px]">
            <Select value={signedUp} onChange={(e) => { setSignedUp(e.target.value); setPage(1); }}>
              <option value="">Everyone</option>
              <option value="no">Not signed up yet</option>
              <option value="yes">Signed up</option>
            </Select>
          </Field>
        </div>

        {chosen > 0 && (
          <div className="flex flex-wrap items-center gap-3 border-b border-slate-100 bg-slate-50 px-5 py-3">
            <p className="text-sm text-slate-700">
              <strong>{num(chosen)}</strong> selected
              {!allMatching && pageAll && (data?.total ?? 0) > items.length && (
                <button type="button" className="ml-2 text-sky-700 underline" onClick={() => setAllMatching(true)}>
                  Select all {num(data!.total)} matching
                </button>
              )}
            </p>
            <div className="min-w-[240px] flex-1">
              <TagInput value={bulkTags} onChange={setBulkTags} suggestions={opts?.tags} placeholder="Tag to add or remove" />
            </div>
            <Button size="sm" loading={busy === 'add'} onClick={() => bulk('add')}>
              Add tag
            </Button>
            <Button size="sm" variant="secondary" loading={busy === 'remove'} onClick={() => bulk('remove')}>
              Remove tag
            </Button>
          </div>
        )}

        {error ? (
          <Alert tone="error" title="Could not load contacts" className="m-5">
            {(error as Error).message}
          </Alert>
        ) : !data ? (
          <PageLoader />
        ) : items.length === 0 ? (
          <EmptyState title={search || tag || signedUp ? 'No contacts match' : 'No contacts yet'}>
            Import a list of leads (CSV or pasted), add people one by one, or tag athletes so you can reach them by tag.
          </EmptyState>
        ) : (
          <Table>
            <thead>
              <tr>
                <Th className="w-8">
                  <input
                    type="checkbox"
                    aria-label="Select all on this page"
                    checked={pageAll}
                    onChange={(e) => {
                      setAllMatching(false);
                      setSelected(e.target.checked ? items.map((c) => c.phone) : []);
                    }}
                  />
                </Th>
                <Th>Contact</Th>
                <Th>Tags</Th>
                <Th>Sport · place</Th>
                <Th>Status</Th>
                <Th>Added</Th>
              </tr>
            </thead>
            <tbody>
              {items.map((c) => (
                <tr key={c.phone} className="cursor-pointer hover:bg-slate-50" onClick={() => setModal(c)}>
                  <Td>
                    <input
                      type="checkbox"
                      aria-label={`Select ${c.phone}`}
                      checked={allMatching || selected.includes(c.phone)}
                      onClick={(e) => e.stopPropagation()}
                      onChange={(e) => {
                        setAllMatching(false);
                        setSelected((s) => (e.target.checked ? [...s, c.phone] : s.filter((x) => x !== c.phone)));
                      }}
                    />
                  </Td>
                  <Td>
                    <p className="font-medium text-slate-900">{c.name ?? 'Unnamed'}</p>
                    <p className="font-mono text-xs text-slate-500">{c.phone}</p>
                  </Td>
                  <Td>
                    <TagChips tags={c.tags} />
                  </Td>
                  <Td className="text-xs text-slate-600">{[c.sport, c.city, c.state].filter(Boolean).join(' · ') || '—'}</Td>
                  <Td>
                    <div className="flex flex-wrap gap-1">
                      {c.userId ? <Badge tone="green">Signed up</Badge> : <Badge tone="amber">Not signed up</Badge>}
                      {c.optedOut && <Badge tone="red">Opted out</Badge>}
                    </div>
                  </Td>
                  <Td className="text-xs text-slate-500">
                    {relative(c.createdAt)}
                    <span className="block text-slate-400">{SOURCE[c.source] ?? c.source}</span>
                  </Td>
                </tr>
              ))}
            </tbody>
          </Table>
        )}
        {data && data.total > 0 && <Pagination page={data.page} totalPages={data.totalPages} total={data.total} onPage={setPage} />}
      </Card>

      {modal === 'add' && <ContactEditor contact={null} tags={opts?.tags} onClose={() => setModal(null)} onSaved={reload} />}
      {modal && typeof modal === 'object' && <ContactEditor contact={modal} tags={opts?.tags} onClose={() => setModal(null)} onSaved={reload} />}
      {modal === 'import' && <ImportContacts tags={opts?.tags} onClose={() => setModal(null)} onDone={reload} />}
      {modal === 'athletes' && <TagAthletes opts={opts} onClose={() => setModal(null)} onDone={reload} />}
    </div>
  );
}

function ContactEditor({ contact, tags, onClose, onSaved }: { contact: Contact | null; tags: Options['tags']; onClose: () => void; onSaved: () => Promise<void> }) {
  const toast = useToast();
  const [f, setF] = useState({
    phone: contact?.phone ?? '',
    name: contact?.name ?? '',
    sport: contact?.sport ?? '',
    city: contact?.city ?? '',
    state: contact?.state ?? '',
    note: contact?.note ?? '',
    tags: contact?.tags ?? [],
  });
  const [busy, setBusy] = useState<string | null>(null);
  const set = (patch: Partial<typeof f>) => setF((x) => ({ ...x, ...patch }));
  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy('save');
    try {
      const { phone, ...rest } = f;
      if (contact) await apiPut(`/notifications/whatsapp/contacts/${encodeURIComponent(contact.phone)}`, rest);
      else await apiPost('/notifications/whatsapp/contacts', f);
      toast.success(contact ? 'Contact saved.' : `Contact ${phone} added.`);
      await onSaved();
      onClose();
    } catch (err) {
      toast.error((err as Error).message);
    } finally {
      setBusy(null);
    }
  };
  return (
    <Modal open onClose={onClose} title={contact ? (contact.name ?? contact.phone) : 'Add contact'} size="lg">
      <form onSubmit={save} className="space-y-4">
        {contact && (
          <div className="flex flex-wrap gap-2 text-xs text-slate-600">
            <span className="font-mono">{contact.phone}</span>
            <span>·</span>
            <span>{SOURCE[contact.source] ?? contact.source}</span>
            {contact.userId ? <Badge tone="green">Signed up{contact.signedUpAt ? ` ${relative(contact.signedUpAt)}` : ''}</Badge> : <Badge tone="amber">Not signed up</Badge>}
            {contact.optedOut && <Badge tone="red">Opted out of broadcasts</Badge>}
            {contact.lastInboundAt && <span>Last wrote to us {relative(contact.lastInboundAt)}</span>}
          </div>
        )}
        <div className="grid gap-4 sm:grid-cols-2">
          {!contact && (
            <Field label="WhatsApp number" required>
              <Input type="tel" value={f.phone} onChange={(e) => set({ phone: e.target.value })} placeholder="98765 43210" required />
            </Field>
          )}
          <Field label="Name">
            <Input value={f.name} onChange={(e) => set({ name: e.target.value })} maxLength={120} />
          </Field>
          <Field label="Sport">
            <Input value={f.sport} onChange={(e) => set({ sport: e.target.value })} maxLength={60} />
          </Field>
          <Field label="City">
            <Input value={f.city} onChange={(e) => set({ city: e.target.value })} maxLength={80} />
          </Field>
          <Field label="State">
            <Input value={f.state} onChange={(e) => set({ state: e.target.value })} maxLength={80} />
          </Field>
        </div>
        <Field label="Tags">
          <TagInput value={f.tags} onChange={(v) => set({ tags: v })} suggestions={tags} />
        </Field>
        <Field label="Note">
          <Textarea rows={2} value={f.note} onChange={(e) => set({ note: e.target.value })} maxLength={500} />
        </Field>
        <div className="flex flex-wrap gap-2">
          <Button type="submit" loading={busy === 'save'}>
            {contact ? 'Save' : 'Add contact'}
          </Button>
          <Button type="button" variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          {contact && (
            <Button
              type="button"
              variant="ghost"
              className="ml-auto"
              loading={busy === 'delete'}
              onClick={async () => {
                if (!window.confirm(`Delete the contact ${contact.phone}? Their sign-up and opt-out are not affected.`)) return;
                setBusy('delete');
                try {
                  await apiDelete(`/notifications/whatsapp/contacts/${encodeURIComponent(contact.phone)}`);
                  toast.success('Contact deleted.');
                  await onSaved();
                  onClose();
                } catch (err) {
                  toast.error((err as Error).message);
                } finally {
                  setBusy(null);
                }
              }}
            >
              Delete contact
            </Button>
          )}
        </div>
      </form>
    </Modal>
  );
}

// ------------------------------------------------------------------ import

type Row = { phone: string; name?: string; sport?: string; city?: string; state?: string };

/** Splits one CSV line, honouring "quoted, values". */
function splitCsv(line: string, sep: string): string[] {
  const out: string[] = [];
  let cur = '';
  let quoted = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (quoted) {
      if (ch === '"' && line[i + 1] === '"') {
        cur += '"';
        i++;
      } else if (ch === '"') quoted = false;
      else cur += ch;
    } else if (ch === '"') quoted = true;
    else if (ch === sep) {
      out.push(cur.trim());
      cur = '';
    } else cur += ch;
  }
  out.push(cur.trim());
  return out;
}

const HEADERS: Record<keyof Row, RegExp> = {
  phone: /^(phone|mobile|whatsapp|number|contact|mobile number|phone number|whatsapp number)$/i,
  name: /^(name|full name|athlete|athlete name|student|student name)$/i,
  sport: /^(sport|game|discipline)$/i,
  city: /^(city|town|district)$/i,
  state: /^(state|region)$/i,
};
const looksLikePhone = (v: string) => v.replace(/\D/g, '').length >= 10 && v.replace(/[\d\s+()-]/g, '').length === 0;

/**
 * Reads a CSV (with or without a header row) or a pasted list. With a header, columns are matched by name; without
 * one, the column that looks like phone numbers is the number and the first other column is the name.
 */
export function parseContacts(text: string): Row[] {
  const lines = text.split(/\r?\n/).filter((l) => l.trim());
  if (!lines.length) return [];
  const sep = ['\t', ',', ';'].find((s) => lines[0].includes(s)) ?? ',';
  const grid = lines.map((l) => splitCsv(l, sep));
  const first = grid[0].map((h) => h.trim());
  const cols: Partial<Record<keyof Row, number>> = {};
  first.forEach((h, i) => {
    for (const k of Object.keys(HEADERS) as (keyof Row)[]) if (cols[k] === undefined && HEADERS[k].test(h)) cols[k] = i;
  });
  let rows = grid;
  if (cols.phone !== undefined) rows = grid.slice(1);
  else {
    const width = Math.max(...grid.map((r) => r.length));
    let best = -1;
    let bestHits = 0;
    for (let i = 0; i < width; i++) {
      const hits = grid.filter((r) => looksLikePhone(r[i] ?? '')).length;
      if (hits > bestHits) {
        best = i;
        bestHits = hits;
      }
    }
    if (best < 0) return [];
    cols.phone = best;
    const nameCol = Array.from({ length: width }, (_, i) => i).find((i) => i !== best);
    if (nameCol !== undefined) cols.name = nameCol;
  }
  return rows
    .map((r) => {
      const get = (k: keyof Row) => (cols[k] !== undefined ? (r[cols[k]!] ?? '').trim() : '');
      return { phone: get('phone'), name: get('name') || undefined, sport: get('sport') || undefined, city: get('city') || undefined, state: get('state') || undefined };
    })
    .filter((r) => r.phone);
}

function ImportContacts({ tags, onClose, onDone }: { tags: Options['tags']; onClose: () => void; onDone: () => Promise<void> }) {
  const toast = useToast();
  const [text, setText] = useState('');
  const [newTags, setNewTags] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<{ added: number; updated: number; unchanged: number; invalid: number; duplicate: number; alreadySignedUp: number } | null>(null);
  const rows = useMemo(() => parseContacts(text), [text]);
  const submit = async () => {
    setBusy(true);
    try {
      const r = await apiPost<NonNullable<typeof result>>('/notifications/whatsapp/contacts/import', { rows, tags: newTags });
      setResult(r);
      await onDone();
    } catch (err) {
      toast.error((err as Error).message);
    } finally {
      setBusy(false);
    }
  };
  return (
    <Modal open onClose={onClose} title="Import contacts" size="lg">
      {result ? (
        <div className="space-y-4">
          <Alert tone="success" title={`${num(result.added)} new contact${result.added === 1 ? '' : 's'} added`}>
            <ul className="space-y-0.5">
              {result.updated > 0 && <li>{num(result.updated)} already saved, updated</li>}
              {result.unchanged > 0 && <li>{num(result.unchanged)} already saved, nothing new</li>}
              {result.alreadySignedUp > 0 && <li>{num(result.alreadySignedUp)} have already signed up on the platform</li>}
              {result.duplicate > 0 && <li>{num(result.duplicate)} duplicates in the file, counted once</li>}
              {result.invalid > 0 && <li>{num(result.invalid)} invalid numbers skipped</li>}
            </ul>
          </Alert>
          <Button onClick={onClose}>Done</Button>
        </div>
      ) : (
        <div className="space-y-4">
          <p className="text-sm text-slate-600">
            Upload a CSV, or paste rows from a spreadsheet. A header row with columns like <em>name, phone, sport, city, state</em> is used if present; otherwise the column of phone numbers is found
            automatically. Numbers already saved get the tags added; nothing is overwritten.
          </p>
          <Field label="CSV file">
            <input
              type="file"
              accept=".csv,.txt,text/csv,text/plain"
              className="block text-sm"
              onChange={async (e) => {
                const file = e.target.files?.[0];
                if (!file) return;
                if (file.size > 5_000_000) return toast.error('The file is larger than 5 MB');
                setText(await file.text());
              }}
            />
          </Field>
          <Field label="Or paste">
            <Textarea rows={6} value={text} onChange={(e) => setText(e.target.value)} placeholder={'name,phone,sport,city\nRiya Sharma,98765 43210,Badminton,Jaipur'} className="font-mono text-xs" />
          </Field>
          <Field label="Tag everyone in this import" hint="e.g. where the list came from: punjab trial camp, nov webinar.">
            <TagInput value={newTags} onChange={setNewTags} suggestions={tags} />
          </Field>
          {text.trim() && (
            <Card title={`${num(rows.length)} row${rows.length === 1 ? '' : 's'} read`}>
              {rows.length === 0 ? (
                <p className="text-sm text-red-600">No phone numbers found. Check that one column has mobile numbers.</p>
              ) : (
                <ul className="space-y-0.5 text-xs text-slate-600">
                  {rows.slice(0, 5).map((r, i) => (
                    <li key={i}>
                      <span className="font-mono">{r.phone}</span> · {r.name ?? 'no name'}
                      {r.sport ? ` · ${r.sport}` : ''}
                      {r.city ? ` · ${r.city}` : ''}
                      {r.state ? ` · ${r.state}` : ''}
                    </li>
                  ))}
                  {rows.length > 5 && <li className="text-slate-400">…and {num(rows.length - 5)} more</li>}
                </ul>
              )}
            </Card>
          )}
          <div className="flex gap-2">
            <Button disabled={!rows.length} loading={busy} onClick={submit}>
              Import {rows.length ? num(rows.length) : ''}
            </Button>
            <Button variant="secondary" onClick={onClose}>
              Cancel
            </Button>
          </div>
        </div>
      )}
    </Modal>
  );
}

// ------------------------------------------------------------------ tag athletes

function TagAthletes({ opts, onClose, onDone }: { opts: Options | undefined; onClose: () => void; onDone: () => Promise<void> }) {
  const toast = useToast();
  const [f, setF] = useState({ stages: [] as string[], sports: [] as string[], states: [] as string[], genders: [] as string[] });
  const [add, setAdd] = useState<string[]>([]);
  const [preview, setPreview] = useState<AudiencePreview | null>(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    const h = setTimeout(async () => {
      try {
        setPreview(await apiPost<AudiencePreview>('/notifications/whatsapp/campaigns/audience/preview', { audience: { athletes: { enabled: true, ...f } } }));
      } catch {
        setPreview(null);
      }
    }, 300);
    return () => clearTimeout(h);
  }, [f]);
  const stages = opts?.stages ?? [];
  return (
    <Modal open onClose={onClose} title="Tag athletes" size="lg">
      <div className="space-y-4">
        <p className="text-sm text-slate-600">Save the athletes who match as contacts with a tag, e.g. to group a trial camp or a sport pool and message them later by tag.</p>
        {opts ? (
          <>
            <MultiPick label="Profile stage" options={STAGES.map((s) => ({ value: s, count: stages.find((x) => x.value === s)?.count ?? 0 }))} value={f.stages} onChange={(v) => setF((x) => ({ ...x, stages: v }))} format={(v) => STAGE_LABEL[v] ?? v} />
            <MultiPick label="Sport" options={opts.sports} value={f.sports} onChange={(v) => setF((x) => ({ ...x, sports: v }))} />
            <MultiPick label="State" options={opts.states} value={f.states} onChange={(v) => setF((x) => ({ ...x, states: v }))} />
            <MultiPick label="Gender" options={opts.genders} value={f.genders} onChange={(v) => setF((x) => ({ ...x, genders: v }))} format={(v) => v.charAt(0) + v.slice(1).toLowerCase().replace(/_/g, ' ')} />
          </>
        ) : (
          <PageLoader />
        )}
        <Field label="Tag to add" required>
          <TagInput value={add} onChange={setAdd} suggestions={opts?.tags} />
        </Field>
        <p className="text-sm text-slate-700">{preview ? <><strong>{num(preview.total)}</strong> athlete{preview.total === 1 ? '' : 's'} match (opted-out numbers are left out).</> : 'Counting…'}</p>
        <div className="flex gap-2">
          <Button
            disabled={!add.length || !preview?.total}
            loading={busy}
            onClick={async () => {
              setBusy(true);
              try {
                const r = await apiPost<{ athletes: number; added: number; updated: number }>('/notifications/whatsapp/contacts/tag-athletes', { athletes: f, add });
                toast.success(`Tagged ${num(r.athletes)} athlete${r.athletes === 1 ? '' : 's'}.`);
                await onDone();
                onClose();
              } catch (err) {
                toast.error((err as Error).message);
              } finally {
                setBusy(false);
              }
            }}
          >
            Tag {preview ? num(preview.total) : ''} {preview?.total === 1 ? 'athlete' : 'athletes'}
          </Button>
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
        </div>
      </div>
    </Modal>
  );
}
