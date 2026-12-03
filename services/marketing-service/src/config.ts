import { loadConfig, zBool } from '@aci/nest-common';
import { z } from 'zod';

export const config = loadConfig('marketing', {
  /** Turns website collection off (the admin reports keep working). */
  MARKETING_TRACKING_ENABLED: zBool.default(true),
  /** Page views, link clicks and anonymous (never signed-in) visitors older than this are deleted daily. */
  MARKETING_RETENTION_DAYS: z.coerce.number().int().min(30).default(395),
  /** Base of the short redirect links shown in the admin (the public site proxies /go/* to this service). */
  MARKETING_SHORT_LINK_BASE: z.string().url().optional(),
  /** Extra hosts treated as "our site" (comma separated), besides the public/student/admin web URLs. */
  MARKETING_OWN_HOSTS: z.string().default(''),

  // FGSN Learn partner API (docs/partners/fgsn-api.md). Off until the key id and secret are set.
  PARTNER_FGSN_KEY_ID: z.string().min(8).optional(),
  /** Shared HMAC secret (at least 32 characters); also signs our webhooks to FGSN. */
  PARTNER_FGSN_SECRET: z.string().min(32).optional(),
  /** FGSN's server IPs, comma separated. Empty = any IP (the signature is still required). */
  PARTNER_FGSN_IPS: z.string().default(''),
  /** Where membership and masterclass-coupon changes are sent. Empty = no webhooks (FGSN can poll the feeds). */
  PARTNER_FGSN_WEBHOOK_URL: z.string().url().optional(),
  /** Member coupon usable on several FGSN orders while the membership lasts (default: once). */
  PARTNER_FGSN_MEMBER_COUPON_REUSABLE: zBool.default(false),
});
export type MarketingConfig = typeof config;
