import {
  Body,
  CanActivate,
  Controller,
  ExecutionContext,
  ForbiddenException,
  Get,
  HttpCode,
  Injectable,
  NotFoundException,
  Post,
  Query,
  Req,
  ServiceUnavailableException,
  UnauthorizedException,
  UseGuards,
} from '@nestjs/common';
import { ApiExcludeController } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsInt, IsISO8601, IsOptional, IsString, Matches, Max, MaxLength, Min } from 'class-validator';
import { timingSafeEqual } from 'node:crypto';
import { API, Public, RedisService } from '@aci/nest-common';
import { ipAllowed, MAX_SKEW_SECONDS, verify } from './partner-sign';
import { PartnerService, type Partner } from './partner.service';

type PartnerRequest = { partner?: Partner; ip?: string; method: string; originalUrl: string; rawBody?: Buffer; headers: Record<string, string | string[] | undefined> };

const header = (req: PartnerRequest, name: string) => {
  const v = req.headers[name];
  return Array.isArray(v) ? v[0] : v;
};

/**
 * Partner requests carry no user token: they are signed with the partner's secret (partner-sign.ts), must come from an
 * allowed IP, must be fresh, and each nonce is accepted once.
 */
@Injectable()
export class PartnerGuard implements CanActivate {
  constructor(
    private readonly partners: PartnerService,
    private readonly redis: RedisService,
  ) {}

  async canActivate(ctx: ExecutionContext): Promise<boolean> {
    const req = ctx.switchToHttp().getRequest<PartnerRequest>();
    const p = this.partners.fgsn();
    if (!p) throw new NotFoundException({ message: 'Not found', code: 'NOT_FOUND' });
    if (!ipAllowed(req.ip ?? '', p.ips)) throw new ForbiddenException({ message: 'This IP address is not allowed', code: 'IP_NOT_ALLOWED' });

    const keyId = Buffer.from(header(req, 'x-aci-key-id') ?? '');
    const want = Buffer.from(p.keyId);
    if (keyId.length !== want.length || !timingSafeEqual(keyId, want)) throw new UnauthorizedException({ message: 'Unknown key', code: 'BAD_KEY' });

    const nonce = header(req, 'x-aci-nonce');
    const r = verify(p.secret, { timestamp: header(req, 'x-aci-timestamp'), nonce, signature: header(req, 'x-aci-signature') }, req.method, req.originalUrl, req.rawBody ?? Buffer.alloc(0));
    if (!r.ok) throw new UnauthorizedException({ message: 'Request signature is not valid', code: r.code });

    // Replay check: a captured request cannot be sent again (each nonce once). Fails closed.
    let fresh: string | null;
    try {
      fresh = await this.redis.client.set(`partner:nonce:${p.id}:${nonce}`, '1', 'EX', MAX_SKEW_SECONDS * 2 + 60, 'NX');
    } catch {
      throw new ServiceUnavailableException({ message: 'Please retry', code: 'TRY_AGAIN' });
    }
    if (fresh !== 'OK') throw new UnauthorizedException({ message: 'This request was already received', code: 'REPLAYED' });
    req.partner = p;
    return true;
  }
}

const COUPON = /^[A-Za-z0-9-]{4,40}$/;

class CheckDto {
  @IsString() @Matches(COUPON) code!: string;
  /** The customer's mobile number on FGSN's side: only compared with the member's, never returned. */
  @IsOptional() @IsString() @MaxLength(20) phone?: string;
}

class RedeemDto extends CheckDto {
  /** FGSN's order or enrolment id. Retrying with the same one is safe. */
  @IsString() @Matches(/^[A-Za-z0-9._:\/-]{1,100}$/) orderRef!: string;
  @IsOptional() @IsString() @MaxLength(500) note?: string;
}

class CancelDto {
  @IsString() @Matches(/^[A-Za-z0-9._:\/-]{1,100}$/) orderRef!: string;
}

class FeedQ {
  @IsOptional() @IsISO8601() updatedSince?: string;
  @IsOptional() @IsString() @MaxLength(200) cursor?: string;
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(500) limit = 100;
}

/** FGSN Learn partner API (docs/partners/fgsn-api.md). Not in the public API docs. */
@ApiExcludeController()
@Controller(`${API}/partner`)
@Public()
@UseGuards(PartnerGuard)
export class PartnerController {
  constructor(private readonly partners: PartnerService) {}

  /** Signature test: echoes who you are and our clock. */
  @Get('ping')
  ping(@Req() req: PartnerRequest) {
    return { ok: true, partner: req.partner!.id, serverTime: new Date().toISOString() };
  }

  @Post('coupons/check')
  @HttpCode(200)
  check(@Req() req: PartnerRequest, @Body() dto: CheckDto) {
    return this.partners.check(req.partner!, dto.code, dto.phone);
  }

  @Post('coupons/redeem')
  @HttpCode(200)
  redeem(@Req() req: PartnerRequest, @Body() dto: RedeemDto) {
    return this.partners.redeem(req.partner!, dto);
  }

  @Post('coupons/cancel')
  @HttpCode(200)
  cancel(@Req() req: PartnerRequest, @Body() dto: CancelDto) {
    return this.partners.cancel(req.partner!, dto.orderRef);
  }

  @Get('members')
  members(@Req() req: PartnerRequest, @Query() q: FeedQ) {
    return this.partners.members(req.partner!, q);
  }

  @Get('masterclass-coupons')
  masterclassCoupons(@Req() req: PartnerRequest, @Query() q: FeedQ) {
    return this.partners.masterclassCoupons(req.partner!, q);
  }
}
