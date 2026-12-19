import type {} from '@fastify/cookie';
import {
  Body,
  Controller,
  Delete,
  Get,
  Header,
  HttpCode,
  HttpStatus,
  Param,
  Post,
  Query,
  Req,
  Res,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  ApiBadRequestResponse,
  ApiCreatedResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiServiceUnavailableResponse,
  ApiTags,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import type {
  BrowserLoginSessionResponse,
  CancelBrowserLoginResponse,
} from '@discord-utils/shared';
import type { FastifyReply, FastifyRequest } from 'fastify';
import { extractClientIp } from '../../common/http/client-ip';
import type { AppEnv } from '../../config/env.validation';
import { AuthService } from '../auth/auth.service';
import { BrowserLoginService } from './browser-login.service';
import { BrowserLoginInputDto, StartBrowserLoginDto } from './dto/browser-login.dto';

@ApiTags('Accounts')
@Controller('accounts/login-session')
export class BrowserLoginController {
  constructor(
    private readonly authService: AuthService,
    private readonly browserLoginService: BrowserLoginService,
    private readonly configService: ConfigService<AppEnv, true>,
  ) {}

  @Post()
  @Throttle({ default: { ttl: 60_000, limit: 6 } })
  @Header('Cache-Control', 'no-store, no-cache, must-revalidate, private')
  @Header('Pragma', 'no-cache')
  @ApiOperation({
    summary: 'Start an ephemeral Discord browser login session with email and password',
    description:
      'Opens an isolated headless Chromium session on discord.com/login, submits the provided credentials without ever storing or logging them, streams any CAPTCHA/2FA challenge for the user to solve, and encrypts the resulting session token at rest with AES-256-GCM.',
  })
  @ApiCreatedResponse({
    description: 'Login session completed immediately, requires interactive challenge, or failed',
  })
  @ApiBadRequestResponse({ description: 'Invalid email or password input' })
  @ApiUnauthorizedResponse({ description: 'Missing or invalid website session' })
  @ApiServiceUnavailableResponse({
    description: 'Embedded browser unavailable or concurrent session limit reached',
  })
  async startLoginSession(
    @Req() request: FastifyRequest,
    @Res({ passthrough: true }) reply: FastifyReply,
    @Body() body: StartBrowserLoginDto,
  ): Promise<BrowserLoginSessionResponse> {
    const abortController = new AbortController();
    const handleClientClose = () => {
      if (!reply.raw.writableEnded) {
        abortController.abort();
      }
    };
    reply.raw.on('close', handleClientClose);

    try {
      const { user } = await this.authenticateRequest(request);
      const acceptLanguage = request.headers['accept-language'];
      const locale =
        typeof acceptLanguage === 'string' && acceptLanguage.trim().length > 0
          ? acceptLanguage.split(',')[0]?.trim()
          : undefined;

      return await this.browserLoginService.startSession(user._id, body, {
        locale,
        signal: abortController.signal,
      });
    } finally {
      reply.raw.off('close', handleClientClose);
    }
  }

  @Get(':sessionId')
  @Throttle({ default: { ttl: 60_000, limit: 240 } })
  @Header('Cache-Control', 'no-store, no-cache, must-revalidate, private')
  @Header('Pragma', 'no-cache')
  @ApiOperation({
    summary: 'Poll status and optional live viewport frame for a Discord browser login session',
    description:
      'Returns the live session state and an optional JPEG frame while a CAPTCHA, 2FA, or email-verification challenge is active. Never returns credentials or raw Discord tokens.',
  })
  @ApiOkResponse({ description: 'Current browser login session status' })
  @ApiNotFoundResponse({
    description: 'Login session not found, expired, or owned by another user',
  })
  @ApiUnauthorizedResponse({ description: 'Missing or invalid website session' })
  async getLoginSessionStatus(
    @Req() request: FastifyRequest,
    @Param('sessionId') sessionId: string,
    @Query('includeFrame') includeFrame?: string,
  ): Promise<BrowserLoginSessionResponse> {
    const { user } = await this.authenticateRequest(request);
    return this.browserLoginService.getSessionStatus(sessionId, user._id, {
      includeFrame: includeFrame === 'true' || includeFrame === '1',
    });
  }

  @Post(':sessionId/input')
  @HttpCode(HttpStatus.OK)
  @Throttle({ default: { ttl: 60_000, limit: 240 } })
  @Header('Cache-Control', 'no-store, no-cache, must-revalidate, private')
  @Header('Pragma', 'no-cache')
  @ApiOperation({
    summary: 'Forward a user pointer or keyboard action to an active Discord challenge viewport',
    description:
      'Relays user clicks, scrolling, or typed 2FA codes directly to the ephemeral Discord page so the user can complete CAPTCHA or 2FA challenges themselves.',
  })
  @ApiOkResponse({ description: 'Updated session status and fresh viewport frame' })
  @ApiBadRequestResponse({ description: 'Invalid input action payload' })
  @ApiNotFoundResponse({
    description: 'Login session not found, expired, or owned by another user',
  })
  @ApiUnauthorizedResponse({ description: 'Missing or invalid website session' })
  async sendLoginSessionInput(
    @Req() request: FastifyRequest,
    @Param('sessionId') sessionId: string,
    @Body() body: BrowserLoginInputDto,
  ): Promise<BrowserLoginSessionResponse> {
    const { user } = await this.authenticateRequest(request);
    return this.browserLoginService.dispatchInput(sessionId, user._id, body);
  }

  @Delete(':sessionId')
  @Header('Cache-Control', 'no-store, no-cache, must-revalidate, private')
  @Header('Pragma', 'no-cache')
  @ApiOperation({
    summary: 'Cancel an active Discord browser login session',
    description:
      'Immediately closes the ephemeral Chromium browser context and frees all session resources.',
  })
  @ApiOkResponse({ description: 'Browser login session cancelled' })
  @ApiUnauthorizedResponse({ description: 'Missing or invalid website session' })
  async cancelLoginSession(
    @Req() request: FastifyRequest,
    @Param('sessionId') sessionId: string,
  ): Promise<CancelBrowserLoginResponse> {
    const { user } = await this.authenticateRequest(request);
    return this.browserLoginService.cancelSession(sessionId, user._id);
  }

  private authenticateRequest(request: FastifyRequest) {
    const sessionCookieName = this.configService.get('SESSION_COOKIE_NAME', { infer: true });
    const rawToken = request.cookies?.[sessionCookieName];
    const clientIp = extractClientIp(request);
    return this.authService.resolveAuthenticatedContext(rawToken, clientIp);
  }
}
