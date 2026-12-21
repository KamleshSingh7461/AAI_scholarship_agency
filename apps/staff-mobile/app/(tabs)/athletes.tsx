import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { FlatList, Pressable, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { PROFILE_STATUS, type AthleteBasics } from '@/lib/athletes';
import { prettyPhone } from '@/lib/chats';
import { statusLabel } from '@/lib/format';
import type { Page } from '@/lib/types';
import { useApi } from '@/lib/use-api';
import { useSearch } from '@/lib/use-search';
import { Badge, Button, EmptyState, ErrorState, Loader } from '@/ui/components';
import { Chips } from '@/ui/chips';
import { Field } from '@/ui/field';
import { Text } from '@/ui/text';
import { colors, space } from '@/ui/theme';

const PAGE = 25;
const MAX = 100;

/** Every athlete with an account, also those who have not sent their profile yet. */
export default function Athletes() {
  const insets = useSafeAreaInsets();
  const { text, setText, q } = useSearch();
  const [status, setStatus] = useState('ALL');
  const [size, setSize] = useState(PAGE);
  useEffect(() => setSize(PAGE), [q, status]);
  // A search looks through everybody
  const list = useApi<Page<AthleteBasics>>('/athletes', { q, status: q ? 'ALL' : status, pageSize: size });
  const total = list.data?.total ?? 0;
  const shown = list.data?.items.length ?? 0;
  return (
    <FlatList
      style={{ flex: 1, backgroundColor: colors.paper }}
      contentContainerStyle={{ paddingBottom: insets.bottom + space.xxl, width: '100%', maxWidth: 640, alignSelf: 'center' }}
      keyboardShouldPersistTaps="handled"
      data={list.data?.items ?? []}
      keyExtractor={(a) => a.profileId}
      refreshing={list.refreshing}
      onRefresh={() => void list.refresh()}
      ListHeaderComponent={
        <View style={{ padding: space.lg, gap: space.md }}>
          <Field value={text} onChangeText={setText} placeholder="Name, athlete code or number" accessibilityLabel="Search athletes" autoCorrect={false} />
          {q ? null : <Chips value={status} onChange={setStatus} options={[{ value: 'ALL', label: 'All' }, ...Object.entries(PROFILE_STATUS).map(([value, s]) => ({ value, label: s.label }))]} />}
          {list.data ? <Text style={{ fontSize: 13.5, color: colors.slate500 }}>{total === 1 ? '1 athlete' : `${total} athletes`}</Text> : null}
        </View>
      }
      renderItem={({ item: a }) => (
        <Pressable onPress={() => router.push({ pathname: '/athletes/[id]', params: { id: a.profileId } })} accessibilityRole="button" style={({ pressed }) => [st.row, pressed && { backgroundColor: colors.slate100 }]}>
          <View style={{ flex: 1, gap: 3 }}>
            <Text style={{ fontSize: 16.5, fontWeight: '700' }} numberOfLines={1}>
              {a.fullName ?? 'No name yet'}
            </Text>
            <Text style={{ fontSize: 13.5, color: colors.slate600 }} numberOfLines={1}>
              {[a.athleteCode, a.primarySport, a.isMinor ? 'under 18' : null].filter(Boolean).join(' · ')}
            </Text>
            <Text style={{ fontSize: 13.5, color: colors.slate500 }}>{prettyPhone(a.phone)}</Text>
          </View>
          <Badge label={PROFILE_STATUS[a.status]?.label ?? statusLabel(a.status)} tone={PROFILE_STATUS[a.status]?.tone} />
        </Pressable>
      )}
      ListEmptyComponent={
        list.data ? (
          <View style={{ paddingHorizontal: space.lg }}>
            <EmptyState title="Nobody found" body={q ? 'Try only a part of the name, or the last digits of the number.' : 'No athlete here right now.'} />
          </View>
        ) : list.error ? (
          <ErrorState message={list.error.message} onRetry={list.reload} />
        ) : (
          <Loader />
        )
      }
      ListFooterComponent={
        shown < Math.min(MAX, total) ? (
          <Button title="Show more" variant="ghost" onPress={() => setSize((s) => Math.min(MAX, s + PAGE))} />
        ) : total > MAX ? (
          <Text style={{ padding: space.lg, textAlign: 'center', color: colors.slate500 }}>Only the first {MAX} are shown. Search to find the others.</Text>
        ) : undefined
      }
    />
  );
}

const st = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'flex-start', gap: space.md, paddingHorizontal: space.lg, paddingVertical: 13, borderTopWidth: 1, borderTopColor: colors.line, backgroundColor: colors.chalk },
});
