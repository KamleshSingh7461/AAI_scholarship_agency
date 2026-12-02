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
});
export type MarketingConfig = typeof config;
