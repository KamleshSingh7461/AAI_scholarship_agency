import { assertNotMockInProduction, loadConfig, readPem } from '@aci/nest-common';
import { z } from 'zod';

const cfg = loadConfig('esign', {
  /** inapp = signing on our own portal page with a one-time code to the signer's phone (allowed in production). */
  ESIGN_PROVIDER: z.enum(['mock', 'inapp', 'docusign']).default('mock'),
  /** How long the signing code is valid. */
  ESIGN_OTP_TTL_SECONDS: z.coerce.number().int().min(60).max(1800).default(600),
  ESIGN_ENVELOPE_EXPIRY_DAYS: z.coerce.number().int().min(1).max(120).default(14),
  DOCUSIGN_INTEGRATION_KEY: z.string().optional(),
  DOCUSIGN_USER_ID: z.string().optional(),
  DOCUSIGN_ACCOUNT_ID: z.string().optional(),
  DOCUSIGN_PRIVATE_KEY: z.string().optional(),
  DOCUSIGN_PRIVATE_KEY_FILE: z.string().optional(),
  DOCUSIGN_OAUTH_HOST: z.string().default('account-d.docusign.com'),
  DOCUSIGN_BASE_PATH: z.string().default('https://demo.docusign.net/restapi'),
  DOCUSIGN_CONNECT_HMAC_KEY: z.string().optional(),
  COMPANY_LEGAL_NAME: z.string().default('Alumni Connect India Private Limited'),
  COMPANY_BRAND_NAME: z.string().default('Alumni Connect India'),
  COMPANY_SIGNATORY_NAME: z.string().default('Authorised Signatory'),
  /** e.g. Director — printed under the signatory's name and in the party description */
  COMPANY_SIGNATORY_TITLE: z.string().default('Authorised Signatory'),
  COMPANY_SIGNATORY_EMAIL: z.string().optional(),
  /** Shown in the agreement letterhead and party description when set. */
  COMPANY_CIN: z.string().optional(),
  COMPANY_ADDRESS: z.string().optional(),
  COMPANY_GSTIN: z.string().optional(),
  COMPANY_PAN: z.string().optional(),
  COMPANY_EMAIL: z.string().default('support@alumniindia.com'),
  COMPANY_PHONE: z.string().optional(),
});

assertNotMockInProduction(cfg, 'ESIGN_PROVIDER', cfg.env.ESIGN_PROVIDER);

export const config = {
  ...cfg,
  docusignPrivateKey: readPem(cfg.env.DOCUSIGN_PRIVATE_KEY, cfg.env.DOCUSIGN_PRIVATE_KEY_FILE),
};
export type EsignConfig = typeof config;
