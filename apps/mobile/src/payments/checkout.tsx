import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { useMemo, useState } from 'react';
import { ActivityIndicator, Linking, Modal, Pressable, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { WebView, type WebViewMessageEvent } from 'react-native-webview';
import { api, ApiError } from '@/lib/api';
import { money } from '@/lib/format';
import { Button } from '@/ui/components';
import { Eyebrow, Text } from '@/ui/text';
import { colors, radius, space } from '@/ui/theme';
import { haptic } from '@/ui/toast';
import { askForName } from './name-prompt';

/** What POST /applications/mine/:id/pay (and /agency-fee/pay) return: an order plus what the gateway's checkout needs. */
export interface PaymentOrderResponse {
  orderId: string;
  orderNo: string;
  provider: string;
  status: string;
  amount?: number;
  checkout: Record<string, any>;
}

/** Every gateway path ends on the portal's /payments/return?orderId=…; we stop there and verify from the app. */
const RETURN = /\/payments\/return(\?|$)/;
const esc = (s: unknown) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);

/** HTML that starts each gateway's own checkout, or a URL for hosted pages. */
function sourceFor(order: PaymentOrderResponse): { uri: string } | { html: string; baseUrl: string } {
  const c = order.checkout;
  const page = (body: string, head = '') =>
    `<!doctype html><html><head><meta name="viewport" content="width=device-width,initial-scale=1">${head}<style>body{margin:0;font-family:-apple-system,Roboto,sans-serif;background:#f3efe6;display:grid;place-items:center;min-height:100vh;color:#121110}</style></head><body>${body}</body></html>`;
  switch (c.type) {
    case 'mock':
      return { uri: c.url };
    case 'razorpay': {
      const opts = {
        key: c.keyId,
        order_id: c.orderId,
        amount: c.amount,
        currency: c.currency,
        name: c.name,
        description: c.description,
        prefill: c.prefill,
        notes: c.notes,
        theme: { color: '#d0262e' },
      };
      return {
        baseUrl: 'https://checkout.razorpay.com',
        html: page(
          '<p>Opening secure payment…</p>',
          `<script src="https://checkout.razorpay.com/v1/checkout.js"></script><script>
          window.onload=function(){var o=${JSON.stringify(opts)};
          o.handler=function(r){window.ReactNativeWebView.postMessage(JSON.stringify({type:'razorpay',payload:r}))};
          o.modal={ondismiss:function(){window.ReactNativeWebView.postMessage(JSON.stringify({type:'dismiss'}))}};
          new Razorpay(o).open();};</script>`,
        ),
      };
    }
    case 'cashfree':
      return {
        baseUrl: 'https://sdk.cashfree.com',
        html: page(
          '<p>Opening secure payment…</p>',
          `<script src="https://sdk.cashfree.com/js/v3/cashfree.js"></script><script>
          window.onload=function(){Cashfree({mode:${JSON.stringify(c.mode === 'production' ? 'production' : 'sandbox')}}).checkout({paymentSessionId:${JSON.stringify(c.paymentSessionId)},redirectTarget:'_self'});};</script>`,
        ),
      };
    case 'payu': {
      const fields = Object.entries((c.fields ?? {}) as Record<string, string>)
        .map(([k, v]) => `<input type="hidden" name="${esc(k)}" value="${esc(v)}">`)
        .join('');
      return { baseUrl: 'https://secure.payu.in', html: page(`<form id="f" method="post" action="${esc(c.action)}">${fields}</form><p>Opening secure payment…</p><script>document.getElementById('f').submit()</script>`) };
    }
    default:
      throw new Error(`Unsupported payment provider: ${c.type}`);
  }
}

/**
 * Full-screen checkout. The gateway runs in an in-app web view (cards, net banking, wallets); UPI app links
 * (GPay, PhonePe, Paytm…) are handed to the phone. When the gateway finishes we go to the result screen, which asks
 * the server to verify the payment with the gateway: nothing the phone says is trusted.
 */
export function CheckoutSheet({ order, onClose }: { order: PaymentOrderResponse | null; onClose: () => void }) {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const [loading, setLoading] = useState(true);
  const source = useMemo(() => {
    try {
      return order ? sourceFor(order) : null;
    } catch {
      return null;
    }
  }, [order]);
  if (!order) return null;

  const finish = (params: Record<string, string> = {}) => {
    onClose();
    router.push({ pathname: '/payment/[orderId]', params: { orderId: order.orderId, ...params } });
  };

  const onMessage = (e: WebViewMessageEvent) => {
    try {
      const m = JSON.parse(e.nativeEvent.data) as { type: string; payload?: Record<string, string> };
      if (m.type === 'razorpay' && m.payload) finish({ rp: JSON.stringify(m.payload) });
      else if (m.type === 'dismiss') onClose();
    } catch {
      // ignore messages we did not send
    }
  };

  return (
    <Modal visible animationType="slide" presentationStyle="pageSheet" onRequestClose={onClose}>
      <View style={[st.head, { paddingTop: space.md }]}>
        <View style={st.lock}>
          <Ionicons name="lock-closed" size={14} color={colors.accent700} />
        </View>
        <View style={{ flex: 1 }}>
          <Text style={st.title}>Secure payment</Text>
          <Eyebrow style={{ fontSize: 10 }}>
            {order.orderNo}
            {order.amount ? ` · ${money(order.amount)}` : ''}
          </Eyebrow>
        </View>
        <Pressable onPress={() => (haptic('tap'), onClose())} hitSlop={10} accessibilityRole="button" accessibilityLabel="Cancel payment" style={st.close}>
          <Ionicons name="close" size={24} color={colors.ink} />
        </Pressable>
      </View>
      {source ? (
        <View style={{ flex: 1 }}>
          <WebView
            source={source}
            originWhitelist={['*']}
            javaScriptEnabled
            domStorageEnabled
            setSupportMultipleWindows={false}
            onLoadEnd={() => setLoading(false)}
            onMessage={onMessage}
            onShouldStartLoadWithRequest={(req) => {
              if (RETURN.test(req.url)) {
                finish();
                return false;
              }
              if (!/^(https?|about|data|blob):/i.test(req.url)) {
                // upi://, intent://, tez://, phonepe://, paytmmp://… open the payment app on the phone.
                void Linking.openURL(req.url).catch(() => undefined);
                return false;
              }
              return true;
            }}
            style={{ flex: 1, backgroundColor: colors.paper }}
          />
          {loading ? (
            <View style={st.loading} pointerEvents="none">
              <ActivityIndicator color={colors.brand600} />
              <Eyebrow>Opening secure payment</Eyebrow>
            </View>
          ) : null}
        </View>
      ) : (
        <View style={st.center}>
          <Text style={st.muted}>This payment method is not available in the app yet.</Text>
          <Button title="Close" variant="secondary" onPress={onClose} />
        </View>
      )}
      <View style={[st.foot, { paddingBottom: insets.bottom + space.sm }]}>
        <Ionicons name="shield-checkmark-outline" size={14} color={colors.slate500} />
        <Text style={st.footText}>Payments are processed by our RBI-authorised payment partner. We never see your card or UPI PIN.</Text>
      </View>
    </Modal>
  );
}

/** The athlete closed the name sheet: no payment was started. */
export class CheckoutCancelled extends Error {
  constructor() {
    super('Payment cancelled');
  }
}

/**
 * Asks the server for a payment order, then opens the checkout. For membership, when the profile has no name yet the
 * server answers NAME_REQUIRED: the athlete is asked for it, and it is saved to the profile and used on the receipt and invoice.
 */
export async function createOrder(kind: 'application' | 'service' | 'membership', applicationId?: string): Promise<PaymentOrderResponse> {
  if (kind === 'membership') {
    try {
      return await api<PaymentOrderResponse>('/marketing/membership/checkout', { method: 'POST', body: {} });
    } catch (err) {
      if (!(err instanceof ApiError) || err.code !== 'NAME_REQUIRED') throw err;
      const name = await askForName();
      if (!name) throw new CheckoutCancelled();
      return api<PaymentOrderResponse>('/marketing/membership/checkout', { method: 'POST', body: name });
    }
  }
  const path = kind === 'application' ? `/applications/mine/${applicationId}/pay` : `/applications/mine/${applicationId}/agency-fee/pay`;
  return api<PaymentOrderResponse>(path, { method: 'POST', body: {} });
}

const st = StyleSheet.create({
  head: { flexDirection: 'row', alignItems: 'center', gap: space.md, paddingHorizontal: space.lg, paddingBottom: space.md, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.line, backgroundColor: colors.chalk },
  lock: { width: 28, height: 28, borderRadius: radius.sm, backgroundColor: colors.accent50, alignItems: 'center', justifyContent: 'center' },
  title: { fontSize: 16, fontWeight: '800', color: colors.ink },
  close: { width: 40, height: 40, alignItems: 'center', justifyContent: 'center' },
  loading: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, alignItems: 'center', justifyContent: 'center', gap: space.md, backgroundColor: colors.paper },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: space.xl, gap: space.lg },
  muted: { fontSize: 15, color: colors.slate600, textAlign: 'center' },
  foot: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: space.lg, paddingTop: space.sm, backgroundColor: colors.chalk, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.line },
  footText: { flex: 1, fontSize: 11.5, color: colors.slate500, lineHeight: 16 },
});
