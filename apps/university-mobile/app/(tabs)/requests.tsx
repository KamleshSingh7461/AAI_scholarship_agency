import { router } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';
import { api } from '@/lib/api';
import { sharePdf } from '@/lib/files';
import { ago } from '@/lib/format';
import { withCount } from '@/lib/scholarships';
import { REQUEST, REQUEST_TABS } from '@/lib/stages';
import type { Page } from '@/lib/types';
import { Button } from '@/ui/components';
import { Field } from '@/ui/field';
import { RecordList } from '@/ui/record-list';
import { Text } from '@/ui/text';
import { colors, space } from '@/ui/theme';
import { useToast } from '@/ui/toast';

const PATH = '/applications/received-requests';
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

/** Athletes who asked for this university without a listed scholarship, as sent by our team. */
export default function Requests() {
  const [tab, setTab] = useState(REQUEST_TABS[0]);
  return (
    <RecordList<Received, string, Page<Received> & { statusCounts: Record<string, number> }>
      path={PATH}
      query={{ status: tab === 'ALL' ? undefined : tab }}
      search="Name or athlete ID"
      choice={tab}
      onChoice={setTab}
      choices={(d) => REQUEST_TABS.map((t) => ({ value: t, label: withCount(REQUEST[t].label, d?.statusCounts[t]) }))}
      row={(r, reload) => ({
        title: r.athleteName,
        lines: [[r.athleteCode, r.sport].filter(Boolean).join(' · '), `Sent to you ${ago(r.sentAt)}`, r.universityNote && `Your note: ${r.universityNote}`],
        badge: REQUEST[r.status] ?? { label: r.status },
        footer: <Actions r={r} reload={reload} />,
      })}
      empty={tab === 'SENT' ? 'No athlete waits for your answer.' : 'No request is in this state.'}
    />
  );
}

function Actions({ r, reload }: { r: Received; reload: () => Promise<unknown> }) {
  const toast = useToast();
  const [interested, setInterested] = useState<boolean | null>(null);
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState<'pdf' | 'send' | null>(null);
  const run = async (kind: 'pdf' | 'send', fn: () => Promise<unknown>) => {
    setBusy(kind);
    try {
      await fn();
    } catch (e) {
      toast((e as Error).message, 'error');
    } finally {
      setBusy(null);
    }
  };
  const send = () =>
    run('send', async () => {
      try {
        await api(`${PATH}/${r.id}/answer`, { body: { interested, note: note.trim() || undefined } });
        toast('Answer sent to Alumni Connect India');
        setInterested(null);
      } finally {
        await reload();
      }
    });
  return (
    <View style={{ gap: space.sm, marginTop: space.md }}>
      {interested === null ? (
        <>
          <Button title="Open the summary (PDF)" icon="document-text-outline" variant="secondary" loading={busy === 'pdf'} onPress={() => void run('pdf', () => sharePdf(`${PATH}/${r.id}/summary`, `${r.athleteCode}-summary.pdf`))} />
          {r.status === 'SENT' ? (
            <View style={{ flexDirection: 'row', gap: space.sm }}>
              <Button title="Interested" style={{ flex: 1 }} onPress={() => setInterested(true)} />
              <Button title="Not selected" variant="secondary" style={{ flex: 1 }} onPress={() => setInterested(false)} />
            </View>
          ) : null}
          {r.applicationId ? <Button title="Open the application" variant="secondary" onPress={() => router.push({ pathname: '/applications/[id]', params: { id: r.applicationId! } })} /> : null}
        </>
      ) : (
        <>
          <Text style={{ fontSize: 14.5, lineHeight: 21, color: colors.slate600 }}>
            {interested
              ? 'Our team contacts you about the scholarship, then sends you an application to approve. This does not promise a seat yet.'
              : 'The athlete is told that they were not selected. You cannot change this afterwards.'}
          </Text>
          <Field label="Note for Alumni Connect India (optional)" hint="The athlete does not see it." value={note} onChangeText={setNote} multiline maxLength={1000} />
          <Button title={interested ? 'Send: interested' : 'Send: not selected'} loading={busy === 'send'} onPress={() => void send()} />
          <Button title="Cancel" variant="ghost" onPress={() => setInterested(null)} />
        </>
      )}
    </View>
  );
}
