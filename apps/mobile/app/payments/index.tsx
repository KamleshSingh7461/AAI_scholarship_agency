import { Ionicons } from '@expo/vector-icons';
import { Stack, useRouter } from 'expo-router';
import { FlatList, RefreshControl, StyleSheet, View } from 'react-native';
import { date, money } from '@/lib/format';
import type { Page, PaymentOrder } from '@/lib/types';
import { useApi } from '@/lib/use-api';
import { Badge, EmptyState, ErrorState, Loader } from '@/ui/components';
import { PressableScale } from '@/ui/motion';
import { Eyebrow, Text } from '@/ui/text';
import { colors, radius, space } from '@/ui/theme';

const PURPOSE: Record<string, string> = { APPLICATION_FEE: 'Application fee', AGENCY_FEE: 'Admin fee', RENEWAL_FEE: 'Renewal', MEMBERSHIP: 'Membership' };

/** Every payment the athlete has made or started, newest first; paid ones open their receipt. */
export default function PaymentsScreen() {
  const router = useRouter();
  const q = useApi<Page<PaymentOrder>>('/payments/mine', { pageSize: 50 });
  if (q.loading && !q.data) return <Loader label="Loading payments" />;
  if (!q.data) return <ErrorState message={q.error?.message ?? 'Could not load your payments.'} onRetry={q.reload} />;
  const paidTotal = q.data.items.filter((o) => o.status === 'PAID').reduce((s, o) => s + Number(o.amount), 0);

  return (
    <FlatList
      data={q.data.items}
      keyExtractor={(o) => o.id}
      contentContainerStyle={st.wrap}
      refreshControl={<RefreshControl refreshing={q.refreshing} onRefresh={q.refresh} tintColor={colors.brand600} />}
      ListHeaderComponent={
        <>
          <Stack.Screen options={{ title: 'Payments' }} />
          {q.data.items.length ? (
            <View style={st.total}>
              <Eyebrow color={colors.onInkMuted}>Total paid</Eyebrow>
              <Text style={st.totalValue}>{money(paidTotal)}</Text>
            </View>
          ) : null}
        </>
      }
      ListEmptyComponent={<EmptyState title="No payments yet" body="Applying is free. An admin fee is due only if a university approves your scholarship." />}
      renderItem={({ item: o }) => {
        const receipt = ['PAID', 'REFUNDED', 'PARTIALLY_REFUNDED'].includes(o.status);
        return (
          <PressableScale
            disabled={!receipt}
            tap={receipt}
            onPress={() => router.push({ pathname: '/receipt/[id]', params: { id: o.id } })}
            style={st.row}
            accessibilityRole={receipt ? 'button' : undefined}
            accessibilityLabel={`${PURPOSE[o.purpose] ?? o.purpose}, ${money(o.amount)}, ${o.status}`}
          >
            <View style={[st.icon, { backgroundColor: o.status === 'PAID' ? colors.accent50 : colors.slate100 }]}>
              <Ionicons name={o.status === 'PAID' ? 'checkmark' : o.status === 'FAILED' || o.status === 'EXPIRED' ? 'close' : 'time-outline'} size={20} color={o.status === 'PAID' ? colors.accent700 : colors.slate600} />
            </View>
            <View style={{ flex: 1, gap: 3 }}>
              <Text style={st.name}>{PURPOSE[o.purpose] ?? o.purpose}</Text>
              <Text style={st.desc} numberOfLines={2}>
                {o.description}
              </Text>
              <Eyebrow style={{ fontSize: 10 }}>
                {o.orderNo} · {date(o.paidAt ?? o.createdAt)}
              </Eyebrow>
            </View>
            <View style={{ alignItems: 'flex-end', gap: 6 }}>
              <Text style={st.amount}>{money(o.amount)}</Text>
              <Badge status={o.status} />
            </View>
          </PressableScale>
        );
      }}
    />
  );
}

const st = StyleSheet.create({
  wrap: { padding: space.lg, gap: space.md, paddingBottom: space.xxl, flexGrow: 1 },
  total: { backgroundColor: colors.ink, borderRadius: radius.md, padding: space.xl, marginBottom: space.sm, gap: 6 },
  totalValue: { fontFamily: 'ArchivoNarrow_700Bold', fontSize: 40, color: colors.accent300 },
  row: { flexDirection: 'row', gap: space.md, alignItems: 'center', backgroundColor: colors.chalk, borderRadius: radius.lg, padding: space.lg, borderWidth: StyleSheet.hairlineWidth, borderColor: colors.line },
  icon: { width: 40, height: 40, borderRadius: radius.sm, alignItems: 'center', justifyContent: 'center' },
  name: { fontSize: 15.5, fontWeight: '800', color: colors.ink },
  desc: { fontSize: 13, color: colors.slate600, lineHeight: 18 },
  amount: { fontSize: 16, fontWeight: '800', color: colors.ink },
});
