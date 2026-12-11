import { ApiError, apiPost } from '@aci/web-shared';
import type { PaymentOrderResponse } from './checkout';
import { askForName } from './name-prompt';

/** The athlete closed the name box: no payment was started. */
export class CheckoutCancelled extends Error {
  constructor() {
    super('Payment cancelled');
  }
}

/**
 * Creates the membership payment order. When the profile has no name yet, the server answers NAME_REQUIRED:
 * the athlete is asked for it, and the name is saved to their profile and used on the receipt and invoice.
 */
export async function membershipCheckout(): Promise<PaymentOrderResponse> {
  try {
    return await apiPost<PaymentOrderResponse>('/marketing/membership/checkout', {});
  } catch (err) {
    if (!(err instanceof ApiError) || err.code !== 'NAME_REQUIRED') throw err;
    const name = await askForName();
    if (!name) throw new CheckoutCancelled();
    return apiPost<PaymentOrderResponse>('/marketing/membership/checkout', name);
  }
}
