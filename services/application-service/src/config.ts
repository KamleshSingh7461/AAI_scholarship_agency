import { loadConfig } from '@aci/nest-common';
import { z } from 'zod';

export const config = loadConfig('application', {
  AGREEMENT_SIGNING_DEADLINE_DAYS: z.coerce.number().int().min(1).max(90).default(14),
  RENEWAL_REMINDER_DAYS_BEFORE: z.coerce.number().int().min(0).max(120).default(30),
  RENEWAL_ENVELOPE_DAYS_BEFORE: z.coerce.number().int().min(0).max(120).default(0),
  RENEWAL_GRACE_DAYS: z.coerce.number().int().min(0).max(120).default(14),
  LIFECYCLE_CRON: z.string().default('0 30 3 * * *'),
  MAX_OPEN_APPLICATIONS: z.coerce.number().int().min(1).max(50).default(5),
  PAYMENT_PENDING_EXPIRY_DAYS: z.coerce.number().int().min(1).max(90).default(14),
  AGREEMENT_REMINDER_INTERVAL_DAYS: z.coerce.number().int().min(1).max(30).default(3),
  /** Service fee the athlete agrees to before applying, in basis points of the total scholarship value (600 = 6%). */
  AGENCY_FEE_BPS: z.coerce.number().int().min(0).max(5000).default(600),
  /** GST added on top of the service fee, in basis points (1800 = 18%). 0 = no tax line. */
  AGENCY_FEE_TAX_BPS: z.coerce.number().int().min(0).max(5000).default(0),
  COMPANY_LEGAL_NAME: z.string().min(1).default('Alumni Connect India Private Limited'),
});
export type ApplicationConfig = typeof config;
