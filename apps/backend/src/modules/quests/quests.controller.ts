import type {} from '@fastify/cookie';
import { Controller, Get, Query, Req } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiQuery,
  ApiTags,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import type { LiveQuestsResponse } from '@discord-utils/shared';
import type { FastifyRequest } from 'fastify';
import type { AppEnv } from '../../config/env.validation';
import { AuthService } from '../auth/auth.service';
import { QuestsService } from './quests.service';

@ApiTags('Quests')
@Controller('quests')
export class QuestsController {
  constructor(
    private readonly authService: AuthService,
    private readonly questsService: QuestsService,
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
    const clientIp = request.ip?.trim() || null;

    const { user } = await this.authService.resolveAuthenticatedContext(rawToken, clientIp);
    return this.questsService.fetchQuestsForOwner(user._id, accountId);
  }
}
