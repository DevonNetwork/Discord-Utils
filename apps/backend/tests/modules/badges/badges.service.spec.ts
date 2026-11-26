import { NotFoundException } from '@nestjs/common';
import { Types } from 'mongoose';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { AccountsService } from '../../../src/modules/accounts/accounts.service';
import { BadgesService } from '../../../src/modules/badges/badges.service';

const OWNER_ID = new Types.ObjectId();
const ACCOUNT_ID = new Types.ObjectId().toString();

function createModelMock() {
  return {
    countDocuments: vi.fn(),
    bulkWrite: vi.fn().mockResolvedValue({ upsertedIds: {} }),
    find: vi.fn(),
  };
}

describe('BadgesService', () => {
  let accountsService: AccountsService;
  let completionModel: ReturnType<typeof createModelMock>;
  let unlockModel: ReturnType<typeof createModelMock>;
  let service: BadgesService;

  beforeEach(() => {
    accountsService = {
      resolveAccountSummary: vi.fn().mockResolvedValue({
        id: ACCOUNT_ID,
        discordId: '123456789012345678',
        username: 'tester',
        globalName: null,
        displayName: 'Tester',
        avatar: null,
        avatarUrl: 'https://cdn.discordapp.com/embed/avatars/0.png',
      }),
    } as unknown as AccountsService;

    completionModel = createModelMock();
    unlockModel = createModelMock();
    unlockModel.find.mockReturnValue({
      sort: vi.fn().mockReturnValue({
        lean: vi.fn().mockReturnValue({
          exec: vi.fn().mockResolvedValue([]),
        }),
      }),
    });

    service = new BadgesService(accountsService, completionModel as never, unlockModel as never);
  });

  it('returns empty progress when no connected account exists', async () => {
    vi.mocked(accountsService.resolveAccountSummary).mockResolvedValue(null);

    const result = await service.getBadgesForOwner(OWNER_ID);

    expect(result.account).toBeNull();
    expect(result.completedQuests).toBe(0);
    expect(result.unlocked).toEqual([]);
    expect(result.catalog.length).toBeGreaterThan(0);
  });

  it('records quest completions and atomically upserts newly unlocked level badges', async () => {
    completionModel.countDocuments.mockResolvedValue(3);
    unlockModel.bulkWrite.mockResolvedValue({
      upsertedIds: { 0: new Types.ObjectId(), 1: new Types.ObjectId() },
    });

    const newlyUnlocked = await service.recordQuestCompletionForOwner(
      OWNER_ID,
      '1553154139435835392',
      ACCOUNT_ID,
    );

    expect(completionModel.bulkWrite).toHaveBeenCalledOnce();
    expect(unlockModel.bulkWrite).toHaveBeenCalledOnce();
    expect(newlyUnlocked).toEqual(['level-1', 'level-2']);
  });

  it('returns only newly upserted badges when earlier milestones were already unlocked', async () => {
    completionModel.countDocuments.mockResolvedValue(3);
    unlockModel.bulkWrite.mockResolvedValue({
      upsertedIds: { 1: new Types.ObjectId() },
    });

    const newlyUnlocked = await service.recordQuestCompletionForOwner(
      OWNER_ID,
      '1553154139435835392',
      ACCOUNT_ID,
    );

    expect(newlyUnlocked).toEqual(['level-2']);
  });

  it('handles concurrent MongoDB E11000 duplicate-key races gracefully', async () => {
    completionModel.countDocuments.mockResolvedValue(0);
    unlockModel.bulkWrite.mockRejectedValue({
      writeErrors: [{ code: 11000 }],
    });

    const result = await service.getBadgesForOwner(OWNER_ID);

    expect(result.completedQuests).toBe(0);
    expect(result.level.level).toBe(1);
  });

  it('still ensures baseline level unlocks when syncing an empty quest ID list', async () => {
    completionModel.countDocuments.mockResolvedValue(0);
    unlockModel.bulkWrite.mockResolvedValue({
      upsertedIds: { 0: new Types.ObjectId() },
    });

    const result = await service.syncQuestCompletionsForOwner(OWNER_ID, []);

    expect(completionModel.bulkWrite).not.toHaveBeenCalled();
    expect(unlockModel.bulkWrite).toHaveBeenCalledOnce();
    expect(result.newlyUnlocked).toEqual(['level-1']);
  });

  it('throws when syncing without a connected account', async () => {
    vi.mocked(accountsService.resolveAccountSummary).mockResolvedValue(null);

    await expect(
      service.syncQuestCompletionsForOwner(OWNER_ID, ['1553154139435835392']),
    ).rejects.toBeInstanceOf(NotFoundException);
  });

  it('loads live Discord badges and merges Nitro and Boost unlocks when Discord client is provided', async () => {
    const accountSummary = {
      id: ACCOUNT_ID,
      discordId: '123456789012345678',
      username: 'tester',
      globalName: null,
      displayName: 'Tester',
      avatar: null,
      avatarUrl: 'https://cdn.discordapp.com/embed/avatars/0.png',
    };
    accountsService = {
      resolveAccountSummary: vi.fn().mockResolvedValue(accountSummary),
      resolveDecryptedAccount: vi.fn().mockResolvedValue({
        account: accountSummary,
        token: 'decrypted-test-token',
      }),
    } as unknown as AccountsService;

    const discordClient = {
      fetchUserBadges: vi.fn().mockResolvedValue({
        status: 'loaded',
        fetchedAt: '2026-11-27T00:00:00.000Z',
        badges: [
          {
            id: 'discord-badge-13',
            badgeId: '13',
            name: 'Legacy Username',
            description: 'Unlocked with the release of the username system.',
            levelingInstructions: null,
            infoLabel: 'tester#1234',
            rarity: 1,
            iconUrl: 'https://cdn.discordapp.com/badge-icons/legacy.png',
            simpleIconUrl: 'https://cdn.discordapp.com/badge-icons/legacy.png',
            complexIconUrl: null,
            isEarnable: false,
            owned: true,
            obtainedAt: null,
            currentTierKey: null,
            currentTierName: null,
            nextTierKey: null,
            tiers: [],
          },
        ],
        nitro: {
          active: true,
          months: 12,
          currentBadgeId: 'nitro-12',
          unlockedBadgeIds: ['nitro', 'nitro-1', 'nitro-3', 'nitro-6', 'nitro-12'],
          since: '2025-01-01T00:00:00.000Z',
        },
        boost: {
          active: true,
          months: 3,
          currentBadgeId: 'boost-3',
          unlockedBadgeIds: ['boost-1', 'boost-2', 'boost-3'],
          since: '2026-08-01T00:00:00.000Z',
        },
      }),
    };

    completionModel.countDocuments.mockResolvedValue(3);
    const liveService = new BadgesService(
      accountsService,
      completionModel as never,
      unlockModel as never,
      discordClient as never,
    );

    const result = await liveService.getBadgesForOwner(OWNER_ID, ACCOUNT_ID, {
      includeDiscord: true,
      targetDiscordId: '651322441989226499',
    });

    expect(discordClient.fetchUserBadges).toHaveBeenCalledWith(
      'decrypted-test-token',
      '651322441989226499',
    );
    expect(result.discord?.status).toBe('loaded');
    expect(result.unlocked.map((entry) => entry.badgeId)).toEqual(
      expect.arrayContaining(['nitro', 'nitro-12', 'boost-1', 'boost-3']),
    );

    await liveService.getBadgesForOwner(OWNER_ID, ACCOUNT_ID, { includeDiscord: false });
    expect(discordClient.fetchUserBadges).toHaveBeenCalledTimes(1);
    expect(accountsService.resolveAccountSummary).toHaveBeenCalledTimes(1);
  });
});
