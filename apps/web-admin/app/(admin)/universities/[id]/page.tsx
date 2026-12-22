'use client';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useState, type FormEvent } from 'react';
import { apiPatch } from '@aci/web-shared';
import { can } from '@aci/contracts';
import { useAuth } from '@aci/web-shared/auth';
import { useApi } from '@aci/web-shared/hooks';
import { Button, Card, EmptyState, Field, Input, Modal, PageHeader, PageLoader, StatusBadge, Table, Tabs, Td, Th, useToast } from '@aci/web-shared/ui';
import { PublishPanel } from '@/components/second-person';
import { UniversityLogins } from '@/components/university-logins';
import { UniversityProfileEditor } from '@/components/university-profile-editor';
import type { Program, University } from '@/lib/types';
import { useUrlState } from '@/lib/url-state';
import { BackLink } from '@/components/back-link';

type Detail = University & { programs: Program[] };
const TABS = ['programs', 'profile', 'details', 'logins'] as const;
type Tab = (typeof TABS)[number];

/** What is still to do before athletes can find and apply to this university */
function NextSteps({ u, onOpen }: { u: Detail; onOpen: (t: Tab) => void }) {
  const steps = [
    { done: !!(u.logoUrl && u.description), text: 'Add a logo and a description', action: <Button size="sm" variant="ghost" onClick={() => onOpen('profile')}>Edit public page</Button> },
    { done: u.programs.length > 0, text: 'Create a scholarship', action: <Link href={`/programs/new?universityId=${u.id}`}><Button size="sm" variant="ghost">New scholarship</Button></Link> },
    { done: u.status === 'ACTIVE', text: 'Get the university approved for the website', action: null },
  ];
  if (steps.every((s) => s.done)) return null;
  return (
    <Card title="Next steps" subtitle={`${steps.filter((s) => s.done).length} of ${steps.length} done`} padded={false}>
      <ol className="divide-y divide-slate-100">
        {steps.map((s) => (
          <li key={s.text} className="flex min-h-14 items-center gap-3 px-5 py-2 text-sm">
            <span aria-hidden className={s.done ? 'text-emerald-700' : 'text-slate-400'}>{s.done ? '✓' : '○'}</span>
            <span className={s.done ? 'text-slate-500' : 'font-semibold text-slate-900'}>{s.text}<span className="sr-only">{s.done ? ' (done)' : ' (to do)'}</span></span>
            {!s.done && s.action && <span className="ml-auto">{s.action}</span>}
          </li>
        ))}
      </ol>
    </Card>
  );
}

/** Its name, and the person our team talks to. City, website and description are part of the public page. */
function Contact({ u, canEdit, onSaved }: { u: University; canEdit: boolean; onSaved: () => void }) {
  const toast = useToast();
  const now = { ...u, ...u.pendingChanges } as University;
  const [f, setF] = useState({ name: now.name, shortName: now.shortName ?? '', contactName: now.contactName ?? '', contactEmail: now.contactEmail ?? '', contactPhone: now.contactPhone ?? '' });
  const [busy, setBusy] = useState(false);
  const set = (k: keyof typeof f) => (e: { target: { value: string } }) => setF({ ...f, [k]: e.target.value });

  const save = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      // An emptied field is sent as null, so it is cleared.
      const saved = await apiPatch<University>(`/universities/${u.id}`, Object.fromEntries(Object.entries(f).map(([k, v]) => [k, v.trim() || null])));
      const renamed = !!saved.pendingChanges && ('name' in saved.pendingChanges || 'shortName' in saved.pendingChanges);
      toast.success(renamed ? 'Saved. The name changes on the website once a second person approves it.' : 'Saved');
      onSaved();
    } catch (err) {
      toast.error((err as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Card title="Name and contact person" subtitle="The contact person is for our team only. Athletes do not see it.">
      <form onSubmit={save}>
        <fieldset disabled={!canEdit} className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Field label="Full name" required><Input aria-label="Full name" value={f.name} onChange={set('name')} required minLength={2} maxLength={200} /></Field>
          <Field label="Short name" hint="Used in scholarship codes, e.g. IES."><Input aria-label="Short name" value={f.shortName} onChange={set('shortName')} maxLength={40} /></Field>
          <Field label="Contact person"><Input aria-label="Contact person" value={f.contactName} onChange={set('contactName')} maxLength={120} placeholder="Registrar" /></Field>
          <Field label="Phone"><Input aria-label="Phone" value={f.contactPhone} onChange={set('contactPhone')} maxLength={20} inputMode="tel" /></Field>
          <Field label="Email"><Input aria-label="Email" type="email" value={f.contactEmail} onChange={set('contactEmail')} /></Field>
        </fieldset>
        {canEdit && <Button type="submit" className="mt-5" loading={busy}>Save</Button>}
      </form>
    </Card>
  );
}

export default function UniversityPage() {
  const { id } = useParams<{ id: string }>();
  const toast = useToast();
  const { user } = useAuth();
  const canEdit = can(user, 'catalogue.edit');
  const canPublish = can(user, 'catalogue.publish');
  const canAddLogins = can(user, 'staff.manage');
  const [tab, setTab] = useUrlState<Tab>('tab', 'programs', TABS);
  const { data: u, mutate } = useApi<Detail>(`/universities/${id}`);
  const [down, setDown] = useState(false);

  if (!u) return <PageLoader />;
  const create = canEdit && <Link href={`/programs/new?universityId=${id}`}><Button size="sm">New scholarship</Button></Link>;

  const takeDown = async () => {
    try {
      await apiPatch(`/universities/${id}`, { status: 'INACTIVE' });
      toast.success('Taken off the website. A second person has to publish it again.');
      setDown(false);
      void mutate();
    } catch (e) {
      toast.error((e as Error).message);
    }
  };

  return (
    <div className="space-y-6">
      <BackLink to="/universities">← Universities</BackLink>
      <PageHeader title={u.name} subtitle={[u.city, u.state, u.website].filter(Boolean).join(' · ')} actions={
          <>
            <StatusBadge status={u.status} label={u.status === 'ACTIVE' ? 'On the website' : undefined} />
            {canPublish && u.status === 'ACTIVE' && <Button size="sm" variant="ghost" onClick={() => setDown(true)}>Take off the website</Button>}
          </>
        }
      />
      <PublishPanel kind="universities" item={u} onDone={() => void mutate()} />
      {canEdit && <NextSteps u={u} onOpen={setTab} />}
      <Tabs
        tabs={[
          { value: 'programs' as const, label: 'Scholarships', count: u.programs.length },
          { value: 'profile' as const, label: 'Public page' },
          { value: 'details' as const, label: 'Name and contact' },
          ...(canAddLogins ? [{ value: 'logins' as const, label: 'Logins' }] : []),
        ]}
        value={tab}
        onChange={setTab}
      />

      {tab === 'programs' && (u.programs.length === 0 ? (
        <EmptyState title="No scholarships yet" action={create}>Choose half or full fee, type the tuition fee and the number of seats. That is enough to start.</EmptyState>
      ) : (
        <Card title="Scholarships" actions={create} padded={false}>
          <Table>
            <thead>
              <tr>
                <Th>Scholarship</Th>
                <Th>Starts in</Th>
                <Th className="text-right">Seats</Th>
                <Th className="text-right">Given</Th>
                <Th className="text-right">Reserved</Th>
                <Th>Status</Th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {u.programs.map((p) => (
                <tr key={p.id} className="hover:bg-slate-50">
                  <Td><Link href={`/programs/${p.id}`} className="font-semibold text-slate-900 hover:text-brand-700">{p.name}</Link><span className="block font-mono text-xs text-slate-400">{p.code}</span></Td>
                  <Td>{p.academicYear}</Td>
                  <Td className="text-right">{p.seatsTotal}</Td>
                  <Td className="text-right">{p.seatsAwarded}</Td>
                  <Td className="text-right">{p.seatsReserved}</Td>
                  <Td><StatusBadge status={p.status} />{p.submittedAt && <span className="mt-1 block text-xs font-semibold text-amber-700">To approve</span>}</Td>
                </tr>
              ))}
            </tbody>
          </Table>
        </Card>
      ))}
      {tab === 'profile' && <UniversityProfileEditor key={u.id} university={{ ...u, ...u.pendingChanges }} canEdit={canEdit} canFeature={canPublish} onSaved={() => void mutate()} />}
      {tab === 'details' && <Contact key={u.id} u={u} canEdit={canEdit} onSaved={() => void mutate()} />}
      {tab === 'logins' && canAddLogins && <UniversityLogins universityId={u.id} universityName={u.name} canManage />}

      <Modal
        open={down}
        onClose={() => setDown(false)}
        title={`Take ${u.name} off the website`}
        footer={
          <>
            <Button variant="secondary" onClick={() => setDown(false)}>Cancel</Button>
            <Button variant="danger" onClick={takeDown}>Take off the website</Button>
          </>
        }
      >
        <p className="text-sm text-slate-700">Its page and its scholarships disappear from the public website straight away. To bring it back, a second person has to publish it.</p>
      </Modal>
    </div>
  );
}
