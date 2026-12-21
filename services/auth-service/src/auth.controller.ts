import { Body, Controller, ForbiddenException, Get, HttpCode, Inject, Logger, Patch, Post, Req, Res, UnauthorizedException } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import type { Request, Response } from 'express';
import { Role, STAFF_ROLES } from '@aci/contracts';
import { API, APP_CONFIG, AuditService, ClientIp, CurrentUser, InternalHttpClient, Public, type AuthUser } from '@aci/nest-common';
import type { AuthConfig } from './config';
import { RefreshTokenDto, ConfirmEmailDto, RequestOtpDto, UpdateMeDto, VerifyOtpDto } from './dto';
import { OtpService } from './otp.service';
import { TokenService } from './token.service';
import { PrismaService } from './prisma.service';
import type { User } from './generated/prisma';

export const REFRESH_COOKIE = 'aci_rt';

export function publicUser(u: User) {
  return {
    id: u.id,
    phone: u.phone,
    email: u.email,
    fullName: u.fullName,
    role: u.role,
    roles: [u.role, ...u.extraRoles],
    emailConfirmed: !!u.email && !!u.emailVerifiedAt,
    status: u.status,
    universityId: u.universityId,
    universityAccess: u.universityAccess,
    preferredOtpChannel: u.preferredOtpChannel,
    lastLoginAt: u.lastLoginAt,
    createdAt: u.createdAt,
  };
}

function readCookie(req: Request, name: string): string | undefined {
  const raw = req.headers.cookie;
  if (!raw) return undefined;
  for (const part of raw.split(';')) {
    const [k, ...v] = part.trim().split('=');
    if (k === name) return decodeURIComponent(v.join('='));
  }
  return undefined;
}

@ApiTags('auth')
@Controller(`${API}/auth`)
export class AuthController {
  constructor(
    @Inject(APP_CONFIG) private readonly config: AuthConfig,
    private readonly otp: OtpService,
    private readonly tokens: TokenService,
    private readonly prisma: PrismaService,
    private readonly http: InternalHttpClient,
    private readonly audit: AuditService,
  ) {}

  private readonly logger = new Logger(AuthController.name);

  private setRefreshCookie(res: Response, token: string, expires: Date) {
    res.cookie(REFRESH_COOKIE, token, {
      httpOnly: true,
      secure: this.config.isProd,
      sameSite: 'strict',
      path: `/${API}/auth`,
      expires,
      domain: this.config.env.AUTH_COOKIE_DOMAIN || undefined,
    });
  }

  private clearRefreshCookie(res: Response) {
    res.clearCookie(REFRESH_COOKIE, { path: `/${API}/auth`, domain: this.config.env.AUTH_COOKIE_DOMAIN || undefined });
  }

  /**
   * Native apps (`x-aci-client: mobile`) keep the refresh token in the device keychain/keystore: it is returned in the
   * response body instead of a cookie and sent back in the body. No cookie is involved, so there is nothing to forge.
   */
  private isMobile(req: Request) {
    return req.headers['x-aci-client'] === 'mobile';
  }

  /** Browsers cannot add custom headers cross-site without a CORS preflight, so this blocks CSRF on cookie-auth endpoints. */
  private assertCsrfHeader(req: Request) {
    if (req.headers['x-aci-client'] !== 'web') {
      throw new ForbiddenException({ message: 'Missing client header', code: 'CSRF' });
    }
  }

  @Public()
  @Post('otp/request')
  @HttpCode(200)
  requestOtp(@Body() dto: RequestOtpDto, @ClientIp() ip: string, @Req() req: Request) {
    return this.otp.request({ ...dto, ip, userAgent: req.headers['user-agent'] });
  }

  @Public()
  @Post('otp/verify')
  @HttpCode(200)
  async verifyOtp(@Body() dto: VerifyOtpDto, @ClientIp() ip: string, @Req() req: Request, @Res({ passthrough: true }) res: Response) {
    const { user, isNewUser, audience } = await this.otp.verify({ ...dto, ip });
    const t = await this.tokens.createSession(user, audience, { ip, userAgent: req.headers['user-agent'], client: this.isMobile(req) ? 'APP' : 'WEB' });
    const body = { accessToken: t.accessToken, expiresIn: t.accessTokenExpiresIn, isNewUser, user: publicUser(user) };
    if (this.isMobile(req)) return { ...body, refreshToken: t.refreshToken, refreshTokenExpiresAt: t.refreshTokenExpiresAt };
    this.setRefreshCookie(res, t.refreshToken, t.refreshTokenExpiresAt);
    return body;
  }

  @Public()
  @Post('refresh')
  @HttpCode(200)
  async refresh(@Req() req: Request, @Body() dto: RefreshTokenDto, @ClientIp() ip: string, @Res({ passthrough: true }) res: Response) {
    if (this.isMobile(req)) {
      if (!dto.refreshToken) throw new UnauthorizedException({ message: 'Not logged in', code: 'SESSION_INVALID' });
      const t = await this.tokens.rotate(dto.refreshToken, { ip, userAgent: req.headers['user-agent'] });
      return { accessToken: t.accessToken, expiresIn: t.accessTokenExpiresIn, user: publicUser(t.user), refreshToken: t.refreshToken, refreshTokenExpiresAt: t.refreshTokenExpiresAt };
    }
    this.assertCsrfHeader(req);
    const token = readCookie(req, REFRESH_COOKIE);
    if (!token) throw new UnauthorizedException({ message: 'Not logged in', code: 'SESSION_INVALID' });
    try {
      const t = await this.tokens.rotate(token, { ip, userAgent: req.headers['user-agent'] });
      this.setRefreshCookie(res, t.refreshToken, t.refreshTokenExpiresAt);
      return { accessToken: t.accessToken, expiresIn: t.accessTokenExpiresIn, user: publicUser(t.user) };
    } catch (e) {
      this.clearRefreshCookie(res);
      throw e;
    }
  }

  @Public()
  @Post('logout')
  @HttpCode(204)
  async logout(@Req() req: Request, @Body() dto: RefreshTokenDto, @Res({ passthrough: true }) res: Response) {
    if (this.isMobile(req)) {
      if (dto.refreshToken) await this.tokens.revokeByToken(dto.refreshToken);
      return;
    }
    this.assertCsrfHeader(req);
    const token = readCookie(req, REFRESH_COOKIE);
    if (token) await this.tokens.revokeByToken(token);
    this.clearRefreshCookie(res);
  }

  /**
   * The signed-in athlete's profile photo, for the athlete card on the public homepage (an <img> pointing at the
   * athlete portal, which sends the portal's login cookie because both are the same site). Read only: the session is
   * not refreshed. No session, no photo or anything unexpected → 204, and the card keeps its trophy icon.
   */
  @Public()
  @Get('card-photo')
  async cardPhoto(@Req() req: Request, @Res() res: Response) {
    res.setHeader('Cache-Control', 'private, no-store');
    res.setHeader('Vary', 'Cookie');
    try {
      const token = readCookie(req, REFRESH_COOKIE);
      const userId = token ? await this.tokens.peek(token, 'student') : null;
      if (userId) {
        const a = await this.http.get<{ profilePhotoDocumentId: string | null }>('athlete', `/internal/athletes/by-user/${userId}`).catch(() => null);
        const docId = a?.profilePhotoDocumentId;
        if (docId) {
          const d = await this.http.get<{ ownerUserId: string | null; status: string; mimeType: string }>('document', `/internal/documents/${docId}`);
          if (d.ownerUserId === userId && d.status === 'AVAILABLE' && d.mimeType.startsWith('image/')) {
            const { url } = await this.http.get<{ url: string }>('document', `/internal/documents/${docId}/url`);
            return res.redirect(302, url);
          }
        }
      }
    } catch (e) {
      this.logger.warn(`Card photo not served: ${(e as Error).message}`);
    }
    return res.status(204).end();
  }

  @Get('me')
  async me(@CurrentUser() u: AuthUser) {
    return publicUser(await this.prisma.user.findUniqueOrThrow({ where: { id: u.id } }));
  }

  @Patch('me')
  async updateMe(@CurrentUser() u: AuthUser, @Body() dto: UpdateMeDto, @ClientIp() ip: string) {
    const before = await this.prisma.user.findUniqueOrThrow({ where: { id: u.id } });
    if (before.role === Role.ATHLETE) return publicUser(await this.prisma.user.update({ where: { id: u.id }, data: dto }));
    // A staff email is a way to log in. If the person holding the phone could add one, they would keep access after
    // that phone is signed out, so an admin sets it and the person then confirms it with a code.
    if (dto.email !== undefined && dto.email.trim().toLowerCase() !== before.email) {
      throw new ForbiddenException({ message: 'Ask an admin to change your email', code: 'EMAIL_BY_ADMIN' });
    }
    const user = await this.prisma.user.update({ where: { id: u.id }, data: { fullName: dto.fullName, preferredOtpChannel: dto.preferredOtpChannel } });
    await this.audit.log(u, { action: 'user.update_self', entityType: 'User', entityId: u.id, before: publicUser(before), after: publicUser(user), ip });
    return publicUser(user);
  }

  /** Staff: send a code to the email an admin has set on this account. */
  @Post('me/email/code')
  @HttpCode(200)
  emailCode(@CurrentUser() u: AuthUser, @ClientIp() ip: string, @Req() req: Request) {
    return this.otp.requestEmailConfirm(u.id, { ip, userAgent: req.headers['user-agent'] });
  }

  /** Staff: type that code. Only then can the email be used to log in. */
  @Post('me/email/confirm')
  @HttpCode(200)
  async confirmEmail(@CurrentUser() u: AuthUser, @Body() dto: ConfirmEmailDto, @ClientIp() ip: string) {
    const user = await this.otp.confirmEmail(u.id, { ...dto, ip });
    await this.audit.log(u, { action: 'user.email_confirmed', entityType: 'User', entityId: u.id, after: { email: user.email }, ip });
    return publicUser(user);
  }

  /** Log out every device. */
  @Post('me/sessions/revoke-all')
  @HttpCode(200)
  async revokeAll(@CurrentUser() u: AuthUser) {
    return { revoked: await this.tokens.revokeAllForUser(u.id, 'USER_REVOKED_ALL') };
  }

  @Public()
  @Get('.well-known/jwks.json')
  jwks() {
    return this.tokens.jwks();
  }

  /** Lets the admin frontend know which roles count as staff without hardcoding. */
  @Public()
  @Get('roles')
  roles() {
    return { staff: STAFF_ROLES, all: Object.values(Role) };
  }
}
