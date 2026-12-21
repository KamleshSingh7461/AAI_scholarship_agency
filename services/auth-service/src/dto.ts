import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { ArrayMaxSize, ArrayMinSize, ArrayUnique, IsArray, IsEmail, IsIn, IsOptional, IsString, IsUUID, Length, Matches, MaxLength, ValidateIf } from 'class-validator';
import { OtpChannel, Role, UNIVERSITY_DUTIES, type UniversityDuty } from '@aci/contracts';

/** Roles staff can be given. ATHLETE is left out: an athlete account never becomes a staff account, or the other way. */
const STAFF_ASSIGNABLE = Object.values(Role).filter((r) => r !== Role.ATHLETE);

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

export class ConfirmEmailDto {
  @ApiProperty()
  @IsUUID()
  challengeId: string;

  @ApiProperty({ example: '123456' })
  @Matches(/^\d{6}$/, { message: 'Code must be 6 digits' })
  code: string;
}

export class RegisterPhoneDto {
  /** Random value made once per installation and kept in the phone's secure storage. */
  @ApiProperty()
  @Matches(/^[A-Za-z0-9_-]{32,128}$/)
  installId: string;

  @ApiProperty({ example: 'Pixel 9' })
  @IsString()
  @Length(1, 80)
  name: string;

  @ApiProperty({ enum: ['ANDROID', 'IOS', 'WEB'] })
  @IsIn(['ANDROID', 'IOS', 'WEB'])
  platform: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @Length(1, 40)
  osVersion?: string;

  @ApiProperty({ example: '1.0.0' })
  @IsString()
  @Length(1, 20)
  appVersion: string;

  /** Expo push address; missing when the person did not allow notifications. */
  @ApiPropertyOptional()
  @IsOptional()
  @Matches(/^Expo(nent)?PushToken\[[A-Za-z0-9_-]{1,100}\]$/)
  pushToken?: string;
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

  /** One role. Use `roles` to give several. */
  @ApiPropertyOptional({ enum: STAFF_ASSIGNABLE })
  @ValidateIf((o: CreateStaffDto) => !o.roles)
  @IsIn(STAFF_ASSIGNABLE)
  role?: Role;

  @ApiPropertyOptional({ enum: STAFF_ASSIGNABLE, isArray: true })
  @IsOptional()
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(4)
  @ArrayUnique()
  @IsIn(STAFF_ASSIGNABLE, { each: true })
  roles?: Role[];

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  universityId?: string;

  /** University logins only. Left out when making one: HEAD. */
  @ApiPropertyOptional({ enum: UNIVERSITY_DUTIES, isArray: true })
  @IsOptional()
  @IsArray()
  @ArrayUnique()
  @IsIn(UNIVERSITY_DUTIES, { each: true })
  universityAccess?: UniversityDuty[];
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

  @ApiPropertyOptional({ enum: STAFF_ASSIGNABLE })
  @IsOptional()
  @IsIn(STAFF_ASSIGNABLE)
  role?: Role;

  @ApiPropertyOptional({ enum: STAFF_ASSIGNABLE, isArray: true })
  @IsOptional()
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(4)
  @ArrayUnique()
  @IsIn(STAFF_ASSIGNABLE, { each: true })
  roles?: Role[];

  @ApiPropertyOptional({ enum: ['ACTIVE', 'DISABLED'] })
  @IsOptional()
  @IsIn(['ACTIVE', 'DISABLED'])
  status?: 'ACTIVE' | 'DISABLED';

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  universityId?: string;

  /** University logins only. Left out when making one: HEAD. */
  @ApiPropertyOptional({ enum: UNIVERSITY_DUTIES, isArray: true })
  @IsOptional()
  @IsArray()
  @ArrayUnique()
  @IsIn(UNIVERSITY_DUTIES, { each: true })
  universityAccess?: UniversityDuty[];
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
