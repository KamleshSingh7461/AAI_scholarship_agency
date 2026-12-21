import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { FlatList, Pressable, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useAuth } from '@/auth/auth-context';
import { api } from '@/lib/api';
import {
  CHAT_STATUS,
  chatName,
  filterCount,
  filterQuery,
  INBOX,
  listTime,
  newNumber,
  NO_FILTER,
  prettyPhone,
  replyLimit,
  tagName,
  type Chat,
  type ChatCounts,
  type ChatFilter,
  type ChatList,
  type ChatStatus,
  type Colleague,
} from '@/lib/chats';
import { useOpenChat } from '@/lib/open-chat';
import { useApi } from '@/lib/use-api';
import { usePoll } from '@/lib/use-poll';
import { useSearch } from '@/lib/use-search';
import { Badge, Button, Card, EmptyState, ErrorState, Loader } from '@/ui/components';
import { Chips } from '@/ui/chips';
import { Field } from '@/ui/field';
import { Choice } from '@/ui/form';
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
  const { text, setText, q } = useSearch();
  const start = useOpenChat();
  const [pages, setPages] = useState(1);
  const [filter, setFilter] = useState<ChatFilter>(NO_FILTER);
  const [choosing, setChoosing] = useState(false);
  const filters = filterCount(filter);
  useEffect(() => setPages(1), [tab, q, filter]);

  // A search looks through every chat, and a filter takes the place of the row of choices
  const list = useApi<ChatList>(INBOX, { ...(q ? { q } : {}), ...(filters ? filterQuery(filter) : q ? {} : FILTER[tab]), limit: PAGE * pages });
  const counts = useApi<ChatCounts>(`${INBOX}/counts`);
  const me = useApi<Availability>('/notifications/whatsapp/availability');
  const staff = useApi<Colleague[]>(choosing ? `${INBOX}/staff` : null);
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
  const number = newNumber(q);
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
          <View style={{ flexDirection: 'row', gap: space.sm }}>
            <View style={{ flex: 1 }}>
              <Field value={text} onChangeText={setText} placeholder="Name, number or message" accessibilityLabel="Search chats" autoCorrect={false} />
            </View>
            <Button title={filters ? `Filter (${filters})` : 'Filter'} variant={filters ? 'dark' : 'secondary'} style={{ minHeight: 48 }} onPress={() => setChoosing((v) => !v)} />
          </View>
          {choosing ? (
            <Card>
              <View style={{ gap: space.lg }}>
                <Choice
                  label="Where it stands"
                  value={filter.status ?? 'ANY'}
                  onChange={(s) => setFilter({ ...filter, status: s === 'ANY' ? null : (s as ChatStatus) })}
                  options={[{ value: 'ANY', label: 'Any' }, ...(Object.keys(CHAT_STATUS) as ChatStatus[]).map((s) => ({ value: s as string, label: `${CHAT_STATUS[s].label}${count(n?.status[s])}` }))]}
                />
                <Choice
                  label="Read"
                  value={filter.unread ? 'NEW' : 'ANY'}
                  onChange={(v) => setFilter({ ...filter, unread: v === 'NEW' })}
                  options={[
                    { value: 'ANY', label: 'All' },
                    { value: 'NEW', label: `Not read by me${count(n?.unread)}` },
                  ]}
                />
                {staff.data?.length ? (
                  <Choice
                    label="Who answers"
                    value={filter.person ?? 'ANY'}
                    onChange={(p) => setFilter({ ...filter, person: p === 'ANY' ? null : p })}
                    options={[{ value: 'ANY', label: 'Anybody' }, { value: 'none', label: 'Nobody' }, ...staff.data.map((s) => ({ value: s.id, label: s.fullName ?? prettyPhone(s.phone) }))]}
                  />
                ) : null}
                {n?.tags.length ? (
                  <Choice
                    label="Tag"
                    value={filter.tag ?? 'ANY'}
                    onChange={(t) => setFilter({ ...filter, tag: t === 'ANY' ? null : t })}
                    options={[{ value: 'ANY', label: 'Any' }, ...n.tags.slice(0, 15).map((t) => ({ value: t.value, label: `${tagName(t.value)} (${t.count})` }))]}
                  />
                ) : null}
                <Button title="Show the chats" onPress={() => setChoosing(false)} />
                {filters ? <Button title="Remove all filters" variant="ghost" onPress={() => setFilter(NO_FILTER)} /> : null}
              </View>
            </Card>
          ) : null}
          {q || filters ? null : (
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
              title={q || filters ? 'No chat found' : tab === 'answer' ? 'All answered' : 'No chats here'}
              body={number ? 'There is no chat with this number yet. The first message has to be an approved template.' : filters ? 'No chat fits this filter.' : q ? 'Try a part of the name, or type a full mobile number to start a new chat.' : tab === 'answer' ? 'Nobody waits for an answer right now.' : undefined}
              action={number ? <Button title={`Write to ${prettyPhone(number)}`} loading={start.opening} onPress={() => void start.open(number)} /> : undefined}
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
  const { user } = useAuth();
  const unread = c.unreadCount > 0;
  const limit = replyLimit(c, Date.now());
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
          {c.lastDirection === 'OUT' && !c.waitingText ? 'Us: ' : ''}
          {c.waitingText ?? c.lastMessagePreview ?? 'No messages yet'}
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
          {c.assigneeId === user?.id ? 'With you' : c.assigneeName ? `With ${c.assigneeName}` : c.botMode === 'BOT' && c.status !== 'RESOLVED' ? 'Auto-reply answers' : 'With nobody'}
        </Text>
        {c.source === 'website' ? <Text style={{ fontSize: 13, color: colors.slate500 }}>Website</Text> : null}
        {limit ? <Text style={{ fontSize: 13, fontWeight: '700', color: colors.brand700 }}>{limit}</Text> : null}
      </View>
      {c.tags.length ? (
        <Text style={{ fontSize: 13, color: colors.slate600 }} numberOfLines={1}>
          Tags: {c.tags.map(tagName).join(', ')}
        </Text>
      ) : null}
    </Pressable>
  );
}

const st = StyleSheet.create({
  row: { paddingHorizontal: space.lg, paddingVertical: 13, gap: 6, borderTopWidth: 1, borderTopColor: colors.line, backgroundColor: colors.chalk },
  count: { minWidth: 22, height: 22, borderRadius: 11, paddingHorizontal: 6, backgroundColor: colors.accent600, alignItems: 'center', justifyContent: 'center' },
});
