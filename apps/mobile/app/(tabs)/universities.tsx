import { Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { useRouter } from 'expo-router';
import type { ComponentProps } from 'react';
import { FlatList, RefreshControl, StyleSheet, View } from 'react-native';
import { sportIcon, shortSport } from '@/home/sports';
import { absoluteApiUrl } from '@/lib/config';
import { useApi } from '@/lib/use-api';
import type { CatalogUniversity } from '@/lib/types';
import { ErrorState, Loader } from '@/ui/components';
import { PressableScale, Reveal } from '@/ui/motion';
import { Display, Eyebrow, Text } from '@/ui/text';
import { colors, fonts, shadow, space } from '@/ui/theme';

/** Partner universities: a summary strip, then one large photo card per university, then a "more joining" note. */
export default function UniversitiesScreen() {
  const q = useApi<CatalogUniversity[]>('/catalog/universities');
  if (q.loading && !q.data) return <Loader label="Loading universities…" />;
  if (q.error && !q.data) return <ErrorState message={q.error.message} onRetry={q.reload} />;
  const list = q.data ?? [];
  const programmes = list.reduce((n, u) => n + u.openPrograms, 0);
  const sports = new Set(list.flatMap((u) => u.sportsOffered)).size;
  return (
    <FlatList
      data={list}
      keyExtractor={(u) => u.id}
      contentContainerStyle={st.list}
      refreshControl={<RefreshControl refreshing={q.refreshing} onRefresh={q.refresh} tintColor={colors.brand600} />}
      ListHeaderComponent={
        list.length ? (
          <View style={st.summary}>
            <Stat value={list.length} label={list.length === 1 ? 'Partner' : 'Partners'} />
            <View style={st.summaryRule} />
            <Stat value={programmes} label="Open scholarships" color={colors.accent300} />
            <View style={st.summaryRule} />
            <Stat value={sports} label="Sports" color={colors.gold} />
          </View>
        ) : undefined
      }
      ListEmptyComponent={<Text style={st.empty}>No partner universities are listed right now.</Text>}
      ListFooterComponent={
        list.length ? (
          <View style={st.soon}>
            <View style={st.soonIcon}>
              <Ionicons name="school-outline" size={20} color={colors.brand600} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={st.soonTitle}>More universities joining soon</Text>
              <Text style={st.soonText}>Save scholarships you like and we will remind you before they close.</Text>
            </View>
          </View>
        ) : undefined
      }
      renderItem={({ item, index }) => (
        <Reveal index={index}>
          <UniversityShowcase u={item} />
        </Reveal>
      )}
    />
  );
}

function Stat({ value, label, color = colors.chalk }: { value: number; label: string; color?: string }) {
  return (
    <View style={{ flex: 1, alignItems: 'center' }}>
      <Display size={30} color={color}>
        {value}
      </Display>
      <Eyebrow color={colors.onInkMuted} style={{ fontSize: 9.5, marginTop: 4, textAlign: 'center' }}>
        {label}
      </Eyebrow>
    </View>
  );
}

function UniversityShowcase({ u }: { u: CatalogUniversity }) {
  const router = useRouter();
  const cover = absoluteApiUrl(u.coverImageUrl);
  const logo = absoluteApiUrl(u.logoUrl);
  const place = [u.city, u.state].filter(Boolean).join(', ');
  const shownSports = u.sportsOffered.slice(0, 6);
  const moreSports = u.sportsOffered.length - shownSports.length;
  const open = () => router.push({ pathname: '/university/[slug]', params: { slug: u.slug } });
  return (
    <PressableScale onPress={open} scaleTo={0.98} style={st.card} accessibilityRole="link" accessibilityLabel={`${u.name}, ${place}, ${u.openPrograms} open scholarships`}>
      <View style={st.hero}>
        {cover ? <Image source={cover} style={StyleSheet.absoluteFill} contentFit="cover" transition={250} /> : <View style={[StyleSheet.absoluteFill, { backgroundColor: colors.ink }]} />}
        <LinearGradient colors={['rgba(18,17,16,0.05)', 'rgba(18,17,16,0.35)', 'rgba(18,17,16,0.9)']} locations={[0, 0.45, 1]} style={StyleSheet.absoluteFill} />
        <View style={st.heroTop}>
          {u.featured ? (
            <View style={st.badge}>
              <Ionicons name="star" size={10} color={colors.ink} />
              <Text style={st.badgeText}>FEATURED PARTNER</Text>
            </View>
          ) : (
            <View />
          )}
          {u.openPrograms ? (
            <View style={st.openBadge}>
              <View style={st.dot} />
              <Text style={st.openText}>{u.openPrograms} open</Text>
            </View>
          ) : null}
        </View>
        <View style={st.heroBottom}>
          <View style={st.logoBox}>{logo ? <Image source={logo} style={st.logo} contentFit="contain" /> : <Ionicons name="school" size={26} color={colors.brand600} />}</View>
          <View style={{ flex: 1 }}>
            <Display size={24} color={colors.chalk} numberOfLines={2}>
              {u.name}
            </Display>
            {place ? (
              <View style={st.placeRow}>
                <Ionicons name="location" size={13} color={colors.gold} />
                <Text style={st.placeText}>{place}</Text>
              </View>
            ) : null}
          </View>
        </View>
      </View>

      <View style={st.body}>
        {u.tagline ? (
          <View style={st.quote}>
            <View style={st.quoteBar} />
            <Text style={st.quoteText}>{u.tagline}</Text>
          </View>
        ) : null}

        <View style={st.facts}>
          <Fact icon="trophy-outline" value={String(u.openPrograms)} label={u.openPrograms === 1 ? 'Scholarship' : 'Scholarships'} tint={['#fde3e4', colors.brand700]} />
          <Fact icon="basketball-outline" value={String(u.sportsOffered.length)} label="Sports" tint={['#e3f4e8', colors.accent700]} />
          {u.establishedYear ? <Fact icon="calendar-outline" value={String(u.establishedYear)} label="Founded" tint={['#fdf0cf', '#8a5a00']} /> : null}
        </View>

        {shownSports.length ? (
          <View>
            <Eyebrow style={{ marginBottom: space.sm }}>Sports with scholarships</Eyebrow>
            <View style={st.sports}>
              {shownSports.map((s) => (
                <View key={s} style={st.sport}>
                  <MaterialCommunityIcons name={sportIcon(s)} size={14} color={colors.ink} />
                  <Text style={st.sportText}>{shortSport(s)}</Text>
                </View>
              ))}
              {moreSports > 0 ? (
                <View style={[st.sport, { backgroundColor: colors.ink, borderColor: colors.ink }]}>
                  <Text style={[st.sportText, { color: colors.chalk }]}>+{moreSports} more</Text>
                </View>
              ) : null}
            </View>
          </View>
        ) : null}

        <View style={st.cta}>
          <Text style={st.ctaText}>{u.openPrograms ? `See ${u.openPrograms} scholarship${u.openPrograms === 1 ? '' : 's'}` : 'View university'}</Text>
          <View style={st.ctaArrow}>
            <Ionicons name="arrow-forward" size={16} color={colors.brand600} />
          </View>
        </View>
      </View>
    </PressableScale>
  );
}

function Fact({ icon, value, label, tint }: { icon: ComponentProps<typeof Ionicons>['name']; value: string; label: string; tint: [string, string] }) {
  return (
    <View style={[st.fact, { backgroundColor: tint[0] }]}>
      <Ionicons name={icon} size={16} color={tint[1]} />
      <Display size={24} color={colors.ink} style={{ marginTop: 6 }}>
        {value}
      </Display>
      <Text style={[st.factLabel, { color: tint[1] }]}>{label}</Text>
    </View>
  );
}

const st = StyleSheet.create({
  list: { padding: space.lg, paddingTop: space.sm, gap: space.lg, paddingBottom: space.xxl },
  empty: { textAlign: 'center', color: colors.slate500, marginTop: space.xxl },

  summary: { flexDirection: 'row', alignItems: 'center', backgroundColor: colors.ink, borderRadius: 18, paddingVertical: space.lg, paddingHorizontal: space.sm },
  summaryRule: { width: StyleSheet.hairlineWidth, alignSelf: 'stretch', backgroundColor: 'rgba(243,239,230,0.2)' },

  card: { backgroundColor: colors.chalk, borderRadius: 22, overflow: 'hidden', borderWidth: StyleSheet.hairlineWidth, borderColor: colors.line, ...shadow },
  hero: { height: 250, justifyContent: 'space-between', backgroundColor: colors.ink },
  heroTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', padding: space.md },
  badge: { flexDirection: 'row', alignItems: 'center', gap: 4, backgroundColor: colors.gold, borderRadius: 999, paddingHorizontal: 10, paddingVertical: 5 },
  badgeText: { fontSize: 10, fontFamily: fonts.extrabold, color: colors.ink, letterSpacing: 0.8 },
  openBadge: { flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: 'rgba(18,17,16,0.55)', borderRadius: 999, paddingHorizontal: 10, paddingVertical: 5 },
  dot: { width: 7, height: 7, borderRadius: 4, backgroundColor: colors.accent300 },
  openText: { fontSize: 11.5, fontFamily: fonts.bold, color: colors.chalk },
  heroBottom: { flexDirection: 'row', alignItems: 'flex-end', gap: space.md, padding: space.lg },
  logoBox: { width: 58, height: 58, borderRadius: 16, backgroundColor: colors.chalk, alignItems: 'center', justifyContent: 'center', ...shadow },
  logo: { width: 44, height: 44 },
  placeRow: { flexDirection: 'row', alignItems: 'center', gap: 4, marginTop: 4 },
  placeText: { fontSize: 13, fontFamily: fonts.semibold, color: 'rgba(255,253,248,0.9)' },

  body: { padding: space.lg, gap: space.lg },
  quote: { flexDirection: 'row', gap: space.md },
  quoteBar: { width: 3, borderRadius: 2, backgroundColor: colors.brand600 },
  quoteText: { flex: 1, fontSize: 15, fontFamily: fonts.semibold, fontStyle: 'italic', color: colors.slate700, lineHeight: 21 },
  facts: { flexDirection: 'row', gap: space.sm },
  fact: { flex: 1, borderRadius: 14, padding: space.md },
  factLabel: { fontSize: 11.5, fontFamily: fonts.bold, marginTop: 2 },
  sports: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  sport: { flexDirection: 'row', alignItems: 'center', gap: 5, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.paper, borderRadius: 999, paddingHorizontal: 10, paddingVertical: 6 },
  sportText: { fontSize: 12, fontFamily: fonts.semibold, color: colors.ink },
  cta: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', backgroundColor: colors.brand600, borderRadius: 14, paddingVertical: 14, paddingLeft: space.lg, paddingRight: 8 },
  ctaText: { fontSize: 15, fontFamily: fonts.extrabold, color: colors.chalk },
  ctaArrow: { width: 34, height: 34, borderRadius: 17, backgroundColor: colors.chalk, alignItems: 'center', justifyContent: 'center' },

  soon: { flexDirection: 'row', alignItems: 'center', gap: space.md, borderWidth: 1.5, borderStyle: 'dashed', borderColor: colors.lineStrong, borderRadius: 18, padding: space.lg },
  soonIcon: { width: 40, height: 40, borderRadius: 20, backgroundColor: colors.brand50, alignItems: 'center', justifyContent: 'center' },
  soonTitle: { fontSize: 15, fontFamily: fonts.extrabold, color: colors.ink },
  soonText: { fontSize: 13, color: colors.slate600, marginTop: 2, lineHeight: 18 },
});
