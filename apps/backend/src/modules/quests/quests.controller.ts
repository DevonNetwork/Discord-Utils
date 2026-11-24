import type {} from '@fastify/cookie';
import { BadRequestException, Controller, Get, Param, Post, Query, Req } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  ApiBadRequestResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiParam,
  ApiQuery,
  ApiTags,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import {
  SnowflakeIdSchema,
  type LiveQuestsResponse,
  type QuestCompletionResponse,
} from '@discord-utils/shared';
import type { FastifyRequest } from 'fastify';
import { extractClientIp } from '../../common/http/client-ip';
import type { AppEnv } from '../../config/env.validation';
import { AuthService } from '../auth/auth.service';
import { QuestCompletionService } from './quest-completion.service';
import { QuestsService } from './quests.service';

@ApiTags('Quests')
@Controller('quests')
export class QuestsController {
  constructor(
    private readonly authService: AuthService,
    private readonly questsService: QuestsService,
    private readonly questCompletionService: QuestCompletionService,
    private readonly configService: ConfigService<AppEnv, true>,
  ) {}

  @Get()
  @Throttle({ default: { ttl: 60_000, limit: 20 } })
  @ApiOperation({
    summary: 'Fetch available Discord quests for the active connected account',
    description:
      'Queries Discord /quests/@me using the encrypted token of the active (or specified) connected account. Returns source="static" with an empty array when no token account is connected yet.',
  })
  @ApiQuery({
    name: 'accountId',
    required: false,
    description: 'Optional connected account ID to query instead of the active account.',
  })
  @ApiOkResponse({ description: 'Available quests payload and active account summary' })
  @ApiNotFoundResponse({ description: 'Specified connected account was not found' })
  @ApiUnauthorizedResponse({ description: 'Invalid session or expired Discord account token' })
  async getAvailableQuests(
    @Req() request: FastifyRequest,
    @Query('accountId') accountId?: string,
  ): Promise<LiveQuestsResponse> {
    const sessionCookieName = this.configService.get('SESSION_COOKIE_NAME', { infer: true });
    const rawToken = request.cookies?.[sessionCookieName];
    const clientIp = extractClientIp(request);

    const { user } = await this.authService.resolveAuthenticatedContext(rawToken, clientIp);
    return this.questsService.fetchQuestsForOwner(user._id, accountId);
  }

  @Post(':questId/complete')
  @Throttle({ default: { ttl: 60_000, limit: 5 } })
  @ApiOperation({
    summary: 'Complete a Discord quest for the active connected account',
    description:
      'Enrolls in the quest when needed, then drives its task progress the same way the Equicord Questify plugin does: video timestamps, play heartbeats, or the activity-app achievement proxy.',
  })
  @ApiParam({ name: 'questId', description: 'Discord quest snowflake ID' })
  @ApiQuery({
    name: 'accountId',
    required: false,
    description: 'Optional connected account ID to complete the quest for.',
  })
  @ApiOkResponse({ description: 'Quest completion outcome' })
  @ApiBadRequestResponse({ description: 'Invalid quest ID' })
  @ApiNotFoundResponse({ description: 'Quest or connected account was not found' })
  @ApiUnauthorizedResponse({ description: 'Invalid session or expired Discord account token' })
  async completeQuest(
    @Req() request: FastifyRequest,
    @Param('questId') questId: string,
    @Query('accountId') accountId?: string,
  ): Promise<QuestCompletionResponse> {
    const parsedQuestId = SnowflakeIdSchema.safeParse(questId);
    if (!parsedQuestId.success) {
      throw new BadRequestException('Invalid quest identifier.');
    }

    const sessionCookieName = this.configService.get('SESSION_COOKIE_NAME', { infer: true });
    const rawToken = request.cookies?.[sessionCookieName];
    const clientIp = extractClientIp(request);

    const { user } = await this.authService.resolveAuthenticatedContext(rawToken, clientIp);
    return this.questCompletionService.completeQuestForOwner(
      user._id,
      parsedQuestId.data,
      accountId,
    );
  }
}
