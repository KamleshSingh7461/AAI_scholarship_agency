import { FlatList, RefreshControl, StyleSheet } from 'react-native';
import { Text } from '@/ui/text';
import type { CatalogUniversity } from '@/lib/types';
import { useApi } from '@/lib/use-api';
import { UniversityCard } from '@/ui/cards';
import { ErrorState, Loader } from '@/ui/components';
import { colors, space } from '@/ui/theme';

export default function UniversitiesScreen() {
  const q = useApi<CatalogUniversity[]>('/catalog/universities');
  if (q.loading && !q.data) return <Loader label="Loading universities…" />;
  if (q.error && !q.data) return <ErrorState message={q.error.message} onRetry={q.reload} />;
  return (
    <FlatList
      data={q.data ?? []}
      keyExtractor={(u) => u.id}
      contentContainerStyle={st.list}
      refreshControl={<RefreshControl refreshing={q.refreshing} onRefresh={q.refresh} tintColor={colors.brand600} />}
      ListHeaderComponent={<Text style={st.lead}>Partner universities offering sports scholarships through Alumni Connect India.</Text>}
      ListEmptyComponent={<Text style={st.empty}>No partner universities are listed right now.</Text>}
      renderItem={({ item }) => <UniversityCard u={item} />}
    />
  );
}

const st = StyleSheet.create({
  list: { padding: space.lg, gap: space.md },
  lead: { fontSize: 14, color: colors.slate600, lineHeight: 20 },
  empty: { textAlign: 'center', color: colors.slate500, marginTop: space.xxl },
});
