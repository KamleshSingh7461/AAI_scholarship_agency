import { useSegments } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Alert, AppState, Pressable, StyleSheet, View } from 'react-native';
import { useAuth } from '@/auth/auth-context';
import { api } from '@/lib/api';
import { CheckoutCancelled, CheckoutSheet, createOrder, type PaymentOrderResponse } from '@/payments/checkout';
import { Text } from '@/ui/text';
import { colors, fonts } from '@/ui/theme';
import { haptic } from '@/ui/toast';
import { Coin } from './coin';
import { inr, type MembershipView } from './promo';

/** Screens that are about buying already, or a flow the strip would get in the way of. */
const HIDDEN = new Set(['membership', 'member', 'payment', 'login', 'welcome', 'apply', 'agreements']);

// One copy for every screen: the strip sits above the dock, which remounts on each pushed screen.
let cache: { at: number; userKey: string; m: MembershipView } | null = null;
const listeners = new Set<() => void>();
const FRESH_MS = 60_000;

async function loadMembership(userKey: string, force = false): Promise<void> {
  if (!force && cache && cache.userKey === userKey && Date.now() - cache.at < FRESH_MS) return;
  try {
    const m = await api<MembershipView>('/marketing/membership');
    cache = { at: Date.now(), userKey, m };
    listeners.forEach((l) => l());
  } catch {
    // keep the last copy; the strip simply does not show without one
  }
}

/**
 * "Become a member · Pay ₹…" strip above the dock for logged-in athletes who are not members yet (same offer as the
 * website's bar). "Pay" creates the membership order and opens the in-app checkout straight away.
 */
export function MemberBar() {
  const { status, user } = useAuth();
  const segments = useSegments() as string[];
  const userKey = user?.id ?? '';
  const hidden = segments.some((s) => HIDDEN.has(s));
  const on = status === 'authenticated' && !!userKey;
  const [, tick] = useState(0);
  const [order, setOrder] = useState<PaymentOrderResponse | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const l = () => tick((n) => n + 1);
    listeners.add(l);
    return () => {
      listeners.delete(l);
    };
  }, []);
  useEffect(() => {
    if (!on) return;
    void loadMembership(userKey);
    const sub = AppState.addEventListener('change', (s) => {
      if (s === 'active') void loadMembership(userKey, true);
    });
    return () => sub.remove();
  }, [on, userKey]);

  const close = useCallback(() => {
    setOrder(null);
    setBusy(false);
    void loadMembership(userKey, true);
  }, [userKey]);

  const m = cache && cache.userKey === userKey ? cache.m : null;
  if (!on || hidden || !m || m.member || !m.canBuy) return null;
  const lapsed = !!m.current && m.current.status !== 'ACTIVE';

  const pay = async () => {
    if (busy) return;
    haptic('select');
    setBusy(true);
    try {
      setOrder(await createOrder('membership'));
    } catch (e) {
      setBusy(false);
      if (e instanceof CheckoutCancelled) return;
      haptic('error');
      Alert.alert('Could not start the payment', (e as Error).message);
    }
  };

  return (
    <View style={st.bar}>
      <Coin size={30} />
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text style={st.title} numberOfLines={1}>
          {lapsed ? 'Your membership has ended' : 'Become a member'}
        </Text>
        <Text style={st.sub} numberOfLines={1}>
          Get seen first · unlimited universities
        </Text>
      </View>
      <Pressable
        onPress={pay}
        disabled={busy}
        style={({ pressed }) => [st.cta, (pressed || busy) && { opacity: 0.85 }]}
        accessibilityRole="button"
        accessibilityLabel={`Pay ${inr(m.price.amountInr)} and become a member`}
      >
        {busy ? <ActivityIndicator size="small" color={colors.chalk} /> : <Text style={st.ctaText}>Pay {inr(m.price.amountInr)}</Text>}
      </Pressable>
      <CheckoutSheet order={order} onClose={close} />
    </View>
  );
}

const st = StyleSheet.create({
  bar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: colors.ink,
    marginHorizontal: 10,
    marginBottom: 8,
    borderRadius: 14,
    paddingHorizontal: 12,
    paddingVertical: 9,
  },
  title: { fontFamily: fonts.extrabold, fontSize: 14, color: colors.chalk },
  sub: { fontFamily: fonts.medium, fontSize: 12, color: 'rgba(255,253,248,0.7)', marginTop: 1 },
  cta: { backgroundColor: colors.brand600, borderRadius: 8, paddingHorizontal: 14, height: 38, minWidth: 92, alignItems: 'center', justifyContent: 'center' },
  ctaText: { fontFamily: fonts.extrabold, fontSize: 14, color: '#ffffff' },
});
