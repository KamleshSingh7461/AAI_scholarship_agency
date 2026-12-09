import { Body, Controller, HttpCode, HttpException, HttpStatus, Inject, Logger, Post } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { IsOptional, IsString, MaxLength } from 'class-validator';
import { maskPhone } from '@aci/contracts';
import { API, APP_CONFIG, AuditService, ClientIp, CurrentUser, InternalHttpClient, RedisService, type AuthUser } from '@aci/nest-common';
import type { AuthConfig } from './config';
import { PrismaService } from './prisma.service';

class DeletionRequestDto {
  @IsOptional()
  @IsString()
  @MaxLength(500)
  reason?: string;
}

/**
 * In-app account deletion request (App Store guideline 5.1.1(v), Google Play account deletion).
 * Starts the process described on the website's /delete-account page: the request is written to the audit log and
 * emailed to the support team, who verify it and delete the account within 30 days. Nothing is deleted here, so an
 * active scholarship is never cut off by a mis-tap; the athlete keeps access until the team completes the request.
 */
@ApiTags('auth')
@Controller(`${API}/auth/me`)
export class AccountDeletionController {
  private readonly logger = new Logger(AccountDeletionController.name);

  constructor(
    @Inject(APP_CONFIG) private readonly config: AuthConfig,
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly http: InternalHttpClient,
    private readonly redis: RedisService,
  ) {}

  @Post('deletion-request')
  @HttpCode(202)
  async request(@CurrentUser() u: AuthUser, @Body() dto: DeletionRequestDto, @ClientIp() ip: string) {
    // One request per account per day is plenty; protects the support inbox from repeated taps.
    const hit = await this.redis.hit(`auth:deletion-request:${u.id}`, 1, 24 * 3600);
    if (hit.limited) {
      throw new HttpException(
        { message: 'We already have your deletion request. Our team will contact you on your registered number.', code: 'DELETION_ALREADY_REQUESTED' },
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }

    const user = await this.prisma.user.findUniqueOrThrow({ where: { id: u.id } });
    const requestedAt = new Date().toISOString();
    const reason = dto.reason?.trim() || '(not given)';

    await this.audit.log(u, {
      action: 'user.deletion_requested',
      entityType: 'User',
      entityId: user.id,
      after: { phone: user.phone ? maskPhone(user.phone) : null, role: user.role, requestedAt, reason },
      ip,
    });

    try {
      await this.http.post('notification', '/internal/notify', {
        templateKey: 'account_deletion_requested',
        channels: ['EMAIL'],
        to: { email: this.config.env.AUTH_SUPPORT_EMAIL },
        data: {
          userId: user.id,
          name: user.fullName ?? '(no name yet)',
          phone: user.phone ?? '(none)',
          email: user.email ?? '(none)',
          role: user.role,
          requestedAt,
          reason,
        },
      });
    } catch (err) {
      // The audit entry is the record of the request; the email is a convenience for the team.
      this.logger.error(`Deletion request email failed for ${user.phone ? maskPhone(user.phone) : user.id}: ${(err as Error).message}`);
    }

    return {
      requestedAt,
      message: 'Your request has been sent. We will confirm on your registered mobile number and delete your account within 30 days.',
    };
  }
}
