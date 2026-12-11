import { useState } from 'react';
import { Alert, type StyleProp, type ViewStyle } from 'react-native';
import { Button } from '@/ui/components';
import { haptic } from '@/ui/toast';
import { CheckoutCancelled, CheckoutSheet, createOrder, type PaymentOrderResponse } from './checkout';

/** "Pay ₹…" button: creates the order on the server, then opens the in-app checkout. */
export function PayButton({
  kind,
  applicationId,
  title,
  amount,
  variant = 'primary',
  style,
}: {
  kind: 'application' | 'service' | 'membership';
  applicationId?: string;
  title: string;
  amount?: number;
  variant?: 'primary' | 'secondary' | 'dark';
  style?: StyleProp<ViewStyle>;
}) {
  const [busy, setBusy] = useState(false);
  const [order, setOrder] = useState<PaymentOrderResponse | null>(null);
  const start = async () => {
    setBusy(true);
    try {
      const o = await createOrder(kind, applicationId);
      setOrder({ ...o, amount: o.amount ?? amount });
    } catch (e) {
      if (e instanceof CheckoutCancelled) return;
      haptic('error');
      Alert.alert('Could not start the payment', (e as Error).message);
    } finally {
      setBusy(false);
    }
  };
  return (
    <>
      <Button title={title} icon="card-outline" variant={variant} onPress={start} loading={busy} style={style} />
      <CheckoutSheet order={order} onClose={() => setOrder(null)} />
    </>
  );
}
