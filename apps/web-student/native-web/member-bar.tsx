'use client';
/**
 * Phones and tablets: the "pay and become a member" bar at the top of every screen, for logged-in athletes who are
 * not members yet. "Pay" creates the membership order and opens the gateway straight away (as the Membership
 * screen's own button does). Drawn with the app's coin, colours and fonts.
 */
import { useCallback, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from './rn';
import { CheckoutSheet, createOrder, type PaymentOrderResponse } from './overrides/checkout';
import { useAuth } from './overrides/auth-context';
import { Alert } from './rn';
import type { NativeRoute } from './routes';
import { useApi } from '@/native/src/lib/use-api';
import { Coin } from '@/native/src/membership/coin';
import { inr, type MembershipView } from '@/native/src/membership/promo';
import { colors, fonts } from '@/native/src/ui/theme';

/** Screens that are about buying already, or where the bar would get in the way of a flow. */
const HIDDEN = new Set<NativeRoute>(['login', 'welcome', 'membership', '(tabs)/member', 'payment/[orderId]']);

export function MemberBar({ route }: { route?: NativeRoute }) {
  const { status } = useAuth();
  const show = status === 'authenticated' && !(route && HIDDEN.has(route));
  const { data: m } = useApi<MembershipView>(show ? '/marketing/membership' : null);
  const [order, setOrder] = useState<PaymentOrderResponse | null>(null);
  const [busy, setBusy] = useState(false);
  const close = useCallback(() => {
    setOrder(null);
    setBusy(false);
  }, []);

  if (!show || !m || m.member || !m.canBuy) return null;
  const lapsed = !!m.current && m.current.status !== 'ACTIVE';
  const pay = async () => {
    if (busy) return;
    setBusy(true);
    try {
      setOrder(await createOrder('membership'));
    } catch (e) {
      setBusy(false);
      Alert.alert('Could not start the payment', (e as Error).message);
    }
  };

  return (
    <View style={st.bar} accessibilityRole="banner">
      <Coin size={30} />
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text style={st.title} numberOfLines={1}>
          {lapsed ? 'Your membership has ended' : 'Become a member'}
        </Text>
        <Text style={st.sub} numberOfLines={1}>
          Get seen first · unlimited universities
        </Text>
      </View>
      <Pressable onPress={pay} disabled={busy} style={({ pressed }) => [st.cta, (pressed || busy) && { opacity: 0.85 }]} accessibilityRole="button" accessibilityLabel={`Pay ${inr(m.price.amountInr)} and become a member`}>
        {busy ? <ActivityIndicator size="small" color={colors.chalk} /> : <Text style={st.ctaText}>Pay {inr(m.price.amountInr)}</Text>}
      </Pressable>
      <CheckoutSheet order={order} onClose={close} />
    </View>
  );
}

const st = StyleSheet.create({
  bar: { flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: colors.ink, paddingHorizontal: 14, paddingVertical: 9, zIndex: 20 },
  title: { fontFamily: fonts.extrabold, fontSize: 14, color: colors.chalk },
  sub: { fontFamily: fonts.medium, fontSize: 12, color: 'rgba(255,253,248,0.7)', marginTop: 1 },
  cta: { backgroundColor: colors.brand600, borderRadius: 8, paddingHorizontal: 14, height: 38, minWidth: 92, alignItems: 'center', justifyContent: 'center' },
  ctaText: { fontFamily: fonts.extrabold, fontSize: 14, color: '#ffffff' },
});
