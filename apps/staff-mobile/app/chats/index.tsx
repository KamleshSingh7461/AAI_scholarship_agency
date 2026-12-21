import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { FlatList, Pressable, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { api } from '@/lib/api';
import { CHAT_STATUS, chatName, INBOX, listTime, type Chat, type ChatCounts, type ChatList } from '@/lib/chats';
import { useApi } from '@/lib/use-api';
import { usePoll } from '@/lib/use-poll';
import { Badge, Button, EmptyState, ErrorState, Loader } from '@/ui/components';
import { Chips } from '@/ui/chips';
import { Field } from '@/ui/field';
import { Text } from '@/ui/text';
import { colors, space } from '@/ui/theme';
import { useToast } from '@/ui/toast';

type Tab = 'answer' | 'mine' | 'none' | 'all';
const FILTER: Record<Tab, Record<string, string>> = {
  answer: { unanswered: 'true' },
  mine: { assignee: 'me', status: 'active' },
  none: { assignee: 'none', status: 'active' },
  all: {},
};
const PAGE = 40;
interface Availability {
  routingEnabled: boolean;
  inRotation: boolean;
  available: boolean;
}

export default function Chats() {
  const insets = useSafeAreaInsets();
  const toast = useToast();
  const [tab, setTab] = useState<Tab>('answer');
  const [text, setText] = useState('');
  const [q, setQ] = useState('');
  const [pages, setPages] = useState(1);
  useEffect(() => {
    const t = setTimeout(() => setQ(text.trim()), 300);
    return () => clearTimeout(t);
  }, [text]);
  useEffect(() => setPages(1), [tab, q]);

  // A search looks through every chat
  const list = useApi<ChatList>(INBOX, { ...(q ? { q } : FILTER[tab]), limit: PAGE * pages });
  const counts = useApi<ChatCounts>(`${INBOX}/counts`);
  const me = useApi<Availability>('/notifications/whatsapp/availability');
  usePoll(() => Promise.all([list.reload(), counts.reload()]), 8000);

  const toggle = async () => {
    try {
      await api('/notifications/whatsapp/availability', { method: 'PUT', body: { available: !me.data!.available } });
      toast(me.data!.available ? 'You are away: new chats go to the others' : 'You get new chats again');
      await me.reload();
    } catch (e) {
      toast((e as Error).message, 'error');
    }
  };

  const n = counts.data;
  const count = (x?: number) => (x ? ` (${x})` : '');
  const rows = [...(list.data?.unread ?? []), ...(list.data?.items ?? [])];
  const more = (list.data?.total ?? 0) - (list.data?.items.length ?? 0);
  return (
    <FlatList
      style={{ flex: 1, backgroundColor: colors.paper }}
      contentContainerStyle={{ paddingBottom: insets.bottom + space.xxl, width: '100%', maxWidth: 640, alignSelf: 'center' }}
      keyboardShouldPersistTaps="handled"
      data={rows}
      keyExtractor={(c) => c.id}
      refreshing={list.refreshing}
      onRefresh={() => void Promise.all([list.refresh(), counts.reload(), me.reload()])}
      renderItem={({ item }) => <ChatRow c={item} />}
      ListHeaderComponent={
        <View style={{ padding: space.lg, gap: space.md }}>
          {me.data?.routingEnabled && me.data.inRotation ? (
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.md }}>
              <Text style={{ flex: 1, fontSize: 14.5, color: colors.slate700 }}>{me.data.available ? 'New chats are given to you in turn.' : 'You are away. New chats go to the others.'}</Text>
              <Button title={me.data.available ? 'Go away' : 'I am back'} variant="secondary" style={{ minHeight: 44 }} onPress={() => void toggle()} />
            </View>
          ) : null}
          <Field value={text} onChangeText={setText} placeholder="Search name, number or message" accessibilityLabel="Search chats" autoCorrect={false} />
          {q ? null : (
            <Chips
              value={tab}
              onChange={setTab}
              options={[
                { value: 'answer', label: `To answer${count(n?.unanswered)}` },
                { value: 'mine', label: `Mine${count(n?.mine)}` },
                { value: 'none', label: `Nobody’s${count(n?.unassigned)}` },
                { value: 'all', label: 'All' },
              ]}
            />
          )}
        </View>
      }
      ListEmptyComponent={
        list.data ? (
          <View style={{ paddingHorizontal: space.lg }}>
            <EmptyState
              title={q ? 'No chat found' : tab === 'answer' ? 'All answered' : 'No chats here'}
              body={q ? 'Try a part of the name or number.' : tab === 'answer' ? 'Nobody waits for an answer right now.' : undefined}
            />
          </View>
        ) : list.error ? (
          <ErrorState message={list.error.message} onRetry={list.reload} />
        ) : (
          <Loader />
        )
      }
      ListFooterComponent={more > 0 ? <Button title={`Show more (${more})`} variant="ghost" onPress={() => setPages((p) => p + 1)} /> : undefined}
    />
  );
}

function ChatRow({ c }: { c: Chat }) {
  const unread = c.unreadCount > 0;
  return (
    <Pressable onPress={() => router.push({ pathname: '/chats/[id]', params: { id: c.id } })} accessibilityRole="button" style={({ pressed }) => [st.row, pressed && { backgroundColor: colors.slate100 }]}>
      <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: space.sm }}>
        <Text style={{ flex: 1, fontSize: 16.5, fontWeight: unread ? '800' : '600' }} numberOfLines={1}>
          {chatName(c)}
        </Text>
        <Text style={{ fontSize: 12.5, color: unread ? colors.accent700 : colors.slate500, fontWeight: unread ? '700' : '400' }}>{listTime(c.lastMessageAt)}</Text>
      </View>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.sm }}>
        <Text style={{ flex: 1, fontSize: 14.5, color: unread ? colors.ink : colors.slate500 }} numberOfLines={1}>
          {c.lastDirection === 'OUT' ? 'Us: ' : ''}
          {c.lastMessagePreview ?? 'No messages yet'}
        </Text>
        {unread ? (
          <View style={st.count}>
            <Text style={{ fontSize: 12, fontWeight: '800', color: colors.white }}>{c.unreadCount}</Text>
          </View>
        ) : null}
      </View>
      <View style={{ flexDirection: 'row', gap: space.sm, alignItems: 'center' }}>
        <Badge label={CHAT_STATUS[c.status].label} tone={CHAT_STATUS[c.status].tone} />
        <Text style={{ flex: 1, fontSize: 13, color: colors.slate500 }} numberOfLines={1}>
          {c.assigneeName ? `With ${c.assigneeName}` : c.botMode === 'BOT' && c.status !== 'RESOLVED' ? 'Auto-reply answers' : 'With nobody'}
        </Text>
      </View>
    </Pressable>
  );
}

const st = StyleSheet.create({
  row: { paddingHorizontal: space.lg, paddingVertical: 13, gap: 6, borderTopWidth: 1, borderTopColor: colors.line, backgroundColor: colors.chalk },
  count: { minWidth: 22, height: 22, borderRadius: 11, paddingHorizontal: 6, backgroundColor: colors.accent600, alignItems: 'center', justifyContent: 'center' },
});
