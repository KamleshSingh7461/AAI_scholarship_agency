import { Ionicons } from '@expo/vector-icons';
import { useLocalSearchParams } from 'expo-router';
import { useEffect, useRef, useState, type ComponentRef } from 'react';
import { FlatList, Pressable, RefreshControl, ScrollView, StyleSheet, View } from 'react-native';
import { Eyebrow, Text, TextInput } from '@/ui/text';
import { haptic } from '@/ui/toast';
import type { CatalogProgram, CatalogStats, Page } from '@/lib/types';
import { useApi } from '@/lib/use-api';
import { shortSport } from '@/home/sports';
import { ProgrammeCard } from '@/ui/cards';
import { EmptyState, ErrorState, Loader } from '@/ui/components';
import { colors, radius, space } from '@/ui/theme';

/** Public catalogue with search and a sport filter (same query options as the website). */
export default function ScholarshipsScreen() {
  const params = useLocalSearchParams<{ sport?: string; focus?: string }>();
  const [text, setText] = useState('');
  const [q, setQ] = useState('');
  const [sport, setSport] = useState(params.sport ?? '');
  const searchRef = useRef<ComponentRef<typeof TextInput>>(null);

  // Opened from Home with a sport chip or the search bar.
  useEffect(() => {
    if (params.sport !== undefined) setSport(params.sport);
  }, [params.sport]);
  useEffect(() => {
    if (params.focus) setTimeout(() => searchRef.current?.focus(), 250);
  }, [params.focus]);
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
          <View style={st.searchBox}>
            <Ionicons name="search" size={20} color={colors.slate500} />
            <TextInput
              ref={searchRef}
              value={text}
              onChangeText={setText}
              placeholder="Search scholarships or universities"
              placeholderTextColor={colors.slate400}
              style={st.search}
              returnKeyType="search"
              accessibilityLabel="Search scholarships"
            />
            {text ? (
              <Pressable onPress={() => setText('')} hitSlop={10} accessibilityLabel="Clear search">
                <Ionicons name="close-circle" size={20} color={colors.slate400} />
              </Pressable>
            ) : null}
          </View>
          {sports.length ? (
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: space.sm }}>
              {['', ...(sport ? [sport] : []), ...sports.filter((x) => x !== sport)].map((s) => (
                <Pressable key={s || 'all'} onPress={() => (haptic('select'), setSport(s))} style={[st.chip, sport === s && st.chipOn]} accessibilityRole="button" accessibilityState={{ selected: sport === s }}>
                  <Text style={[st.chipText, sport === s && st.chipTextOn]}>{s ? shortSport(s) : 'All sports'}</Text>
                </Pressable>
              ))}
            </ScrollView>
          ) : null}
          {list.data ? (
            <Eyebrow>
              {list.data.total} scholarship{list.data.total === 1 ? '' : 's'}
              {sport ? ` for ${sport}` : ''}
              {q ? ` matching “${q}”` : ''}
            </Eyebrow>
          ) : null}
        </View>
      }
      ListEmptyComponent={
        list.loading ? (
          <Loader />
        ) : list.error ? (
          <ErrorState message={list.error.message} onRetry={list.reload} />
        ) : (
          <EmptyState title={q || sport ? 'No matches' : 'Nothing open right now'} body={q || sport ? 'Try another sport or a different search.' : 'Pull down to check again, or come back soon.'} />
        )
      }
      renderItem={({ item }) => <ProgrammeCard p={item} />}
    />
  );
}

const st = StyleSheet.create({
  list: { padding: space.lg, gap: space.lg, flexGrow: 1 },
  searchBox: { flexDirection: 'row', alignItems: 'center', gap: space.sm, height: 50, borderRadius: radius.sm, borderWidth: 1, borderColor: colors.lineStrong, backgroundColor: colors.chalk, paddingHorizontal: space.md },
  search: { flex: 1, fontSize: 16, color: colors.ink, height: '100%' },
  chip: { paddingHorizontal: 14, minHeight: 36, justifyContent: 'center', borderRadius: radius.xs, borderWidth: 1.5, borderColor: colors.ink },
  chipOn: { backgroundColor: colors.ink },
  chipText: { fontSize: 13.5, fontWeight: '700', color: colors.ink },
  chipTextOn: { color: colors.chalk },
});
