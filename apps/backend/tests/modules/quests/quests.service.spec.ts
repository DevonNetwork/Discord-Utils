import { DiscordQuestRewardType, type DiscordQuest } from '@discord-utils/shared';
import { Types, type Model } from 'mongoose';
import { describe, expect, it, vi } from 'vitest';
import type { AccountsService } from '../../../src/modules/accounts/accounts.service';
import type { DiscordAccountClient } from '../../../src/modules/accounts/discord-account.client';
import { QuestsService } from '../../../src/modules/quests/quests.service';
import type { SeenQuestsDocument } from '../../../src/modules/quests/schemas/seen-quests.schema';

const SAMPLE_LIVE_QUEST: DiscordQuest = {
  id: '1553154139435835392',
  config: {
    id: '1553154139435835392',
    config_version: 2,
    starts_at: '2026-10-14T17:00:00+00:00',
    expires_at: '2026-10-29T00:00:00+00:00',
    features: [15],
    application: {
      id: '545364944258990091',
      name: 'Discord',
    },
    assets: {
      hero: 'quests/1553154139435835392/1557503614157725716.jpg',
    },
    colors: {
      primary: '#4752C4',
      secondary: '#000000',
    },
    messages: {
      quest_name: 'Firefox Browser',
      game_title: "Firefox's Brand New Look",
      game_publisher: 'Mozilla',
    },
    task_config_v2: {
      tasks: {
        WATCH_VIDEO: {
          type: 'WATCH_VIDEO',
          target: 142,
        },
      },
      join_operator: 'or',
    },
    rewards_config: {
      assignment_method: 1,
      rewards: [
        {
          type: DiscordQuestRewardType.VIRTUAL_CURRENCY,
          sku_id: '1287881739531976815',
          messages: {
            name: '200 Orbs',
            name_with_article: '200 Orbs',
          },
          orb_quantity: 200,
        },
      ],
      platforms: [0],
    },
  },
  user_status: null,
  targeted_content: [],
  ad_context: null,
  preview: false,
};

function createSeenQuestsModel() {
  return {
    findOne: vi.fn(() => ({ exec: () => Promise.resolve(null) })),
    updateOne: vi.fn(() => ({ exec: () => Promise.resolve({ acknowledged: true }) })),
  } as unknown as Model<SeenQuestsDocument>;
}

describe('QuestsService', () => {
  it('returns static fallback marker when no connected token account exists', async () => {
    const accountsService = {
      resolveDecryptedAccount: vi.fn().mockResolvedValue(null),
    } as unknown as AccountsService;

    const discordClient = {
      fetchAvailableQuests: vi.fn(),
    } as unknown as DiscordAccountClient;

    const service = new QuestsService(accountsService, discordClient, createSeenQuestsModel());
    const now = new Date('2026-11-23T20:00:00.000Z');
    const result = await service.fetchQuestsForOwner(new Types.ObjectId(), undefined, now);

    expect(result).toEqual({
      source: 'static',
      account: null,
      fetchedAt: now.toISOString(),
      quests: [],
    });
    expect(discordClient.fetchAvailableQuests).not.toHaveBeenCalled();
  });

  it('fetches live quests from Discord using the decrypted active account token', async () => {
    const ownerUserId = new Types.ObjectId();
    const accountSummary = {
      id: '660000000000000000000001',
      discordId: '175928847299117063',
      username: 'devon',
      globalName: 'Devon',
      displayName: 'Devon',
      avatar: null,
      avatarUrl: 'https://cdn.discordapp.com/embed/avatars/0.png',
    };

    const accountsService = {
      resolveDecryptedAccount: vi.fn().mockResolvedValue({
        account: accountSummary,
        token: 'decrypted-discord-token',
      }),
    } as unknown as AccountsService;

    const discordClient = {
      fetchAvailableQuests: vi.fn().mockResolvedValue([SAMPLE_LIVE_QUEST]),
    } as unknown as DiscordAccountClient;

    const service = new QuestsService(accountsService, discordClient, createSeenQuestsModel());
    const now = new Date('2026-10-20T20:05:00.000Z');
    const result = await service.fetchQuestsForOwner(ownerUserId, undefined, now);

    expect(discordClient.fetchAvailableQuests).toHaveBeenCalledWith('decrypted-discord-token');
    expect(result.source).toBe('discord');
    expect(result.account).toEqual(accountSummary);
    expect(result.quests).toHaveLength(1);
    expect(result.quests[0]?.id).toBe(SAMPLE_LIVE_QUEST.id);
  });

  it('filters out expired uncompleted and preview quests while keeping active and completed quests', async () => {
    const activeQuest: DiscordQuest = {
      ...SAMPLE_LIVE_QUEST,
      id: '1553154139435835393',
      config: {
        ...SAMPLE_LIVE_QUEST.config,
        id: '1553154139435835393',
        expires_at: '2026-11-30T00:00:00+00:00',
      },
    };
    const expiredCompletedQuest: DiscordQuest = {
      ...SAMPLE_LIVE_QUEST,
      id: '1553154139435835394',
      user_status: {
        enrolled_at: '2026-10-15T00:00:00+00:00',
        completed_at: '2026-10-15T00:05:00+00:00',
      },
    };
    const previewQuest: DiscordQuest = {
      ...activeQuest,
      id: '1553154139435835395',
      preview: true,
    };

    const accountsService = {
      resolveDecryptedAccount: vi.fn().mockResolvedValue({
        account: { id: '660000000000000000000001' },
        token: 'decrypted-discord-token',
      }),
    } as unknown as AccountsService;
    const discordClient = {
      fetchAvailableQuests: vi
        .fn()
        .mockResolvedValue([SAMPLE_LIVE_QUEST, activeQuest, expiredCompletedQuest, previewQuest]),
    } as unknown as DiscordAccountClient;

    const service = new QuestsService(accountsService, discordClient, createSeenQuestsModel());
    const now = new Date('2026-11-23T20:05:00.000Z');
    const result = await service.fetchQuestsForOwner(new Types.ObjectId(), undefined, now);

    expect(result.source).toBe('discord');
    expect(result.quests.map((quest) => quest.id)).toEqual([
      activeQuest.id,
      expiredCompletedQuest.id,
    ]);
  });
});

describe('QuestsService seen quests', () => {
  const OWNER_ID = new Types.ObjectId();
  const ACCOUNT_A = '660000000000000000000001';
  const ACCOUNT_B = '660000000000000000000002';

  function createService(options: { accountId?: string | null; storedQuestIds?: string[] } = {}) {
    const accountsService = {
      resolveAccountSummary: vi
        .fn()
        .mockImplementation((_ownerUserId: Types.ObjectId, accountId?: string) => {
          const resolvedAccountId = accountId ?? options.accountId ?? null;
          return Promise.resolve(resolvedAccountId ? { id: resolvedAccountId } : null);
        }),
    } as unknown as AccountsService;

    const seenQuestsModel = {
      findOne: vi.fn(() => ({
        exec: () =>
          Promise.resolve(options.storedQuestIds ? { questIds: options.storedQuestIds } : null),
      })),
      updateOne: vi.fn(() => ({ exec: () => Promise.resolve({ acknowledged: true }) })),
    } as unknown as Model<SeenQuestsDocument>;

    const service = new QuestsService(accountsService, {} as DiscordAccountClient, seenQuestsModel);

    return { service, seenQuestsModel, accountsService };
  }

  it('returns the stored quest IDs for the active account', async () => {
    const { service } = createService({ accountId: ACCOUNT_A, storedQuestIds: ['1', '2'] });

    await expect(service.getSeenQuests(OWNER_ID)).resolves.toEqual({
      accountId: ACCOUNT_A,
      questIds: ['1', '2'],
      hasHistory: true,
    });
  });

  it('returns an empty set when no connected account exists', async () => {
    const { service, seenQuestsModel } = createService({ accountId: null });

    await expect(service.getSeenQuests(OWNER_ID)).resolves.toEqual({
      accountId: null,
      questIds: [],
      hasHistory: false,
    });
    expect(seenQuestsModel.findOne).not.toHaveBeenCalled();
  });

  it('keeps the seen set separate per connected account', async () => {
    const { service, seenQuestsModel } = createService();

    await service.markQuestsSeen(OWNER_ID, ['1553154139435835392'], ACCOUNT_A);
    await service.markQuestsSeen(OWNER_ID, ['1553154139435835393'], ACCOUNT_B);

    const filters = vi.mocked(seenQuestsModel.updateOne).mock.calls.map((call) => call[0]);

    expect(filters).toEqual([
      { ownerUserId: OWNER_ID, connectedAccountId: new Types.ObjectId(ACCOUNT_A) },
      { ownerUserId: OWNER_ID, connectedAccountId: new Types.ObjectId(ACCOUNT_B) },
    ]);
  });

  it('stores the list it was given, de-duplicated, so the set stays pruned to live quests', async () => {
    const { service, seenQuestsModel } = createService({ accountId: ACCOUNT_A });

    await expect(
      service.markQuestsSeen(OWNER_ID, ['1553154139435835392', '1553154139435835392']),
    ).resolves.toEqual({
      accountId: ACCOUNT_A,
      questIds: ['1553154139435835392'],
      hasHistory: true,
    });

    expect(vi.mocked(seenQuestsModel.updateOne).mock.calls[0]?.[1]).toEqual({
      $set: { questIds: ['1553154139435835392'] },
    });
  });

  it('reports no history when the account has never stored a seen set', async () => {
    const { service } = createService({ accountId: ACCOUNT_A });

    await expect(service.getSeenQuests(OWNER_ID)).resolves.toEqual({
      accountId: ACCOUNT_A,
      questIds: [],
      hasHistory: false,
    });
  });
});
