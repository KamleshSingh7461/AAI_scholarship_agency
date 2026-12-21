import { useEffect, useState, type ReactNode } from 'react';
import { FlatList, Pressable, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { Tone } from '@/lib/format';
import type { Page } from '@/lib/types';
import { useApi } from '@/lib/use-api';
import { usePoll } from '@/lib/use-poll';
import { useSearch } from '@/lib/use-search';
import { Badge, Button, Card, EmptyState, ErrorState, Loader } from './components';
import { Chips } from './chips';
import { Field } from './field';
import { Text } from './text';
import { colors, space } from './theme';

interface Line {
  title: string;
  /** One line each, empty ones are left out */
  lines: (string | null | undefined | false)[];
  badge: { label: string; tone?: Tone };
  onPress?: () => void;
  footer?: ReactNode;
}

/** A searchable list of records with one row of choices above it, 25 at a time. */
export function RecordList<T extends { id: string }, C extends string, P extends Page<T>>({
  path,
  query,
  search,
  choice,
  onChoice,
  choices,
  row,
  empty,
  note,
}: {
  path: string;
  query: Record<string, string | number | undefined>;
  search: string;
  choice: C;
  onChoice: (c: C) => void;
  choices: (data: P | undefined) => { value: C; label: string }[];
  row: (item: T, reload: () => Promise<unknown>) => Line;
  empty: string;
  note?: (data: P) => string | null;
}) {
  const insets = useSafeAreaInsets();
  const { text, setText, q } = useSearch();
  const [size, setSize] = useState(25);
  useEffect(() => setSize(25), [choice, q]);
  const { data, error, refreshing, reload, refresh } = useApi<P>(path, { ...query, q: q || undefined, pageSize: size });
  usePoll(reload, 60_000);
  const items = data?.items ?? [];
  const about = data && note?.(data);
  return (
    <FlatList
      style={{ flex: 1, backgroundColor: colors.paper }}
      contentContainerStyle={{ padding: space.lg, gap: space.md, paddingBottom: insets.bottom + space.xxl, width: '100%', maxWidth: 640, alignSelf: 'center' }}
      data={items}
      keyExtractor={(x) => x.id}
      keyboardShouldPersistTaps="handled"
      refreshing={refreshing}
      onRefresh={() => void refresh()}
      ListHeaderComponent={
        <View style={{ gap: space.md }}>
          <Field value={text} onChangeText={setText} placeholder={search} accessibilityLabel="Search" autoCorrect={false} />
          <Chips value={choice} onChange={onChoice} options={choices(data ?? undefined)} />
          {about ? <Text style={{ fontSize: 13.5, lineHeight: 19, color: colors.slate600 }}>{about}</Text> : null}
        </View>
      }
      renderItem={({ item }) => {
        const r = row(item, reload);
        return (
          <Pressable onPress={r.onPress} disabled={!r.onPress} accessibilityRole={r.onPress ? 'button' : undefined}>
            <Card>
              <View style={{ flexDirection: 'row', gap: space.md, alignItems: 'flex-start' }}>
                <Text style={{ flex: 1, fontSize: 16.5, fontWeight: '800' }}>{r.title}</Text>
                <Badge label={r.badge.label} tone={r.badge.tone} />
              </View>
              <View style={{ gap: 3, marginTop: 3 }}>
                {r.lines.map((l, i) =>
                  l ? (
                    <Text key={i} style={{ fontSize: 13.5, lineHeight: 19, color: i ? colors.slate500 : colors.slate600 }}>
                      {l}
                    </Text>
                  ) : null,
                )}
              </View>
              {r.footer}
            </Card>
          </Pressable>
        );
      }}
      ListEmptyComponent={data ? <EmptyState title="Nothing here" body={q ? 'Try a part of the name or number.' : empty} /> : error ? <ErrorState message={error.message} onRetry={reload} /> : <Loader />}
      ListFooterComponent={Math.min(100, data?.total ?? 0) > items.length ? <Button title="Show more" variant="ghost" onPress={() => setSize((n) => Math.min(100, n + 25))} /> : undefined}
    />
  );
}
