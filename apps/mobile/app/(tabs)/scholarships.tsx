import { Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';
import { useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useRef, useState, type ComponentRef, type ReactElement } from 'react';
import { FlatList, Pressable, RefreshControl, ScrollView, StyleSheet, View } from 'react-native';
import { Eyebrow, Text, TextInput } from '@/ui/text';
import { haptic } from '@/ui/toast';
import type { CatalogProgram, CatalogStats, Page } from '@/lib/types';
import { useApi } from '@/lib/use-api';
import { UniversityApplySection } from '@/apply/university-apply';
import { LimitPitch } from '@/membership/limit-pitch';
import { useAthlete } from '@/lib/athlete-context';
import { eligibilityFor } from '@/lib/eligibility';
import { useShortlist } from '@/lib/shortlist';
import { shortSport, sportIcon } from '@/home/sports';
import { ProgrammeCard } from '@/ui/cards';
import { UniversityDirectory } from './universities';
import { EmptyState, ErrorState, Loader } from '@/ui/components';
import { colors, radius, space } from '@/ui/theme';

/** Public catalogue with search and a sport filter (same query options as the website). */
export default function ScholarshipsScreen() {
  const params = useLocalSearchParams<{ view?: string; sport?: string; focus?: string; filter?: string }>();
  const stats = useApi<CatalogStats>('/catalog/stats');
  const [picked, setPicked] = useState<'scholarships' | 'universities' | null>(null);
  useEffect(() => {
    if (params.view === 'universities' || params.view === 'scholarships') setPicked(params.view);
    else if (params.sport !== undefined || params.focus || params.filter) setPicked('scholarships');
  }, [params.view, params.sport, params.focus, params.filter]);
  // Nothing listed yet: open on the universities, where "Apply here" works.
  const view = picked ?? (stats.data && !stats.data.openPrograms ? 'universities' : 'scholarships');
  const top = <Switcher view={view} open={stats.data?.openPrograms} onChange={(v) => (haptic('select'), setPicked(v))} />;
  return view === 'universities' ? <UniversityDirectory top={top} /> : <ProgrammeList top={top} />;
}

/** Scholarships | Universities: one tab for both, since a university without a listed scholarship can still be applied to. */
function Switcher({ view, open, onChange }: { view: 'scholarships' | 'universities'; open?: number; onChange: (v: 'scholarships' | 'universities') => void }) {
  return (
    <View style={st.switch} accessibilityRole="tablist">
      {(
        [
          ['scholarships', `Scholarships${open !== undefined ? ` · ${open}` : ''}`],
          ['universities', 'Universities'],
        ] as const
      ).map(([k, label]) => (
        <Pressable
          key={k}
          onPress={() => onChange(k)}
          style={[st.switchItem, view === k && st.switchOn]}
          accessibilityRole="tab"
          accessibilityState={{ selected: view === k }}
        >
          <Text style={[st.switchText, view === k && { color: colors.chalk }]} numberOfLines={1}>
            {label}
          </Text>
        </Pressable>
      ))}
    </View>
  );
}

function ProgrammeList({ top }: { top: ReactElement }) {
  const params = useLocalSearchParams<{ sport?: string; focus?: string; filter?: string }>();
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

  const { me, refresh: refreshMe } = useAthlete();
  const { isSaved, saved } = useShortlist();
  const [onlySaved, setOnlySaved] = useState(params.filter === 'saved');
  const [onlyEligible, setOnlyEligible] = useState(params.filter === 'eligible');
  // Opened from Home's "Saved" heart or "Picked for you".
  useEffect(() => {
    if (params.filter === undefined) return;
    setOnlySaved(params.filter === 'saved');
    setOnlyEligible(params.filter === 'eligible');
  }, [params.filter]);
  // Eligibility depends on the profile, which may have just been edited.
  useFocusEffect(
    useCallback(() => {
      void refreshMe();
    }, [refreshMe]),
  );

  const sports = stats.data?.sports ?? [];
  const all = list.data?.items ?? [];
  const items = all.filter((p) => (!onlySaved || isSaved(p.id)) && (!onlyEligible || eligibilityFor(me, p).state === 'eligible'));
  const filtered = onlySaved || onlyEligible;

  return (
    <FlatList
      data={items}
      keyExtractor={(p) => p.id}
      contentContainerStyle={st.list}
      keyboardShouldPersistTaps="handled"
      refreshControl={<RefreshControl refreshing={list.refreshing} onRefresh={() => (list.refresh(), stats.refresh())} tintColor={colors.brand600} />}
      ListHeaderComponent={
        <View style={{ gap: space.md }}>
          {top}
          <LimitPitch />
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
          <View style={{ flexDirection: 'row', gap: space.sm }}>
            <Toggle
              icon={onlySaved ? 'heart' : 'heart-outline'}
              label={`Saved${saved.length ? ` · ${saved.length}` : ''}`}
              on={onlySaved}
              onPress={() => setOnlySaved((v) => !v)}
            />
            {me ? <Toggle icon="checkmark-circle-outline" label="Eligible for me" on={onlyEligible} onPress={() => setOnlyEligible((v) => !v)} /> : null}
          </View>
          {sports.length ? (
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: space.sm }}>
              {['', ...(sport ? [sport] : []), ...sports.filter((x) => x !== sport)].map((s) => (
                <Pressable
                  key={s || 'all'}
                  onPress={() => (haptic('select'), setSport(s))}
                  style={[st.chip, sport === s && st.chipOn]}
                  accessibilityRole="button"
                  accessibilityState={{ selected: sport === s }}
                >
                  {s ? (
                    <MaterialCommunityIcons name={sportIcon(s)} size={15} color={sport === s ? colors.chalk : colors.ink} />
                  ) : (
                    <Ionicons name="apps" size={14} color={sport === s ? colors.chalk : colors.ink} />
                  )}
                  <Text style={[st.chipText, sport === s && st.chipTextOn]}>{s ? shortSport(s) : 'All sports'}</Text>
                </Pressable>
              ))}
            </ScrollView>
          ) : null}
          {list.data && (list.data.total > 0 || q || sport || filtered) ? (
            <Eyebrow>
              {filtered ? items.length : list.data.total} scholarship{(filtered ? items.length : list.data.total) === 1 ? '' : 's'}
              {onlySaved ? ' saved' : ''}
              {onlyEligible ? ' you are eligible for' : ''}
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
        ) : !filtered && !q && !sport ? undefined : (
          <EmptyState
            title={onlySaved ? 'Nothing saved yet' : onlyEligible ? 'No match yet' : 'No matches'}
            body={
              onlySaved
                ? 'Tap the heart on any scholarship to keep it here.'
                : onlyEligible
                  ? 'None of these match your age, gender and sport. Check your profile, or turn the filter off to see all.'
                  : 'Try another sport or a different search.'
            }
          />
        )
      }
      ListFooterComponent={filtered ? undefined : <UniversityApplySection q={q} sport={sport} />}
      renderItem={({ item }) => <ProgrammeCard p={item} />}
    />
  );
}

function Toggle({
  icon,
  label,
  on,
  onPress,
}: {
  icon: 'heart' | 'heart-outline' | 'checkmark-circle-outline';
  label: string;
  on: boolean;
  onPress: () => void;
}) {
  return (
    <Pressable
      onPress={() => (haptic('select'), onPress())}
      style={[st.toggle, on && st.toggleOn]}
      accessibilityRole="switch"
      accessibilityState={{ checked: on }}
    >
      <Ionicons name={icon} size={16} color={on ? colors.chalk : colors.brand600} />
      <Text style={[st.toggleText, on && { color: colors.chalk }]}>{label}</Text>
    </Pressable>
  );
}

const st = StyleSheet.create({
  switch: { flexDirection: 'row', backgroundColor: colors.paper2, borderRadius: 999, padding: 4, gap: 4 },
  switchItem: { flex: 1, alignItems: 'center', justifyContent: 'center', minHeight: 40, borderRadius: 999, paddingHorizontal: 8 },
  switchOn: { backgroundColor: colors.ink },
  switchText: { fontSize: 13.5, fontWeight: '800', color: colors.ink },
  toggle: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 12,
    minHeight: 36,
    borderRadius: 999,
    backgroundColor: colors.chalk,
    borderWidth: 1,
    borderColor: colors.lineStrong,
  },
  toggleOn: { backgroundColor: colors.brand600, borderColor: colors.brand600 },
  toggleText: { fontSize: 13.5, fontWeight: '700', color: colors.ink },
  list: { padding: space.lg, paddingTop: space.sm, gap: space.md, flexGrow: 1 },
  searchBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm,
    height: 50,
    borderRadius: radius.sm,
    borderWidth: 1,
    borderColor: colors.lineStrong,
    backgroundColor: colors.chalk,
    paddingHorizontal: space.md,
  },
  search: { flex: 1, fontSize: 16, color: colors.ink, height: '100%' },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 13,
    minHeight: 38,
    borderRadius: 999,
    backgroundColor: colors.chalk,
    borderWidth: 1,
    borderColor: colors.line,
  },
  chipOn: { backgroundColor: colors.brand600, borderColor: colors.brand600 },
  chipText: { fontSize: 13.5, fontWeight: '700', color: colors.ink },
  chipTextOn: { color: colors.chalk },
});
