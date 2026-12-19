import type {} from '@fastify/cookie';
import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Post,
  Put,
  Query,
  Req,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  ApiBadRequestResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiQuery,
  ApiServiceUnavailableResponse,
  ApiTags,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import type { CustomRpcResponse } from '@discord-utils/shared';
import type { FastifyRequest } from 'fastify';
import { extractClientIp } from '../../common/http/client-ip';
import type { AppEnv } from '../../config/env.validation';
import { AuthService } from '../auth/auth.service';
import { CustomRpcService } from './custom-rpc.service';
import { StartCustomRpcDto, UpsertCustomRpcDto } from './dto/upsert-custom-rpc.dto';

@ApiTags('Custom RPC')
@Controller('custom-rpc')
export class CustomRpcController {
  constructor(
    private readonly authService: AuthService,
    private readonly customRpcService: CustomRpcService,
    private readonly configService: ConfigService<AppEnv, true>,
  ) {}

  @Get()
  @Throttle({ default: { ttl: 60_000, limit: 60 } })
  @ApiOperation({
    summary: 'Get saved Custom RPC configuration and live Gateway status',
    description:
      'Returns the saved Custom RPC presence configuration and active Discord Gateway WebSocket status for the active (or specified) connected account.',
  })
  @ApiQuery({
    name: 'accountId',
    required: false,
    description: 'Optional connected account ID to query instead of the active account.',
  })
  @ApiOkResponse({ description: 'Custom RPC configuration and runtime status' })
  @ApiBadRequestResponse({ description: 'Invalid connected account identifier' })
  @ApiNotFoundResponse({ description: 'Specified connected account was not found' })
  @ApiUnauthorizedResponse({ description: 'Invalid or expired session' })
  async getCustomRpc(
    @Req() request: FastifyRequest,
    @Query('accountId') accountId?: string,
  ): Promise<CustomRpcResponse> {
    const sessionCookieName = this.configService.get('SESSION_COOKIE_NAME', { infer: true });
    const rawToken = request.cookies?.[sessionCookieName];
    const clientIp = extractClientIp(request);

    const { user } = await this.authService.resolveAuthenticatedContext(rawToken, clientIp);
    return this.customRpcService.getForOwner(user._id, accountId);
  }

  @Put()
  @Throttle({ default: { ttl: 60_000, limit: 30 } })
  @ApiOperation({
    summary: 'Save or update Custom RPC configuration',
    description:
      'Persists the Custom RPC presence configuration for the active (or specified) connected account and immediately pushes an OP 3 Presence Update if the Gateway session is active.',
  })
  @ApiQuery({
    name: 'accountId',
    required: false,
    description: 'Optional connected account ID to configure instead of the active account.',
  })
  @ApiOkResponse({ description: 'Updated Custom RPC configuration and runtime status' })
  @ApiBadRequestResponse({ description: 'Invalid Custom RPC configuration payload' })
  @ApiNotFoundResponse({ description: 'Connected account was not found' })
  @ApiUnauthorizedResponse({ description: 'Invalid or expired session' })
  async upsertCustomRpc(
    @Req() request: FastifyRequest,
    @Body() body: UpsertCustomRpcDto,
    @Query('accountId') accountId?: string,
  ): Promise<CustomRpcResponse> {
    const sessionCookieName = this.configService.get('SESSION_COOKIE_NAME', { infer: true });
    const rawToken = request.cookies?.[sessionCookieName];
    const clientIp = extractClientIp(request);

    const { user } = await this.authService.resolveAuthenticatedContext(rawToken, clientIp);
    return this.customRpcService.upsertConfig(user._id, body, accountId);
  }

  @Post('start')
  @HttpCode(HttpStatus.OK)
  @Throttle({ default: { ttl: 60_000, limit: 15 } })
  @ApiOperation({
    summary: 'Start broadcasting Custom RPC on Discord Gateway',
    description:
      'Connects to the Discord Gateway WebSocket using the connected account token and broadcasts the configured Rich Presence (optionally saving a new configuration in the same request).',
  })
  @ApiQuery({
    name: 'accountId',
    required: false,
    description: 'Optional connected account ID to start Custom RPC for.',
  })
  @ApiOkResponse({ description: 'Custom RPC started and Gateway session state returned' })
  @ApiBadRequestResponse({
    description: 'No saved Custom RPC configuration exists or payload is invalid',
  })
  @ApiNotFoundResponse({ description: 'Connected account was not found' })
  @ApiServiceUnavailableResponse({ description: 'Max concurrent Gateway sessions reached' })
  @ApiUnauthorizedResponse({ description: 'Invalid or expired session' })
  async startCustomRpc(
    @Req() request: FastifyRequest,
    @Query('accountId') accountId?: string,
    @Body() body?: StartCustomRpcDto,
  ): Promise<CustomRpcResponse> {
    const sessionCookieName = this.configService.get('SESSION_COOKIE_NAME', { infer: true });
    const rawToken = request.cookies?.[sessionCookieName];
    const clientIp = extractClientIp(request);

    const { user } = await this.authService.resolveAuthenticatedContext(rawToken, clientIp);
    const hasBody = body !== undefined && Object.keys(body).length > 0;
    return this.customRpcService.startRpc(user._id, accountId, hasBody ? body : undefined);
  }

  @Post('stop')
  @HttpCode(HttpStatus.OK)
  @Throttle({ default: { ttl: 60_000, limit: 20 } })
  @ApiOperation({
    summary: 'Stop broadcasting Custom RPC',
    description:
      'Clears the Rich Presence on Discord and closes the active Gateway WebSocket connection for the connected account.',
  })
  @ApiQuery({
    name: 'accountId',
    required: false,
    description: 'Optional connected account ID to stop Custom RPC for.',
  })
  @ApiOkResponse({ description: 'Custom RPC stopped and Gateway session disconnected' })
  @ApiBadRequestResponse({ description: 'Invalid connected account identifier' })
  @ApiNotFoundResponse({ description: 'Connected account was not found' })
  @ApiUnauthorizedResponse({ description: 'Invalid or expired session' })
  async stopCustomRpc(
    @Req() request: FastifyRequest,
    @Query('accountId') accountId?: string,
  ): Promise<CustomRpcResponse> {
    const sessionCookieName = this.configService.get('SESSION_COOKIE_NAME', { infer: true });
    const rawToken = request.cookies?.[sessionCookieName];
    const clientIp = extractClientIp(request);

    const { user } = await this.authService.resolveAuthenticatedContext(rawToken, clientIp);
    return this.customRpcService.stopRpc(user._id, accountId);
  }

  @Delete()
  @Throttle({ default: { ttl: 60_000, limit: 20 } })
  @ApiOperation({
    summary: 'Delete saved Custom RPC configuration',
    description:
      'Stops any active Gateway connection and removes the saved Custom RPC configuration for the connected account.',
  })
  @ApiQuery({
    name: 'accountId',
    required: false,
    description: 'Optional connected account ID to delete Custom RPC config for.',
  })
  @ApiOkResponse({ description: 'Custom RPC configuration deleted' })
  @ApiBadRequestResponse({ description: 'Invalid connected account identifier' })
  @ApiNotFoundResponse({ description: 'Connected account was not found' })
  @ApiUnauthorizedResponse({ description: 'Invalid or expired session' })
  async deleteCustomRpc(
    @Req() request: FastifyRequest,
    @Query('accountId') accountId?: string,
  ): Promise<CustomRpcResponse> {
    const sessionCookieName = this.configService.get('SESSION_COOKIE_NAME', { infer: true });
    const rawToken = request.cookies?.[sessionCookieName];
    const clientIp = extractClientIp(request);

    const { user } = await this.authService.resolveAuthenticatedContext(rawToken, clientIp);
    return this.customRpcService.deleteForOwner(user._id, accountId);
  }
}
