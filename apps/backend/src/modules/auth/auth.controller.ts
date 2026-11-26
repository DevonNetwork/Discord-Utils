import type {} from '@fastify/cookie';
import {
  Body,
  Controller,
  Delete,
  Get,
  Header,
  HttpCode,
  HttpStatus,
  Logger,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
  Req,
  Res,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  ApiBadRequestResponse,
  ApiFoundResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import {
  DEFAULT_LANGUAGE,
  type AccountSessionsResponse,
  type AuthErrorCode,
  type AuthMeResponse,
  type LogoutResponse,
  type RevokeSessionsResponse,
  type UpdateLanguagePreferenceResponse,
} from '@discord-utils/shared';
import type { FastifyReply, FastifyRequest } from 'fastify';
import { extractClientIp } from '../../common/http/client-ip';
import type { AppEnv } from '../../config/env.validation';
import { AuthService } from './auth.service';
import { UpdateLanguagePreferenceDto } from './dto/update-language-preference.dto';

const OAUTH_STATE_COOKIE_NAME = 'du_oauth_state';
const OAUTH_STATE_TTL_SECONDS = 600;

@ApiTags('Auth')
@Controller('auth')
export class AuthController {
  private readonly logger = new Logger(AuthController.name);

  constructor(
    private readonly authService: AuthService,
    private readonly configService: ConfigService<AppEnv, true>,
  ) {}

  @Get('discord')
  @Throttle({ default: { ttl: 60_000, limit: 20 } })
  @ApiOperation({
    summary: 'Initiate Discord OAuth2 sign-in',
    description:
      'Sets a CSRF state cookie and redirects the browser to Discord OAuth2 authorization.',
  })
  @ApiFoundResponse({ description: 'Redirects to Discord OAuth2 authorization screen' })
  startDiscordLogin(@Res() reply: FastifyReply): FastifyReply {
    if (!this.authService.isDiscordOAuthConfigured()) {
      return reply.redirect(this.buildLoginErrorUrl('oauth_not_configured'), HttpStatus.FOUND);
    }

    const { state, authorizeUrl } = this.authService.createAuthorizationRequest();

    reply.setCookie(OAUTH_STATE_COOKIE_NAME, state, {
      httpOnly: true,
      sameSite: 'lax',
      secure: this.isSecureCookie(),
      path: '/',
      maxAge: OAUTH_STATE_TTL_SECONDS,
    });

    return reply.redirect(authorizeUrl, HttpStatus.FOUND);
  }

  @Get('discord/callback')
  @Throttle({ default: { ttl: 60_000, limit: 20 } })
  @ApiOperation({
    summary: 'Handle Discord OAuth2 callback',
    description:
      'Verifies OAuth state, exchanges the authorization code for Discord tokens, persists user/oauth/session records in MongoDB, sets an HTTP-only session cookie, and redirects to the dashboard.',
  })
  @ApiFoundResponse({ description: 'Redirects to the frontend dashboard or login error state' })
  async handleDiscordCallback(
    @Query('code') code: string | undefined,
    @Query('state') state: string | undefined,
    @Query('error') oauthError: string | undefined,
    @Req() request: FastifyRequest,
    @Res() reply: FastifyReply,
  ): Promise<FastifyReply> {
    const expectedState = request.cookies?.[OAUTH_STATE_COOKIE_NAME];

    reply.clearCookie(OAUTH_STATE_COOKIE_NAME, {
      httpOnly: true,
      sameSite: 'lax',
      secure: this.isSecureCookie(),
      path: '/',
    });

    if (oauthError) {
      const errorCode: AuthErrorCode =
        oauthError === 'access_denied' ? 'access_denied' : 'oauth_failed';
      return reply.redirect(this.buildLoginErrorUrl(errorCode), HttpStatus.FOUND);
    }

    if (!code || !this.authService.verifyOAuthState(expectedState, state)) {
      return reply.redirect(this.buildLoginErrorUrl('invalid_state'), HttpStatus.FOUND);
    }

    try {
      const result = await this.authService.completeDiscordCallback(code, {
        ipAddress: extractClientIp(request),
        userAgent: this.extractUserAgent(request),
      });

      const sessionCookieName = this.configService.get('SESSION_COOKIE_NAME', { infer: true });
      const sessionTtlMs = this.configService.get('SESSION_TTL_MS', { infer: true });

      reply.setCookie(sessionCookieName, result.rawToken, {
        httpOnly: true,
        sameSite: 'lax',
        secure: this.isSecureCookie(),
        path: '/',
        maxAge: Math.floor(sessionTtlMs / 1000),
      });

      const frontendUrl = this.configService.get('FRONTEND_URL', { infer: true });
      const preferredLanguage = result.auth.user?.preferredLanguage ?? null;
      const localePrefix =
        preferredLanguage && preferredLanguage !== DEFAULT_LANGUAGE ? `/${preferredLanguage}` : '';
      return reply.redirect(`${frontendUrl}${localePrefix}/dashboard`, HttpStatus.FOUND);
    } catch (error: unknown) {
      const reason = error instanceof Error ? error.message : 'Unknown OAuth callback error';
      this.logger.warn(`Discord OAuth callback failed: ${reason}`);
      return reply.redirect(this.buildLoginErrorUrl('oauth_failed'), HttpStatus.FOUND);
    }
  }

  @Get('me')
  @Header('Cache-Control', 'no-store, private')
  @ApiOperation({
    summary: 'Get the currently signed-in user and active session',
    description:
      'Validates the HTTP-only session cookie against MongoDB, refreshes stale Discord profile metadata (including avatar and banner hashes) using stored OAuth tokens, updates lastActiveAt, and returns the user profile. Pass refresh=true to bypass the normal sync TTL when an avatar or banner asset fails to load.',
  })
  @ApiOkResponse({ description: 'Authenticated user and active session summary' })
  @ApiUnauthorizedResponse({ description: 'Missing, logged out, or expired session' })
  async getCurrentUser(
    @Req() request: FastifyRequest,
    @Res({ passthrough: true }) reply: FastifyReply,
    @Query('refresh') refresh?: string,
  ): Promise<AuthMeResponse> {
    const sessionCookieName = this.configService.get('SESSION_COOKIE_NAME', { infer: true });
    const rawToken = request.cookies?.[sessionCookieName];
    const forceRefresh = refresh === 'true' || refresh === '1';

    try {
      const clientIp = extractClientIp(request);
      return await (forceRefresh
        ? this.authService.getAuthenticatedProfile(rawToken, clientIp, { forceRefresh: true })
        : this.authService.getAuthenticatedProfile(rawToken, clientIp));
    } catch (error: unknown) {
      if (error instanceof UnauthorizedException && rawToken) {
        this.clearSessionCookie(reply);
      }
      throw error;
    }
  }

  @Patch('language')
  @Header('Cache-Control', 'no-store, private')
  @ApiOperation({
    summary: 'Save preferred website language for the signed-in user',
    description:
      'Persists the chosen UI language (en or ar) on the authenticated user record in MongoDB.',
  })
  @ApiOkResponse({ description: 'Preferred language updated' })
  @ApiUnauthorizedResponse({ description: 'Missing, logged out, or expired session' })
  async updateLanguagePreference(
    @Body() body: UpdateLanguagePreferenceDto,
    @Req() request: FastifyRequest,
    @Res({ passthrough: true }) reply: FastifyReply,
  ): Promise<UpdateLanguagePreferenceResponse> {
    const sessionCookieName = this.configService.get('SESSION_COOKIE_NAME', { infer: true });
    const rawToken = request.cookies?.[sessionCookieName];

    try {
      return await this.authService.updatePreferredLanguage(
        rawToken,
        extractClientIp(request),
        body.language,
      );
    } catch (error: unknown) {
      if (error instanceof UnauthorizedException && rawToken) {
        this.clearSessionCookie(reply);
      }
      throw error;
    }
  }

  @Get('sessions')
  @Throttle({ default: { ttl: 60_000, limit: 30 } })
  @Header('Cache-Control', 'no-store, private')
  @ApiOperation({
    summary: 'List open sessions for the signed-in account',
    description:
      'Returns every unexpired active session owned by the signed-in user with its sign-in IP, last seen IP, raw User-Agent, parsed device, and activity timestamps. The session making the request is flagged with isCurrent.',
  })
  @ApiOkResponse({ description: 'Open sessions, most recently active first' })
  @ApiUnauthorizedResponse({ description: 'Missing, logged out, or expired session' })
  async listSessions(
    @Req() request: FastifyRequest,
    @Res({ passthrough: true }) reply: FastifyReply,
  ): Promise<AccountSessionsResponse> {
    return this.withSessionCookie(request, reply, (rawToken, clientIp) =>
      this.authService.listSessions(rawToken, clientIp),
    );
  }

  @Delete('sessions/:sessionId')
  @Throttle({ default: { ttl: 60_000, limit: 20 } })
  @Header('Cache-Control', 'no-store, private')
  @ApiOperation({
    summary: 'Sign out one of your other sessions',
    description:
      'Marks another session owned by the signed-in user as revoked (isActive=false, status=revoked) without deleting it. The current session must use POST /auth/logout instead.',
  })
  @ApiOkResponse({ description: 'Session revoked' })
  @ApiBadRequestResponse({ description: 'Invalid session ID, or the ID is the current session' })
  @ApiNotFoundResponse({ description: 'Session not found, not owned, or already ended' })
  @ApiUnauthorizedResponse({ description: 'Missing, logged out, or expired session' })
  async revokeSession(
    @Param('sessionId', new ParseUUIDPipe()) sessionId: string,
    @Req() request: FastifyRequest,
    @Res({ passthrough: true }) reply: FastifyReply,
  ): Promise<RevokeSessionsResponse> {
    return this.withSessionCookie(request, reply, (rawToken, clientIp) =>
      this.authService.revokeSession(rawToken, clientIp, sessionId),
    );
  }

  @Post('sessions/revoke-others')
  @HttpCode(HttpStatus.OK)
  @Throttle({ default: { ttl: 60_000, limit: 10 } })
  @Header('Cache-Control', 'no-store, private')
  @ApiOperation({
    summary: 'Sign out every other session',
    description:
      'Revokes all active sessions owned by the signed-in user except the one making the request.',
  })
  @ApiOkResponse({ description: 'Number of sessions revoked' })
  @ApiUnauthorizedResponse({ description: 'Missing, logged out, or expired session' })
  async revokeOtherSessions(
    @Req() request: FastifyRequest,
    @Res({ passthrough: true }) reply: FastifyReply,
  ): Promise<RevokeSessionsResponse> {
    return this.withSessionCookie(request, reply, (rawToken, clientIp) =>
      this.authService.revokeOtherSessions(rawToken, clientIp),
    );
  }

  @Post('logout')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Sign out of the current session',
    description:
      'Marks the session document as inactive (isActive=false, status=logged_out) in MongoDB without deleting it and clears the session cookie.',
  })
  @ApiOkResponse({ description: 'Session marked as logged out and cookie cleared' })
  async logout(
    @Req() request: FastifyRequest,
    @Res({ passthrough: true }) reply: FastifyReply,
  ): Promise<LogoutResponse> {
    const sessionCookieName = this.configService.get('SESSION_COOKIE_NAME', { infer: true });
    const rawToken = request.cookies?.[sessionCookieName];

    const result = await this.authService.logout(rawToken, extractClientIp(request));
    this.clearSessionCookie(reply);

    return result;
  }

  private async withSessionCookie<T>(
    request: FastifyRequest,
    reply: FastifyReply,
    action: (rawToken: string | undefined, clientIp: string | null) => Promise<T>,
  ): Promise<T> {
    const sessionCookieName = this.configService.get('SESSION_COOKIE_NAME', { infer: true });
    const rawToken = request.cookies?.[sessionCookieName];

    try {
      return await action(rawToken, extractClientIp(request));
    } catch (error: unknown) {
      if (error instanceof UnauthorizedException && rawToken) {
        this.clearSessionCookie(reply);
      }
      throw error;
    }
  }

  private clearSessionCookie(reply: FastifyReply): void {
    const sessionCookieName = this.configService.get('SESSION_COOKIE_NAME', { infer: true });
    reply.clearCookie(sessionCookieName, {
      httpOnly: true,
      sameSite: 'lax',
      secure: this.isSecureCookie(),
      path: '/',
    });
  }

  private isSecureCookie(): boolean {
    return this.configService.get('NODE_ENV', { infer: true }) === 'production';
  }

  private buildLoginErrorUrl(errorCode: AuthErrorCode): string {
    const frontendUrl = this.configService.get('FRONTEND_URL', { infer: true });
    return `${frontendUrl}/login?error=${encodeURIComponent(errorCode)}`;
  }

  private extractUserAgent(request: FastifyRequest): string | null {
    const header = request.headers['user-agent'];
    if (typeof header !== 'string') {
      return null;
    }
    const trimmed = header.trim();
    return trimmed.length > 0 ? trimmed.slice(0, 512) : null;
  }
}
