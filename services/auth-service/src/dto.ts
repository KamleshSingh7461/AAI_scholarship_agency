import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsEmail, IsIn, IsOptional, IsString, IsUUID, Length, Matches, MaxLength, ValidateIf } from 'class-validator';
import { OtpChannel, Role } from '@aci/contracts';

export type Audience = 'student' | 'staff';

/** Login codes go by WhatsApp or SMS; the staff & university portal can also take a code by email. */
export const LOGIN_CHANNELS = [...Object.values(OtpChannel), 'EMAIL'] as const;
export type LoginChannel = OtpChannel | 'EMAIL';

export class RequestOtpDto {
  /** Required for WHATSAPP / SMS. */
  @ApiPropertyOptional({ example: '+919876543210' })
  @ValidateIf((o: RequestOtpDto) => o.channel !== 'EMAIL')
  @IsString()
  @MaxLength(20)
  phone?: string;

  /** Required for EMAIL (staff & university portal only). */
  @ApiPropertyOptional({ example: 'sports@university.edu' })
  @ValidateIf((o: RequestOtpDto) => o.channel === 'EMAIL')
  @IsEmail({}, { message: 'Enter a valid email address' })
  @MaxLength(200)
  email?: string;

  @ApiProperty({ enum: LOGIN_CHANNELS })
  @IsIn(LOGIN_CHANNELS)
  channel: LoginChannel;

  @ApiProperty({ enum: ['student', 'staff'] })
  @IsIn(['student', 'staff'])
  audience: Audience;
}

export class VerifyOtpDto {
  @ApiProperty()
  @IsUUID()
  challengeId: string;

  @ApiProperty({ example: '123456' })
  @Matches(/^\d{6}$/, { message: 'Code must be 6 digits' })
  code: string;

  /** Optional staff referral code, kept only when this verification creates a new athlete account. */
  @ApiPropertyOptional({ example: 'RAHUL24' })
  @IsOptional()
  @Matches(/^[A-Za-z0-9_-]{2,40}$/, { message: 'Referral code: 2–40 letters, digits, dash or underscore' })
  referralCode?: string;
}

export class UpdateMeDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @Length(2, 120)
  fullName?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsEmail()
  email?: string;

  @ApiPropertyOptional({ enum: Object.values(OtpChannel) })
  @IsOptional()
  @IsIn(Object.values(OtpChannel))
  preferredOtpChannel?: OtpChannel;
}

export class CreateStaffDto {
  @ApiProperty()
  @IsString()
  phone: string;

  @ApiProperty()
  @IsString()
  @Length(2, 120)
  fullName: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsEmail()
  email?: string;

  @ApiProperty({ enum: [Role.ADMIN, Role.FINANCE, Role.REVIEWER, Role.UNIVERSITY_REP, Role.SUPER_ADMIN] })
  @IsIn([Role.ADMIN, Role.FINANCE, Role.REVIEWER, Role.UNIVERSITY_REP, Role.SUPER_ADMIN])
  role: Role;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  universityId?: string;
}

export class UpdateUserDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @Length(2, 120)
  fullName?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsEmail()
  email?: string;

  @ApiPropertyOptional({ enum: Object.values(Role) })
  @IsOptional()
  @IsIn(Object.values(Role))
  role?: Role;

  @ApiPropertyOptional({ enum: ['ACTIVE', 'DISABLED'] })
  @IsOptional()
  @IsIn(['ACTIVE', 'DISABLED'])
  status?: 'ACTIVE' | 'DISABLED';

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  universityId?: string;
}

export class EnsureAthleteDto {
  @IsString()
  phone: string;

  @IsOptional()
  @IsString()
  fullName?: string;
}

/** Mobile apps have no cookie jar we trust, so they send the refresh token in the body (with `x-aci-client: mobile`). */
export class RefreshTokenDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(200)
  refreshToken?: string;
}
