import { Stack, useLocalSearchParams } from 'expo-router';
import { ScrollView, Share, StyleSheet, View } from 'react-native';
import { date, money } from '@/lib/format';
import type { PaymentReceipt } from '@/lib/types';
import { useApi } from '@/lib/use-api';
import { Button, ErrorState, Loader } from '@/ui/components';
import { Display, Eyebrow, Text } from '@/ui/text';
import { colors, radius, shadow, space } from '@/ui/theme';

/** Payment receipt (the GST tax invoice PDF itself is in Documents, and is also sent by email and WhatsApp). */
export default function ReceiptScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const q = useApi<PaymentReceipt>(id ? `/payments/${id}/receipt` : null);
  if (q.loading && !q.data) return <Loader label="Loading receipt" />;
  const r = q.data;
  if (!r) return <ErrorState message={q.error?.message ?? 'Receipt not found.'} onRetry={q.reload} />;

  const share = () =>
    Share.share({
      message: [
        `${r.seller.legalName} — payment receipt ${r.receiptNo}`,
        `Date: ${date(r.issuedAt)}`,
        r.description,
        `Amount: ${money(r.total, r.currency)} (incl. GST ${money(r.taxAmount, r.currency)})`,
        r.providerPaymentId ? `Payment reference: ${r.providerPaymentId}` : '',
      ]
        .filter(Boolean)
        .join('\n'),
    });

  return (
    <ScrollView contentContainerStyle={st.wrap}>
      <Stack.Screen options={{ title: 'Receipt' }} />
      <View style={st.paper}>
        <View style={st.head}>
          <Text style={st.seller}>{r.seller.legalName}</Text>
          {r.seller.address ? <Text style={st.small}>{r.seller.address}</Text> : null}
          {r.seller.gstin ? <Text style={st.small}>GSTIN {r.seller.gstin}</Text> : null}
        </View>
        <Eyebrow color={colors.brand600}>Payment receipt</Eyebrow>
        <Display size={34} style={{ marginTop: 4 }}>
          {r.receiptNo}
        </Display>
        <Text style={st.small}>Issued {date(r.issuedAt)}</Text>

        <View style={st.block}>
          <Eyebrow>Billed to</Eyebrow>
          <Text style={st.strong}>{r.customer.name}</Text>
          {r.customer.phone ? <Text style={st.small}>{r.customer.phone}</Text> : null}
          {r.customer.email ? <Text style={st.small}>{r.customer.email}</Text> : null}
        </View>

        <View style={st.block}>
          <Eyebrow>For</Eyebrow>
          <Text style={st.body}>{r.description}</Text>
        </View>

        <View style={st.lines}>
          <Line label="Amount" value={money(r.baseAmount, r.currency)} />
          <Line label="GST" value={money(r.taxAmount, r.currency)} />
          {r.refundedAmount > 0 ? <Line label="Refunded" value={`− ${money(r.refundedAmount, r.currency)}`} /> : null}
          <View style={st.totalRow}>
            <Text style={st.totalLabel}>Total paid</Text>
            <Display size={30} color={colors.accent700}>
              {money(r.total, r.currency)}
            </Display>
          </View>
        </View>
        {r.providerPaymentId ? (
          <Text style={st.small} selectable>
            Payment reference {r.providerPaymentId} · {r.provider}
          </Text>
        ) : null}
      </View>
      <Text style={st.note}>Your GST tax invoice (PDF) is in My scholarship → Documents, and was sent to your email and WhatsApp.</Text>
      <Button title="Share receipt" icon="share-outline" variant="secondary" onPress={share} />
    </ScrollView>
  );
}

function Line({ label, value }: { label: string; value: string }) {
  return (
    <View style={st.line}>
      <Text style={st.lineLabel}>{label}</Text>
      <Text style={st.lineValue}>{value}</Text>
    </View>
  );
}

const st = StyleSheet.create({
  wrap: { padding: space.lg, gap: space.lg, paddingBottom: space.xxl },
  paper: { backgroundColor: colors.chalk, borderRadius: radius.md, padding: space.xl, gap: space.sm, ...shadow },
  head: { borderBottomWidth: 3, borderBottomColor: colors.ink, paddingBottom: space.md, marginBottom: space.md, gap: 2 },
  seller: { fontSize: 16, fontWeight: '800', color: colors.ink },
  small: { fontSize: 12.5, color: colors.slate500, lineHeight: 18 },
  block: { marginTop: space.md, gap: 4 },
  strong: { fontSize: 15, fontWeight: '700', color: colors.ink },
  body: { fontSize: 14.5, color: colors.slate700, lineHeight: 21 },
  lines: { marginTop: space.lg, borderTopWidth: 1, borderTopColor: 'rgba(18,17,16,0.15)' },
  line: { flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 10, borderBottomWidth: 1, borderBottomColor: 'rgba(18,17,16,0.1)', borderStyle: 'dashed' },
  lineLabel: { fontSize: 14, color: colors.slate600 },
  lineValue: { fontSize: 14, fontWeight: '700', color: colors.ink },
  totalRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-end', borderTopWidth: 2, borderTopColor: colors.ink, paddingTop: space.md, marginTop: space.sm },
  totalLabel: { fontSize: 15, fontWeight: '800', color: colors.ink, paddingBottom: 4 },
  note: { fontSize: 13, color: colors.slate500, lineHeight: 19, textAlign: 'center' },
});
