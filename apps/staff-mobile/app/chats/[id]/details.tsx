import { Ionicons } from '@expo/vector-icons';
import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { useAuth } from '@/auth/auth-context';
import { api } from '@/lib/api';
import { addTag, CHAT_STATUS, chatName, INBOX, prettyPhone, tagName, type ChatCounts, type ChatDetail, type ChatStatus, type Colleague } from '@/lib/chats';
import { ago, statusLabel } from '@/lib/format';
import { remindAbout } from '@/lib/remind-about';
import { useApi } from '@/lib/use-api';
import { Badge, Button, Card, ErrorState, Loader, Row } from '@/ui/components';
import { Chips } from '@/ui/chips';
import { Field } from '@/ui/field';
import { Screen } from '@/ui/screen';
import { Text } from '@/ui/text';
import { colors, space } from '@/ui/theme';
import { useToast } from '@/ui/toast';

interface Athlete {
  none?: true;
  profileId: string;
  fullName: string | null;
  athleteCode: string | null;
  primarySport: string | null;
  age: number | null;
  gender: string | null;
  email: string | null;
  city: string | null;
  state: string | null;
  stage: string;
  stepsCompleted: number;
  stepsTotal: number;
  updatedAt: string;
}
interface Step {
  id: string;
  kind: string;
  body: string | null;
  actorName: string | null;
  createdAt: string;
}

/** Who the person is, who answers them, how far the chat is, its tags and what happened in it. */
export default function ChatDetails() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { user } = useAuth();
  const toast = useToast();
  const base = `${INBOX}/${id}`;
  const chat = useApi<ChatDetail>(base);
  const athlete = useApi<Athlete>(`${base}/athlete`);
  const staff = useApi<Colleague[]>(`${INBOX}/staff`);
  const history = useApi<Step[]>(`${base}/history`);
  const counts = useApi<ChatCounts>(`${INBOX}/counts`);
  const [busy, setBusy] = useState<string | null>(null);
  const [choosing, setChoosing] = useState(false);
  const [tag, setTag] = useState('');
  const [all, setAll] = useState(false);

  const act = async (path: 'assign' | 'status' | 'bot' | 'tags', body: object, done: string) => {
    if (busy) return;
    setBusy(path);
    try {
      await api(`${base}/${path}`, { method: path === 'tags' ? 'PUT' : 'POST', body });
      toast(done);
      setChoosing(false);
    } catch (e) {
      toast((e as Error).message, 'error');
    } finally {
      await Promise.all([chat.reload(), history.reload()]);
      setBusy(null);
    }
  };

  const c = chat.data;
  if (!c) return chat.error ? <ErrorState message={chat.error.message} onRetry={chat.reload} /> : <Loader />;
  const mine = c.assigneeId === user?.id;
  const a = athlete.data && !athlete.data.none ? athlete.data : null;
  const bot = c.botMode === 'BOT';
  const typed = tag.trim().toLowerCase();
  const known = (counts.data?.tags ?? []).map((t) => t.value).filter((t) => !c.tags.includes(t) && t.includes(typed));
  const add = (text: string) => {
    const tags = addTag(c.tags, text);
    setTag('');
    if (tags !== c.tags) void act('tags', { tags }, 'Tag added');
  };
  const steps = history.data ?? [];
  return (
    <Screen refreshing={chat.refreshing} onRefresh={() => void Promise.all([chat.refresh(), athlete.reload(), history.reload(), counts.reload()])}>
      <Card title="Chat" right={<Badge label={CHAT_STATUS[c.status].label} tone={CHAT_STATUS[c.status].tone} />}>
        <Row label="WhatsApp name" value={c.profileName ?? '—'} />
        <Row label="Number" value={prettyPhone(c.phone)} />
        <Row label="Answered by" value={mine ? 'You' : (c.assigneeName ?? 'Nobody')} />
        <Row label="Started" value={`${ago(c.createdAt)}${c.source === 'website' ? ', from the website' : ''}`} />
        <Row label="Last message from them" value={c.lastInboundAt ? ago(c.lastInboundAt) : 'None yet'} last={!c.optedOut} />
        {c.optedOut ? <Row label="Broadcasts" value="They do not want them" last /> : null}
        <View style={{ gap: space.sm, marginTop: space.md }}>
          {mine ? null : <Button title={c.assigneeId ? 'Take over' : 'Take this chat'} loading={busy === 'assign'} onPress={() => void act('assign', { assigneeId: user!.id }, 'You answer this chat now')} />}
          <Button title="Remind me" icon="alarm-outline" variant="secondary" onPress={() => remindAbout('CHAT', id, chatName(c))} />
          <Button title="Give to a colleague" variant="secondary" onPress={() => setChoosing((v) => !v)} />
          {choosing
            ? staff.data
                ?.filter((s) => s.id !== c.assigneeId && s.id !== user?.id)
                .map((s) => <Button key={s.id} title={s.fullName ?? prettyPhone(s.phone)} variant="ghost" onPress={() => void act('assign', { assigneeId: s.id }, `Given to ${s.fullName ?? 'your colleague'}`)} />)
            : null}
          {c.assigneeId ? <Button title="Put back in the queue" variant="ghost" onPress={() => void act('assign', { assigneeId: null }, 'Back in the queue')} /> : null}
        </View>
      </Card>

      <Card title="Where it stands">
        <Chips
          wrap
          value={c.status}
          onChange={(status) => status !== c.status && void act('status', { status }, status === 'RESOLVED' ? 'Chat closed' : 'Saved')}
          options={(Object.keys(CHAT_STATUS) as ChatStatus[]).map((s) => ({ value: s, label: CHAT_STATUS[s].label }))}
        />
        {c.botEnabled ? (
          <View style={{ marginTop: space.lg, gap: space.sm }}>
            <Text style={st.text}>{bot ? 'The auto-reply answers this chat. It stops as soon as you write.' : 'The auto-reply is quiet here, because the team answers. Closing the chat turns it on again.'}</Text>
            <Button
              title={bot ? 'Stop the auto-reply here' : 'Give back to the auto-reply'}
              variant="secondary"
              loading={busy === 'bot'}
              onPress={() => void act('bot', { on: !bot }, bot ? 'Auto-reply stopped in this chat' : 'The auto-reply answers again')}
            />
          </View>
        ) : null}
      </Card>

      <Card title="Tags">
        <View style={{ gap: space.md }}>
          {c.tags.length ? (
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.sm }}>
              {c.tags.map((t) => (
                <Pressable key={t} disabled={!!busy} onPress={() => void act('tags', { tags: c.tags.filter((x) => x !== t) }, 'Tag removed')} accessibilityRole="button" accessibilityLabel={`Remove the tag ${tagName(t)}`} style={st.tag}>
                  <Text style={{ fontSize: 14, fontWeight: '600' }}>{tagName(t)}</Text>
                  <Ionicons name="close" size={16} color={colors.slate600} />
                </Pressable>
              ))}
            </View>
          ) : (
            <Text style={st.text}>No tags yet.</Text>
          )}
          <Field value={tag} onChangeText={setTag} maxLength={40} placeholder="Add a tag" accessibilityLabel="Add a tag" autoCapitalize="none" returnKeyType="done" onSubmitEditing={() => add(tag)} hint="Campaigns can use these tags too." />
          {typed ? <Button title={`Add “${typed}”`} variant="secondary" loading={busy === 'tags'} onPress={() => add(tag)} /> : null}
          {known.length ? <Chips value={null} onChange={add} options={known.slice(0, 12).map((t) => ({ value: t, label: tagName(t) }))} /> : null}
        </View>
      </Card>

      <Card title="Athlete">
        {a ? (
          <>
            <Row label="Name" value={a.fullName ?? '—'} />
            <Row label="Code" value={a.athleteCode ?? '—'} />
            <Row label="Sport" value={a.primarySport ?? '—'} />
            <Row label="Age" value={[a.age, a.gender ? statusLabel(a.gender) : null].filter((x) => x != null).join(', ') || '—'} />
            <Row label="Place" value={[a.city, a.state].filter(Boolean).join(', ') || '—'} />
            <Row label="Email" value={a.email ?? '—'} />
            <Row label="Profile" value={`${statusLabel(a.stage)}, ${a.stepsCompleted} of ${a.stepsTotal} steps`} />
            <Row label="Changed" value={ago(a.updatedAt)} last />
            <Button title="What is missing" variant="secondary" style={{ marginTop: space.md }} onPress={() => router.push({ pathname: '/athletes/[id]', params: { id: a.profileId } })} />
          </>
        ) : (
          <Text style={st.text}>{athlete.data ? 'No athlete account with this number.' : athlete.error ? athlete.error.message : 'Looking for the account…'}</Text>
        )}
      </Card>

      {steps.length ? (
        <Card title="History">
          {(all ? steps : steps.slice(0, 6)).map((h, i) => (
            <View key={h.id} style={[{ paddingVertical: 9, gap: 2 }, i > 0 && { borderTopWidth: 1, borderTopColor: colors.line }]}>
              <Text style={{ fontSize: 14.5, lineHeight: 20 }}>{h.kind === 'note' ? `Note: ${h.body}` : h.body}</Text>
              <Text style={{ fontSize: 12.5, color: colors.slate500 }}>
                {h.actorName ?? 'System'}, {ago(h.createdAt)}
              </Text>
            </View>
          ))}
          {!all && steps.length > 6 ? <Button title={`Show all ${steps.length}`} variant="ghost" onPress={() => setAll(true)} /> : null}
        </Card>
      ) : null}
    </Screen>
  );
}

const st = StyleSheet.create({
  text: { fontSize: 14.5, lineHeight: 21, color: colors.slate600 },
  tag: { flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 40, paddingHorizontal: 14, borderRadius: 20, backgroundColor: colors.slate100 },
});
