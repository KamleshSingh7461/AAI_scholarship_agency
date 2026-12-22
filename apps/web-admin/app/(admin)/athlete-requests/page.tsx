'use client';
import Link from 'next/link';
import { useState } from 'react';
import { apiPost, date } from '@aci/web-shared';
import { useApi } from '@aci/web-shared/hooks';
import { Button, Card, EmptyState, Field, Input, Modal, PageHeader, PageLoader, Pagination, StatusBadge, Table, Tabs, Td, Textarea, Th, useToast } from '@aci/web-shared/ui';
import { downloadFile } from '@/lib/download';
import type { Paged } from '@/lib/types';
import { refreshUniversityCounts } from '@/lib/new-requests';
import { useUrlState } from '@/lib/url-state';

interface Received {
  id: string;
  athleteCode: string;
  athleteName: string;
  sport: string | null;
  status: string;
  sentAt: string;
  universityNote: string | null;
  applicationId: string | null;
}
const TABS = ['SENT', 'INTERESTED', 'NOT_SELECTED', 'CONVERTED', ''];
const LABEL: Record<string, string> = { '': 'All', SENT: 'Waiting for your answer', INTERESTED: 'Interested', NOT_SELECTED: 'Not selected', CONVERTED: 'Scholarship application' };

/** Athletes who asked for this university without a listed scholarship, as sent by our team. */
export default function AthleteRequestsPage() {
  const toast = useToast();
  const [status, setStatus] = useUrlState('status', 'SENT', TABS);
  const [q, setQ] = useUrlState('q', '');
  const [page, setPage] = useUrlState('page', 1);
  const { data, mutate } = useApi<Paged<Received>>('/applications/received-requests', { status, q, page, pageSize: 25 });
  const [answer, setAnswer] = useState<null | { r: Received; interested: boolean }>(null);
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const counts = data?.statusCounts ?? {};

  const summary = async (r: Received) => {
    try {
      await downloadFile(`/applications/received-requests/${r.id}/summary`, `${r.athleteCode}-summary.pdf`);
    } catch (e) {
      toast.error((e as Error).message);
    }
  };
  const send = async () => {
    if (!answer) return;
    setBusy(true);
    try {
      await apiPost(`/applications/received-requests/${answer.r.id}/answer`, { interested: answer.interested, note: note.trim() || undefined });
      toast.success('Answer sent to Alumni Connect India');
      setAnswer(null);
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setBusy(false);
      void mutate();
      void refreshUniversityCounts();
    }
  };
  const ask = (r: Received, interested: boolean) => {
    setNote('');
    setAnswer({ r, interested });
  };

  return (
    <div>
      <PageHeader title="Athlete requests" breadcrumb="Home / Athlete requests" subtitle="Athletes who want to join your university but did not choose a scholarship. Tell us if you are interested; we then set up the scholarship with you." />
      <Card padded={false}>
        <div className="space-y-3 border-b border-slate-100 p-4">
          <label className="relative block max-w-md">
            <Input placeholder="Search name or athlete ID" value={q} onChange={(e) => (setQ(e.target.value), setPage(1))} />
          </label>
          <Tabs
            tabs={TABS.map((s) => ({ value: s, label: LABEL[s], count: s ? counts[s] ?? 0 : Object.values(counts).reduce((a, b) => a + b, 0) }))}
            value={status}
            onChange={(v) => (setStatus(v), setPage(1))}
          />
        </div>
        {!data ? (
          <PageLoader />
        ) : data.items.length === 0 ? (
          <div className="p-6"><EmptyState title="No requests here" /></div>
        ) : (
          <>
            <Table>
              <thead>
                <tr>
                  <Th>Athlete</Th>
                  <Th>Sport</Th>
                  <Th>Sent to you</Th>
                  <Th>Status</Th>
                  <Th />
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {data.items.map((r) => (
                  <tr key={r.id}>
                    <Td><span className="font-semibold text-slate-900">{r.athleteName}</span><span className="block text-xs text-slate-500">{r.athleteCode}</span></Td>
                    <Td>{r.sport ?? '—'}</Td>
                    <Td className="whitespace-nowrap">{date(r.sentAt)}</Td>
                    <Td><StatusBadge status={r.status} label={LABEL[r.status]} />{r.universityNote && <span className="mt-1 block text-xs text-slate-500">{r.universityNote}</span>}</Td>
                    <Td>
                      <div className="flex flex-wrap justify-end gap-2">
                        <Button size="sm" variant="secondary" onClick={() => summary(r)}>Summary (PDF)</Button>
                        {r.status === 'SENT' && (
                          <>
                            <Button size="sm" variant="success" onClick={() => ask(r, true)}>Interested</Button>
                            <Button size="sm" variant="ghost" onClick={() => ask(r, false)}>Not selected</Button>
                          </>
                        )}
                        {r.applicationId && <Link href={`/applications/${r.applicationId}`}><Button size="sm" variant="secondary">Open application</Button></Link>}
                      </div>
                    </Td>
                  </tr>
                ))}
              </tbody>
            </Table>
            <Pagination page={data.page} totalPages={data.totalPages} total={data.total} onPage={setPage} />
          </>
        )}
      </Card>
      <Modal
        open={!!answer}
        onClose={() => setAnswer(null)}
        title={answer ? `${answer.r.athleteName}: ${answer.interested ? 'interested' : 'not selected'}` : ''}
        footer={
          <>
            <Button variant="secondary" onClick={() => setAnswer(null)}>Cancel</Button>
            <Button variant={answer?.interested ? 'success' : 'danger'} loading={busy} onClick={send}>Send answer</Button>
          </>
        }
      >
        <div className="space-y-4">
          <p className="text-sm text-slate-700">
            {answer?.interested
              ? 'Our team contacts you about the scholarship, then sends you an application to approve. This does not promise a seat yet.'
              : 'The athlete is told that they were not selected. You cannot change this afterwards.'}
          </p>
          <Field label="Note for Alumni Connect India (optional)" hint="The athlete does not see it.">
            <Textarea aria-label="Note" value={note} onChange={(e) => setNote(e.target.value)} maxLength={1000} />
          </Field>
        </div>
      </Modal>
    </div>
  );
}
