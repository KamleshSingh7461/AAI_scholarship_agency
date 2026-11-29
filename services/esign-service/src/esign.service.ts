import {
  BadRequestException,
  ConflictException,
  HttpException,
  HttpStatus,
  Inject,
  Injectable,
  Logger,
  NotFoundException,
  OnApplicationBootstrap,
} from '@nestjs/common';
import { COMPANY_LOGO_PNG_BASE64 } from './brand-logo';
import { createHash, createHmac, randomInt, timingSafeEqual } from 'node:crypto';
import { Events, type AgreementType, type EnvelopeEvent } from '@aci/contracts';
import { addDays, APP_CONFIG, AuditService, InternalHttpClient, OutboxService, type AuthUser } from '@aci/nest-common';
import type { EsignConfig } from './config';
import { PrismaService } from './prisma.service';
import { ESIGN_PROVIDER, type EsignProvider, type ProviderStatus } from './providers';
import { DEFAULT_TEMPLATES } from './default-templates';
import { renderAgreementPdf, renderText, stampSignature, type SignatureAnchor } from './pdf';
import type { Envelope, Prisma } from './generated/prisma';

export interface CreateEnvelopeInput {
  agreementType: AgreementType;
  referenceType: 'AWARD' | 'AWARD_YEAR';
  referenceId: string;
  signer: { userId: string; name: string; email: string; phone?: string };
  guardian?: { name: string; email?: string; phone?: string } | null;
  mergeFields: Record<string, string | number>;
  expiresInDays?: number;
  universityId?: string;
}

const OPEN = ['CREATED', 'SENT', 'VIEWED'];

@Injectable()
export class EsignService implements OnApplicationBootstrap {
  private readonly logger = new Logger(EsignService.name);

  constructor(
    @Inject(APP_CONFIG) private readonly config: EsignConfig,
    @Inject(ESIGN_PROVIDER) readonly provider: EsignProvider,
    private readonly prisma: PrismaService,
    private readonly http: InternalHttpClient,
    private readonly outbox: OutboxService,
    private readonly audit: AuditService,
  ) {}

  async onApplicationBootstrap(): Promise<void> {
    for (const [type, t] of Object.entries(DEFAULT_TEMPLATES)) {
      const exists = await this.prisma.agreementTemplate.findFirst({ where: { type, universityId: null } });
      if (!exists) {
        await this.prisma.agreementTemplate.create({ data: { type, version: 1, title: t.title, body: t.body, active: true } });
        this.logger.log(`Seeded default ${type} template (v1) — replace with counsel-approved text`);
      }
    }
    await this.renameServiceFee();
  }

  /**
   * 2026-11-29: the fee is called the "admin fee" (it used to be "service fee"). Any active template that still uses the
   * old name gets a new version with the same text and the new name, which becomes active. Earlier versions stay as
   * they are, and envelopes already issued keep the exact text they were rendered from. Runs once per template:
   * after the upgrade the active text no longer matches.
   */
  private async renameServiceFee(): Promise<void> {
    const OLD = /service[ -]fee|company fee/i;
    const rename = (s: string) =>
      s
        .replace(/\b([Aa]) service fee/g, (_m, a: string) => `${a === 'A' ? 'An' : 'an'} admin fee`)
        .replace(/SERVICE FEE/g, 'ADMIN FEE')
        .replace(/Service Fee|Company Fee/g, 'Admin Fee')
        .replace(/Service fee/g, 'Admin fee')
        .replace(/service fee/g, 'admin fee');
    const active = await this.prisma.agreementTemplate.findMany({ where: { active: true } });
    for (const t of active) {
      if (!OLD.test(t.body) && !OLD.test(t.title)) continue;
      const last = await this.prisma.agreementTemplate.findFirst({ where: { type: t.type, universityId: t.universityId }, orderBy: { version: 'desc' } });
      const version = (last?.version ?? t.version) + 1;
      try {
        await this.prisma.$transaction([
          this.prisma.agreementTemplate.updateMany({ where: { type: t.type, universityId: t.universityId }, data: { active: false } }),
          this.prisma.agreementTemplate.create({
            data: { type: t.type, universityId: t.universityId, version, title: rename(t.title), body: rename(t.body), active: true },
          }),
        ]);
        this.logger.log(`Agreement template ${t.type}${t.universityId ? ` (university ${t.universityId})` : ''}: v${t.version} -> v${version}, "service fee" renamed to "admin fee"`);
      } catch (e) {
        // Another instance did it first (unique type+university+version): nothing to do.
        this.logger.warn(`Template rename skipped for ${t.type} v${t.version}: ${(e as Error).message}`);
      }
    }
  }

  /** "a company incorporated under the Companies Act, 2013, CIN …, having its registered office at …" */
  private companyDescription(): string {
    const { COMPANY_CIN, COMPANY_ADDRESS, COMPANY_GSTIN, COMPANY_EMAIL, COMPANY_PHONE } = this.config.env;
    const { name, title } = this.signatory();
    return [
      'a company incorporated under the Companies Act, 2013',
      COMPANY_CIN?.trim() ? `bearing Corporate Identity Number (CIN) ${COMPANY_CIN.trim()}` : null,
      COMPANY_ADDRESS?.trim() ? `having its registered office at ${COMPANY_ADDRESS.trim()}` : null,
      COMPANY_GSTIN?.trim() ? `GSTIN ${COMPANY_GSTIN.trim()}` : null,
      COMPANY_EMAIL?.trim() ? `email ${COMPANY_EMAIL.trim()}` : null,
      COMPANY_PHONE?.trim() ? `telephone ${COMPANY_PHONE.trim()}` : null,
      name ? `represented by its ${title}, ${name}, duly authorised in this behalf` : `acting through its ${title}`,
    ]
      .filter(Boolean)
      .join(', ');
  }

  /** Name (empty when only a generic "Authorised Signatory" is configured) and designation of the company signatory. */
  private signatory(): { name: string; title: string } {
    const raw = this.config.env.COMPANY_SIGNATORY_NAME?.trim() ?? '';
    return { name: /^authori[sz]ed signatory$/i.test(raw) ? '' : raw, title: this.config.env.COMPANY_SIGNATORY_TITLE?.trim() || 'Authorised Signatory' };
  }

  private fields(input: CreateEnvelopeInput) {
    return {
      companyName: this.config.env.COMPANY_LEGAL_NAME,
      brandName: this.config.env.COMPANY_BRAND_NAME,
      companyDescription: this.companyDescription(),
      athleteParty: '',
      guardianClause: '',
      agencyFeeTaxClause: '',
      ...input.mergeFields,
    };
  }

  /** Letterhead lines under the company name. */
  private letterhead(): string[] {
    const { COMPANY_CIN, COMPANY_ADDRESS, COMPANY_GSTIN, COMPANY_PAN, COMPANY_EMAIL, COMPANY_PHONE } = this.config.env;
    const t = (v?: string) => v?.trim() || '';
    return [
      t(COMPANY_ADDRESS) && `Registered Office: ${t(COMPANY_ADDRESS)}`,
      [t(COMPANY_CIN) && `CIN ${t(COMPANY_CIN)}`, t(COMPANY_GSTIN) && `GSTIN ${t(COMPANY_GSTIN)}`, t(COMPANY_PAN) && `PAN ${t(COMPANY_PAN)}`].filter(Boolean).join('  |  '),
      [t(COMPANY_EMAIL), t(COMPANY_PHONE)].filter(Boolean).join('  |  '),
    ].filter((x): x is string => !!x);
  }

  private async log(tx: Prisma.TransactionClient | PrismaService, envelopeId: string, event: string, detail?: object, ip?: string, userAgent?: string) {
    await tx.envelopeEventLog.create({ data: { envelopeId, event, detail: detail as any, ip, userAgent: userAgent?.slice(0, 300) } });
  }

  private eventPayload(e: Envelope): EnvelopeEvent {
    return {
      envelopeId: e.id,
      agreementType: e.agreementType as AgreementType,
      referenceType: e.referenceType as EnvelopeEvent['referenceType'],
      referenceId: e.referenceId,
      signerUserId: e.signerUserId,
      signedDocumentId: e.signedDocumentId ?? undefined,
      occurredAt: (e.signedAt ?? new Date()).toISOString(),
    };
  }

  private async storeDocument(body: { category: string; subType: string; ownerUserId: string; fileName: string; bytes: Uint8Array }) {
    return this.http.post<{ id: string }>(
      'document',
      '/internal/documents',
      {
        category: body.category,
        subType: body.subType,
        ownerUserId: body.ownerUserId,
        fileName: body.fileName,
        mimeType: 'application/pdf',
        contentBase64: Buffer.from(body.bytes).toString('base64'),
        sourceService: 'esign',
      },
      { timeoutMs: 30_000, retry: true },
    );
  }

  /** Renders the versioned template, stores the exact PDF, and sends it via the configured provider. Idempotent per reference+type. */
  async create(input: CreateEnvelopeInput): Promise<Envelope> {
    const existing = await this.prisma.envelope.findFirst({
      where: { referenceType: input.referenceType, referenceId: input.referenceId, agreementType: input.agreementType, status: { in: [...OPEN, 'SIGNED'] } },
    });
    if (existing) return existing;

    const template =
      (input.universityId && (await this.prisma.agreementTemplate.findFirst({ where: { type: input.agreementType, universityId: input.universityId, active: true } }))) ||
      (await this.prisma.agreementTemplate.findFirst({ where: { type: input.agreementType, universityId: null, active: true }, orderBy: { version: 'desc' } }));
    if (!template) throw new NotFoundException({ message: `No active template for ${input.agreementType}`, code: 'NO_TEMPLATE' });

    const fields = this.fields(input);
    const title = renderText(template.title, fields);
    const body = renderText(template.body, fields);
    const docusignCompany = this.provider.name === 'DOCUSIGN' && !!this.config.env.COMPANY_SIGNATORY_EMAIL;
    const { bytes, anchors } = await renderAgreementPdf(
      title,
      body,
      { reference: input.mergeFields.awardNo ? `Ref. ${input.mergeFields.awardNo}` : title, letterhead: this.letterhead(), logoPngBase64: COMPANY_LOGO_PNG_BASE64 },
      {
        signerName: input.signer.name,
        guardianName: input.guardian?.name,
        companyName: this.config.env.COMPANY_LEGAL_NAME,
        companySignatory: docusignCompany ? this.config.env.COMPANY_SIGNATORY_NAME : null,
        companyIssued: docusignCompany
          ? null
          : { signatory: this.signatory().name || this.signatory().title, designation: this.signatory().title, date: String(input.mergeFields.date ?? '') },
      },
    );
    const sha = createHash('sha256').update(bytes).digest('hex');
    const unsigned = await this.storeDocument({
      category: 'OTHER',
      subType: `UNSIGNED_${input.agreementType}`,
      ownerUserId: input.signer.userId,
      fileName: `${title}.pdf`,
      bytes,
    });

    let env = await this.prisma.envelope.create({
      data: {
        agreementType: input.agreementType,
        templateId: template.id,
        templateVersion: template.version,
        title,
        referenceType: input.referenceType,
        referenceId: input.referenceId,
        signerUserId: input.signer.userId,
        signerName: input.signer.name,
        signerEmail: input.signer.email,
        signerPhone: input.signer.phone,
        guardian: (input.guardian ?? undefined) as any,
        mergeFields: fields as any,
        documentSha256: sha,
        unsignedDocumentId: unsigned.id,
        signatureAnchors: anchors as any,
        provider: this.provider.name,
        expiresAt: addDays(new Date(), input.expiresInDays ?? this.config.env.ESIGN_ENVELOPE_EXPIRY_DAYS),
      },
    });
    await this.log(this.prisma, env.id, 'created', { templateVersion: template.version, sha256: sha });

    const sent = await this.provider.send(env, bytes);
    env = await this.prisma.$transaction(async (tx) => {
      const u = await tx.envelope.update({ where: { id: env.id }, data: { providerEnvelopeId: sent.providerEnvelopeId, status: 'SENT', sentAt: new Date() } });
      await this.log(tx, env.id, 'sent', { provider: this.provider.name, providerEnvelopeId: sent.providerEnvelopeId });
      await this.outbox.add<EnvelopeEvent>(tx, Events.EnvelopeSent, this.eventPayload(u));
      return u;
    });
    return env;
  }

  async getOwned(id: string, user: AuthUser): Promise<Envelope> {
    const e = await this.prisma.envelope.findUnique({ where: { id } });
    if (!e || e.signerUserId !== user.id) throw new NotFoundException({ message: 'Agreement not found', code: 'NOT_FOUND' });
    return e;
  }

  /** Rendered text of the agreement (used by the in-app signing page to display it). */
  async content(e: Envelope) {
    const t = await this.prisma.agreementTemplate.findUniqueOrThrow({ where: { id: e.templateId } });
    const fields = e.mergeFields as Record<string, string | number>;
    return {
      title: e.title,
      body: renderText(t.body, fields),
      templateVersion: e.templateVersion,
      sha256: e.documentSha256,
      reference: fields.awardNo ? String(fields.awardNo) : null,
      companyName: this.config.env.COMPANY_LEGAL_NAME,
      letterhead: this.letterhead(),
    };
  }

  async signingSession(e: Envelope, as: 'signer' | 'guardian', meta: { ip?: string; ua?: string }) {
    if (!OPEN.includes(e.status)) throw new ConflictException({ message: `This agreement is ${e.status.toLowerCase()}`, code: 'ENVELOPE_CLOSED' });
    if (e.expiresAt < new Date()) throw new ConflictException({ message: 'This agreement has expired', code: 'ENVELOPE_EXPIRED' });
    const returnUrl = `${this.config.studentWebUrl}/agreements/return?envelopeId=${e.id}`;
    const url = await this.provider.signingUrl(e, as, returnUrl);
    await this.prisma.$transaction(async (tx) => {
      if (e.status === 'SENT') {
        const u = await tx.envelope.update({ where: { id: e.id }, data: { status: 'VIEWED', viewedAt: new Date() } });
        await this.outbox.add<EnvelopeEvent>(tx, Events.EnvelopeViewed, this.eventPayload(u));
      }
      await this.log(tx, e.id, as === 'guardian' ? 'guardian_session_started' : 'signing_session_started', undefined, meta.ip, meta.ua);
    });
    return { url, provider: this.provider.name };
  }

  private get inApp(): boolean {
    return this.provider.name === 'INAPP' || (this.provider.name === 'MOCK' && !this.config.isProd);
  }

  private otpHash(envelopeId: string, code: string): string {
    return createHmac('sha256', this.config.internalApiToken).update(`esign:${envelopeId}:${code}`).digest('hex');
  }

  private maskPhone(phone: string | null): string {
    return phone ? `${phone.slice(0, 3)} ••••• ${phone.slice(-4)}` : '';
  }

  /**
   * In-app signing, step 1: send a one-time code to the signer's verified phone (WhatsApp, SMS fallback).
   * Proves the account holder, not just someone at their keyboard, is signing.
   */
  async requestSignOtp(e: Envelope, meta: { ip?: string; ua?: string }) {
    if (!this.inApp) throw new ConflictException({ message: 'In-app signing is disabled', code: 'DISABLED' });
    if (!OPEN.includes(e.status)) throw new ConflictException({ message: `This agreement is ${e.status.toLowerCase()}`, code: 'ENVELOPE_CLOSED' });
    if (!e.signerPhone) throw new ConflictException({ message: 'No phone number on file for this agreement. Please contact us.', code: 'NO_PHONE' });
    const cooldown = 30_000 - (Date.now() - (e.signOtpSentAt?.getTime() ?? 0));
    if (cooldown > 0) {
      throw new HttpException(
        { message: 'Please wait before requesting another code', code: 'OTP_COOLDOWN', retryAfterSeconds: Math.ceil(cooldown / 1000) },
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }
    const code = String(randomInt(0, 1_000_000)).padStart(6, '0');
    const ttl = this.config.env.ESIGN_OTP_TTL_SECONDS;
    await this.prisma.envelope.update({
      where: { id: e.id },
      data: { signOtpHash: this.otpHash(e.id, code), signOtpExpiresAt: new Date(Date.now() + ttl * 1000), signOtpAttempts: 0, signOtpSentAt: new Date() },
    });
    const r = await this.http
      .post<{ delivered: boolean; channel: string; provider: string }>('notification', '/internal/otp', {
        phone: e.signerPhone,
        channel: 'WHATSAPP',
        code,
        ttlMinutes: Math.max(1, Math.round(ttl / 60)),
        fallbackToSms: true,
      })
      .catch(() => ({ delivered: false, channel: 'WHATSAPP', provider: 'none' }));
    const masked = this.maskPhone(e.signerPhone);
    await this.log(this.prisma, e.id, 'signing_code_sent', { channel: r.channel, to: masked, delivered: r.delivered }, meta.ip, meta.ua);
    if (!r.delivered) {
      await this.prisma.envelope.update({ where: { id: e.id }, data: { signOtpSentAt: null } });
      throw new HttpException(
        { message: 'We could not send the code right now. Please try again in a minute.', code: 'OTP_DELIVERY_FAILED' },
        HttpStatus.SERVICE_UNAVAILABLE,
      );
    }
    return { channel: r.channel, maskedPhone: masked, expiresInSeconds: ttl, resendAfterSeconds: 30 };
  }

  /** Checks (and consumes) the signing code. Five wrong tries invalidate it. */
  private async verifySignOtp(e: Envelope, code: string | undefined, meta: { ip?: string; ua?: string }) {
    if (!code || !/^\d{6}$/.test(code)) throw new BadRequestException({ message: 'Enter the 6-digit code we sent to your phone', code: 'OTP_REQUIRED' });
    if (!e.signOtpHash || !e.signOtpExpiresAt) throw new BadRequestException({ message: 'Request a code first', code: 'OTP_REQUIRED' });
    if (e.signOtpExpiresAt < new Date()) throw new BadRequestException({ message: 'This code has expired. Request a new one.', code: 'OTP_EXPIRED' });
    if (e.signOtpAttempts >= 5) throw new BadRequestException({ message: 'Too many wrong attempts. Request a new code.', code: 'OTP_LOCKED' });
    const ok = timingSafeEqual(Buffer.from(this.otpHash(e.id, code)), Buffer.from(e.signOtpHash));
    if (!ok) {
      await this.prisma.envelope.update({ where: { id: e.id }, data: { signOtpAttempts: { increment: 1 } } });
      await this.log(this.prisma, e.id, 'signing_code_failed', undefined, meta.ip, meta.ua);
      throw new BadRequestException({ message: 'That code is not correct', code: 'OTP_INVALID' });
    }
    // One-time: a code can only ever complete one signature.
    const consumed = await this.prisma.envelope.updateMany({
      where: { id: e.id, signOtpHash: e.signOtpHash },
      data: { signOtpHash: null, signOtpExpiresAt: null },
    });
    if (consumed.count !== 1) throw new BadRequestException({ message: 'This code was already used. Request a new one.', code: 'OTP_USED' });
    await this.log(this.prisma, e.id, 'signing_code_verified', { to: this.maskPhone(e.signerPhone) }, meta.ip, meta.ua);
  }

  /**
   * In-app signing, step 2: typed name(s) + consent (+ the one-time code for INAPP). Stamps the signatures and a
   * certificate page into the PDF and stores it. MOCK (local only) skips the code.
   */
  async inAppSign(
    e: Envelope,
    input: { typedName: string; guardianTypedName?: string; agree: boolean; otp?: string },
    meta: { ip?: string; ua?: string },
  ) {
    if (!this.inApp) throw new ConflictException({ message: 'In-app signing is disabled', code: 'DISABLED' });
    if (!OPEN.includes(e.status)) throw new ConflictException({ message: `This agreement is ${e.status.toLowerCase()}`, code: 'ENVELOPE_CLOSED' });
    if (!input.agree) throw new BadRequestException({ message: 'You must agree to sign electronically', code: 'CONSENT_REQUIRED' });
    const typed = input.typedName.trim();
    if (typed.toLowerCase() !== e.signerName.trim().toLowerCase()) {
      throw new BadRequestException({ message: `Type your full name exactly as "${e.signerName}"`, code: 'NAME_MISMATCH' });
    }
    const guardian = e.guardian as { name: string } | null;
    if (guardian?.name && input.guardianTypedName?.trim().toLowerCase() !== guardian.name.trim().toLowerCase()) {
      throw new BadRequestException({ message: `Your parent/guardian must type their name as "${guardian.name}"`, code: 'GUARDIAN_REQUIRED' });
    }
    if (this.provider.name === 'INAPP') await this.verifySignOtp(e, input.otp, meta);
    const signedAt = new Date();
    await this.log(this.prisma, e.id, 'signed', { typedName: typed, guardian: input.guardianTypedName ?? null }, meta.ip, meta.ua);
    const unsigned = await this.http.get<{ contentBase64: string }>('document', `/internal/documents/${e.unsignedDocumentId}/content`, { timeoutMs: 30_000 });
    const events = await this.prisma.envelopeEventLog.findMany({ where: { envelopeId: e.id }, orderBy: { createdAt: 'asc' } });
    const signed = await stampSignature(Buffer.from(unsigned.contentBase64, 'base64'), (e.signatureAnchors ?? []) as unknown as SignatureAnchor[], {
      envelopeId: e.id,
      title: e.title,
      templateVersion: e.templateVersion,
      documentSha256: e.documentSha256,
      signerName: e.signerName,
      signerEmail: e.signerEmail,
      signerPhone: e.signerPhone,
      typedSignature: typed,
      guardianName: guardian?.name,
      guardianTypedSignature: input.guardianTypedName?.trim() || null,
      signedAt,
      ip: meta.ip,
      userAgent: meta.ua,
      events: events.map((x) => ({ event: x.event, at: x.createdAt, ip: x.ip })),
    });
    return this.finalize(e, signed, signedAt, !!guardian?.name);
  }

  /** Marks signed, stores the signed PDF as a legal record, and emits esign.envelope.signed (once). */
  private async finalize(e: Envelope, signedPdf: Uint8Array, signedAt: Date, guardianSigned: boolean): Promise<Envelope> {
    const doc = await this.storeDocument({
      category: 'AGREEMENT_SIGNED',
      subType: e.agreementType,
      ownerUserId: e.signerUserId,
      fileName: `${e.title} - signed.pdf`,
      bytes: signedPdf,
    });
    return this.prisma.$transaction(async (tx) => {
      const res = await tx.envelope.updateMany({
        where: { id: e.id, status: { in: OPEN } },
        data: {
          status: 'SIGNED',
          signedAt,
          signedDocumentId: doc.id,
          signedDocumentSha256: createHash('sha256').update(signedPdf).digest('hex'),
          guardianSignedAt: guardianSigned ? signedAt : null,
        },
      });
      const u = await tx.envelope.findUniqueOrThrow({ where: { id: e.id } });
      if (res.count === 1) {
        await this.log(tx, e.id, 'completed', { signedDocumentId: doc.id });
        await this.outbox.add<EnvelopeEvent>(tx, Events.EnvelopeSigned, this.eventPayload(u));
      }
      return u;
    });
  }

  /** Pulls the provider's status (after the embedded signing redirect, from webhooks, or on demand). */
  async applyProviderStatus(e: Envelope, status: ProviderStatus | null): Promise<Envelope> {
    if (!status || !OPEN.includes(e.status)) return e;
    if (status === 'SIGNED') {
      const pdf = await this.provider.downloadSigned(e);
      return this.finalize(e, pdf, new Date(), !!(e.guardian as { name?: string } | null)?.name);
    }
    if (status === 'VIEWED' && e.status === 'SENT') {
      return this.prisma.envelope.update({ where: { id: e.id }, data: { status: 'VIEWED', viewedAt: new Date() } });
    }
    if (status === 'DECLINED' || status === 'VOIDED') {
      return this.prisma.$transaction(async (tx) => {
        const u = await tx.envelope.update({
          where: { id: e.id },
          data: status === 'DECLINED' ? { status: 'DECLINED', declinedAt: new Date() } : { status: 'VOIDED', voidedAt: new Date() },
        });
        await this.log(tx, e.id, status.toLowerCase());
        if (status === 'DECLINED') await this.outbox.add<EnvelopeEvent>(tx, Events.EnvelopeDeclined, this.eventPayload(u));
        return u;
      });
    }
    return e;
  }

  async sync(e: Envelope): Promise<Envelope> {
    if (this.provider.name !== 'DOCUSIGN') return e;
    return this.applyProviderStatus(e, await this.provider.status(e));
  }

  async handleWebhook(headers: Record<string, string | string[] | undefined>, raw: Buffer) {
    const parsed = this.provider.parseWebhook(headers, raw);
    if (!parsed) return { ok: true };
    const e = await this.prisma.envelope.findFirst({ where: { provider: this.provider.name, providerEnvelopeId: parsed.providerEnvelopeId } });
    if (!e) return { ok: true, unknown: true };
    await this.log(this.prisma, e.id, `webhook:${parsed.status ?? 'other'}`);
    await this.applyProviderStatus(e, parsed.status);
    return { ok: true };
  }

  async decline(e: Envelope, reason: string, meta: { ip?: string; ua?: string }) {
    if (!OPEN.includes(e.status)) throw new ConflictException({ message: 'Agreement is no longer open', code: 'ENVELOPE_CLOSED' });
    await this.provider.void(e, `Declined by signer: ${reason}`).catch(() => undefined);
    return this.prisma.$transaction(async (tx) => {
      const u = await tx.envelope.update({ where: { id: e.id }, data: { status: 'DECLINED', declinedAt: new Date(), declineReason: reason } });
      await this.log(tx, e.id, 'declined', { reason }, meta.ip, meta.ua);
      await this.outbox.add<EnvelopeEvent>(tx, Events.EnvelopeDeclined, this.eventPayload(u));
      return u;
    });
  }

  async void(id: string, reason: string, actor?: AuthUser) {
    const e = await this.prisma.envelope.findUniqueOrThrow({ where: { id } });
    if (!OPEN.includes(e.status)) return e;
    await this.provider.void(e, reason).catch((err) => this.logger.warn(`Provider void failed: ${err.message}`));
    const u = await this.prisma.envelope.update({ where: { id }, data: { status: 'VOIDED', voidedAt: new Date(), voidReason: reason } });
    await this.log(this.prisma, id, 'voided', { reason, by: actor?.id ?? 'system' });
    return u;
  }

  async remind(id: string, actor?: AuthUser) {
    const e = await this.prisma.envelope.findUniqueOrThrow({ where: { id } });
    if (!OPEN.includes(e.status)) throw new ConflictException({ message: 'Agreement is no longer open', code: 'ENVELOPE_CLOSED' });
    await this.prisma.$transaction(async (tx) => {
      await tx.envelope.update({ where: { id }, data: { remindersSent: { increment: 1 }, lastReminderAt: new Date() } });
      await this.outbox.add(tx, Events.NotificationRequested, {
        templateKey: 'agreement_reminder',
        userId: e.signerUserId,
        to: { phone: e.signerPhone ?? undefined, whatsapp: e.signerPhone ?? undefined, email: e.signerEmail },
        channels: ['WHATSAPP'],
        data: { agreementName: e.title },
      });
      await this.log(tx, id, 'reminder_sent', { by: actor?.id ?? 'system' });
    });
    if (actor) await this.audit.log(actor, { action: 'envelope.remind', entityType: 'Envelope', entityId: id });
    return { reminded: true };
  }

  /** Expires unsigned envelopes past their deadline (also voids them at the provider). */
  async expireOverdue(): Promise<number> {
    const due = await this.prisma.envelope.findMany({ where: { status: { in: OPEN }, expiresAt: { lt: new Date() } }, take: 200 });
    for (const e of due) {
      await this.provider.void(e, 'Expired').catch(() => undefined);
      await this.prisma.$transaction(async (tx) => {
        const res = await tx.envelope.updateMany({ where: { id: e.id, status: { in: OPEN } }, data: { status: 'EXPIRED' } });
        if (res.count !== 1) return;
        await this.log(tx, e.id, 'expired');
        await this.outbox.add<EnvelopeEvent>(tx, Events.EnvelopeExpired, this.eventPayload(e));
      });
    }
    return due.length;
  }
}
