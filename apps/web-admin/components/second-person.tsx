'use client';
import { useState } from 'react';
import { can, hasRole } from '@aci/contracts';
import { apiPost, date, dateTime, money, pct, statusLabel } from '@aci/web-shared';
import { useAuth } from '@aci/web-shared/auth';
import { Alert, Button, Card, Field, Modal, Textarea, useToast } from '@aci/web-shared/ui';

const REASON_MIN = 10;

/**
 * Whether this person may approve something these people prepared. A super admin may approve their own work, but must
 * say why; anybody else has to leave it to a colleague. The server checks the same.
 */
export function useSecondPerson(preparedBy: (string | null | undefined)[]) {
  const { user } = useAuth();
  const own = !!user && preparedBy.includes(user.id);
  return { blocked: own && !hasRole(user, 'SUPER_ADMIN'), needsReason: own && hasRole(user, 'SUPER_ADMIN') };
}

export const reasonOk = (needed: boolean, reason: string) => !needed || reason.trim().length >= REASON_MIN;

export function SoloReason({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  return (
    <Field label="You prepared this yourself. Why is nobody else checking it?" hint={`At least ${REASON_MIN} characters. It is kept in the audit log.`} required>
      <Textarea aria-label="Reason for approving alone" value={value} onChange={(e) => onChange(e.target.value)} maxLength={1000} />
    </Field>
  );
}

interface Publishable {
  id: string;
  status: string;
  updatedAt: string;
  publishedAt?: string | null;
  allocationId?: string | null;
  currency?: string;
  pendingChanges?: Record<string, unknown> | null;
  preparedByIds?: string[];
  submittedAt?: string | null;
  returnNote?: string | null;
}

const NAMES: Record<string, string> = {
  logoUrl: 'Logo',
  coverImageUrl: 'Cover photo',
  galleryUrls: 'Gallery',
  allocationId: 'Seat allocation',
  seatsTotal: 'Seats',
  tuitionFullPerYear: 'Full tuition per year',
  tuitionCoverageBps: 'Tuition covered',
  taxBps: 'Tax',
  feePercentBps: 'Application fee percent',
};
const label = (k: string) => NAMES[k] ?? statusLabel(k.replace(/([A-Z])/g, '_$1').toUpperCase());

function show(key: string, v: unknown, currency = 'INR'): string {
  if (v === null || v === undefined || v === '' || (Array.isArray(v) && !v.length)) return 'empty';
  if (/PerYear$/.test(key)) return money(Number(v), currency);
  if (/^fee(Flat|Min|Max)Inr$/.test(key)) return money(Number(v), 'INR');
  if (/Bps$/.test(key)) return pct(Number(v));
  if (key === 'allocationId') return 'chosen';
  if (typeof v === 'boolean') return v ? 'Yes' : 'No';
  if (typeof v === 'string' && /(At|Date)$/.test(key)) return date(v);
  if (Array.isArray(v)) return v.join(', ');
  if (typeof v === 'object') return Object.entries(v).map(([k, x]) => `${k}: ${x}`).join(', ');
  return String(v);
}

const images = (v: unknown) => (Array.isArray(v) ? v : [v]).filter((x): x is string => typeof x === 'string' && !!x);

function Value({ name, value, currency }: { name: string; value: unknown; currency?: string }) {
  if (!/Url(s)?$/.test(name) || !images(value).length) return <>{show(name, value, currency)}</>;
  return (
    <span className="flex flex-wrap gap-2">
      {images(value).map((src) => (
        // eslint-disable-next-line @next/next/no-img-element
        <img key={src} src={src} alt={label(name)} className="h-16 w-auto rounded bg-slate-100 object-contain" />
      ))}
    </span>
  );
}

/**
 * What is waiting to go on the public site, and the buttons for it: the person who prepared it sends it, a second
 * person publishes it or sends it back. Shows nothing when all is published.
 */
export function PublishPanel({ kind, item, onDone }: { kind: 'universities' | 'programs'; item: Publishable; onDone: () => void }) {
  const { user } = useAuth();
  const toast = useToast();
  const [dialog, setDialog] = useState<'publish' | 'return' | null>(null);
  const [solo, setSolo] = useState('');
  const [noAllocation, setNoAllocation] = useState('');
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const { blocked, needsReason } = useSecondPerson(item.preparedByIds ?? []);

  const live = item.status === 'ACTIVE' || item.status === 'PUBLISHED';
  const changes = Object.entries(item.pendingChanges ?? {});
  if (item.status === 'ARCHIVED' || (live && !changes.length)) return null;

  const rep = hasRole(user, 'UNIVERSITY_REP');
  const thing = kind === 'universities' ? 'university' : 'scholarship';
  const mayPublish = can(user, 'catalogue.publish');
  const allocation = 'allocationId' in (item.pendingChanges ?? {}) ? item.pendingChanges!.allocationId : item.allocationId;
  const askAllocation = kind === 'programs' && !item.publishedAt && !allocation;

  const post = async (action: 'submit' | 'publish' | 'return', body: object, done: string) => {
    setBusy(true);
    try {
      await apiPost(`/${kind}/${item.id}/${action}`, body);
      toast.success(done);
      setDialog(null);
      setSolo('');
      setNoAllocation('');
      setNote('');
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setBusy(false);
      // Also after a refusal: it may have changed since this page was opened.
      onDone();
    }
  };

  const state = item.submittedAt
    ? `Sent for approval ${dateTime(item.submittedAt)}.`
    : item.returnNote
      ? 'Sent back. Correct it and send it again.'
      : live
        ? ''
        : `This ${thing} is not on the public website.`;

  return (
    <Card
      title={changes.length ? 'Changes waiting for approval' : item.submittedAt ? 'Waiting for approval' : `Not public yet`}
      subtitle={changes.length ? `The website shows the old version until ${rep ? 'Alumni Connect India' : 'somebody else'} approves these.` : rep ? 'Alumni Connect India checks it and publishes it.' : 'Somebody other than the person who prepared it has to publish it.'}
      actions={
        <>
          {!item.submittedAt && !live && !changes.length && can(user, 'catalogue.edit', kind === 'programs' ? 'catalogue.propose' : 'universities.profile') && (
            <Button size="sm" variant="secondary" loading={busy} onClick={() => post('submit', {}, 'Sent for approval')}>Send for approval</Button>
          )}
          {mayPublish && item.submittedAt && <Button size="sm" variant="ghost" onClick={() => setDialog('return')}>Send back</Button>}
          {mayPublish && <Button size="sm" variant="success" disabled={blocked} onClick={() => setDialog('publish')}>{live ? 'Approve changes' : 'Publish'}</Button>}
        </>
      }
    >
      <div className="space-y-4">
        {item.returnNote && <Alert tone="warning" title="Sent back">{item.returnNote}</Alert>}
        <p className="text-sm text-slate-700">
          {state} {mayPublish && blocked && 'You prepared this, so another admin has to approve it.'}
        </p>
        {changes.length > 0 && (
          <dl className="divide-y divide-slate-100 text-sm">
            {changes.map(([k, v]) => (
              <div key={k} className="grid gap-1 py-2 sm:grid-cols-[10rem_1fr_1fr] sm:gap-4">
                <dt className="font-semibold text-slate-900">{label(k)}</dt>
                <dd className="min-w-0 text-slate-500 [overflow-wrap:anywhere]"><span className="text-xs">Now: </span><Value name={k} value={(item as unknown as Record<string, unknown>)[k]} currency={item.currency} /></dd>
                <dd className="min-w-0 text-slate-900 [overflow-wrap:anywhere]"><span className="text-xs text-slate-500">New: </span><Value name={k} value={v} currency={item.currency} /></dd>
              </div>
            ))}
          </dl>
        )}
      </div>

      <Modal
        open={dialog === 'publish'}
        onClose={() => setDialog(null)}
        title={live ? 'Approve the changes' : `Publish this ${thing}`}
        footer={
          <>
            <Button variant="secondary" onClick={() => setDialog(null)}>Cancel</Button>
            <Button
              variant="success"
              loading={busy}
              disabled={!reasonOk(needsReason, solo) || !reasonOk(askAllocation, noAllocation)}
              onClick={() =>
                post(
                  'publish',
                  { version: item.updatedAt, ...(needsReason ? { soloReason: solo.trim() } : {}), ...(askAllocation ? { noAllocationReason: noAllocation.trim() } : {}) },
                  live ? 'The changes are on the website' : 'Published',
                )
              }
            >
              {live ? 'Approve' : 'Publish'}
            </Button>
          </>
        }
      >
        <div className="space-y-4">
          <p className="text-sm text-slate-700">Athletes and parents see it on the public website straight away.</p>
          {askAllocation && (
            <Field label="No seat allocation is chosen. Why?" hint={`At least ${REASON_MIN} characters. Better: choose the allocation in the form, so the seats stay within what the university gave.`} required>
              <Textarea aria-label="Reason for no allocation" value={noAllocation} onChange={(e) => setNoAllocation(e.target.value)} maxLength={1000} />
            </Field>
          )}
          {needsReason && <SoloReason value={solo} onChange={setSolo} />}
        </div>
      </Modal>
      <Modal
        open={dialog === 'return'}
        onClose={() => setDialog(null)}
        title="Send back"
        footer={
          <>
            <Button variant="secondary" onClick={() => setDialog(null)}>Cancel</Button>
            <Button loading={busy} disabled={note.trim().length < 3} onClick={() => post('return', { note: note.trim() }, 'Sent back')}>Send back</Button>
          </>
        }
      >
        <Field label="What has to change?" hint="If the university prepared this, it reads your remark.">
          <Textarea aria-label="What has to change" value={note} onChange={(e) => setNote(e.target.value)} maxLength={1000} />
        </Field>
      </Modal>
    </Card>
  );
}
