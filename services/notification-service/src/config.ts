import { assertNotMockInProduction, loadConfig, zBool } from '@aci/nest-common';
import { z } from 'zod';

const cfg = loadConfig('notification', {
  SMS_PROVIDER: z.enum(['console', 'msg91', 'twilio', 'stpl']).default('console'),
  /** SMS to numbers outside India when SMS_PROVIDER is an Indian route (stpl, msg91). none = WhatsApp only. */
  SMS_INTL_PROVIDER: z.enum(['none', 'twilio']).default('none'),
  WHATSAPP_PROVIDER: z.enum(['console', 'meta', 'twilio']).default('console'),
  EMAIL_PROVIDER: z.enum(['console', 'smtp']).default('console'),
  /** Push messages to the staff app. expo = through Expo's push service; console = only written to the log. */
  PUSH_PROVIDER: z.enum(['console', 'expo']).default('console'),
  EXPO_PUSH_URL: z.string().url().default('https://exp.host/--/api/v2/push/send'),
  /** Needed when "enhanced push security" is on for the Expo account (recommended). */
  EXPO_ACCESS_TOKEN: z.string().optional(),
  /** Where our team is told about new applications to universities */
  STAFF_ALERT_EMAIL: z.string().email().default('support@alumniindia.com'),

  MSG91_AUTH_KEY: z.string().optional(),
  MSG91_SENDER_ID: z.string().optional(),
  MSG91_OTP_TEMPLATE_ID: z.string().optional(),
  MSG91_DEFAULT_FLOW_ID: z.string().optional(),

  // STPL / Smartping — see src/providers/stpl.ts for the placeholders these templates accept.
  STPL_API_URL: z.string().optional(),
  STPL_HTTP_METHOD: z.enum(['GET', 'POST']).default('GET'),
  STPL_BODY_FORMAT: z.enum(['form', 'json']).default('form'),
  STPL_PARAMS: z.string().optional(),
  STPL_HEADERS: z.string().optional(),
  STPL_API_KEY: z.string().optional(),
  STPL_USERNAME: z.string().optional(),
  STPL_PASSWORD: z.string().optional(),
  STPL_SENDER_ID: z.string().optional(),
  STPL_ENTITY_ID: z.string().optional(),
  STPL_OTP_TEMPLATE_ID: z.string().optional(),
  STPL_OTP_MESSAGE: z.string().optional(),
  STPL_MOBILE_FORMAT: z.enum(['91', '10', '+91']).default('91'),
  STPL_SUCCESS_REGEX: z.string().optional(),
  STPL_TIMEOUT_MS: z.coerce.number().int().positive().default(10_000),

  TWILIO_ACCOUNT_SID: z.string().optional(),
  TWILIO_AUTH_TOKEN: z.string().optional(),
  TWILIO_SMS_FROM: z.string().optional(),
  TWILIO_WHATSAPP_FROM: z.string().optional(),

  META_WA_PHONE_NUMBER_ID: z.string().optional(),
  META_WA_ACCESS_TOKEN: z.string().optional(),
  META_WA_API_VERSION: z.string().default('v21.0'),
  META_WA_OTP_TEMPLATE: z.string().default('aci_login_otp'),
  META_WA_NOTIFY_TEMPLATE: z.string().default('aci_notification'),
  META_WA_TEMPLATE_LANG: z.string().default('en'),
  /** WhatsApp Business account and Meta app: template review and connection health in the admin panel */
  META_WA_WABA_ID: z.string().optional(),
  META_APP_ID: z.string().optional(),
  /** Webhook (delivery receipts): the verify token entered in the Meta app, and the app secret that signs each call */
  META_WA_WEBHOOK_VERIFY_TOKEN: z.string().optional(),
  META_APP_SECRET: z.string().optional(),

  SMTP_HOST: z.string().default('localhost'),
  SMTP_PORT: z.coerce.number().default(1025),
  SMTP_SECURE: zBool.default(false),
  SMTP_USER: z.string().optional(),
  SMTP_PASSWORD: z.string().optional(),
  /** Name sent in the SMTP EHLO greeting. Google's SMTP relay rejects container hostnames; use the server's FQDN. */
  SMTP_HELO_NAME: z.string().optional(),
  /** Refuse to send unless the server upgrades the connection with STARTTLS (ports 587/25). */
  SMTP_REQUIRE_TLS: zBool.default(false),
  EMAIL_FROM: z.string().default('Alumni Connect India <no-reply@alumniconnectindia.com>'),
  COMPANY_BRAND_NAME: z.string().default('Alumni Connect India'),
  // Email footer particulars (shared with the e-sign and invoice settings)
  COMPANY_LEGAL_NAME: z.string().default('Alumni Connect India Private Limited'),
  COMPANY_ADDRESS: z.string().optional(),
  COMPANY_CIN: z.string().optional(),
  COMPANY_GSTIN: z.string().optional(),
  /** Support address: shown in emails and used as Reply-To */
  COMPANY_EMAIL: z.string().default('support@alumniindia.com'),
});

assertNotMockInProduction(cfg, 'SMS_PROVIDER', cfg.env.SMS_PROVIDER);
assertNotMockInProduction(cfg, 'WHATSAPP_PROVIDER', cfg.env.WHATSAPP_PROVIDER);

export const config = cfg;
export type NotificationConfig = typeof config;
