import { router } from 'expo-router';
import { useState } from 'react';
import { FlatList, Pressable, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useAuth } from '@/auth/auth-context';
import { IdCheckCard } from '@/auth/id-check-card';
import { REVIEW, type CheckRow, type ReviewState } from '@/lib/athletes';
import { ago } from '@/lib/format';
import type { Page } from '@/lib/types';
import { useApi } from '@/lib/use-api';
import { usePoll } from '@/lib/use-poll';
import { Badge, Button, Card, EmptyState, ErrorState, Loader } from '@/ui/components';
import { Chips } from '@/ui/chips';
import { Screen } from '@/ui/screen';
import { Text } from '@/ui/text';
import { colors, space } from '@/ui/theme';

type Tab = 'all' | ReviewState;

/** Profiles that athletes sent and nobody has decided yet. */
export default function Checks() {
  const { phone } = useAuth();
  const insets = useSafeAreaInsets();
  const approved = phone?.phone.idChecks === 'APPROVED';
  const [tab, setTab] = useState<Tab>('all');
  const [size, setSize] = useState(25);
  const list = useApi<Page<CheckRow>>(approved ? '/athletes' : null, { status: 'SUBMITTED', review: tab === 'all' ? undefined : tab, pageSize: size });
  const stats = useApi<{ review?: Record<ReviewState, number> }>(approved ? '/athletes/stats' : null);
  usePoll(() => Promise.all([list.reload(), stats.reload()]), 60_000);

  if (!approved) {
    return (
      <Screen>
        <IdCheckCard />
      </Screen>
    );
  }
  const n = stats.data?.review;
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
        <Chips
          value={tab}
          onChange={(t) => {
            setTab(t);
            setSize(25);
          }}
          options={[{ value: 'all' as Tab, label: 'All' }, ...(Object.keys(REVIEW) as ReviewState[]).map((s) => ({ value: s as Tab, label: `${REVIEW[s].label}${n?.[s] ? ` (${n[s]})` : ''}` }))]}
        />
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
                    {docs.filter((d) => d.status === 'VERIFIED').length} of {docs.length} documents verified{a.submittedAt ? ` · sent ${ago(a.submittedAt)}` : ''}
                  </Text>
                </View>
                {a.review ? <Badge label={REVIEW[a.review.state].label} tone={REVIEW[a.review.state].tone} /> : null}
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
