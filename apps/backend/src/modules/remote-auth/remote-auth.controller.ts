import type {} from '@fastify/cookie';
import { Controller, Delete, Get, Param, Post, Req, Res } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  ApiCreatedResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiServiceUnavailableResponse,
  ApiTags,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import type { CancelRemoteAuthResponse, RemoteAuthSessionResponse } from '@discord-utils/shared';
import type { FastifyReply, FastifyRequest } from 'fastify';
import { extractClientIp } from '../../common/http/client-ip';
import type { AppEnv } from '../../config/env.validation';
import { AuthService } from '../auth/auth.service';
import { RemoteAuthService } from './remote-auth.service';

@ApiTags('Accounts')
@Controller('accounts/qr')
export class RemoteAuthController {
  constructor(
    private readonly authService: AuthService,
    private readonly remoteAuthService: RemoteAuthService,
    private readonly configService: ConfigService<AppEnv, true>,
  ) {}

  @Post()
  @Throttle({ default: { ttl: 60_000, limit: 8 } })
  @ApiOperation({
    summary: 'Start a Discord Remote Auth v2 QR code session to link an account',
    description:
      'Opens an ephemeral WebSocket to Discord Remote Auth v2, performs the RSA-2048 nonce handshake, and returns the extracted https://discord.com/ra/<fingerprint> URL for QR rendering.',
  })
  @ApiCreatedResponse({ description: 'QR session initialized with scannable Discord link' })
  @ApiUnauthorizedResponse({ description: 'Missing or invalid website session' })
  @ApiServiceUnavailableResponse({
    description: 'Discord Remote Auth gateway unreachable or server session cap reached',
  })
  async startQrSession(
    @Req() request: FastifyRequest,
    @Res({ passthrough: true }) reply: FastifyReply,
  ): Promise<RemoteAuthSessionResponse> {
    const abortController = new AbortController();
    const handleClientClose = () => {
      if (!reply.raw.writableEnded) {
        abortController.abort();
      }
    };
    reply.raw.on('close', handleClientClose);

    try {
      const { user } = await this.authenticateRequest(request);
      return await this.remoteAuthService.startAccountSession(user._id, abortController.signal);
    } finally {
      reply.raw.off('close', handleClientClose);
    }
  }

  @Get(':sessionId')
  @Throttle({ default: { ttl: 60_000, limit: 120 } })
  @ApiOperation({
    summary: 'Poll the current status of a QR code account-linking session',
    description:
      'Returns the live session state (ready, scanned with Discord profile preview, exchanging, completed with connected account metadata, cancelled, expired, or failed). Never returns raw Discord tokens.',
  })
  @ApiOkResponse({ description: 'Current QR session state' })
  @ApiNotFoundResponse({ description: 'QR session not found, expired, or owned by another user' })
  @ApiUnauthorizedResponse({ description: 'Missing or invalid website session' })
  async getQrSessionStatus(
    @Req() request: FastifyRequest,
    @Param('sessionId') sessionId: string,
  ): Promise<RemoteAuthSessionResponse> {
    const { user } = await this.authenticateRequest(request);
    return this.remoteAuthService.getAccountSessionStatus(sessionId, user._id);
  }

  @Delete(':sessionId')
  @ApiOperation({
    summary: 'Cancel an active QR code account-linking session',
    description:
      'Immediately closes the upstream Discord Remote Auth WebSocket, wipes the ephemeral RSA private key, and frees session resources.',
  })
  @ApiOkResponse({ description: 'QR session cancelled' })
  @ApiUnauthorizedResponse({ description: 'Missing or invalid website session' })
  async cancelQrSession(
    @Req() request: FastifyRequest,
    @Param('sessionId') sessionId: string,
  ): Promise<CancelRemoteAuthResponse> {
    const { user } = await this.authenticateRequest(request);
    return this.remoteAuthService.cancelAccountSession(sessionId, user._id);
  }

  private authenticateRequest(request: FastifyRequest) {
    const sessionCookieName = this.configService.get('SESSION_COOKIE_NAME', { infer: true });
    const rawToken = request.cookies?.[sessionCookieName];
    const clientIp = extractClientIp(request);
    return this.authService.resolveAuthenticatedContext(rawToken, clientIp);
  }
}
