import type {} from '@fastify/cookie';
import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  Get,
  Header,
  Param,
  Put,
  Query,
  Req,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  ApiBadRequestResponse,
  ApiConflictResponse,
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
  type SavedBotResponse,
  type UserLookupResponse,
} from '@discord-utils/shared';
import type { FastifyRequest } from 'fastify';
import { extractClientIp } from '../../common/http/client-ip';
import type { AppEnv } from '../../config/env.validation';
import { AuthService } from '../auth/auth.service';
import { SaveBotTokenDto } from './dto/save-bot-token.dto';
import { LookupBotTokenService } from './lookup-bot-token.service';
import { LookupService } from './lookup.service';

@ApiTags('Lookup')
@Controller('lookup')
export class LookupController {
  constructor(
    private readonly authService: AuthService,
    private readonly lookupService: LookupService,
    private readonly botTokenService: LookupBotTokenService,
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

  @Get('bot-token')
  @Header('Cache-Control', 'no-store')
  @ApiOperation({
    summary: 'Show which bot is saved for Basic lookups',
    description: 'Returns the bot name and avatar only. The token itself is never returned.',
  })
  @ApiOkResponse({ description: 'Saved bot, or null' })
  @ApiUnauthorizedResponse({ description: 'Invalid session' })
  async getBotToken(@Req() request: FastifyRequest): Promise<SavedBotResponse> {
    const { user } = await this.authenticate(request);
    return this.botTokenService.getSavedBot(user._id);
  }

  @Put('bot-token')
  @Header('Cache-Control', 'no-store')
  @Throttle({ default: { ttl: 60_000, limit: 10 } })
  @ApiOperation({
    summary: 'Save or replace your bot token for Basic lookups',
    description:
      'Checks the token with Discord, then stores it encrypted with AES-256-GCM. One bot token per signed-in user. It is never logged or returned.',
  })
  @ApiOkResponse({ description: 'Saved bot' })
  @ApiBadRequestResponse({ description: 'Malformed or rejected bot token' })
  @ApiTooManyRequestsResponse({ description: 'Rate limited' })
  @ApiUnauthorizedResponse({ description: 'Invalid session' })
  async saveBotToken(
    @Req() request: FastifyRequest,
    @Body() body: SaveBotTokenDto,
  ): Promise<SavedBotResponse> {
    const { user } = await this.authenticate(request);
    return this.botTokenService.save(user._id, body.botToken);
  }

  @Delete('bot-token')
  @ApiOperation({ summary: 'Delete your saved bot token' })
  @ApiOkResponse({ description: 'Bot token deleted' })
  @ApiUnauthorizedResponse({ description: 'Invalid session' })
  async removeBotToken(@Req() request: FastifyRequest): Promise<SavedBotResponse> {
    const { user } = await this.authenticate(request);
    return this.botTokenService.remove(user._id);
  }

  @Get('users/:id/basic')
  @Throttle({ default: { ttl: 60_000, limit: 20 } })
  @ApiOperation({
    summary: 'Look up a Discord user with your saved bot token',
    description: 'Returns the public user object. The server bot token is never used here.',
  })
  @ApiParam({ name: 'id', example: '175928847299117063' })
  @ApiOkResponse({ description: 'User lookup result' })
  @ApiBadRequestResponse({ description: 'Invalid user ID' })
  @ApiNotFoundResponse({ description: 'Unknown user, or no saved bot token' })
  @ApiConflictResponse({ description: 'Saved bot token no longer works' })
  @ApiTooManyRequestsResponse({ description: 'Rate limited' })
  @ApiUnauthorizedResponse({ description: 'Invalid session' })
  async lookupBasicUser(
    @Req() request: FastifyRequest,
    @Param('id') id: string,
  ): Promise<UserLookupResponse> {
    const userId = this.parseUserId(id);
    const { user } = await this.authenticate(request);
    return this.lookupService.lookupBasicUser(user._id, userId);
  }

  @Get('users/:id')
  @Throttle({ default: { ttl: 60_000, limit: 20 } })
  @ApiOperation({
    summary: 'Look up a full Discord profile',
    description:
      'Uses the signed-in owner’s connected account to read the full profile, including every profile badge.',
  })
  @ApiParam({ name: 'id', example: '175928847299117063' })
  @ApiQuery({
    name: 'accountId',
    required: false,
    description: 'Connected account to read the profile with. Defaults to the active account.',
  })
  @ApiOkResponse({ description: 'User lookup result' })
  @ApiBadRequestResponse({ description: 'Invalid user ID' })
  @ApiNotFoundResponse({ description: 'Unknown user, or no connected account' })
  @ApiServiceUnavailableResponse({ description: 'Account token invalid' })
  @ApiTooManyRequestsResponse({ description: 'Rate limited' })
  @ApiUnauthorizedResponse({ description: 'Invalid session' })
  async lookupUser(
    @Req() request: FastifyRequest,
    @Param('id') id: string,
    @Query('accountId') accountId?: string,
  ): Promise<UserLookupResponse> {
    const userId = this.parseUserId(id);
    const { user } = await this.authenticate(request);
    return this.lookupService.lookupAdvancedUser(user._id, userId, accountId);
  }

  private parseUserId(id: string): string {
    const parsed = SnowflakeIdSchema.safeParse(id);
    if (!parsed.success) throw new BadRequestException('Enter a valid Discord user ID.');
    return parsed.data;
  }

  private authenticate(request: FastifyRequest) {
    const sessionCookieName = this.configService.get('SESSION_COOKIE_NAME', { infer: true });
    return this.authService.resolveAuthenticatedContext(
      request.cookies?.[sessionCookieName],
      extractClientIp(request),
    );
  }
}
