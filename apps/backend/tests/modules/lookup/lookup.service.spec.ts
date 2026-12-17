import {
  BadGatewayException,
  ConflictException,
  ForbiddenException,
  HttpException,
  NotFoundException,
  ServiceUnavailableException,
} from '@nestjs/common';
import { DiscordRawBadgeSchema } from '@discord-utils/shared';
import { Types } from 'mongoose';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { AccountsService } from '../../../src/modules/accounts/accounts.service';
import type { DiscordAccountClient } from '../../../src/modules/accounts/discord-account.client';
import type { DiscordBotClient } from '../../../src/modules/lookup/discord-bot.client';
import type { LookupBotTokenService } from '../../../src/modules/lookup/lookup-bot-token.service';
import { LookupService } from '../../../src/modules/lookup/lookup.service';

const OWNER_ID = new Types.ObjectId();
const USER_ID = '175928847299117063';
const BOT_TOKEN = 'saved-bot-token';
const RAW_USER = { id: USER_ID, username: 'mod', public_flags: 1 << 22 };

describe('LookupService', () => {
  let botClient: {
    isConfigured: ReturnType<typeof vi.fn>;
    fetchUser: ReturnType<typeof vi.fn>;
    fetchUserWithToken: ReturnType<typeof vi.fn>;
  };
  let accountsService: { resolveDecryptedAccount: ReturnType<typeof vi.fn> };
  let accountClient: {
    fetchUserProfile: ReturnType<typeof vi.fn>;
    fetchRawUserBadges: ReturnType<typeof vi.fn>;
  };
  let botTokenService: { resolveToken: ReturnType<typeof vi.fn> };
  let service: LookupService;

  beforeEach(() => {
    botClient = {
      isConfigured: vi.fn().mockReturnValue(true),
      fetchUser: vi.fn().mockResolvedValue({ status: 'ok', payload: RAW_USER }),
      fetchUserWithToken: vi.fn().mockResolvedValue({ status: 'ok', payload: RAW_USER }),
    };
    accountsService = {
      resolveDecryptedAccount: vi.fn().mockResolvedValue({ account: {}, token: 'secret' }),
    };
    accountClient = {
      fetchUserProfile: vi.fn().mockResolvedValue({
        status: 'ok',
        payload: {
          user: RAW_USER,
          user_profile: { bio: 'Hi', pronouns: null },
          badges: [{ id: 'quest_completed', description: 'Completed a Quest', icon: 'abc' }],
          premium_type: 2,
        },
      }),
      fetchRawUserBadges: vi.fn().mockResolvedValue(
        [
          {
            badge_id: 7,
            name: 'Game Time',
            info_label: '404 hours of games played',
            owned: true,
            current_tier: 'devoted',
            tiers: [
              { key: 'casual', name: 'Casual', owned: true, milestone_text: '1 hour' },
              { key: 'devoted', name: 'Devoted', owned: true, milestone_text: '400 hours' },
              { key: 'legend', name: 'Legend', owned: false, milestone_text: '500 hours' },
            ],
          },
          { badge_id: 8, name: 'Locked', owned: false },
        ].map((badge) => DiscordRawBadgeSchema.parse(badge)),
      ),
    };
    botTokenService = { resolveToken: vi.fn().mockResolvedValue(BOT_TOKEN) };
    service = new LookupService(
      botClient as unknown as DiscordBotClient,
      accountsService as unknown as AccountsService,
      accountClient as unknown as DiscordAccountClient,
      botTokenService as unknown as LookupBotTokenService,
    );
  });

  it('returns public flag badges in basic mode', async () => {
    const result = await service.lookupBasicUser(OWNER_ID, USER_ID);
    expect(result.mode).toBe('basic');
    expect(result.badges.map((badge) => badge.id)).toEqual(['ACTIVE_DEVELOPER']);
    expect(accountsService.resolveDecryptedAccount).not.toHaveBeenCalled();
  });

  it('uses the connected account token in advanced mode', async () => {
    const result = await service.lookupAdvancedUser(OWNER_ID, USER_ID, 'acc');
    expect(accountsService.resolveDecryptedAccount).toHaveBeenCalledWith(OWNER_ID, 'acc');
    expect(accountClient.fetchUserProfile).toHaveBeenCalledWith('secret', USER_ID);
    expect(result.badges.map((badge) => badge.id)).toEqual(['quest_completed']);
    expect(result.profile?.bio).toBe('Hi');
    expect(JSON.stringify(result)).not.toContain('secret');
  });

  it('adds the owned badge collection with tiers in advanced mode', async () => {
    const result = await service.lookupAdvancedUser(OWNER_ID, USER_ID, 'acc');
    expect(accountClient.fetchRawUserBadges).toHaveBeenCalledWith('secret', USER_ID);
    const gameTime = result.collection.find((badge) => badge.name === 'Game Time');
    expect(gameTime?.currentTierName).toBe('Devoted');
    expect(gameTime?.tiers.map((tier) => tier.owned)).toEqual([true, true, false]);
    expect(result.collection.some((badge) => badge.name === 'Locked')).toBe(false);
  });

  it('still returns the profile when the badge collection fails', async () => {
    accountClient.fetchRawUserBadges.mockRejectedValueOnce(new Error('boom'));
    const result = await service.lookupAdvancedUser(OWNER_ID, USER_ID, 'acc');
    expect(result.profile?.bio).toBe('Hi');
  });

  it('falls back to public data and flags private profiles', async () => {
    accountClient.fetchUserProfile.mockResolvedValueOnce({ status: 'private' });
    const result = await service.lookupAdvancedUser(OWNER_ID, USER_ID, 'acc');
    expect(result.privateProfile).toBe(true);
    expect(result.mode).toBe('basic');
    expect(botClient.fetchUser).toHaveBeenCalledWith(USER_ID);
  });

  it('explains private profiles when no bot token is configured', async () => {
    botClient.isConfigured.mockReturnValue(false);
    accountClient.fetchUserProfile.mockResolvedValueOnce({ status: 'private' });
    await expect(service.lookupAdvancedUser(OWNER_ID, USER_ID, 'acc')).rejects.toBeInstanceOf(
      ForbiddenException,
    );
  });

  it('serves public lookups from the basic cache', async () => {
    await service.lookupPublicUser(USER_ID, 0);
    const result = await service.lookupPublicUser(USER_ID, 1_000);
    expect(botClient.fetchUser).toHaveBeenCalledTimes(1);
    expect(result.mode).toBe('basic');
  });

  it('returns no collection in basic mode', async () => {
    const result = await service.lookupBasicUser(OWNER_ID, USER_ID);
    expect(result.collection).toEqual([]);
  });

  it('caches advanced results', async () => {
    await service.lookupAdvancedUser(OWNER_ID, USER_ID, undefined, 0);
    await service.lookupAdvancedUser(OWNER_ID, USER_ID, undefined, 1_000);
    expect(accountClient.fetchUserProfile).toHaveBeenCalledTimes(1);
    await service.lookupAdvancedUser(OWNER_ID, USER_ID, undefined, 120_000);
    expect(accountClient.fetchUserProfile).toHaveBeenCalledTimes(2);
  });

  it('uses only the saved bot token in basic mode and caches per owner', async () => {
    botClient.isConfigured.mockReturnValue(false);
    const otherOwner = new Types.ObjectId();
    await service.lookupBasicUser(OWNER_ID, USER_ID, 0);
    const result = await service.lookupBasicUser(OWNER_ID, USER_ID, 1_000);
    expect(botClient.fetchUserWithToken).toHaveBeenCalledTimes(1);
    expect(botClient.fetchUserWithToken).toHaveBeenCalledWith(USER_ID, BOT_TOKEN);
    await service.lookupBasicUser(otherOwner, USER_ID, 1_000);
    expect(botClient.fetchUserWithToken).toHaveBeenCalledTimes(2);
    expect(botClient.fetchUser).not.toHaveBeenCalled();
    expect(JSON.stringify(result)).not.toContain(BOT_TOKEN);
  });

  it('stops serving cached results once the bot token is removed', async () => {
    await service.lookupBasicUser(OWNER_ID, USER_ID, 0);
    botTokenService.resolveToken.mockRejectedValueOnce(new NotFoundException());
    await expect(service.lookupBasicUser(OWNER_ID, USER_ID, 1_000)).rejects.toBeInstanceOf(
      NotFoundException,
    );
  });

  it('asks for a new token when Discord rejects the saved one', async () => {
    botClient.fetchUserWithToken.mockResolvedValueOnce({ status: 'unauthorized' });
    const error = await service
      .lookupBasicUser(OWNER_ID, USER_ID)
      .catch((caught: unknown) => caught);
    expect(error).toBeInstanceOf(ConflictException);
    expect(String(error)).not.toContain(BOT_TOKEN);
  });

  it('requires the server bot token for the public showcase', async () => {
    botClient.isConfigured.mockReturnValue(false);
    await expect(service.lookupPublicUser(USER_ID)).rejects.toBeInstanceOf(
      ServiceUnavailableException,
    );
  });

  it('requires a connected account for advanced mode', async () => {
    accountsService.resolveDecryptedAccount.mockResolvedValue(null);
    await expect(service.lookupAdvancedUser(OWNER_ID, USER_ID)).rejects.toBeInstanceOf(
      NotFoundException,
    );
  });

  it('maps Discord failures to HTTP errors', async () => {
    botClient.fetchUserWithToken.mockResolvedValueOnce({ status: 'not_found' });
    await expect(service.lookupBasicUser(OWNER_ID, '175928847299117064')).rejects.toBeInstanceOf(
      NotFoundException,
    );

    botClient.fetchUserWithToken.mockResolvedValueOnce({ status: 'rate_limited', retryAfter: 2 });
    const limited = service.lookupBasicUser(OWNER_ID, '175928847299117065');
    await expect(limited).rejects.toBeInstanceOf(HttpException);
    await expect(limited).rejects.toMatchObject({ status: 429 });

    botClient.fetchUserWithToken.mockResolvedValueOnce({ status: 'ok', payload: { nope: true } });
    await expect(service.lookupBasicUser(OWNER_ID, '175928847299117066')).rejects.toBeInstanceOf(
      BadGatewayException,
    );
  });
});
