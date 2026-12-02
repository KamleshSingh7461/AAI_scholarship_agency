import { Ionicons } from '@expo/vector-icons';
import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useSharedValue, withDelay, withSequence, withSpring, withTiming, ZoomIn } from 'react-native-reanimated';
import { api } from '@/lib/api';
import { date, money } from '@/lib/format';
import type { PaymentOrder } from '@/lib/types';
import { Button, Loader, Notice } from '@/ui/components';
import { Display, Eyebrow, Text } from '@/ui/text';
import { colors, radius, shadow, space } from '@/ui/theme';
import { haptic } from '@/ui/toast';

const WAITING = ['PENDING', 'CREATED'];

/**
 * Lands here after every gateway. Asks the server to verify the payment with the gateway (polling briefly while the
 * bank confirms), then shows the result. Same rules as the portal's /payments/return page.
 */
export default function PaymentResultScreen() {
  const { orderId, rp } = useLocalSearchParams<{ orderId: string; rp?: string }>();
  const router = useRouter();
  const [order, setOrder] = useState<PaymentOrder | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [tries, setTries] = useState(0);

  useEffect(() => {
    if (!orderId) return;
    let stop = false;
    (async () => {
      const body = rp ? (JSON.parse(rp) as Record<string, string>) : {};
      for (let i = 0; i < 10 && !stop; i++) {
        setTries(i + 1);
        try {
          const o = await api<PaymentOrder>(`/payments/${orderId}/verify`, { method: 'POST', body: i === 0 ? body : {} });
          if (stop) return;
          setOrder(o);
          if (!WAITING.includes(o.status)) {
            haptic(o.status === 'PAID' ? 'success' : 'error');
            return;
          }
        } catch (e) {
          if (!stop) setError((e as Error).message);
          return;
        }
        await new Promise((r) => setTimeout(r, 2000));
      }
    })();
    return () => {
      stop = true;
    };
  }, [orderId, rp]);

  const paid = order?.status === 'PAID';
  const failed = !!error || order?.status === 'FAILED' || order?.status === 'EXPIRED';
  const pending = !paid && !failed;

  if (!order && !error) return <Loader label="Confirming with the bank" />;

  return (
    <ScrollView contentContainerStyle={st.wrap}>
      <Stack.Screen options={{ title: 'Payment', headerBackVisible: false, headerLeft: () => null, gestureEnabled: false }} />
      <View style={[st.panel, { backgroundColor: paid ? colors.accent700 : failed ? colors.brand600 : colors.ink }]}>
        <Badge state={paid ? 'ok' : failed ? 'fail' : 'wait'} />
        <Eyebrow color="rgba(255,253,248,0.8)" style={{ marginTop: space.lg }}>
          {paid ? `Receipt ${order!.orderNo}` : order ? `Order ${order.orderNo}` : 'Payment'}
        </Eyebrow>
        <Display size={52} color={colors.chalk} style={{ marginTop: space.sm }}>
          {paid ? 'Paid.' : failed ? 'Not completed.' : 'Processing…'}
        </Display>
        {order ? (
          <Display size={30} color={colors.chalk} style={{ marginTop: space.md, opacity: 0.9 }}>
            {money(order.amount)}
          </Display>
        ) : null}
        <Text style={st.panelText}>
          {paid
            ? `Thank you. ${order!.description}. A GST tax invoice is on its way to your email and WhatsApp.`
            : failed
              ? (order?.failureReason ?? error ?? 'The payment did not go through. You can try again. If money left your account, contact us with the order number.')
              : `Your bank is still confirming (check ${tries} of 10). You can leave this screen; we will update your application as soon as it is confirmed.`}
        </Text>
      </View>

      {paid && order ? (
        <View style={st.card}>
          <Row label="Paid on" value={date(order.paidAt)} />
          <Row label="Order" value={order.orderNo} />
          {order.providerPaymentId ? <Row label="Payment reference" value={order.providerPaymentId} /> : null}
          <Row label="Includes GST" value={money(order.taxAmount)} last />
        </View>
      ) : null}
      {pending ? <Notice tone="amber" title="Do not pay again">If the money has left your account, the payment will be confirmed shortly. Paying twice is not needed.</Notice> : null}

      <View style={{ gap: space.sm }}>
        {paid && order ? <Button title="View receipt" icon="receipt-outline" variant="dark" onPress={() => router.replace({ pathname: '/receipt/[id]', params: { id: order.id } })} /> : null}
        {order?.referenceType === 'MEMBERSHIP' ? (
          <Button title="Back to my membership" icon="arrow-forward" variant={paid ? 'secondary' : 'primary'} onPress={() => router.dismissTo('/membership')} />
        ) : order?.referenceType === 'APPLICATION' ? (
          <Button title="Back to my application" icon="arrow-forward" variant={paid ? 'secondary' : 'primary'} onPress={() => router.dismissTo({ pathname: '/application/[id]', params: { id: order.referenceId } })} />
        ) : (
          <Button title="Back to my scholarship" icon="arrow-forward" variant={paid ? 'secondary' : 'primary'} onPress={() => router.dismissTo('/me')} />
        )}
      </View>
    </ScrollView>
  );
}

/** Animated tick / cross / pulsing clock. */
function Badge({ state }: { state: 'ok' | 'fail' | 'wait' }) {
  const pulse = useSharedValue(1);
  useEffect(() => {
    if (state === 'wait') pulse.value = withDelay(200, withSequence(withTiming(1.12, { duration: 500, easing: Easing.inOut(Easing.quad) }), withSpring(1)));
  }, [state, pulse]);
  const anim = useAnimatedStyle(() => ({ transform: [{ scale: pulse.value }] }));
  return (
    <Animated.View entering={ZoomIn.springify().damping(12)} style={[st.badge, anim]}>
      <Ionicons name={state === 'ok' ? 'checkmark' : state === 'fail' ? 'close' : 'time-outline'} size={40} color={state === 'ok' ? colors.accent700 : state === 'fail' ? colors.brand600 : colors.ink} />
    </Animated.View>
  );
}

function Row({ label, value, last }: { label: string; value: string; last?: boolean }) {
  return (
    <View style={[st.row, !last && st.rowRule]}>
      <Text style={st.rowLabel}>{label}</Text>
      <Text style={st.rowValue} selectable>
        {value}
      </Text>
    </View>
  );
}

const st = StyleSheet.create({
  wrap: { padding: space.lg, gap: space.lg, paddingBottom: space.xxl },
  panel: { borderRadius: radius.md, padding: space.xl, ...shadow },
  badge: { width: 72, height: 72, borderRadius: 36, backgroundColor: colors.chalk, alignItems: 'center', justifyContent: 'center' },
  panelText: { color: 'rgba(255,253,248,0.9)', fontSize: 15, lineHeight: 22, marginTop: space.md },
  card: { backgroundColor: colors.chalk, borderRadius: radius.lg, paddingHorizontal: space.lg, borderWidth: StyleSheet.hairlineWidth, borderColor: colors.line },
  row: { flexDirection: 'row', justifyContent: 'space-between', gap: space.md, paddingVertical: 12 },
  rowRule: { borderBottomWidth: 1, borderBottomColor: 'rgba(18,17,16,0.12)', borderStyle: 'dashed' },
  rowLabel: { fontSize: 14, color: colors.slate600 },
  rowValue: { fontSize: 14, fontWeight: '700', color: colors.ink, flexShrink: 1, textAlign: 'right' },
});
