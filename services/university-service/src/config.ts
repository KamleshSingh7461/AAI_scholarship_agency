import { loadConfig } from '@aci/nest-common';
import { z } from 'zod';

export const config = loadConfig('university', {
  DEFAULT_USD_INR_RATE: z.coerce.number().positive().default(83),
  /** Service fee athletes pay once awarded, in bps of the total scholarship value (same variable as application-service). */
  AGENCY_FEE_BPS: z.coerce.number().int().min(0).max(5000).default(600),
  /** GST on the service fee, in bps (same variable as application-service) */
  AGENCY_FEE_TAX_BPS: z.coerce.number().int().min(0).max(5000).default(0),
  DEFAULT_AGENCY_COMMISSION_BPS: z.coerce.number().int().min(0).max(10000).default(800),
});
export type UniversityConfig = typeof config;
