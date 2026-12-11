'use client';
/**
 * Web version of apps/mobile/src/payments/checkout.tsx: the portal's checkout (lib/checkout.ts) opens the gateway in
 * the page; every gateway returns to /payments/return?orderId=…, which is the app's payment result screen.
 */
import { useEffect, useRef } from 'react';
import { Alert } from '@/native-web/rn';
import { router } from '@/native-web/router';
import { api } from './api';
import { startCheckout } from '@/lib/checkout';
import { membershipCheckout } from '@/lib/membership-checkout';

export { CheckoutCancelled } from '@/lib/membership-checkout';

export interface PaymentOrderResponse {
  orderId: string;
  orderNo: string;
  provider: string;
  status: string;
  amount?: number;
  checkout: Record<string, any>;
}

export function CheckoutSheet({ order, onClose }: { order: PaymentOrderResponse | null; onClose: () => void }) {
  const started = useRef<string | null>(null);
  useEffect(() => {
    if (!order || started.current === order.orderId) return;
    started.current = order.orderId;
    startCheckout(order, (url) => router.replace(url))
      .catch((e) => Alert.alert('Could not start the payment', (e as Error).message))
      .finally(onClose);
  }, [order, onClose]);
  return null;
}

export async function createOrder(kind: 'application' | 'service' | 'membership', applicationId?: string): Promise<PaymentOrderResponse> {
  // Membership asks for the athlete's name first when the profile has none (receipt and GST invoice).
  if (kind === 'membership') return membershipCheckout();
  const path =
    kind === 'application'
      ? `/applications/mine/${applicationId}/pay`
      : `/applications/mine/${applicationId}/agency-fee/pay`;
  return api<PaymentOrderResponse>(path, { method: 'POST', body: {} });
}
