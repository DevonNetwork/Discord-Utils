import type {} from '@fastify/cookie';
import {
  BadRequestException,
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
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
  ApiParam,
  ApiQuery,
  ApiTags,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import {
  CompleteAchievementProxyRequestSchema,
  QuestHeartbeatProxyRequestSchema,
  SaveSeenQuestsRequestSchema,
  SnowflakeIdSchema,
  type CompleteAchievementProxyResponse,
  type LiveQuestsResponse,
  type QuestCompletionResponse,
  type QuestHeartbeatProxyResponse,
  type SeenQuestsResponse,
} from '@discord-utils/shared';
import type { FastifyRequest } from 'fastify';
import { extractClientIp } from '../../common/http/client-ip';
import type { AppEnv } from '../../config/env.validation';
import { AuthService } from '../auth/auth.service';
import { CompleteAchievementProxyDto } from './dto/complete-achievement-proxy.dto';
import { QuestHeartbeatProxyDto } from './dto/quest-heartbeat-proxy.dto';
import { SaveSeenQuestsDto } from './dto/save-seen-quests.dto';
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

  @Get('seen')
  @Throttle({ default: { ttl: 60_000, limit: 60 } })
  @ApiOperation({
    summary: 'Read the quest IDs already seen for a connected account',
    description:
      'Returns the stored seen-quest IDs so the client can work out how many quests are new from the list it already fetched. This endpoint reads MongoDB only and never calls Discord.',
  })
  @ApiQuery({
    name: 'accountId',
    required: false,
    description: 'Optional connected account ID instead of the active account.',
  })
  @ApiOkResponse({ description: 'Seen quest IDs for the connected account' })
  @ApiUnauthorizedResponse({ description: 'Invalid session' })
  async getSeenQuests(
    @Req() request: FastifyRequest,
    @Query('accountId') accountId?: string,
  ): Promise<SeenQuestsResponse> {
    const sessionCookieName = this.configService.get('SESSION_COOKIE_NAME', { infer: true });
    const rawToken = request.cookies?.[sessionCookieName];
    const clientIp = extractClientIp(request);

    const { user } = await this.authService.resolveAuthenticatedContext(rawToken, clientIp);
    return this.questsService.getSeenQuests(user._id, accountId);
  }

  @Post('seen')
  @HttpCode(HttpStatus.OK)
  @Throttle({ default: { ttl: 60_000, limit: 60 } })
  @ApiOperation({
    summary: 'Store the quest IDs the owner has now seen',
    description:
      'Replaces the stored seen-quest set for the connected account with the list the client just fetched, which keeps the set pruned to quests that still exist.',
  })
  @ApiQuery({
    name: 'accountId',
    required: false,
    description: 'Optional connected account ID instead of the active account.',
  })
  @ApiOkResponse({ description: 'Stored seen quest IDs for the connected account' })
  @ApiBadRequestResponse({ description: 'Invalid quest ID payload' })
  @ApiUnauthorizedResponse({ description: 'Invalid session' })
  async saveSeenQuests(
    @Req() request: FastifyRequest,
    @Body() body: SaveSeenQuestsDto,
    @Query('accountId') accountId?: string,
  ): Promise<SeenQuestsResponse> {
    const parsed = SaveSeenQuestsRequestSchema.safeParse(body);
    if (!parsed.success) {
      throw new BadRequestException('Provide a valid list of quest IDs.');
    }

    const sessionCookieName = this.configService.get('SESSION_COOKIE_NAME', { infer: true });
    const rawToken = request.cookies?.[sessionCookieName];
    const clientIp = extractClientIp(request);

    const { user } = await this.authService.resolveAuthenticatedContext(rawToken, clientIp);
    return this.questsService.markQuestsSeen(user._id, parsed.data.questIds, accountId);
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

  @Post(':questId/achievement-proxy')
  @HttpCode(HttpStatus.OK)
  @Throttle({ default: { ttl: 60_000, limit: 15 } })
  @ApiOperation({
    summary: 'Relay activity achievement quest progress for Local Mode',
    description:
      'Forwards a browser-obtained activity OAuth authorization code and optional proxy ticket to the discordsays.com activity proxy without receiving or using the user Discord account token.',
  })
  @ApiParam({ name: 'questId', description: 'Discord quest snowflake ID' })
  @ApiOkResponse({ description: 'Activity proxy completion result' })
  @ApiBadRequestResponse({ description: 'Invalid quest ID or achievement proxy payload' })
  @ApiUnauthorizedResponse({ description: 'Invalid session' })
  async completeAchievementProxy(
    @Req() request: FastifyRequest,
    @Param('questId') questId: string,
    @Body() body: CompleteAchievementProxyDto,
  ): Promise<CompleteAchievementProxyResponse> {
    const parsedQuestId = SnowflakeIdSchema.safeParse(questId);
    if (!parsedQuestId.success) {
      throw new BadRequestException('Invalid quest identifier.');
    }

    const parsedBody = CompleteAchievementProxyRequestSchema.safeParse(body);
    if (!parsedBody.success) {
      throw new BadRequestException(
        parsedBody.error.issues[0]?.message ?? 'Invalid achievement proxy payload.',
      );
    }

    const sessionCookieName = this.configService.get('SESSION_COOKIE_NAME', { infer: true });
    const rawToken = request.cookies?.[sessionCookieName];
    const clientIp = extractClientIp(request);

    await this.authService.resolveAuthenticatedContext(rawToken, clientIp);
    const completed = await this.questCompletionService.completeAchievementViaProxy(
      parsedQuestId.data,
      parsedBody.data,
    );

    return { completed };
  }

  @Post(':questId/heartbeat')
  @HttpCode(HttpStatus.OK)
  @Throttle({ default: { ttl: 60_000, limit: 30 } })
  @ApiOperation({
    summary: 'Relay a play-quest heartbeat with a desktop-compatible User-Agent',
    description:
      'Sends a single Discord /quests/:questId/heartbeat request using browser-matching X-Super-Properties for browser-minted tokens and the configured desktop User-Agent header that browsers cannot set via Fetch.',
  })
  @ApiParam({ name: 'questId', description: 'Discord quest snowflake ID' })
  @ApiOkResponse({ description: 'Updated Discord quest user status returned by the heartbeat' })
  @ApiBadRequestResponse({ description: 'Invalid quest ID or heartbeat payload' })
  @ApiNotFoundResponse({ description: 'Connected account was not found' })
  @ApiUnauthorizedResponse({ description: 'Invalid session or expired Discord account token' })
  async sendQuestHeartbeat(
    @Req() request: FastifyRequest,
    @Param('questId') questId: string,
    @Body() body: QuestHeartbeatProxyDto,
  ): Promise<QuestHeartbeatProxyResponse> {
    const parsedQuestId = SnowflakeIdSchema.safeParse(questId);
    if (!parsedQuestId.success) {
      throw new BadRequestException('Invalid quest identifier.');
    }

    const parsedBody = QuestHeartbeatProxyRequestSchema.safeParse(body);
    if (!parsedBody.success) {
      throw new BadRequestException(
        parsedBody.error.issues[0]?.message ?? 'Invalid quest heartbeat payload.',
      );
    }

    const sessionCookieName = this.configService.get('SESSION_COOKIE_NAME', { infer: true });
    const rawToken = request.cookies?.[sessionCookieName];
    const clientIp = extractClientIp(request);

    const { user } = await this.authService.resolveAuthenticatedContext(rawToken, clientIp);
    const userStatus = await this.questCompletionService.sendHeartbeatForOwner(
      user._id,
      parsedQuestId.data,
      parsedBody.data,
    );

    return { userStatus };
  }
}
