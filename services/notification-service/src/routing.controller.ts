import { Body, Controller, Get, Put } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { ArrayMaxSize, IsArray, IsBoolean, IsOptional, IsString, IsUUID, MaxLength, ValidateNested } from 'class-validator';
import { Role } from '@aci/contracts';
import { API, Can, CurrentUser, Roles, type AuthUser } from '@aci/nest-common';
import { RoutingService } from './routing.service';

class MemberDto {
  @IsUUID()
  userId: string;
  @IsOptional()
  @IsBoolean()
  inRotation?: boolean;
  @IsOptional()
  @IsBoolean()
  available?: boolean;
}

class RoutingDto {
  @IsOptional()
  @IsBoolean()
  enabled?: boolean;
  /** Addresses copied on each new-enquiry email */
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(20)
  @IsString({ each: true })
  @MaxLength(200, { each: true })
  ccEmails?: string[];
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(200)
  @ValidateNested({ each: true })
  @Type(() => MemberDto)
  members?: MemberDto[];
}

class AvailabilityDto {
  @IsBoolean()
  available: boolean;
}

/**
 * Who receives WhatsApp enquiries (super admins): switch the rotation on, choose its members, mark people away and
 * set addresses copied on each new enquiry. Routes under /notifications/whatsapp/routing.
 */
@ApiTags('notifications')
@Roles(Role.SUPER_ADMIN)
@Controller(`${API}/notifications/whatsapp/routing`)
export class WhatsAppRoutingController {
  constructor(private readonly routing: RoutingService) {}

  @Get()
  get() {
    return this.routing.settings();
  }

  @Put()
  save(@Body() dto: RoutingDto, @CurrentUser() u: AuthUser) {
    return this.routing.save(dto, u);
  }
}

/** Each person's own Available / Away switch for the enquiry rotation. Routes under /notifications/whatsapp/availability. */
@ApiTags('notifications')
@Can('inbox.use')
@Controller(`${API}/notifications/whatsapp/availability`)
export class WhatsAppAvailabilityController {
  constructor(private readonly routing: RoutingService) {}

  @Get()
  get(@CurrentUser() u: AuthUser) {
    return this.routing.mine(u);
  }

  @Put()
  set(@Body() dto: AvailabilityDto, @CurrentUser() u: AuthUser) {
    return this.routing.setAvailable(u, dto.available);
  }
}
