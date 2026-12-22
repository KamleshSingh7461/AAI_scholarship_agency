import { Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { useRouter } from 'expo-router';
import { useMemo, useState, type ReactElement } from 'react';
import { FlatList, Pressable, RefreshControl, StyleSheet, View } from 'react-native';
import { sportIcon, shortSport } from '@/home/sports';
import { absoluteApiUrl } from '@/lib/config';
import { useApi } from '@/lib/use-api';
import type { CatalogUniversity } from '@/lib/types';
import { ErrorState, Loader } from '@/ui/components';
import { UniversityMark } from '@/ui/crest';
import { PressableScale, Reveal } from '@/ui/motion';
import { Display, Eyebrow, Text, TextInput } from '@/ui/text';
import { colors, fonts, shadow, space } from '@/ui/theme';

const letterOf = (name: string) => (/^[a-z]/i.test(name) ? name[0].toUpperCase() : '#');

/**
 * Partner universities: a summary, a search box, then compact cards in A–Z order (featured first). Built to look complete
 * with only a name; a photo, place, sports and open scholarships show as soon as a university has them.
 */
export default function UniversitiesScreen() {
  return <UniversityDirectory />;
}

/** The partner list, also shown inside the Scholarships tab (its "Universities" side). */
export function UniversityDirectory({ top }: { top?: ReactElement }) {
  const q = useApi<CatalogUniversity[]>('/catalog/universities');
  const [search, setSearch] = useState('');
  const all = useMemo(() => [...(q.data ?? [])].sort((a, b) => Number(b.featured) - Number(a.featured) || a.name.localeCompare(b.name)), [q.data]);
  if (q.loading && !q.data) return <Loader label="Loading universities…" />;
  if (q.error && !q.data) return <ErrorState message={q.error.message} onRetry={q.reload} />;
  const needle = search.trim().toLowerCase();
  const list = needle ? all.filter((u) => [u.name, u.shortName, u.city, u.state].some((v) => v?.toLowerCase().includes(needle))) : all;
  const open = all.reduce((n, u) => n + u.openPrograms, 0);

  return (
    <FlatList
      data={list}
      keyExtractor={(u) => u.id}
      contentContainerStyle={st.list}
      keyboardShouldPersistTaps="handled"
      keyboardDismissMode="on-drag"
      refreshControl={<RefreshControl refreshing={q.refreshing} onRefresh={q.refresh} tintColor={colors.brand600} />}
      ListHeaderComponent={
        all.length ? (
          <View style={{ gap: space.md }}>
            {top}
            <View style={st.summary}>
              <Eyebrow color={colors.onInkMuted}>Partner universities</Eyebrow>
              <Display size={34} color={colors.chalk} style={{ marginTop: 6 }}>
                {all.length} universities.
              </Display>
              <Display size={34} color={colors.brand400}>
                One free application.
              </Display>
              <View style={st.stats}>
                <Stat value={String(all.length)} label="Partners" />
                <View style={st.rule} />
                <Stat value={open ? String(open) : '₹0'} label={open ? 'Open scholarships' : 'To apply'} color={colors.accent300} />
                <View style={st.rule} />
                <Stat value="100%" label="Fees, at most" color={colors.gold} />
              </View>
            </View>
            <View style={st.search}>
              <Ionicons name="search" size={18} color={colors.slate500} />
              <TextInput
                value={search}
                onChangeText={setSearch}
                placeholder={`Search ${all.length} universities`}
                placeholderTextColor={colors.slate400}
                style={st.searchInput}
                returnKeyType="search"
                autoCorrect={false}
                accessibilityLabel="Search universities"
              />
              {search ? (
                <Pressable onPress={() => setSearch('')} hitSlop={10} accessibilityRole="button" accessibilityLabel="Clear search">
                  <Ionicons name="close-circle" size={18} color={colors.slate400} />
                </Pressable>
              ) : null}
            </View>
            {needle ? <Text style={st.count}>{`${list.length} of ${all.length}`}</Text> : null}
          </View>
        ) : undefined
      }
      ListEmptyComponent={
        <Text style={st.empty}>{needle ? `No university matches “${search.trim()}”.` : 'No partner universities are listed right now.'}</Text>
      }
      ListFooterComponent={
        all.length ? (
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
      renderItem={({ item, index }) => {
        const prev = list[index - 1];
        // A letter heading where the first letter changes; the featured ones at the top get one heading of their own.
        const heading =
          item.featured && !needle
            ? index === 0
              ? 'Featured'
              : null
            : !prev || prev.featured || letterOf(prev.name) !== letterOf(item.name)
              ? needle
                ? null
                : letterOf(item.name)
              : null;
        return (
          <View>
            {heading ? (
              <View style={st.letterRow}>
                <Display size={heading.length > 1 ? 18 : 26} color={colors.brand600}>
                  {heading}
                </Display>
                <View style={st.letterLine} />
              </View>
            ) : null}
            <Reveal index={Math.min(index, 6)}>
              <UniversityItem u={item} />
            </Reveal>
          </View>
        );
      }}
    />
  );
}

function Stat({ value, label, color = colors.chalk }: { value: string; label: string; color?: string }) {
  return (
    <View style={{ flex: 1, alignItems: 'center' }}>
      <Display size={26} color={color}>
        {value}
      </Display>
      <Eyebrow color={colors.onInkMuted} style={{ fontSize: 9.5, marginTop: 4, textAlign: 'center' }}>
        {label}
      </Eyebrow>
    </View>
  );
}

function UniversityItem({ u }: { u: CatalogUniversity }) {
  const router = useRouter();
  const cover = absoluteApiUrl(u.coverImageUrl);
  const place = [u.city, u.state].filter(Boolean).join(', ');
  const sports = u.sportsOffered.slice(0, 4);
  const go = () => router.push({ pathname: '/university/[slug]', params: { slug: u.slug } });
  return (
    <PressableScale
      onPress={go}
      scaleTo={0.98}
      style={st.card}
      accessibilityRole="link"
      accessibilityLabel={`${u.name}${place ? `, ${place}` : ''}. Open university`}
    >
      {cover ? (
        <View style={st.photo}>
          <Image source={cover} style={StyleSheet.absoluteFill} contentFit="cover" transition={250} />
          <LinearGradient colors={['rgba(18,17,16,0)', 'rgba(18,17,16,0.35)']} style={StyleSheet.absoluteFill} />
        </View>
      ) : null}
      <View style={st.row}>
        <UniversityMark u={u} size={52} />
        <View style={{ flex: 1, minWidth: 0 }}>
          <View style={st.tags}>
            {u.featured ? (
              <View style={[st.tag, { backgroundColor: colors.brand600 }]}>
                <Ionicons name="star" size={9} color={colors.chalk} />
                <Text style={[st.tagText, { color: colors.chalk }]}>FEATURED</Text>
              </View>
            ) : null}
            {u.openPrograms ? (
              <View style={[st.tag, { backgroundColor: '#e3f4e8' }]}>
                <View style={st.dot} />
                <Text style={[st.tagText, { color: colors.accent700 }]}>{u.openPrograms} OPEN</Text>
              </View>
            ) : null}
          </View>
          <Text style={st.name} numberOfLines={2}>
            {u.name}
          </Text>
          {place || u.establishedYear ? (
            <Text style={st.place} numberOfLines={1}>
              {[place, u.establishedYear ? `Est. ${u.establishedYear}` : null].filter(Boolean).join(' · ')}
            </Text>
          ) : null}
        </View>
        <View style={st.arrow}>
          <Ionicons name="chevron-forward" size={18} color={colors.ink} />
        </View>
      </View>
      <View style={st.foot}>
        {u.openPrograms ? (
          <Pressable onPress={go} style={st.footBtn} accessibilityRole="button">
            <Text style={st.footBtnText}>{`See ${u.openPrograms} scholarship${u.openPrograms === 1 ? '' : 's'}`}</Text>
            <Ionicons name="arrow-forward" size={15} color={colors.chalk} />
          </Pressable>
        ) : (
          <Pressable
            onPress={() => router.push({ pathname: '/apply-university/[slug]', params: { slug: u.slug } })}
            style={st.footBtn}
            accessibilityRole="button"
            accessibilityLabel={`Apply here to ${u.name}`}
          >
            <Text style={st.footBtnText}>Apply here</Text>
            <Ionicons name="arrow-forward" size={15} color={colors.chalk} />
          </Pressable>
        )}
        <Text style={st.footNote}>{u.openPrograms ? 'Free to apply' : 'Free · no documents now'}</Text>
      </View>
      {sports.length ? (
        <View style={st.sports}>
          {sports.map((s) => (
            <View key={s} style={st.sport}>
              <MaterialCommunityIcons name={sportIcon(s)} size={13} color={colors.ink} />
              <Text style={st.sportText}>{shortSport(s)}</Text>
            </View>
          ))}
          {u.sportsOffered.length > sports.length ? <Text style={st.more}>+{u.sportsOffered.length - sports.length}</Text> : null}
        </View>
      ) : null}
    </PressableScale>
  );
}

const st = StyleSheet.create({
  list: {
    padding: space.lg,
    paddingTop: space.sm,
    gap: space.md,
    paddingBottom: space.xxl,
  },
  empty: { textAlign: 'center', color: colors.slate500, marginTop: space.xl },
  count: {
    fontSize: 12,
    fontFamily: fonts.bold,
    color: colors.slate500,
    letterSpacing: 0.6,
  },

  summary: { backgroundColor: colors.ink, borderRadius: 20, padding: space.lg },
  stats: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: space.lg,
    paddingTop: space.md,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: 'rgba(243,239,230,0.2)',
  },
  rule: {
    width: StyleSheet.hairlineWidth,
    alignSelf: 'stretch',
    backgroundColor: 'rgba(243,239,230,0.2)',
  },

  search: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm,
    backgroundColor: colors.chalk,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: colors.line,
    paddingHorizontal: space.md,
    minHeight: 48,
  },
  searchInput: {
    flex: 1,
    fontSize: 15,
    color: colors.ink,
    paddingVertical: 10,
  },

  letterRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    marginTop: space.sm,
    marginBottom: space.sm,
  },
  letterLine: {
    flex: 1,
    height: StyleSheet.hairlineWidth,
    backgroundColor: colors.lineStrong,
  },

  card: {
    backgroundColor: colors.chalk,
    borderRadius: 18,
    overflow: 'hidden',
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.line,
    ...shadow,
  },
  photo: { height: 120, backgroundColor: colors.paper2 },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    padding: space.md,
  },
  tags: { flexDirection: 'row', flexWrap: 'wrap', gap: 5, marginBottom: 5 },
  tag: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: colors.paper,
    borderRadius: 4,
    paddingHorizontal: 6,
    paddingVertical: 3,
  },
  tagText: {
    fontSize: 9.5,
    fontFamily: fonts.extrabold,
    letterSpacing: 0.7,
    color: colors.slate600,
  },
  dot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: colors.accent700,
  },
  name: {
    fontSize: 16,
    fontFamily: fonts.extrabold,
    color: colors.ink,
    lineHeight: 21,
  },
  place: {
    fontSize: 12.5,
    fontFamily: fonts.semibold,
    color: colors.slate500,
    marginTop: 2,
  },
  arrow: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: colors.paper,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sports: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: space.md,
    paddingBottom: space.md,
  },
  sport: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    borderWidth: 1,
    borderColor: colors.line,
    backgroundColor: colors.paper,
    borderRadius: 999,
    paddingHorizontal: 9,
    paddingVertical: 5,
  },
  sportText: { fontSize: 11.5, fontFamily: fonts.semibold, color: colors.ink },
  foot: { flexDirection: 'row', alignItems: 'center', gap: space.md, paddingHorizontal: space.md, paddingBottom: space.md },
  footBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: colors.brand600,
    borderRadius: 999,
    paddingHorizontal: 16,
    paddingVertical: 9,
  },
  footBtnText: { fontSize: 13.5, fontFamily: fonts.extrabold, color: colors.chalk },
  footNote: { flex: 1, fontSize: 12, fontFamily: fonts.semibold, color: colors.slate500 },
  more: { fontSize: 12, fontFamily: fonts.bold, color: colors.slate500 },

  soon: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    borderWidth: 1.5,
    borderStyle: 'dashed',
    borderColor: colors.lineStrong,
    borderRadius: 18,
    padding: space.lg,
    marginTop: space.sm,
  },
  soonIcon: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: colors.brand50,
    alignItems: 'center',
    justifyContent: 'center',
  },
  soonTitle: { fontSize: 15, fontFamily: fonts.extrabold, color: colors.ink },
  soonText: {
    fontSize: 13,
    color: colors.slate600,
    marginTop: 2,
    lineHeight: 18,
  },
});
