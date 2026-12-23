import {
  BadRequestException,
  HttpException,
  HttpStatus,
  Inject,
  Injectable,
  Logger,
  UnauthorizedException,
} from '@nestjs/common';
import { createHmac, randomInt, randomUUID, timingSafeEqual } from 'node:crypto';
import { Events, isIndianPhone, maskPhone, normalizePhone, Role, STAFF_ROLES, type UserRegisteredEvent } from '@aci/contracts';
import { APP_CONFIG, InternalHttpClient, OutboxService, RedisService } from '@aci/nest-common';
import type { AuthConfig } from './config';
import { reviewCodeFor } from './review-login';
import { PrismaService } from './prisma.service';
import type { Audience, LoginChannel } from './dto';
import type { OtpChallenge, User } from './generated/prisma';

interface OtpDeliveryResult {
  delivered: boolean;
  channel: LoginChannel;
  provider: string;
}

function normalizeEmail(raw?: string): string | null {
  const e = (raw ?? '').trim().toLowerCase();
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e) && e.length <= 200 ? e : null;
}

/** s••••s@university.edu */
function maskEmail(email: string): string {
  const [local, domain] = email.split('@');
  const shown = local.length <= 2 ? local[0] : `${local[0]}${'•'.repeat(Math.min(local.length - 2, 6))}${local[local.length - 1]}`;
  return `${shown}@${domain}`;
}

@Injectable()
export class OtpService {
  private readonly logger = new Logger(OtpService.name);

  constructor(
    @Inject(APP_CONFIG) private readonly config: AuthConfig,
    private readonly prisma: PrismaService,
    private readonly redis: RedisService,
    private readonly http: InternalHttpClient,
    private readonly outbox: OutboxService,
  ) {}

  private hash(challengeId: string, code: string): string {
    return createHmac('sha256', this.config.env.AUTH_OTP_PEPPER).update(`${challengeId}:${code}`).digest('hex');
  }

  private tooMany(message: string, retryAfter: number): never {
    throw new HttpException({ message, code: 'RATE_LIMITED', retryAfterSeconds: retryAfter }, HttpStatus.TOO_MANY_REQUESTS);
  }

  async request(input: { phone?: string; email?: string; channel: LoginChannel; audience: Audience; ip: string; userAgent?: string }) {
    const byEmail = input.channel === 'EMAIL';
    if (byEmail && input.audience !== 'staff') {
      throw new BadRequestException({ message: 'Email codes are only for the staff & university portal', code: 'CHANNEL_NOT_ALLOWED' });
    }
    const email = byEmail ? normalizeEmail(input.email) : null;
    const phone = byEmail ? null : normalizePhone(input.phone ?? '');
    if (byEmail && !email) throw new BadRequestException({ message: 'Enter a valid email address', code: 'INVALID_EMAIL' });
    if (!byEmail && !phone) throw new BadRequestException({ message: 'Enter a valid mobile number', code: 'INVALID_PHONE' });
    const id = (email ?? phone)!;
    const masked = email ? maskEmail(email) : maskPhone(phone!);
    const env = this.config.env;

    const abroad = !!phone && !isIndianPhone(phone);
    const smsAvailable = !abroad || env.SMS_INTL_PROVIDER !== 'none' || !['stpl', 'msg91'].includes(env.SMS_PROVIDER);
    if (input.channel === 'SMS' && !smsAvailable) {
      throw new BadRequestException({ message: 'We cannot send an SMS to this country yet. Please choose WhatsApp.', code: 'SMS_NOT_AVAILABLE' });
    }

    // Abuse controls: per-recipient cooldown, per-recipient hourly cap, per-IP hourly cap.
    const cooldownKey = `otp:cooldown:${id}`;
    const cooldownOk = await this.redis.client.set(cooldownKey, '1', 'EX', env.AUTH_OTP_RESEND_COOLDOWN_SECONDS, 'NX');
    if (cooldownOk !== 'OK') {
      const ttl = await this.redis.client.ttl(cooldownKey);
      this.tooMany('Please wait before requesting another code', Math.max(ttl, 1));
    }
    const perRecipient = await this.redis.hit(`otp:${email ? 'email' : 'phone'}:${id}`, env.AUTH_OTP_MAX_PER_HOUR, 3600);
    if (perRecipient.limited) this.tooMany(`Too many codes requested for this ${email ? 'email address' : 'number'}. Try again later.`, perRecipient.ttl);
    const perIp = await this.redis.hit(`otp:ip:${input.ip}`, 30, 3600);
    if (perIp.limited) this.tooMany('Too many requests from your network. Try again later.', perIp.ttl);

    if (abroad) {
      const intl = await this.redis.hit('otp:intl', env.AUTH_OTP_INTL_MAX_PER_HOUR, 3600);
      if (intl.limited) {
        this.logger.error('Hourly limit for codes outside India reached (AUTH_OTP_INTL_MAX_PER_HOUR)');
        this.tooMany('We are sending too many codes right now. Please try again later.', intl.ttl);
      }
    }

    // Staff portal: only existing, active staff may log in. We still answer identically so the
    // endpoint cannot be used to discover which numbers / emails belong to staff.
    let allowed = true;
    const user = email ? await this.findByEmail(email) : await this.prisma.user.findUnique({ where: { phone: phone! } });
    if (input.audience === 'staff') {
      allowed = this.mayUseStaffPortal(user, !!email);
    } else if (user && user.status !== 'ACTIVE') {
      allowed = false;
    }

    // Store-review number: fixed code from the server's settings, nothing sent (see AUTH_REVIEW_* in config.ts).
    const reviewCode = reviewCodeFor(this.config, input.audience, phone, user);
    const review = reviewCode !== null;
    const code = reviewCode ?? String(randomInt(0, 1_000_000)).padStart(6, '0');
    const challenge = await this.prisma.otpChallenge.create({
      data: {
        phone,
        email,
        channel: input.channel,
        purpose: input.audience === 'staff' ? 'STAFF_LOGIN' : 'STUDENT_LOGIN',
        codeHash: 'pending',
        maxAttempts: env.AUTH_OTP_MAX_ATTEMPTS,
        expiresAt: new Date(Date.now() + env.AUTH_OTP_TTL_SECONDS * 1000),
        allowed,
        ip: input.ip,
        userAgent: input.userAgent?.slice(0, 300),
      },
    });
    await this.prisma.otpChallenge.update({ where: { id: challenge.id }, data: { codeHash: this.hash(challenge.id, code) } });

    let channelUsed: LoginChannel = input.channel;
    if (review) this.logger.warn(`Store-review login code issued for ${masked} (nothing sent)`);
    if (allowed && !review) {
      const ttlMinutes = Math.round(env.AUTH_OTP_TTL_SECONDS / 60);
      try {
        const r = email
          ? await this.http.post<OtpDeliveryResult>('notification', '/internal/otp-email', { email, code, ttlMinutes })
          : await this.http.post<OtpDeliveryResult>('notification', '/internal/otp', { phone, channel: input.channel, code, ttlMinutes, fallbackToSms: smsAvailable });
        channelUsed = r.channel;
        await this.prisma.otpChallenge.update({
          where: { id: challenge.id },
          data: { deliveryStatus: r.delivered ? 'SENT' : 'FAILED', deliveryProvider: r.provider, channel: r.channel },
        });
        if (!r.delivered) throw new Error('not delivered');
      } catch (err) {
        this.logger.error(`OTP delivery failed for ${masked}: ${(err as Error).message}`);
        await this.redis.client.del(cooldownKey);
        throw new HttpException(
          {
            message: email
              ? 'We could not send the code right now. Please try again or use your mobile number.'
              : smsAvailable
                ? 'We could not send the code right now. Please try again or use the other channel.'
                : 'We could not send the code. Please check that this number is on WhatsApp and try again.',
            code: 'OTP_DELIVERY_FAILED',
          },
          HttpStatus.SERVICE_UNAVAILABLE,
        );
      }
    }

    return {
      challengeId: challenge.id,
      channel: channelUsed,
      ...(email ? { maskedEmail: masked } : { maskedPhone: masked, smsAvailable }),
      expiresInSeconds: env.AUTH_OTP_TTL_SECONDS,
      resendAfterSeconds: env.AUTH_OTP_RESEND_COOLDOWN_SECONDS,
      ...(env.AUTH_DEV_ECHO_OTP && !this.config.isProd && allowed ? { devCode: code } : {}),
    };
  }

  private mayUseStaffPortal(user: User | null, byEmail: boolean): user is User {
    return !!user && user.status === 'ACTIVE' && STAFF_ROLES.concat(Role.UNIVERSITY_REP, Role.EMPLOYEE).includes(user.role as Role) && (!byEmail || !!user.emailVerifiedAt);
  }

  /** Emails are stored as typed by staff, so match case-insensitively. */
  private findByEmail(email: string) {
    return this.prisma.user.findFirst({ where: { email: { equals: email, mode: 'insensitive' } } });
  }

  private readonly invalid = () => new UnauthorizedException({ message: 'The code is incorrect or has expired', code: 'OTP_INVALID' });

  /** Counts the attempt, checks the code and uses it up. */
  private async consume(input: { challengeId: string; code: string; ip: string }): Promise<OtpChallenge> {
    const invalid = this.invalid;
    const perIp = await this.redis.hit(`otp:verify-ip:${input.ip}`, 60, 600);
    if (perIp.limited) this.tooMany('Too many attempts. Try again later.', perIp.ttl);

    // Atomically count the attempt before comparing, so parallel guesses cannot exceed maxAttempts.
    const bumped = await this.prisma.otpChallenge.updateMany({
      where: { id: input.challengeId, consumedAt: null, expiresAt: { gt: new Date() }, attempts: { lt: this.config.env.AUTH_OTP_MAX_ATTEMPTS } },
      data: { attempts: { increment: 1 } },
    });
    if (bumped.count !== 1) throw invalid();
    const ch = await this.prisma.otpChallenge.findUniqueOrThrow({ where: { id: input.challengeId } });

    const expected = Buffer.from(ch.codeHash, 'hex');
    const actual = Buffer.from(this.hash(ch.id, input.code), 'hex');
    if (!ch.allowed || expected.length !== actual.length || !timingSafeEqual(expected, actual)) {
      const left = ch.maxAttempts - ch.attempts;
      throw new UnauthorizedException({
        message: left > 0 ? `The code is incorrect. ${left} attempt${left === 1 ? '' : 's'} left.` : 'Too many wrong attempts. Request a new code.',
        code: 'OTP_INVALID',
        attemptsLeft: Math.max(left, 0),
      });
    }

    const consumed = await this.prisma.otpChallenge.updateMany({
      where: { id: ch.id, consumedAt: null },
      data: { consumedAt: new Date() },
    });
    if (consumed.count !== 1) throw invalid();
    return ch;
  }

  /** A signed-in staff member asks for a code at the email an admin set for them. */
  async requestEmailConfirm(userId: string, meta: { ip: string; userAgent?: string }) {
    const user = await this.prisma.user.findUniqueOrThrow({ where: { id: userId } });
    if (user.role === Role.ATHLETE || !user.email) throw new BadRequestException({ message: 'There is no email to confirm on your account', code: 'NO_EMAIL' });
    if (user.emailVerifiedAt) throw new BadRequestException({ message: 'Your email is already confirmed', code: 'EMAIL_CONFIRMED' });
    const env = this.config.env;
    const cooldown = `otp:cooldown:${user.email}`;
    if ((await this.redis.client.set(cooldown, '1', 'EX', env.AUTH_OTP_RESEND_COOLDOWN_SECONDS, 'NX')) !== 'OK') {
      this.tooMany('Please wait before requesting another code', Math.max(await this.redis.client.ttl(cooldown), 1));
    }
    const hourly = await this.redis.hit(`otp:email:${user.email}`, env.AUTH_OTP_MAX_PER_HOUR, 3600);
    if (hourly.limited) this.tooMany('Too many codes requested for this email address. Try again later.', hourly.ttl);

    const id = randomUUID();
    const code = String(randomInt(0, 1_000_000)).padStart(6, '0');
    await this.prisma.otpChallenge.create({
      data: {
        id,
        email: user.email,
        channel: 'EMAIL',
        purpose: 'EMAIL_CONFIRM',
        codeHash: this.hash(id, code),
        maxAttempts: env.AUTH_OTP_MAX_ATTEMPTS,
        expiresAt: new Date(Date.now() + env.AUTH_OTP_TTL_SECONDS * 1000),
        ip: meta.ip,
        userAgent: meta.userAgent?.slice(0, 300),
      },
    });
    const sent = await this.http
      .post<OtpDeliveryResult>('notification', '/internal/otp-email', { email: user.email, code, ttlMinutes: Math.round(env.AUTH_OTP_TTL_SECONDS / 60) })
      .catch(() => null);
    if (!sent?.delivered) {
      await this.redis.client.del(cooldown);
      throw new HttpException({ message: 'We could not send the code right now. Please try again.', code: 'OTP_DELIVERY_FAILED' }, HttpStatus.SERVICE_UNAVAILABLE);
    }
    return { challengeId: id, maskedEmail: maskEmail(user.email), expiresInSeconds: env.AUTH_OTP_TTL_SECONDS, ...(env.AUTH_DEV_ECHO_OTP && !this.config.isProd ? { devCode: code } : {}) };
  }

  async confirmEmail(userId: string, input: { challengeId: string; code: string; ip: string }): Promise<User> {
    const ch = await this.consume(input);
    // The code must be for the address on this account now, not one it had when the code was sent.
    const { count } = ch.purpose === 'EMAIL_CONFIRM' && ch.email ? await this.prisma.user.updateMany({ where: { id: userId, email: ch.email, status: 'ACTIVE' }, data: { emailVerifiedAt: new Date() } }) : { count: 0 };
    if (count !== 1) throw this.invalid();
    return this.prisma.user.findUniqueOrThrow({ where: { id: userId } });
  }

  /** Verifies the code and returns the (possibly newly created) user. */
  async verify(input: { challengeId: string; code: string; ip: string; referralCode?: string }): Promise<{ user: User; isNewUser: boolean; audience: Audience }> {
    const invalid = this.invalid;
    const ch = await this.consume(input);
    if (ch.purpose === 'EMAIL_CONFIRM') throw invalid();

    const audience: Audience = ch.purpose === 'STAFF_LOGIN' ? 'staff' : 'student';
    if (ch.email) {
      // Email codes exist only for the staff & university portal and never create accounts.
      const existing = await this.findByEmail(ch.email);
      // Checked again: the account may have been disabled, or its email changed, since the code was asked for.
      if (audience !== 'staff' || !this.mayUseStaffPortal(existing, true)) throw invalid();
      const user = await this.prisma.user.update({ where: { id: existing.id }, data: { lastLoginAt: new Date() } });
      return { user, isNewUser: false, audience };
    }
    const phone = ch.phone;
    if (!phone) throw invalid();
    const existing = await this.prisma.user.findUnique({ where: { phone } });
    if (existing && (existing.status !== 'ACTIVE' || (audience === 'staff' && !this.mayUseStaffPortal(existing, false)))) throw invalid();
    if (existing) {
      const user = await this.prisma.user.update({
        where: { id: existing.id },
        data: { lastLoginAt: new Date(), phoneVerifiedAt: existing.phoneVerifiedAt ?? new Date(), preferredOtpChannel: ch.channel },
      });
      return { user, isNewUser: false, audience };
    }
    if (audience === 'staff') throw invalid();

    const user = await this.prisma.$transaction(async (tx) => {
      const created = await tx.user.create({
        data: {
          phone,
          role: Role.ATHLETE,
          phoneVerifiedAt: new Date(),
          lastLoginAt: new Date(),
          preferredOtpChannel: ch.channel,
        },
      });
      await this.outbox.add<UserRegisteredEvent>(tx, Events.UserRegistered, {
        userId: created.id,
        phone: created.phone,
        role: Role.ATHLETE,
        ...(input.referralCode ? { referralCode: input.referralCode.trim().toUpperCase() } : {}),
      });
      return created;
    });
    return { user, isNewUser: true, audience };
  }
}
