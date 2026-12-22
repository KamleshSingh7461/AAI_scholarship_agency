import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { FlatList, Pressable, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { can } from '@aci/contracts';
import { useAuth } from '@/auth/auth-context';
import { stateOf, type Scholarship, type University } from '@/lib/catalogue';
import type { Page } from '@/lib/types';
import { useApi } from '@/lib/use-api';
import { usePoll } from '@/lib/use-poll';
import { Badge, Button, Card, EmptyState, ErrorState, Loader } from '@/ui/components';
import { Chips } from '@/ui/chips';
import { Field } from '@/ui/field';
import { Text } from '@/ui/text';
import { colors, space } from '@/ui/theme';

type Kind = 'universities' | 'programs';

/** Universities and scholarships: find one, or start a new one. */
export default function Catalogue() {
  const { user } = useAuth();
  const editor = can(user, 'catalogue.edit');
  const insets = useSafeAreaInsets();
  const [kind, setKind] = useState<Kind>('universities');
  const [typed, setTyped] = useState('');
  const [q, setQ] = useState('');
  const [size, setSize] = useState(25);
  useEffect(() => {
    const t = setTimeout(() => setQ(typed.trim()), 400);
    return () => clearTimeout(t);
  }, [typed]);
  const { data, error, refreshing, reload, refresh } = useApi<Page<University | Scholarship>>(`/${kind}`, { q, pageSize: size });
  usePoll(reload, 60_000);
  const screen = kind === 'universities' ? 'university' : 'scholarship';
  // After a switch the old list is still here for a moment
  const items = (data?.items ?? []).filter((x) => 'universityId' in x === (kind === 'programs'));

  return (
    <FlatList
      style={{ flex: 1, backgroundColor: colors.paper }}
      contentContainerStyle={{ padding: space.lg, gap: space.md, paddingBottom: insets.bottom + space.xxl, width: '100%', maxWidth: 640, alignSelf: 'center' }}
      data={items}
      keyExtractor={(x) => x.id}
      keyboardShouldPersistTaps="handled"
      refreshing={refreshing}
      onRefresh={refresh}
      ListHeaderComponent={
        <View style={{ gap: space.md }}>
          <Chips
            value={kind}
            onChange={(k) => {
              setKind(k);
              setSize(25);
            }}
            options={[
              { value: 'universities', label: 'Universities' },
              { value: 'programs', label: 'Scholarships' },
            ]}
          />
          <Field value={typed} onChangeText={setTyped} placeholder={kind === 'universities' ? 'Search by name or city' : 'Search by name or code'} accessibilityLabel="Search" autoCorrect={false} />
          {editor ? <Button title={kind === 'universities' ? 'New university' : 'New scholarship'} variant="secondary" onPress={() => router.push(`/catalogue/${screen}/edit`)} /> : null}
        </View>
      }
      renderItem={({ item: x }) => {
        const s = stateOf(x);
        const sub = 'universityId' in x ? [x.university?.name, `${x.durationYears} years`, x.academicYear] : [x.city, x.state];
        return (
          <Pressable onPress={() => router.push({ pathname: `/catalogue/${screen}/[id]`, params: { id: x.id } })} accessibilityRole="button">
            <Card>
              <View style={{ flexDirection: 'row', gap: space.md, alignItems: 'flex-start' }}>
                <View style={{ flex: 1, gap: 3 }}>
                  <Text style={{ fontSize: 16.5, fontWeight: '800' }}>{x.name}</Text>
                  <Text style={{ fontSize: 13.5, color: colors.slate600 }}>{sub.filter(Boolean).join(' · ') || '—'}</Text>
                </View>
                <Badge label={s.label} tone={s.tone} />
              </View>
            </Card>
          </Pressable>
        );
      }}
      ListEmptyComponent={data ? <EmptyState title="Nothing found" body={q ? 'Try another word.' : editor ? 'Start with a new one.' : undefined} /> : error ? <ErrorState message={error.message} onRetry={reload} /> : <Loader />}
      ListFooterComponent={size < 100 && (data?.total ?? 0) > items.length && items.length ? <Button title="Show more" variant="ghost" onPress={() => setSize((n) => Math.min(100, n + 25))} /> : undefined}
    />
  );
}
