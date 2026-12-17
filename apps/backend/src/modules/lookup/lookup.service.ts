import {
  BadGatewayException,
  ConflictException,
  ForbiddenException,
  HttpException,
  HttpStatus,
  Injectable,
  NotFoundException,
  ServiceUnavailableException,
} from '@nestjs/common';
import {
  buildAdvancedLookupResponse,
  buildBasicLookupResponse,
  buildDiscordBadgesSnapshot,
  DiscordLookupProfilePayloadSchema,
  DiscordUserProfileBadgesPayloadSchema,
  DiscordLookupUserPayloadSchema,
  type UserLookupResponse,
} from '@discord-utils/shared';
import type { Types } from 'mongoose';
import { AccountsService } from '../accounts/accounts.service';
import { DiscordAccountClient, type DiscordLookupResult } from '../accounts/discord-account.client';
import { DiscordBotClient } from './discord-bot.client';
import { LookupBotTokenService } from './lookup-bot-token.service';

const CACHE_TTL_MS = 60_000;
const CACHE_MAX_ENTRIES = 500;

interface CacheEntry {
  expiresAt: number;
  value: UserLookupResponse;
}

@Injectable()
export class LookupService {
  private readonly cache = new Map<string, CacheEntry>();

  constructor(
    private readonly botClient: DiscordBotClient,
    private readonly accountsService: AccountsService,
    private readonly accountClient: DiscordAccountClient,
    private readonly botTokenService: LookupBotTokenService,
  ) {}

  async lookupPublicUser(userId: string, now: number = Date.now()): Promise<UserLookupResponse> {
    const cacheKey = `basic:${userId}`;
    const cached = this.cache.get(cacheKey);
    if (cached && cached.expiresAt > now) return cached.value;
    const value = await this.lookupBasic(userId);
    this.remember(cacheKey, value, now);
    return value;
  }

  async lookupBasicUser(
    ownerUserId: Types.ObjectId,
    userId: string,
    now: number = Date.now(),
  ): Promise<UserLookupResponse> {
    const botToken = await this.botTokenService.resolveToken(ownerUserId);
    const cacheKey = `own-bot:${ownerUserId.toString()}:${userId}`;
    const cached = this.cache.get(cacheKey);
    if (cached && cached.expiresAt > now) return cached.value;

    const value = this.toBasicResponse(
      this.unwrap(await this.botClient.fetchUserWithToken(userId, botToken), 'ownBot'),
    );
    this.remember(cacheKey, value, now);
    return value;
  }

  async lookupAdvancedUser(
    ownerUserId: Types.ObjectId,
    userId: string,
    accountId?: string,
    now: number = Date.now(),
  ): Promise<UserLookupResponse> {
    const cacheKey = `advanced:${ownerUserId.toString()}:${accountId ?? ''}:${userId}`;
    const cached = this.cache.get(cacheKey);
    if (cached && cached.expiresAt > now) return cached.value;

    const value = await this.lookupAdvanced(ownerUserId, userId, accountId);
    this.remember(cacheKey, value, now);
    return value;
  }

  private remember(cacheKey: string, value: UserLookupResponse, now: number) {
    if (this.cache.size >= CACHE_MAX_ENTRIES) {
      const oldest = this.cache.keys().next().value;
      if (oldest !== undefined) this.cache.delete(oldest);
    }
    this.cache.set(cacheKey, { expiresAt: now + CACHE_TTL_MS, value });
  }

  private async lookupBasic(userId: string): Promise<UserLookupResponse> {
    if (!this.botClient.isConfigured()) {
      throw new ServiceUnavailableException(
        'The public profile preview needs DISCORD_BOT_TOKEN on the server.',
      );
    }
    return this.toBasicResponse(this.unwrap(await this.botClient.fetchUser(userId), 'serverBot'));
  }

  private toBasicResponse(payload: unknown): UserLookupResponse {
    const parsed = DiscordLookupUserPayloadSchema.safeParse(payload);
    if (!parsed.success) throw new BadGatewayException('Discord returned an unexpected user.');
    return buildBasicLookupResponse(parsed.data);
  }

  private async lookupAdvanced(
    ownerUserId: Types.ObjectId,
    userId: string,
    accountId?: string,
  ): Promise<UserLookupResponse> {
    const resolved = await this.accountsService.resolveDecryptedAccount(ownerUserId, accountId);
    if (!resolved) {
      throw new NotFoundException('Connect a Discord account to use Advanced lookup.');
    }
    const [profileResult, rawBadges] = await Promise.all([
      this.accountClient.fetchUserProfile(resolved.token, userId),
      this.accountClient.fetchRawUserBadges(resolved.token, userId).catch(() => null),
    ]);
    if (profileResult.status === 'private') {
      if (!this.botClient.isConfigured()) {
        throw new ForbiddenException(
          'This profile is private to your connected account. Discord only shares it with friends and people in a shared server.',
        );
      }
      return { ...(await this.lookupBasic(userId)), privateProfile: true };
    }
    const result = this.unwrap(profileResult, 'account');
    const parsed = DiscordLookupProfilePayloadSchema.safeParse(result);
    if (!parsed.success) throw new BadGatewayException('Discord returned an unexpected profile.');
    const profileBadges = DiscordUserProfileBadgesPayloadSchema.safeParse(result);
    const snapshot = buildDiscordBadgesSnapshot({
      rawBadges,
      profile: profileBadges.success ? profileBadges.data : null,
    });
    return {
      ...buildAdvancedLookupResponse(
        parsed.data,
        typeof result === 'object' && result !== null && 'badges' in result,
      ),
      collection:
        snapshot.status === 'loaded' ? snapshot.badges.filter((badge) => badge.owned) : [],
    };
  }

  private unwrap(
    result: DiscordLookupResult<unknown>,
    source: 'serverBot' | 'ownBot' | 'account',
  ): unknown {
    switch (result.status) {
      case 'ok':
        return result.payload;
      case 'not_found':
        throw new NotFoundException('No Discord user with that ID.');
      case 'private':
        throw new ForbiddenException('This profile is private to your connected account.');
      case 'unauthorized':
        if (source === 'ownBot') {
          throw new ConflictException(
            'Discord no longer accepts your saved bot token. Replace it with a fresh one from the Bot tab in the Developer Portal.',
          );
        }
        throw new ServiceUnavailableException(
          source === 'account'
            ? 'Your connected account token is no longer valid. Reconnect the account.'
            : 'The server bot token was rejected by Discord.',
        );
      case 'rate_limited':
        throw new HttpException(
          `Discord is rate limiting lookups. Try again in ${Math.ceil(result.retryAfter)} seconds.`,
          HttpStatus.TOO_MANY_REQUESTS,
        );
      case 'error':
        throw new BadGatewayException("Couldn't reach Discord. Try again.");
    }
  }
}
