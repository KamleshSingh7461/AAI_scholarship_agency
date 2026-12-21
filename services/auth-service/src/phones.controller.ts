import { Body, Controller, Get, HttpCode, Param, ParseUUIDPipe, Post, Put, Query } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { IsBoolean, IsOptional, IsUUID } from 'class-validator';
import { API, Can, ClientIp, CurrentUser, Internal, type AuthUser } from '@aci/nest-common';
import { RegisterPhoneDto } from './dto';
import { PhonesService } from './phones.service';

class IdChecksDto {
  @IsBoolean()
  allow: boolean;
}

class PhonesQuery {
  @IsOptional()
  @IsUUID()
  userId?: string;
}

@ApiTags('auth')
@Controller(`${API}/auth/me`)
export class MyPhoneController {
  constructor(private readonly phones: PhonesService) {}

  @Put('phone')
  register(@CurrentUser() u: AuthUser, @Body() dto: RegisterPhoneDto, @ClientIp() ip: string) {
    return this.phones.register(u, dto, ip);
  }

  @Post('phone/id-checks')
  @HttpCode(200)
  ask(@CurrentUser() u: AuthUser, @ClientIp() ip: string) {
    return this.phones.askIdChecks(u, ip);
  }

  @Post('phone/test-push')
  @HttpCode(200)
  test(@CurrentUser() u: AuthUser) {
    return this.phones.testPush(u);
  }

  @Get('phones')
  mine(@CurrentUser() u: AuthUser) {
    return this.phones.mine(u);
  }

  @Post('phones/:id/sign-out')
  @HttpCode(200)
  signOut(@CurrentUser() u: AuthUser, @Param('id', ParseUUIDPipe) id: string, @ClientIp() ip: string) {
    return this.phones.signOutMine(u, id, ip);
  }
}

@ApiTags('users (staff)')
@Controller(`${API}/auth/phones`)
@Can('staff.manage')
export class PhonesController {
  constructor(private readonly phones: PhonesService) {}

  @Get()
  list(@CurrentUser() u: AuthUser, @Query() q: PhonesQuery) {
    return this.phones.list(u, q.userId);
  }

  @Post(':id/id-checks')
  @HttpCode(200)
  idChecks(@CurrentUser() u: AuthUser, @Param('id', ParseUUIDPipe) id: string, @Body() dto: IdChecksDto, @ClientIp() ip: string) {
    return this.phones.setIdChecks(u, id, dto.allow, ip);
  }

  @Post(':id/sign-out')
  @HttpCode(200)
  signOut(@CurrentUser() u: AuthUser, @Param('id', ParseUUIDPipe) id: string, @ClientIp() ip: string) {
    return this.phones.signOutManaged(u, id, ip);
  }
}

@Controller('internal/phones')
@Internal()
export class InternalPhonesController {
  constructor(private readonly phones: PhonesService) {}

  @Post('push-tokens')
  @HttpCode(200)
  tokens(@Body() body: { userIds: string[] }) {
    return this.phones.pushTokens(Array.isArray(body?.userIds) ? body.userIds.slice(0, 500) : []);
  }

  @Post('push-tokens/forget')
  @HttpCode(200)
  forget(@Body() body: { tokens: string[] }) {
    return this.phones.forgetPushTokens(Array.isArray(body?.tokens) ? body.tokens.slice(0, 500) : []);
  }
}
