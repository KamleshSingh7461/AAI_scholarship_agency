import { useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';
import { useAuth } from '@/auth/auth-context';
import { api } from '@/lib/api';
import { CHAT_STATUS, INBOX, prettyPhone, type ChatDetail } from '@/lib/chats';
import { statusLabel } from '@/lib/format';
import { useApi } from '@/lib/use-api';
import { Badge, Button, Card, ErrorState, Loader, Row } from '@/ui/components';
import { Screen } from '@/ui/screen';
import { Text } from '@/ui/text';
import { colors, space } from '@/ui/theme';
import { useToast } from '@/ui/toast';

interface Athlete {
  none?: true;
  fullName: string | null;
  athleteCode: string | null;
  primarySport: string | null;
  city: string | null;
  state: string | null;
  stage: string;
  stepsCompleted: number;
  stepsTotal: number;
}

/** Who the person is, who answers them, and closing the chat. */
export default function ChatDetails() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { user } = useAuth();
  const toast = useToast();
  const base = `${INBOX}/${id}`;
  const chat = useApi<ChatDetail>(base);
  const athlete = useApi<Athlete>(`${base}/athlete`);
  const staff = useApi<{ id: string; fullName: string | null }[]>(`${INBOX}/staff`);
  const [busy, setBusy] = useState<string | null>(null);
  const [choosing, setChoosing] = useState(false);

  const act = async (path: 'assign' | 'status', body: object, done: string) => {
    setBusy(path);
    try {
      await api(`${base}/${path}`, { body });
      toast(done);
      setChoosing(false);
    } catch (e) {
      toast((e as Error).message, 'error');
    } finally {
      await chat.reload();
      setBusy(null);
    }
  };

  const c = chat.data;
  if (!c) return chat.error ? <ErrorState message={chat.error.message} onRetry={chat.reload} /> : <Loader />;
  const mine = c.assigneeId === user?.id;
  const a = athlete.data && !athlete.data.none ? athlete.data : null;
  const place = a ? [a.city, a.state].filter(Boolean).join(', ') : '';
  return (
    <Screen refreshing={chat.refreshing} onRefresh={() => void Promise.all([chat.refresh(), athlete.reload()])}>
      <Card title="Chat" right={<Badge label={CHAT_STATUS[c.status].label} tone={CHAT_STATUS[c.status].tone} />}>
        <Row label="WhatsApp name" value={c.profileName ?? '—'} />
        <Row label="Number" value={prettyPhone(c.phone)} />
        <Row label="Answered by" value={mine ? 'You' : (c.assigneeName ?? 'Nobody')} />
        <Row label="Auto-reply" value={c.botMode === 'BOT' ? 'On' : 'Off, the team answers'} last />
        <View style={{ gap: space.sm, marginTop: space.md }}>
          {mine ? null : <Button title={c.assigneeId ? 'Take over' : 'Take this chat'} loading={busy === 'assign'} onPress={() => void act('assign', { assigneeId: user!.id }, 'You answer this chat now')} />}
          <Button title="Give to a colleague" variant="secondary" onPress={() => setChoosing((v) => !v)} />
          {choosing
            ? staff.data
                ?.filter((s) => s.id !== c.assigneeId && s.id !== user?.id)
                .map((s) => <Button key={s.id} title={s.fullName ?? 'Staff member'} variant="ghost" onPress={() => void act('assign', { assigneeId: s.id }, `Given to ${s.fullName ?? 'your colleague'}`)} />)
            : null}
          {mine ? <Button title="Put back in the queue" variant="ghost" onPress={() => void act('assign', { assigneeId: null }, 'Back in the queue')} /> : null}
          {c.status === 'RESOLVED' ? (
            <Button title="Open again" variant="secondary" loading={busy === 'status'} onPress={() => void act('status', { status: 'OPEN' }, 'Chat opened again')} />
          ) : (
            <Button title="Close this chat" variant="secondary" loading={busy === 'status'} onPress={() => void act('status', { status: 'RESOLVED' }, 'Chat closed')} />
          )}
        </View>
      </Card>
      <Card title="Athlete">
        {a ? (
          <>
            <Row label="Name" value={a.fullName ?? '—'} />
            <Row label="Code" value={a.athleteCode ?? '—'} />
            <Row label="Sport" value={a.primarySport ?? '—'} />
            <Row label="Place" value={place || '—'} />
            <Row label="Profile" value={`${statusLabel(a.stage)}, ${a.stepsCompleted} of ${a.stepsTotal} steps`} last />
          </>
        ) : (
          <Text style={{ color: colors.slate600, lineHeight: 21 }}>{athlete.data ? 'No athlete account with this number.' : athlete.error ? athlete.error.message : 'Looking for the account…'}</Text>
        )}
      </Card>
    </Screen>
  );
}
