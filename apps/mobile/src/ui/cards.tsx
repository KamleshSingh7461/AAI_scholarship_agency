import { useRouter } from 'expo-router';
import { Image, Pressable, StyleSheet, Text, View } from 'react-native';
import { absoluteApiUrl } from '@/lib/config';
import { date, money } from '@/lib/format';
import type { CatalogProgram, CatalogUniversity } from '@/lib/types';
import { Badge } from './components';
import { colors, radius, space } from './theme';

// Cards navigate with router.push rather than <Link asChild>: its Slot drops a function `style`.

export function ProgrammeCard({ p, hideUniversity }: { p: CatalogProgram; hideUniversity?: boolean }) {
  const router = useRouter();
  const logo = absoluteApiUrl(p.university.logoUrl);
  return (
    <Pressable
      style={({ pressed }) => [st.card, pressed && st.pressed]}
      accessibilityRole="link"
      onPress={() => router.push({ pathname: '/programme/[id]', params: { id: p.id } })}
    >
      {!hideUniversity ? (
        <View style={st.head}>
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
      ) : null}
      <Text style={[st.name, hideUniversity && { marginTop: 0 }]}>{p.name}</Text>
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

export function UniversityCard({ u }: { u: CatalogUniversity }) {
  const router = useRouter();
  const cover = absoluteApiUrl(u.coverImageUrl);
  const logo = absoluteApiUrl(u.logoUrl);
  return (
    <Pressable
      style={({ pressed }) => [st.card, st.uniCard, pressed && st.pressed]}
      accessibilityRole="link"
      onPress={() => router.push({ pathname: '/university/[slug]', params: { slug: u.slug } })}
    >
      {cover ? <Image source={{ uri: cover }} style={st.cover} resizeMode="cover" /> : <View style={[st.cover, { backgroundColor: colors.ink }]} />}
      <View style={st.uniBody}>
        <View style={st.head}>
          {logo ? <Image source={{ uri: logo }} style={st.logo} resizeMode="contain" /> : null}
          <View style={{ flex: 1 }}>
            <Text style={st.uniName}>{u.name}</Text>
            <Text style={st.place}>{[u.city, u.state].filter(Boolean).join(', ')}</Text>
          </View>
        </View>
        {u.tagline ? <Text style={st.tagline}>{u.tagline}</Text> : null}
        <View style={st.facts}>
          <Text style={st.fact}>
            {u.openPrograms} open programme{u.openPrograms === 1 ? '' : 's'}
          </Text>
          {u.sportsOffered.length ? (
            <>
              <Text style={st.dot}>·</Text>
              <Text style={st.fact}>{u.sportsOffered.length} sports</Text>
            </>
          ) : null}
          {u.establishedYear ? (
            <>
              <Text style={st.dot}>·</Text>
              <Text style={st.fact}>Est. {u.establishedYear}</Text>
            </>
          ) : null}
        </View>
      </View>
    </Pressable>
  );
}

const st = StyleSheet.create({
  card: { backgroundColor: colors.white, borderRadius: radius.lg, padding: space.lg, borderWidth: 1, borderColor: colors.slate200 },
  pressed: { opacity: 0.9 },
  head: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  logo: { width: 40, height: 40, borderRadius: radius.sm, backgroundColor: colors.white },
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
  uniCard: { padding: 0, overflow: 'hidden' },
  cover: { width: '100%', height: 140, backgroundColor: colors.slate100 },
  uniBody: { padding: space.lg, gap: 4 },
  uniName: { fontSize: 17, fontWeight: '800', color: colors.ink },
  tagline: { fontSize: 14, color: colors.slate600, fontStyle: 'italic', marginTop: space.xs },
});
