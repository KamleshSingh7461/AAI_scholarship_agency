import { useRouter } from 'expo-router';
import { FlatList, Image, Pressable, RefreshControl, StyleSheet, Text, View } from 'react-native';
import { absoluteApiUrl } from '@/lib/config';
import { date, money } from '@/lib/format';
import type { CatalogProgram, CatalogStats, Page } from '@/lib/types';
import { useApi } from '@/lib/use-api';
import { Badge, ErrorState, Loader } from '@/ui/components';
import { colors, radius, space } from '@/ui/theme';

/** Public catalogue: anyone can browse open scholarships without logging in. */
export default function ScholarshipsScreen() {
  const list = useApi<Page<CatalogProgram>>('/catalog/programs', { pageSize: 50 });
  const stats = useApi<CatalogStats>('/catalog/stats');

  if (list.loading && !list.data) return <Loader label="Loading scholarships…" />;
  if (list.error && !list.data) return <ErrorState message={list.error.message} onRetry={list.reload} />;

  return (
    <FlatList
      data={list.data?.items ?? []}
      keyExtractor={(p) => p.id}
      contentContainerStyle={st.list}
      refreshControl={<RefreshControl refreshing={list.refreshing} onRefresh={() => (list.refresh(), stats.refresh())} tintColor={colors.brand600} />}
      ListHeaderComponent={
        <View style={st.hero}>
          <Text style={st.eyebrow}>Sports scholarships</Text>
          <Text style={st.heroTitle}>Study on a scholarship your sport earned.</Text>
          {stats.data ? (
            <View style={st.stats}>
              <Stat value={String(stats.data.openPrograms)} label="open programmes" />
              <Stat value={String(stats.data.seatsLeft)} label="seats left" />
              <Stat value={money(stats.data.availableValueInr, 'INR', true)} label="on offer" />
            </View>
          ) : null}
        </View>
      }
      ListEmptyComponent={<Text style={st.empty}>No scholarships are open right now. Pull down to check again.</Text>}
      renderItem={({ item }) => <ProgrammeCard p={item} />}
    />
  );
}

function Stat({ value, label }: { value: string; label: string }) {
  return (
    <View style={st.stat}>
      <Text style={st.statValue}>{value}</Text>
      <Text style={st.statLabel}>{label}</Text>
    </View>
  );
}

function ProgrammeCard({ p }: { p: CatalogProgram }) {
  const router = useRouter();
  const logo = absoluteApiUrl(p.university.logoUrl);
  // Not <Link asChild>: its Slot drops a function `style`, which left the card without its box and padding.
  return (
    <Pressable
      style={({ pressed }) => [st.card, pressed && { opacity: 0.9 }]}
      accessibilityRole="link"
      onPress={() => router.push({ pathname: '/programme/[id]', params: { id: p.id } })}
    >
        <View style={st.cardHead}>
          {logo ? <Image source={{ uri: logo }} style={st.logo} resizeMode="contain" /> : <View style={st.logo} />}
          <View style={{ flex: 1 }}>
            <Text style={st.uni} numberOfLines={1}>
              {p.university.name}
            </Text>
            <Text style={st.place} numberOfLines={1}>
              {[p.university.city, p.university.state].filter(Boolean).join(', ')}
            </Text>
          </View>
          <Badge label={p.isOpen ? 'Open' : 'Closed'} tone={p.isOpen ? 'green' : 'gray'} />
        </View>
        <Text style={st.name}>{p.name}</Text>
        <View style={st.facts}>
          <Text style={st.fact}>{p.durationYears} years</Text>
          <Text style={st.dot}>·</Text>
          <Text style={st.fact}>{p.coverageType === 'FULL' ? 'Full tuition' : `${p.tuitionCoverageBps / 100}% tuition`}</Text>
          {p.seatsLeft !== null ? (
            <>
              <Text style={st.dot}>·</Text>
              <Text style={st.fact}>{p.seatsLeft} seats left</Text>
            </>
          ) : null}
        </View>
        <View style={st.valueRow}>
          <View>
            <Text style={st.valueLabel}>Worth up to</Text>
            <Text style={st.value}>{money(p.benefitsInr.totalValue)}</Text>
          </View>
          {p.applicationClosesAt ? <Text style={st.closes}>Apply by {date(p.applicationClosesAt)}</Text> : null}
        </View>
    </Pressable>
  );
}

const st = StyleSheet.create({
  list: { padding: space.lg, gap: space.md },
  hero: { backgroundColor: colors.ink, borderRadius: radius.lg, padding: space.xl, marginBottom: space.sm },
  eyebrow: { color: colors.brand500, fontSize: 12, fontWeight: '800', letterSpacing: 1.2, textTransform: 'uppercase' },
  heroTitle: { color: colors.white, fontSize: 26, fontWeight: '800', marginTop: space.sm, lineHeight: 32 },
  stats: { flexDirection: 'row', marginTop: space.xl, gap: space.md },
  stat: { flex: 1 },
  statValue: { color: '#7fdb9b', fontSize: 20, fontWeight: '800' },
  statLabel: { color: '#cbd5e1', fontSize: 12, marginTop: 2 },
  card: { backgroundColor: colors.white, borderRadius: radius.lg, padding: space.lg, borderWidth: 1, borderColor: colors.slate200 },
  cardHead: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  logo: { width: 40, height: 40, borderRadius: radius.sm, backgroundColor: colors.slate100 },
  uni: { fontSize: 14, fontWeight: '700', color: colors.ink },
  place: { fontSize: 12, color: colors.slate500 },
  name: { fontSize: 18, fontWeight: '800', color: colors.ink, marginTop: space.md },
  facts: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', marginTop: space.xs },
  fact: { fontSize: 13, color: colors.slate600 },
  dot: { marginHorizontal: 6, color: colors.slate400 },
  valueRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-end', marginTop: space.md, paddingTop: space.md, borderTopWidth: 1, borderTopColor: colors.slate100 },
  valueLabel: { fontSize: 12, color: colors.slate500 },
  value: { fontSize: 20, fontWeight: '800', color: colors.accent700 },
  closes: { fontSize: 12, color: colors.slate500 },
  empty: { textAlign: 'center', color: colors.slate500, marginTop: space.xxl },
});
