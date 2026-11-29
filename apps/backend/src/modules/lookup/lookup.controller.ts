import type {} from '@fastify/cookie';
import { BadRequestException, Controller, Get, Param, Query, Req } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  ApiBadRequestResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiParam,
  ApiQuery,
  ApiServiceUnavailableResponse,
  ApiTags,
  ApiTooManyRequestsResponse,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import {
  SnowflakeIdSchema,
  UserLookupModeSchema,
  type UserLookupResponse,
} from '@discord-utils/shared';
import type { FastifyRequest } from 'fastify';
import { extractClientIp } from '../../common/http/client-ip';
import type { AppEnv } from '../../config/env.validation';
import { AuthService } from '../auth/auth.service';
import { LookupService } from './lookup.service';

@ApiTags('Lookup')
@Controller('lookup')
export class LookupController {
  constructor(
    private readonly authService: AuthService,
    private readonly lookupService: LookupService,
    private readonly configService: ConfigService<AppEnv, true>,
  ) {}

  @Get('showcase')
  @Throttle({ default: { ttl: 60_000, limit: 30 } })
  @ApiOperation({
    summary: 'Public profile shown on the landing page',
    description:
      'Returns the Basic lookup of the account configured in SHOWCASE_USER_ID. No session needed; uses the server bot token and the shared 60-second cache.',
  })
  @ApiOkResponse({ description: 'User lookup result for the showcase account' })
  @ApiServiceUnavailableResponse({ description: 'Bot token missing' })
  async showcase(): Promise<UserLookupResponse> {
    return this.lookupService.lookupPublicUser(
      this.configService.get('SHOWCASE_USER_ID', { infer: true }),
    );
  }

  @Get('users/:id')
  @Throttle({ default: { ttl: 60_000, limit: 20 } })
  @ApiOperation({
    summary: 'Look up a Discord user by ID',
    description:
      'Basic mode uses the server bot token and returns the public user object. Advanced mode uses the signed-in owner’s connected account to read the full profile, including every profile badge.',
  })
  @ApiParam({ name: 'id', example: '175928847299117063' })
  @ApiQuery({ name: 'mode', required: false, enum: ['basic', 'advanced'] })
  @ApiQuery({
    name: 'accountId',
    required: false,
    description: 'Connected account used for Advanced mode. Defaults to the active account.',
  })
  @ApiOkResponse({ description: 'User lookup result' })
  @ApiBadRequestResponse({ description: 'Invalid user ID or mode' })
  @ApiNotFoundResponse({ description: 'Unknown user, or no connected account for Advanced mode' })
  @ApiServiceUnavailableResponse({ description: 'Bot token missing or account token invalid' })
  @ApiTooManyRequestsResponse({ description: 'Rate limited' })
  @ApiUnauthorizedResponse({ description: 'Invalid session' })
  async lookupUser(
    @Req() request: FastifyRequest,
    @Param('id') id: string,
    @Query('mode') modeParam?: string,
    @Query('accountId') accountId?: string,
  ): Promise<UserLookupResponse> {
    const parsedId = SnowflakeIdSchema.safeParse(id);
    if (!parsedId.success) throw new BadRequestException('Enter a valid Discord user ID.');
    const mode = UserLookupModeSchema.safeParse(modeParam ?? 'basic');
    if (!mode.success) throw new BadRequestException('Mode must be basic or advanced.');

    const sessionCookieName = this.configService.get('SESSION_COOKIE_NAME', { infer: true });
    const { user } = await this.authService.resolveAuthenticatedContext(
      request.cookies?.[sessionCookieName],
      extractClientIp(request),
    );
    return this.lookupService.lookupUser(user._id, parsedId.data, mode.data, accountId);
  }
}
