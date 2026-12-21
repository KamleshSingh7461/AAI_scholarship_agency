import { router } from 'expo-router';
import { useState } from 'react';
import { FlatList, Pressable, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useAuth } from '@/auth/auth-context';
import { IdCheckCard } from '@/auth/id-check-card';
import { PROFILE_STATUS, REVIEW, type CheckRow, type ReviewState } from '@/lib/athletes';
import { ago } from '@/lib/format';
import type { Page } from '@/lib/types';
import { useApi } from '@/lib/use-api';
import { usePoll } from '@/lib/use-poll';
import { useSearch } from '@/lib/use-search';
import { Badge, Button, Card, EmptyState, ErrorState, Loader } from '@/ui/components';
import { Chips } from '@/ui/chips';
import { Field } from '@/ui/field';
import { Screen } from '@/ui/screen';
import { Text } from '@/ui/text';
import { colors, space } from '@/ui/theme';

const DECIDED = ['VERIFIED', 'CHANGES_REQUESTED', 'REJECTED', 'DRAFT'] as const;
type Tab = 'all' | ReviewState | (typeof DECIDED)[number];

/** Profiles that athletes sent, first those nobody has decided yet. */
export default function Checks() {
  const { phone } = useAuth();
  const insets = useSafeAreaInsets();
  const approved = phone?.phone.idChecks === 'APPROVED';
  const [tab, setTab] = useState<Tab>('all');
  const { text, setText, q } = useSearch();
  const [size, setSize] = useState(25);
  const list = useApi<Page<CheckRow>>(approved ? '/athletes' : null, {
    ...(DECIDED.some((s) => s === tab) ? { status: tab } : { status: 'SUBMITTED', review: tab === 'all' ? undefined : tab }),
    q: q || undefined,
    pageSize: size,
  });
  const stats = useApi<{ byStatus: Record<string, number>; review?: Record<ReviewState, number> }>(approved ? '/athletes/stats' : null);
  usePoll(() => Promise.all([list.reload(), stats.reload()]), 60_000);

  if (!approved) {
    return (
      <Screen>
        <IdCheckCard />
      </Screen>
    );
  }
  const n = stats.data?.review;
  const by = stats.data?.byStatus;
  const label = (name: string, count: number | undefined) => (count ? `${name} (${count})` : name);
  const more = Math.min(100, list.data?.total ?? 0) > (list.data?.items.length ?? 0);
  return (
    <FlatList
      style={{ flex: 1, backgroundColor: colors.paper }}
      contentContainerStyle={{ padding: space.lg, gap: space.md, paddingBottom: insets.bottom + space.xxl, width: '100%', maxWidth: 640, alignSelf: 'center' }}
      data={list.data?.items ?? []}
      keyExtractor={(a) => a.profileId}
      refreshing={list.refreshing}
      onRefresh={() => void Promise.all([list.refresh(), stats.reload()])}
      ListHeaderComponent={
        <View style={{ gap: space.md }}>
          <Field value={text} onChangeText={setText} placeholder="Name, code or mobile" accessibilityLabel="Search profiles" autoCorrect={false} />
          <Chips
          value={tab}
          onChange={(t) => {
            setTab(t);
            setSize(25);
          }}
          options={[
              { value: 'all' as Tab, label: label('To check', by?.SUBMITTED) },
              ...(Object.keys(REVIEW) as ReviewState[]).map((s) => ({ value: s as Tab, label: label(REVIEW[s].label, n?.[s]) })),
              ...DECIDED.map((s) => ({ value: s as Tab, label: label(PROFILE_STATUS[s].label, by?.[s]) })),
            ]}
          />
        </View>
      }
      renderItem={({ item: a }) => {
        const docs = a.review?.documents ?? [];
        return (
          <Pressable onPress={() => router.push({ pathname: '/checks/[id]', params: { id: a.profileId } })} accessibilityRole="button">
            <Card>
              <View style={{ flexDirection: 'row', gap: space.md, alignItems: 'flex-start' }}>
                <View style={{ flex: 1, gap: 3 }}>
                  <Text style={{ fontSize: 16.5, fontWeight: '800' }}>{a.fullName ?? 'No name'}</Text>
                  <Text style={{ fontSize: 13.5, color: colors.slate600 }}>{[a.athleteCode, a.primarySport, a.isMinor ? 'under 18' : null].filter(Boolean).join(' · ')}</Text>
                  <Text style={{ fontSize: 13, color: colors.slate500 }}>
                    {[docs.length ? `${docs.filter((d) => d.status === 'VERIFIED').length} of ${docs.length} documents verified` : null, a.submittedAt ? `sent ${ago(a.submittedAt)}` : 'not sent yet'].filter(Boolean).join(' · ')}
                  </Text>
                  {a.review?.last ? (
                    <Text style={{ fontSize: 13, color: colors.slate500 }}>
                      Last by {a.review.last.by ?? 'staff'}, {ago(a.review.last.at)}
                    </Text>
                  ) : null}
                </View>
                {a.review ? <Badge label={REVIEW[a.review.state].label} tone={REVIEW[a.review.state].tone} /> : <Badge label={PROFILE_STATUS[a.status]?.label ?? '—'} tone={PROFILE_STATUS[a.status]?.tone} />}
              </View>
            </Card>
          </Pressable>
        );
      }}
      ListEmptyComponent={
        list.data ? <EmptyState title="Nothing to check" body={tab === 'all' ? 'No profile waits for a check.' : 'No profile here right now.'} /> : list.error ? <ErrorState message={list.error.message} onRetry={list.reload} /> : <Loader />
      }
      ListFooterComponent={more ? <Button title="Show more" variant="ghost" onPress={() => setSize((s) => Math.min(100, s + 25))} /> : undefined}
    />
  );
}
