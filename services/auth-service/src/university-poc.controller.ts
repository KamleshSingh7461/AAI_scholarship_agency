import { Body, ConflictException, Controller, Delete, Get, HttpCode, HttpException, Logger, NotFoundException, Param, ParseUUIDPipe, Patch, Post } from '@nestjs/common';
import { ApiPropertyOptional, ApiTags } from '@nestjs/swagger';
import { IsBoolean, IsIn, IsOptional, IsString, Length, MaxLength } from 'class-validator';
import { Role } from '@aci/contracts';
import { API, AuditService, ClientIp, CurrentUser, InternalHttpClient, Roles, type AuthUser } from '@aci/nest-common';
import { publicUser } from './auth.controller';
import { PrismaService } from './prisma.service';
import { TokenService } from './token.service';
import { inviteChannels, loginWith, pocContact, summarisePocs, type PocContact } from './university-poc';
import type { User } from './generated/prisma';

class AddPocDto {
  @IsString()
  @Length(2, 120)
  fullName: string;

  /** Mobile (any format; stored as E.164). Mobile, email or both. */
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(32)
  phone?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(200)
  email?: string;

  /** Send their login details by WhatsApp / email now (default true). */
  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  sendLogin?: boolean;
}

class UpdatePocDto {
  @IsOptional()
  @IsString()
  @Length(2, 120)
  fullName?: string;

  /** Empty string removes the mobile (an email must remain). */
  @IsOptional()
  @IsString()
  @MaxLength(32)
  phone?: string;

  /** Empty string removes the email (a mobile must remain). */
  @IsOptional()
  @IsString()
  @MaxLength(200)
  email?: string;

  @IsOptional()
  @IsIn(['ACTIVE', 'DISABLED'])
  status?: 'ACTIVE' | 'DISABLED';
}

/**
 * Points of contact (POCs) of a university: the people who sign in to the university portal and run its account.
 * While a university has none, ACI runs it (a super admin can "manage as this university"); adding one hands the account
 * over, and ACI keeps access. Several POCs per university are allowed.
 */
@ApiTags('university points of contact')
@Controller(`${API}/auth`)
@Roles(Role.ADMIN)
export class UniversityPocController {
  private readonly logger = new Logger(UniversityPocController.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly tokens: TokenService,
    private readonly audit: AuditService,
    private readonly http: InternalHttpClient,
  ) {}

  /** For the universities list: who runs each account. Universities missing here have no POC (run by ACI). */
  @Get('university-pocs/summary')
  async summary() {
    const rows = await this.prisma.user.findMany({
      where: { role: Role.UNIVERSITY_REP, universityId: { not: null } },
      select: { universityId: true, status: true, lastLoginAt: true },
    });
    return summarisePocs(rows);
  }

  @Get('universities/:universityId/pocs')
  async list(@Param('universityId', ParseUUIDPipe) universityId: string) {
    const rows = await this.prisma.user.findMany({ where: { role: Role.UNIVERSITY_REP, universityId }, orderBy: { createdAt: 'asc' } });
    return rows.map(publicUser);
  }

  @Post('universities/:universityId/pocs')
  async add(@Param('universityId', ParseUUIDPipe) universityId: string, @Body() dto: AddPocDto, @CurrentUser() actor: AuthUser, @ClientIp() ip: string) {
    const university = await this.university(universityId);
    const contact = pocContact({ phone: dto.phone, email: dto.email });
    await this.assertFree(contact);
    const user = await this.prisma.user.create({
      data: { phone: contact.phone, email: contact.email, fullName: dto.fullName.trim(), role: Role.UNIVERSITY_REP, universityId, createdById: actor.id },
    });
    await this.audit.log(actor, { action: 'university_poc.add', entityType: 'User', entityId: user.id, after: { ...publicUser(user), universityName: university.name }, ip });
    const sent = dto.sendLogin === false ? [] : await this.sendLogin(user, university.name);
    return { ...publicUser(user), sentVia: sent };
  }

  @Patch('universities/:universityId/pocs/:id')
  async update(
    @Param('universityId', ParseUUIDPipe) universityId: string,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdatePocDto,
    @CurrentUser() actor: AuthUser,
    @ClientIp() ip: string,
  ) {
    const before = await this.poc(universityId, id);
    const contact = pocContact({ phone: dto.phone, email: dto.email }, { phone: before.phone, email: before.email });
    await this.assertFree(contact, id);
    const user = await this.prisma.user.update({
      where: { id },
      data: { phone: contact.phone, email: contact.email, ...(dto.fullName ? { fullName: dto.fullName.trim() } : {}), ...(dto.status ? { status: dto.status } : {}) },
    });
    // A changed or removed way of signing in, or a disabled login, ends every session they have.
    if (user.status === 'DISABLED' || user.phone !== before.phone || user.email !== before.email) {
      await this.tokens.revokeAllForUser(id, 'ADMIN_CHANGE');
    }
    await this.audit.log(actor, { action: 'university_poc.update', entityType: 'User', entityId: id, before: publicUser(before), after: publicUser(user), ip });
    return publicUser(user);
  }

  /** Takes the login away for good (their sessions end); the audit log keeps who they were. */
  @Delete('universities/:universityId/pocs/:id')
  async remove(@Param('universityId', ParseUUIDPipe) universityId: string, @Param('id', ParseUUIDPipe) id: string, @CurrentUser() actor: AuthUser, @ClientIp() ip: string) {
    const before = await this.poc(universityId, id);
    await this.tokens.revokeAllForUser(id, 'ADMIN_REMOVED');
    await this.prisma.user.delete({ where: { id } });
    await this.audit.log(actor, { action: 'university_poc.remove', entityType: 'User', entityId: id, before: publicUser(before), ip });
    return { removed: true };
  }

  @Post('universities/:universityId/pocs/:id/send-login')
  @HttpCode(200)
  async resend(@Param('universityId', ParseUUIDPipe) universityId: string, @Param('id', ParseUUIDPipe) id: string, @CurrentUser() actor: AuthUser, @ClientIp() ip: string) {
    const user = await this.poc(universityId, id);
    if (user.status !== 'ACTIVE') throw new ConflictException({ message: 'Enable this login before sending the details again', code: 'POC_DISABLED' });
    const university = await this.university(universityId);
    const sent = await this.sendLogin(user, university.name);
    await this.audit.log(actor, { action: 'university_poc.send_login', entityType: 'User', entityId: id, after: { sentVia: sent }, ip });
    return { sentVia: sent };
  }

  private async university(id: string): Promise<{ id: string; name: string }> {
    try {
      return await this.http.get<{ id: string; name: string }>('university', `/internal/universities/${id}`);
    } catch (err) {
      if (err instanceof HttpException && err.getStatus() < 500) throw new NotFoundException({ message: 'University not found', code: 'NOT_FOUND' });
      throw err;
    }
  }

  private async poc(universityId: string, id: string): Promise<User> {
    const u = await this.prisma.user.findUnique({ where: { id } });
    if (!u || u.role !== Role.UNIVERSITY_REP || u.universityId !== universityId) {
      throw new NotFoundException({ message: 'This person is not a point of contact of this university', code: 'NOT_FOUND' });
    }
    return u;
  }

  /** A mobile number and an email each belong to one account (they are how that account signs in). */
  private async assertFree(c: PocContact, exceptId?: string) {
    const not = exceptId ? { id: { not: exceptId } } : {};
    if (c.phone) {
      const taken = await this.prisma.user.findFirst({ where: { phone: c.phone, ...not } });
      if (taken) {
        throw new ConflictException({
          message: taken.role === Role.UNIVERSITY_REP ? 'This mobile number is already a university portal login' : 'This mobile number already has an account (athlete or staff). Use another number, or their email only.',
          code: 'DUPLICATE_PHONE',
        });
      }
    }
    if (c.email) {
      const taken = await this.prisma.user.findFirst({ where: { email: { equals: c.email, mode: 'insensitive' }, ...not } });
      if (taken) throw new ConflictException({ message: 'Another account already uses this email', code: 'DUPLICATE_EMAIL' });
    }
  }

  private sendLogin(user: User, universityName: string): Promise<string[]> {
    return sendUniversityAccess(this.http, user, universityName, this.logger);
  }
}

/**
 * Tells a point of contact, by WhatsApp to their mobile and/or by email, that they can now run the university's account
 * and how to sign in. Best effort: a failed message shows in WhatsApp & messages → delivery logs.
 */
export async function sendUniversityAccess(
  http: InternalHttpClient,
  user: Pick<User, 'id' | 'phone' | 'email' | 'fullName'>,
  universityName: string,
  logger: Logger,
): Promise<string[]> {
  const contact = { phone: user.phone, email: user.email };
  const channels = inviteChannels(contact);
  try {
    await http.post('notification', '/internal/notify', {
      templateKey: 'university_access',
      channels,
      userId: user.id,
      to: { ...(user.phone ? { whatsapp: user.phone, phone: user.phone } : {}), ...(user.email ? { email: user.email } : {}) },
      data: { name: user.fullName ?? 'there', universityName, loginWith: loginWith(contact) },
    });
    return channels;
  } catch (err) {
    logger.warn(`University access message for ${user.id} not queued: ${(err as Error).message}`);
    return [];
  }
}
