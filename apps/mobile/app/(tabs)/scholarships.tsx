import { useEffect, useState } from 'react';
import { FlatList, Pressable, RefreshControl, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import type { CatalogProgram, CatalogStats, Page } from '@/lib/types';
import { useApi } from '@/lib/use-api';
import { ProgrammeCard } from '@/ui/cards';
import { ErrorState, Loader } from '@/ui/components';
import { colors, radius, space } from '@/ui/theme';

/** Public catalogue with search and a sport filter (same query options as the website). */
export default function ScholarshipsScreen() {
  const [text, setText] = useState('');
  const [q, setQ] = useState('');
  const [sport, setSport] = useState('');
  const stats = useApi<CatalogStats>('/catalog/stats');
  const list = useApi<Page<CatalogProgram>>('/catalog/programs', { pageSize: 50, q, sport });

  // Search as you type, without a request per keystroke.
  useEffect(() => {
    const t = setTimeout(() => setQ(text.trim()), 350);
    return () => clearTimeout(t);
  }, [text]);

  const sports = stats.data?.sports ?? [];
  const items = list.data?.items ?? [];

  return (
    <FlatList
      data={items}
      keyExtractor={(p) => p.id}
      contentContainerStyle={st.list}
      keyboardShouldPersistTaps="handled"
      refreshControl={<RefreshControl refreshing={list.refreshing} onRefresh={() => (list.refresh(), stats.refresh())} tintColor={colors.brand600} />}
      ListHeaderComponent={
        <View style={{ gap: space.md }}>
          <TextInput
            value={text}
            onChangeText={setText}
            placeholder="Search scholarships or universities"
            placeholderTextColor={colors.slate400}
            style={st.search}
            returnKeyType="search"
            clearButtonMode="while-editing"
            accessibilityLabel="Search scholarships"
          />
          {sports.length ? (
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: space.sm }}>
              {['', ...sports].map((s) => (
                <Pressable key={s || 'all'} onPress={() => setSport(s)} style={[st.chip, sport === s && st.chipOn]} accessibilityRole="button" accessibilityState={{ selected: sport === s }}>
                  <Text style={[st.chipText, sport === s && st.chipTextOn]}>{s || 'All sports'}</Text>
                </Pressable>
              ))}
            </ScrollView>
          ) : null}
          {list.data ? (
            <Text style={st.count}>
              {list.data.total} scholarship{list.data.total === 1 ? '' : 's'}
              {sport ? ` for ${sport}` : ''}
              {q ? ` matching “${q}”` : ''}
            </Text>
          ) : null}
        </View>
      }
      ListEmptyComponent={
        list.loading ? (
          <Loader />
        ) : list.error ? (
          <ErrorState message={list.error.message} onRetry={list.reload} />
        ) : (
          <Text style={st.empty}>{q || sport ? 'Nothing matches. Try another sport or search.' : 'No scholarships are open right now. Pull down to check again.'}</Text>
        )
      }
      renderItem={({ item }) => <ProgrammeCard p={item} />}
    />
  );
}

const st = StyleSheet.create({
  list: { padding: space.lg, gap: space.md, flexGrow: 1 },
  search: { height: 48, borderRadius: radius.md, borderWidth: 1, borderColor: colors.slate300, backgroundColor: colors.white, paddingHorizontal: space.md, fontSize: 16, color: colors.ink },
  chip: { paddingHorizontal: 14, paddingVertical: 8, borderRadius: 999, borderWidth: 1, borderColor: colors.slate300, backgroundColor: colors.white },
  chipOn: { backgroundColor: colors.ink, borderColor: colors.ink },
  chipText: { fontSize: 13, fontWeight: '600', color: colors.slate700 },
  chipTextOn: { color: colors.white },
  count: { fontSize: 13, color: colors.slate500 },
  empty: { textAlign: 'center', color: colors.slate500, marginTop: space.xxl },
});
