import type {} from '@fastify/cookie';
import {
  BadRequestException,
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Post,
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
  ApiTags,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { SyncBadgesRequestSchema, type UserBadgesResponse } from '@discord-utils/shared';
import type { FastifyRequest } from 'fastify';
import { extractClientIp } from '../../common/http/client-ip';
import type { AppEnv } from '../../config/env.validation';
import { AuthService } from '../auth/auth.service';
import { BadgesService } from './badges.service';
import { SyncBadgesDto } from './dto/sync-badges.dto';

@ApiTags('Badges')
@Controller('badges')
export class BadgesController {
  constructor(
    private readonly authService: AuthService,
    private readonly badgesService: BadgesService,
    private readonly configService: ConfigService<AppEnv, true>,
  ) {}

  @Get()
  @Throttle({ default: { ttl: 60_000, limit: 30 } })
  @ApiOperation({
    summary: 'Fetch badge catalog, quest-level unlocks, and live Discord badges',
  })
  @ApiQuery({
    name: 'accountId',
    required: false,
    description: 'Optional connected account ID instead of the active account.',
  })
  @ApiQuery({
    name: 'includeDiscord',
    required: false,
    description:
      'Set to "false" in Local Mode to skip server-side Discord badge lookups and only return MongoDB quest progress.',
  })
  @ApiQuery({
    name: 'target',
    required: false,
    description:
      'Set to "self" to fetch live Discord badges for the signed-in owner Discord ID instead of the active connected account.',
  })
  @ApiOkResponse({
    description: 'Badge catalog, unlocks, quest level progress, and Discord badges',
  })
  @ApiUnauthorizedResponse({ description: 'Invalid session' })
  async getBadges(
    @Req() request: FastifyRequest,
    @Query('accountId') accountId?: string,
    @Query('includeDiscord') includeDiscordParam?: string,
    @Query('target') targetParam?: string,
  ): Promise<UserBadgesResponse> {
    const { user } = await this.resolveUser(request);
    const includeDiscord = includeDiscordParam?.toLowerCase() !== 'false';
    const targetDiscordId = targetParam?.toLowerCase() === 'self' ? user.discordId : undefined;
    return this.badgesService.getBadgesForOwner(user._id, accountId, {
      includeDiscord,
      targetDiscordId,
    });
  }

  @Post('sync')
  @HttpCode(HttpStatus.OK)
  @Throttle({ default: { ttl: 60_000, limit: 20 } })
  @ApiOperation({
    summary: 'Sync completed quest IDs and award level badges',
    description:
      'Idempotently stores completed Discord quest IDs for the connected account and unlocks level badges for milestones.',
  })
  @ApiQuery({
    name: 'accountId',
    required: false,
    description: 'Optional connected account ID instead of the active account.',
  })
  @ApiOkResponse({ description: 'Updated badge progress and any newly unlocked badge IDs' })
  @ApiBadRequestResponse({ description: 'Invalid quest ID payload' })
  @ApiNotFoundResponse({ description: 'No connected account available' })
  @ApiUnauthorizedResponse({ description: 'Invalid session' })
  async syncBadges(
    @Req() request: FastifyRequest,
    @Body() body: SyncBadgesDto,
    @Query('accountId') accountId?: string,
  ): Promise<UserBadgesResponse> {
    const parsed = SyncBadgesRequestSchema.safeParse(body);
    if (!parsed.success) {
      throw new BadRequestException('Provide a valid list of completed quest IDs.');
    }

    const { user } = await this.resolveUser(request);
    return this.badgesService.syncQuestCompletionsForOwner(
      user._id,
      parsed.data.questIds,
      accountId,
    );
  }

  private async resolveUser(request: FastifyRequest) {
    const sessionCookieName = this.configService.get('SESSION_COOKIE_NAME', { infer: true });
    const rawToken = request.cookies?.[sessionCookieName];
    const clientIp = extractClientIp(request);
    return this.authService.resolveAuthenticatedContext(rawToken, clientIp);
  }
}
