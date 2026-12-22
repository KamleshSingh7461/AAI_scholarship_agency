import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { FlatList, Pressable, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { UniversityRequestStatus } from '@aci/contracts';
import { ago } from '@/lib/format';
import { isMember, REQUEST_STATUS, REQUESTS, type RequestList, type UniversityRequest } from '@/lib/requests';
import { useApi } from '@/lib/use-api';
import { usePoll } from '@/lib/use-poll';
import { useSearch } from '@/lib/use-search';
import { useTab } from '@/lib/use-tab';
import { Badge, Button, Card, EmptyState, ErrorState, Loader } from '@/ui/components';
import { Chips } from '@/ui/chips';
import { Field } from '@/ui/field';
import { Text } from '@/ui/text';
import { colors, space } from '@/ui/theme';

type Tab = UniversityRequestStatus | 'ALL';
const PAGE = 25;
const MAX = 100;

/** Athletes who applied to a university without a listed scholarship. Members first, then whoever has waited longest. */
export default function Requests() {
  const insets = useSafeAreaInsets();
  const { text, setText, q } = useSearch();
  const [tab, setTab] = useTab<Tab>('NEW', Object.keys(REQUEST_STATUS));
  const [size, setSize] = useState(PAGE);
  useEffect(() => setSize(PAGE), [q, tab]);
  // A search looks through every request
  const list = useApi<RequestList>(REQUESTS, { q, status: q || tab === 'ALL' ? undefined : tab, pageSize: size });
  usePoll(list.reload, 60_000);
  const counts = list.data?.statusCounts ?? {};
  const total = list.data?.total ?? 0;
  const shown = list.data?.items.length ?? 0;
  return (
    <FlatList
      style={{ flex: 1, backgroundColor: colors.paper }}
      contentContainerStyle={{ padding: space.lg, gap: space.md, paddingBottom: insets.bottom + space.xxl, width: '100%', maxWidth: 640, alignSelf: 'center' }}
      keyboardShouldPersistTaps="handled"
      data={list.data?.items ?? []}
      keyExtractor={(r) => r.id}
      refreshing={list.refreshing}
      onRefresh={() => void list.refresh()}
      ListHeaderComponent={
        <View style={{ gap: space.md }}>
          <Field value={text} onChangeText={setText} placeholder="Athlete, number or university" accessibilityLabel="Search requests" autoCorrect={false} />
          {q ? null : (
            <Chips<Tab>
              value={tab}
              onChange={setTab}
              options={[
                ...(Object.keys(REQUEST_STATUS) as UniversityRequestStatus[]).map((s) => ({ value: s as Tab, label: `${REQUEST_STATUS[s].label}${counts[s] ? ` (${counts[s]})` : ''}` })),
                { value: 'ALL', label: 'All' },
              ]}
            />
          )}
        </View>
      }
      renderItem={({ item }) => <RequestCard r={item} showStatus={!!q || tab === 'ALL'} />}
      ListEmptyComponent={
        list.data ? (
          <EmptyState title="Nothing here" body={q ? 'Try a part of the name, the number or the university.' : tab === 'NEW' ? 'No new request waits right now.' : undefined} />
        ) : list.error ? (
          <ErrorState message={list.error.message} onRetry={list.reload} />
        ) : (
          <Loader />
        )
      }
      ListFooterComponent={
        shown < Math.min(MAX, total) ? (
          <Button title="Show more" variant="ghost" onPress={() => setSize((s) => Math.min(MAX, s + PAGE))} />
        ) : total > MAX ? (
          <Text style={{ padding: space.lg, textAlign: 'center', color: colors.slate500 }}>Only the first {MAX} are shown. Search to find the others.</Text>
        ) : undefined
      }
    />
  );
}

function RequestCard({ r, showStatus }: { r: UniversityRequest; showStatus: boolean }) {
  const p = r.profile;
  const state = !p ? null : p.status === 'VERIFIED' ? 'Profile verified' : p.missing.length ? (p.missing.length === 1 ? '1 thing missing' : `${p.missing.length} things missing`) : p.status === 'SUBMITTED' ? `${p.verified} of ${p.documents} documents verified` : null;
  return (
    <Pressable onPress={() => router.push({ pathname: '/requests/[id]', params: { id: r.id } })} accessibilityRole="button">
      <Card>
        <View style={{ flexDirection: 'row', gap: space.md, alignItems: 'flex-start' }}>
          <View style={{ flex: 1, gap: 3 }}>
            <Text style={{ fontSize: 16.5, fontWeight: '800' }}>{r.athleteName}</Text>
            <Text style={{ fontSize: 14.5, lineHeight: 20 }}>{r.universityName}</Text>
            <Text style={{ fontSize: 13.5, color: colors.slate600 }}>{[r.athleteCode, r.sport].filter(Boolean).join(' · ')}</Text>
            <Text style={{ fontSize: 13, color: colors.slate500 }}>{[`applied ${ago(r.requestedAt)}`, state].filter(Boolean).join(' · ')}</Text>
          </View>
          <View style={{ gap: 6, alignItems: 'flex-end' }}>
            {isMember(r) ? <Badge label="Member" tone="red" /> : null}
            {showStatus ? <Badge label={REQUEST_STATUS[r.status].label} tone={REQUEST_STATUS[r.status].tone} /> : null}
          </View>
        </View>
      </Card>
    </Pressable>
  );
}
