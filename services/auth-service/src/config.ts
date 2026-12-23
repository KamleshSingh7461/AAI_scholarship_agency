import { normalizePhone } from '@aci/contracts';
import { loadConfig, readPem, zBool } from '@aci/nest-common';
import { z } from 'zod';

const cfg = loadConfig('auth', {
  AUTH_JWT_PRIVATE_KEY: z.string().optional(),
  AUTH_JWT_PRIVATE_KEY_FILE: z.string().optional(),
  AUTH_OTP_PEPPER: z.string().min(16),
  AUTH_OTP_TTL_SECONDS: z.coerce.number().int().min(60).max(900).default(300),
  AUTH_OTP_MAX_ATTEMPTS: z.coerce.number().int().min(3).max(10).default(5),
  AUTH_OTP_RESEND_COOLDOWN_SECONDS: z.coerce.number().int().min(10).default(30),
  AUTH_OTP_MAX_PER_HOUR: z.coerce.number().int().min(1).default(6),
  /** Codes to numbers outside India, all together: they cost much more, so this caps the bill if the form is abused. */
  AUTH_OTP_INTL_MAX_PER_HOUR: z.coerce.number().int().min(1).default(200),
  /** The notification service's SMS settings, read here only to know whether SMS reaches a number outside India. */
  SMS_PROVIDER: z.string().default('console'),
  SMS_INTL_PROVIDER: z.string().default('none'),
  AUTH_ACCESS_TOKEN_TTL_SECONDS: z.coerce.number().int().min(60).max(3600).default(900),
  AUTH_REFRESH_TOKEN_TTL_DAYS: z.coerce.number().int().min(1).max(90).default(30),
  /** Staff sign in again after this many days, in the app and on the web portal */
  AUTH_STAFF_SESSION_DAYS: z.coerce.number().int().min(1).max(30).default(7),
  /** Staff app versions below this must update before they can be used. */
  AUTH_STAFF_APP_MIN_VERSION: z.string().regex(/^\d+\.\d+\.\d+$/).default('1.0.0'),
  AUTH_UNIVERSITY_APP_MIN_VERSION: z.string().regex(/^\d+\.\d+\.\d+$/).default('1.0.0'),
  AUTH_DEV_ECHO_OTP: zBool.default(false),
  AUTH_COOKIE_DOMAIN: z.string().optional(),
  /**
   * App-store review login (Google Play / App Store reviewers cannot receive our codes). When both are set, this one
   * athlete number accepts this fixed code instead of a sent one; nothing is sent. Athlete logins only, never staff.
   */
  /** Where in-app account deletion requests are emailed. */
  AUTH_SUPPORT_EMAIL: z.string().email().default('support@alumniindia.com'),
  AUTH_REVIEW_PHONE: z.string().optional(),
  AUTH_REVIEW_CODE: z.string().regex(/^\d{6}$/, 'must be 6 digits').optional(),
  /**
   * The same for the university app: one university login, which must belong to a sample university without real
   * athletes. It works only while that account is a university login, so it can never open a staff account.
   */
  AUTH_REVIEW_UNIVERSITY_PHONE: z.string().optional(),
  AUTH_REVIEW_UNIVERSITY_CODE: z.string().regex(/^\d{6}$/, 'must be 6 digits').optional(),
});

const privateKey = readPem(cfg.env.AUTH_JWT_PRIVATE_KEY, cfg.env.AUTH_JWT_PRIVATE_KEY_FILE);
if (!privateKey) throw new Error('[auth] AUTH_JWT_PRIVATE_KEY or AUTH_JWT_PRIVATE_KEY_FILE is required');
if (cfg.isProd && cfg.env.AUTH_DEV_ECHO_OTP) throw new Error('[auth] AUTH_DEV_ECHO_OTP must be false in production');
if (!!cfg.env.AUTH_REVIEW_PHONE !== !!cfg.env.AUTH_REVIEW_CODE) throw new Error('[auth] set both AUTH_REVIEW_PHONE and AUTH_REVIEW_CODE, or neither');
if (!!cfg.env.AUTH_REVIEW_UNIVERSITY_PHONE !== !!cfg.env.AUTH_REVIEW_UNIVERSITY_CODE) throw new Error('[auth] set both AUTH_REVIEW_UNIVERSITY_PHONE and AUTH_REVIEW_UNIVERSITY_CODE, or neither');
const reviewPhone = cfg.env.AUTH_REVIEW_PHONE ? normalizePhone(cfg.env.AUTH_REVIEW_PHONE) : null;
if (cfg.env.AUTH_REVIEW_PHONE && !reviewPhone) throw new Error('[auth] AUTH_REVIEW_PHONE is not a valid mobile number');

const reviewUniversityPhone = cfg.env.AUTH_REVIEW_UNIVERSITY_PHONE ? normalizePhone(cfg.env.AUTH_REVIEW_UNIVERSITY_PHONE) : null;
if (cfg.env.AUTH_REVIEW_UNIVERSITY_PHONE && !reviewUniversityPhone) throw new Error('[auth] AUTH_REVIEW_UNIVERSITY_PHONE is not a valid mobile number');

export const config = { ...cfg, jwtPrivateKey: privateKey, reviewPhone, reviewUniversityPhone };
export type AuthConfig = typeof config;
