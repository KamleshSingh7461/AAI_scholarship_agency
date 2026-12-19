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
  /** Admin fee the athlete agrees to before applying, in basis points of the total scholarship value (600 = 6%). */
  AGENCY_FEE_BPS: z.coerce.number().int().min(0).max(5000).default(600),
  /** GST added on top of the admin fee, in basis points (1800 = 18%). 0 = no tax line. */
  AGENCY_FEE_TAX_BPS: z.coerce.number().int().min(0).max(5000).default(0),
  /** "on": applicants with documents missing are asked for them by themselves (when they apply, then reminders). Staff can always ask by hand. */
  AUTO_DOCUMENT_REQUESTS: z.enum(['on', 'off']).default('off'),
  COMPANY_LEGAL_NAME: z.string().min(1).default('Alumni Connect India Private Limited'),
  // Tax invoice particulars (Rule 46, CGST Rules). The supplier's state comes from the GSTIN's first two digits.
  COMPANY_ADDRESS: z.string().optional(),
  COMPANY_GSTIN: z.string().optional(),
  COMPANY_PAN: z.string().optional(),
  COMPANY_CIN: z.string().optional(),
  COMPANY_EMAIL: z.string().default('support@alumniindia.com'),
  COMPANY_SIGNATORY_NAME: z.string().default('Authorised Signatory'),
  COMPANY_SIGNATORY_TITLE: z.string().default('Authorised Signatory'),
  /** Used only when COMPANY_GSTIN is not set */
  COMPANY_STATE_CODE: z.string().regex(/^\d{2}$/).default('27'),
  /** SAC for the admin fee on tax invoices (confirm with your CA) */
  GST_SAC_CODE: z.string().regex(/^\d{4,8}$/).default('999299'),
  /** SAC for athlete memberships; the admin-fee SAC is used when empty (confirm with your CA) */
  MEMBERSHIP_SAC_CODE: z.string().regex(/^\d{4,8}$/).optional().or(z.literal('')),
  /** Invoice numbers are PREFIX/YY-YY/NNNNN (max 16 characters) */
  INVOICE_PREFIX: z.string().regex(/^[A-Z0-9]{1,5}$/).default('ACI'),
});
export type ApplicationConfig = typeof config;
