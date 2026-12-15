import { isIndianPhone } from '@aci/contracts';
import { ProviderError, type SendResult, type SmsProvider } from './provider.types';

/**
 * Indian DLT routes (STPL, MSG91) only reach Indian numbers; given a foreign number they may even shorten it to ten
 * digits and text a stranger in India. Numbers outside India go to the international provider, or fail clearly when
 * none is set up (login codes then go by WhatsApp only).
 */
export class CountrySmsRouter implements SmsProvider {
  readonly name: string;
  constructor(
    private readonly india: SmsProvider,
    private readonly international: SmsProvider | null,
  ) {
    this.name = india.name;
  }
  private route(to: string): SmsProvider {
    if (isIndianPhone(to)) return this.india;
    if (!this.international) throw new ProviderError('sms', 'SMS outside India is not set up (SMS_INTL_PROVIDER)', false);
    return this.international;
  }
  async sendOtp(to: string, code: string, ttlMinutes: number): Promise<SendResult> {
    return this.route(to).sendOtp(to, code, ttlMinutes);
  }
  async send(to: string, body: string, opts?: { dltTemplateId?: string; variables?: Record<string, string> }): Promise<SendResult> {
    return this.route(to).send(to, body, opts);
  }
}
