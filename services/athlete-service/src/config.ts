import { loadConfig } from '@aci/nest-common';
import { z } from 'zod';

const optional = z.string().trim().optional().transform((v) => v || undefined);
/** DigiLocker shows these on its consent page and accepts only letters, digits, spaces and underscores. */
const label = (d: string) => z.string().trim().regex(/^[A-Za-z0-9_ ]{3,100}$/, 'letters, digits, spaces and underscores only').default(d);

export const config = loadConfig('athlete', {
  // Aadhaar verification through DigiLocker (docs/DIGILOCKER.md). Off until id, secret and hash secret are all set.
  DIGILOCKER_CLIENT_ID: optional,
  DIGILOCKER_CLIENT_SECRET: optional,
  DIGILOCKER_REDIRECT_URI: optional,
  DIGILOCKER_BASE_URL: z.string().url().default('https://digilocker.meripehchaan.gov.in'),
  DIGILOCKER_PURPOSE: label('Athlete identity verification'),
  DIGILOCKER_SERVICE_NAME: label('Sports Scholarship Registration'),
  IDENTITY_HASH_SECRET: optional,
});
export type AthleteConfig = typeof config;

const base = new URL(config.env.DIGILOCKER_BASE_URL);
if (config.isProd && !(base.protocol === 'https:' && base.hostname.endsWith('.gov.in'))) {
  throw new Error('[athlete] DIGILOCKER_BASE_URL must be an https .gov.in address when APP_ENV=production');
}
if (config.env.IDENTITY_HASH_SECRET && config.env.IDENTITY_HASH_SECRET.length < 32) {
  throw new Error('[athlete] IDENTITY_HASH_SECRET must be at least 32 characters');
}
