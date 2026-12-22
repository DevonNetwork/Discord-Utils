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
  Req,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  ApiBadRequestResponse,
  ApiCreatedResponse,
  ApiHeader,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import {
  decodeDiscordBrowserClientContext,
  DISCORD_BROWSER_CONTEXT_HEADER,
  type AddConnectedAccountResponse,
  type ConnectedAccountsListResponse,
  type LocalAccountTokenResponse,
  type RemoveConnectedAccountResponse,
} from '@discord-utils/shared';
import type { FastifyRequest } from 'fastify';
import { extractClientIp } from '../../common/http/client-ip';
import type { AppEnv } from '../../config/env.validation';
import { AuthService } from '../auth/auth.service';
import { AccountsService } from './accounts.service';
import { AddConnectedAccountDto } from './dto/add-connected-account.dto';

@ApiTags('Accounts')
@Controller('accounts')
export class AccountsController {
  constructor(
    private readonly authService: AuthService,
    private readonly accountsService: AccountsService,
    private readonly configService: ConfigService<AppEnv, true>,
  ) {}

  @Get()
  @ApiOperation({
    summary: 'List connected Discord token accounts for the signed-in user',
    description:
      'Returns metadata for Discord accounts linked via user-supplied tokens. Tokens are encrypted at rest and never returned.',
  })
  @ApiOkResponse({ description: 'Connected accounts list and currently active account ID' })
  @ApiUnauthorizedResponse({ description: 'Missing or invalid session' })
  async listAccounts(@Req() request: FastifyRequest): Promise<ConnectedAccountsListResponse> {
    const { user } = await this.authenticateRequest(request);
    return this.accountsService.listForOwner(user._id, {
      discordId: user.discordId,
      username: user.username,
      globalName: user.globalName,
      displayName: user.displayName,
      avatar: user.avatar,
      avatarUrl: user.avatarUrl,
      banner: user.banner ?? null,
      accentColor: user.accentColor ?? null,
    });
  }

  @Post()
  @Throttle({ default: { ttl: 60_000, limit: 15 } })
  @ApiOperation({
    summary: 'Add or update a connected Discord account using a user-supplied token',
    description:
      'Verifies the token against Discord, encrypts it with AES-256-GCM at rest in MongoDB, and activates the account for live quest lookups.',
  })
  @ApiHeader({
    name: DISCORD_BROWSER_CONTEXT_HEADER,
    required: false,
    description:
      'Base64-encoded JSON browser client context (browser, browserVersion, userAgent, os, osVersion, locale, timezone) used to keep backend Discord fingerprints aligned with browser-minted tokens.',
  })
  @ApiCreatedResponse({ description: 'Connected account verified and saved' })
  @ApiBadRequestResponse({ description: 'Malformed token input' })
  @ApiUnauthorizedResponse({ description: 'Invalid session or rejected Discord token' })
  async addAccount(
    @Req() request: FastifyRequest,
    @Body() body: AddConnectedAccountDto,
  ): Promise<AddConnectedAccountResponse> {
    const { user } = await this.authenticateRequest(request);
    const rawBrowserContext = request.headers[DISCORD_BROWSER_CONTEXT_HEADER];
    const browserContext = decodeDiscordBrowserClientContext(
      Array.isArray(rawBrowserContext) ? rawBrowserContext[0] : rawBrowserContext,
    );
    return this.accountsService.addAccount(
      user._id,
      body.token,
      undefined,
      body.verifiedProfile,
      browserContext,
    );
  }

  @Post(':id/local-token')
  @HttpCode(HttpStatus.OK)
  @Throttle({ default: { ttl: 60_000, limit: 30 } })
  @Header('Cache-Control', 'no-store, no-cache, must-revalidate, private')
  @Header('Pragma', 'no-cache')
  @ApiOperation({
    summary: 'Issue the decrypted Discord account token to browser memory for Local Mode',
    description:
      'Owner-authenticated, non-cacheable handoff used strictly when Local Mode is enabled so the user browser can query Discord Quests directly from its own IP. The client holds the token only in JavaScript memory and never persists it to browser storage.',
  })
  @ApiOkResponse({ description: 'Account summary and decrypted token for in-memory Local Mode' })
  @ApiBadRequestResponse({ description: 'Invalid connected account identifier' })
  @ApiNotFoundResponse({ description: 'Connected account not found' })
  @ApiUnauthorizedResponse({ description: 'Missing or invalid session' })
  async issueLocalToken(
    @Req() request: FastifyRequest,
    @Param('id') id: string,
  ): Promise<LocalAccountTokenResponse> {
    const { user } = await this.authenticateRequest(request);
    return this.accountsService.issueLocalToken(user._id, id);
  }

  @Post('deactivate')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Clear the active connected Discord token account',
    description:
      'Deactivates any currently active token account so the user returns to their signed-in website account without removing saved token accounts.',
  })
  @ApiOkResponse({
    description: 'Updated connected accounts list with activeAccountId set to null',
  })
  @ApiUnauthorizedResponse({ description: 'Missing or invalid session' })
  async deactivateAccount(@Req() request: FastifyRequest): Promise<ConnectedAccountsListResponse> {
    const { user } = await this.authenticateRequest(request);
    return this.accountsService.deactivateActiveAccount(user._id);
  }

  @Post(':id/activate')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Switch the active connected Discord account',
    description: 'Marks the selected connected account as active for quest queries.',
  })
  @ApiOkResponse({ description: 'Updated connected accounts list with new active account' })
  @ApiNotFoundResponse({ description: 'Connected account not found' })
  @ApiUnauthorizedResponse({ description: 'Missing or invalid session' })
  async activateAccount(
    @Req() request: FastifyRequest,
    @Param('id') id: string,
  ): Promise<ConnectedAccountsListResponse> {
    const { user } = await this.authenticateRequest(request);
    return this.accountsService.activateAccount(user._id, id);
  }

  @Delete(':id')
  @ApiOperation({
    summary: 'Remove a connected Discord account',
    description: 'Deletes the connected account record and its encrypted token from MongoDB.',
  })
  @ApiOkResponse({ description: 'Connected account removed' })
  @ApiNotFoundResponse({ description: 'Connected account not found' })
  @ApiUnauthorizedResponse({ description: 'Missing or invalid session' })
  async removeAccount(
    @Req() request: FastifyRequest,
    @Param('id') id: string,
  ): Promise<RemoveConnectedAccountResponse> {
    const { user } = await this.authenticateRequest(request);
    return this.accountsService.removeAccount(user._id, id);
  }

  private authenticateRequest(request: FastifyRequest) {
    const sessionCookieName = this.configService.get('SESSION_COOKIE_NAME', { infer: true });
    const rawToken = request.cookies?.[sessionCookieName];
    const clientIp = extractClientIp(request);
    return this.authService.resolveAuthenticatedContext(rawToken, clientIp);
  }
}
