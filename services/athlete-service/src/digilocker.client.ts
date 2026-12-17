import { createHash, createHmac, randomBytes, timingSafeEqual } from 'node:crypto';
import { BadGatewayException, BadRequestException, Inject, Injectable, Logger } from '@nestjs/common';
import { APP_CONFIG } from '@aci/nest-common';
import type { AthleteConfig } from './config';
import { personHash, readAadhaarXml, type AadhaarIdentity } from './aadhaar';

const b64url = (b: Buffer) => b.toString('base64url');

/**
 * The kinds of access in a token's scope, safe to log. Document scopes end in the person's document number
 * (issued/in.gov.pan-PANCR-ABCDE1234F), so only the document type is kept and anything unknown is just counted.
 */
export function grantedKinds(scope: unknown): string {
  const kinds = String(scope ?? '').split(/\s+/).filter(Boolean).map((s) => {
    if (/^(openid|userdetails|email|address|picture|careof|files\.(issueddocs|uploadeddocs))$/.test(s)) return s;
    const doc = /^issued\/[a-z.]+-([A-Z]{5})-/.exec(s);
    return doc ? `issued:${doc[1]}` : /^(file\.)?partners[./][A-Z]{5}$/.test(s) ? s : 'other';
  });
  return [...new Set(kinds)].join(' ') || 'nothing';
}

/**
 * DigiLocker (Meri Pehchaan) requester client, per the official API specification v2.4.
 * Tokens and the Aadhaar XML live only inside `fetchAadhaar`; neither is logged, returned or stored.
 */
@Injectable()
export class DigiLockerClient {
  private readonly logger = new Logger(DigiLockerClient.name);

  constructor(@Inject(APP_CONFIG) private readonly config: AthleteConfig) {}

  get enabled(): boolean {
    const e = this.config.env;
    return !!(e.DIGILOCKER_CLIENT_ID && e.DIGILOCKER_CLIENT_SECRET && e.IDENTITY_HASH_SECRET);
  }

  private get redirectUri() {
    return this.config.env.DIGILOCKER_REDIRECT_URI || `${this.config.studentWebUrl.replace(/\/$/, '')}/identity/return`;
  }

  private url(path: string) {
    return `${this.config.env.DIGILOCKER_BASE_URL.replace(/\/$/, '')}/public/oauth2${path}`;
  }

  newVerifier() {
    return { state: b64url(randomBytes(32)), verifier: b64url(randomBytes(48)) };
  }

  authorizeUrl(state: string, verifier: string): string {
    const q = new URLSearchParams({
      response_type: 'code',
      client_id: this.config.env.DIGILOCKER_CLIENT_ID!,
      redirect_uri: this.redirectUri,
      state,
      code_challenge: b64url(createHash('sha256').update(verifier).digest()),
      code_challenge_method: 'S256',
      purpose: this.config.env.DIGILOCKER_PURPOSE,
      service_name: this.config.env.DIGILOCKER_SERVICE_NAME,
      // Always a fresh sign-in: on a shared phone or cyber cafe PC somebody else may still be signed in to DigiLocker.
      prompt: 'login',
    });
    return `${this.url('/1/authorize')}?${q}`;
  }

  /** Keyed hash of the DigiLocker account id, to stop one person verifying two athlete accounts. Not reversible. */
  subjectHash(digilockerId: string): string {
    return createHmac('sha256', this.config.env.IDENTITY_HASH_SECRET!).update(`digilocker:${digilockerId.toLowerCase()}`).digest('hex');
  }

  private async call(path: string, init: RequestInit): Promise<Response> {
    try {
      return await fetch(this.url(path), { ...init, redirect: 'error', signal: AbortSignal.timeout(20_000) });
    } catch (e) {
      this.logger.warn(`DigiLocker ${path} unreachable: ${(e as Error).name}`);
      throw new BadGatewayException({ message: 'DigiLocker is not responding right now. Please try again in a few minutes.', code: 'DIGILOCKER_UNAVAILABLE' });
    }
  }

  async fetchAadhaar(code: string, verifier: string): Promise<{ subjectHash: string; personHash: string | null; identity: AadhaarIdentity }> {
    const e = this.config.env;
    const res = await this.call('/1/token', {
      method: 'POST',
      headers: { 'content-type': 'application/x-www-form-urlencoded', accept: 'application/json' },
      body: new URLSearchParams({
        code,
        grant_type: 'authorization_code',
        client_id: e.DIGILOCKER_CLIENT_ID!,
        client_secret: e.DIGILOCKER_CLIENT_SECRET!,
        redirect_uri: this.redirectUri,
        code_verifier: verifier,
      }),
    });
    const token = (await res.json().catch(() => null)) as { access_token?: string; digilockerid?: string; digilocker_id?: string; scope?: string; eaadhaar?: string; error?: string } | null;
    // The PDF specification (v2.4) says `digilockerid`, the API Setu sandbox specification (v1.0.1) `digilocker_id`.
    const accountId = token?.digilockerid || token?.digilocker_id;
    if (!res.ok || !token?.access_token || !accountId) {
      this.logger.warn(`DigiLocker token request refused: HTTP ${res.status} ${String(token?.error ?? '').slice(0, 60)}`);
      if (res.status >= 500 || token?.error?.startsWith('invalid_client')) {
        throw new BadGatewayException({ message: 'DigiLocker is not responding right now. Please try again in a few minutes.', code: 'DIGILOCKER_UNAVAILABLE' });
      }
      throw new BadRequestException({ message: 'The DigiLocker sign-in expired. Please start again.', code: 'DIGILOCKER_CODE_INVALID' });
    }
    try {
      return { subjectHash: this.subjectHash(accountId), ...(await this.eAadhaar(token.access_token, `${grantedKinds(token.scope)}; eaadhaar=${token.eaadhaar === 'Y' ? 'Y' : token.eaadhaar === 'N' ? 'N' : 'not sent'}`)) };
    } finally {
      // The consent was for this one check: hand the token back instead of letting it run out.
      void this.call('/1/revoke', {
        method: 'POST',
        headers: {
          authorization: `Basic ${Buffer.from(`${e.DIGILOCKER_CLIENT_ID}:${e.DIGILOCKER_CLIENT_SECRET}`).toString('base64')}`,
          'content-type': 'application/x-www-form-urlencoded',
        },
        body: new URLSearchParams({ token: token.access_token, token_type_hint: 'access_token' }),
      }).catch(() => undefined);
    }
  }

  private async eAadhaar(accessToken: string, granted: string): Promise<{ personHash: string | null; identity: AadhaarIdentity }> {
    const res = await this.call('/3/xml/eaadhaar', { headers: { authorization: `Bearer ${accessToken}` } });
    if (!res.ok) {
      const err = (await res.json().catch(() => null)) as { error?: string } | null;
      this.logger.warn(`DigiLocker e-Aadhaar refused: HTTP ${res.status} ${String(err?.error ?? '').slice(0, 60)} (granted: ${granted})`);
      if (res.status === 404) {
        throw new BadRequestException({
          message: 'Aadhaar is not linked to this DigiLocker account. Link it in DigiLocker and try again, or upload your documents instead.',
          code: 'AADHAAR_NOT_LINKED',
        });
      }
      if (res.status === 403) {
        throw new BadRequestException({ message: 'DigiLocker did not share your Aadhaar. Start again and keep "Aadhaar" ticked on the consent page.', code: 'AADHAAR_NOT_SHARED' });
      }
      throw new BadGatewayException({ message: 'DigiLocker could not send your Aadhaar details. Please try again in a few minutes.', code: 'DIGILOCKER_UNAVAILABLE' });
    }
    const body = Buffer.from(await res.arrayBuffer());
    const sent = Buffer.from(res.headers.get('hmac') ?? '', 'base64');
    const ours = createHmac('sha256', this.config.env.DIGILOCKER_CLIENT_SECRET!).update(body).digest();
    if (sent.length !== ours.length || !timingSafeEqual(sent, ours)) {
      this.logger.error('DigiLocker e-Aadhaar failed its integrity check (hmac header)');
      throw new BadGatewayException({ message: 'The details from DigiLocker could not be trusted. Please try again.', code: 'DIGILOCKER_INTEGRITY' });
    }
    const xml = body.toString('utf8');
    const id = readAadhaarXml(xml);
    if ('error' in id) {
      this.logger.warn(`e-Aadhaar could not be used: ${id.error}`);
      throw new BadRequestException(
        id.error === 'DOB_INCOMPLETE'
          ? { message: 'Your Aadhaar does not show a date of birth we can read. Please upload your documents instead.', code: 'AADHAAR_DOB_INCOMPLETE' }
          : { message: 'We could not read your Aadhaar details. Please upload your documents instead.', code: 'AADHAAR_UNREADABLE' },
      );
    }
    return { personHash: personHash(xml, id, this.config.env.IDENTITY_HASH_SECRET!), identity: id };
  }
}
