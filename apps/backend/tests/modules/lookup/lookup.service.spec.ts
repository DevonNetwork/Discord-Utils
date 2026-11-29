import {
  BadGatewayException,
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
import { LookupService } from '../../../src/modules/lookup/lookup.service';

const OWNER_ID = new Types.ObjectId();
const USER_ID = '175928847299117063';
const RAW_USER = { id: USER_ID, username: 'mod', public_flags: 1 << 22 };

describe('LookupService', () => {
  let botClient: { isConfigured: ReturnType<typeof vi.fn>; fetchUser: ReturnType<typeof vi.fn> };
  let accountsService: { resolveDecryptedAccount: ReturnType<typeof vi.fn> };
  let accountClient: {
    fetchUserProfile: ReturnType<typeof vi.fn>;
    fetchRawUserBadges: ReturnType<typeof vi.fn>;
  };
  let service: LookupService;

  beforeEach(() => {
    botClient = {
      isConfigured: vi.fn().mockReturnValue(true),
      fetchUser: vi.fn().mockResolvedValue({ status: 'ok', payload: RAW_USER }),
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
    service = new LookupService(
      botClient as unknown as DiscordBotClient,
      accountsService as unknown as AccountsService,
      accountClient as unknown as DiscordAccountClient,
    );
  });

  it('returns public flag badges in basic mode', async () => {
    const result = await service.lookupUser(OWNER_ID, USER_ID, 'basic');
    expect(result.mode).toBe('basic');
    expect(result.badges.map((badge) => badge.id)).toEqual(['ACTIVE_DEVELOPER']);
    expect(accountsService.resolveDecryptedAccount).not.toHaveBeenCalled();
  });

  it('uses the connected account token in advanced mode', async () => {
    const result = await service.lookupUser(OWNER_ID, USER_ID, 'advanced', 'acc');
    expect(accountsService.resolveDecryptedAccount).toHaveBeenCalledWith(OWNER_ID, 'acc');
    expect(accountClient.fetchUserProfile).toHaveBeenCalledWith('secret', USER_ID);
    expect(result.badges.map((badge) => badge.id)).toEqual(['quest_completed']);
    expect(result.profile?.bio).toBe('Hi');
    expect(JSON.stringify(result)).not.toContain('secret');
  });

  it('adds the owned badge collection with tiers in advanced mode', async () => {
    const result = await service.lookupUser(OWNER_ID, USER_ID, 'advanced', 'acc');
    expect(accountClient.fetchRawUserBadges).toHaveBeenCalledWith('secret', USER_ID);
    const gameTime = result.collection.find((badge) => badge.name === 'Game Time');
    expect(gameTime?.currentTierName).toBe('Devoted');
    expect(gameTime?.tiers.map((tier) => tier.owned)).toEqual([true, true, false]);
    expect(result.collection.some((badge) => badge.name === 'Locked')).toBe(false);
  });

  it('still returns the profile when the badge collection fails', async () => {
    accountClient.fetchRawUserBadges.mockRejectedValueOnce(new Error('boom'));
    const result = await service.lookupUser(OWNER_ID, USER_ID, 'advanced', 'acc');
    expect(result.profile?.bio).toBe('Hi');
  });

  it('falls back to public data and flags private profiles', async () => {
    accountClient.fetchUserProfile.mockResolvedValueOnce({ status: 'private' });
    const result = await service.lookupUser(OWNER_ID, USER_ID, 'advanced', 'acc');
    expect(result.privateProfile).toBe(true);
    expect(result.mode).toBe('basic');
    expect(botClient.fetchUser).toHaveBeenCalledWith(USER_ID);
  });

  it('explains private profiles when no bot token is configured', async () => {
    botClient.isConfigured.mockReturnValue(false);
    accountClient.fetchUserProfile.mockResolvedValueOnce({ status: 'private' });
    await expect(service.lookupUser(OWNER_ID, USER_ID, 'advanced', 'acc')).rejects.toBeInstanceOf(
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
    const result = await service.lookupUser(OWNER_ID, USER_ID, 'basic');
    expect(result.collection).toEqual([]);
  });

  it('caches results per mode', async () => {
    await service.lookupUser(OWNER_ID, USER_ID, 'basic', undefined, 0);
    await service.lookupUser(OWNER_ID, USER_ID, 'basic', undefined, 1_000);
    expect(botClient.fetchUser).toHaveBeenCalledTimes(1);
    await service.lookupUser(OWNER_ID, USER_ID, 'basic', undefined, 120_000);
    expect(botClient.fetchUser).toHaveBeenCalledTimes(2);
  });

  it('requires a bot token for basic mode', async () => {
    botClient.isConfigured.mockReturnValue(false);
    await expect(service.lookupUser(OWNER_ID, USER_ID, 'basic')).rejects.toBeInstanceOf(
      ServiceUnavailableException,
    );
  });

  it('requires a connected account for advanced mode', async () => {
    accountsService.resolveDecryptedAccount.mockResolvedValue(null);
    await expect(service.lookupUser(OWNER_ID, USER_ID, 'advanced')).rejects.toBeInstanceOf(
      NotFoundException,
    );
  });

  it('maps Discord failures to HTTP errors', async () => {
    botClient.fetchUser.mockResolvedValueOnce({ status: 'not_found' });
    await expect(
      service.lookupUser(OWNER_ID, '175928847299117064', 'basic'),
    ).rejects.toBeInstanceOf(NotFoundException);

    botClient.fetchUser.mockResolvedValueOnce({ status: 'rate_limited', retryAfter: 2 });
    const limited = service.lookupUser(OWNER_ID, '175928847299117065', 'basic');
    await expect(limited).rejects.toBeInstanceOf(HttpException);
    await expect(limited).rejects.toMatchObject({ status: 429 });

    botClient.fetchUser.mockResolvedValueOnce({ status: 'ok', payload: { nope: true } });
    await expect(
      service.lookupUser(OWNER_ID, '175928847299117066', 'basic'),
    ).rejects.toBeInstanceOf(BadGatewayException);
  });
});
