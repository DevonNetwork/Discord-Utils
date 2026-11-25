import { DiscordQuestRewardType, type DiscordQuest } from '@discord-utils/shared';
import { Types } from 'mongoose';
import { describe, expect, it, vi } from 'vitest';
import type { AccountsService } from '../../../src/modules/accounts/accounts.service';
import type { DiscordAccountClient } from '../../../src/modules/accounts/discord-account.client';
import { QuestsService } from '../../../src/modules/quests/quests.service';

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

describe('QuestsService', () => {
  it('returns static fallback marker when no connected token account exists', async () => {
    const accountsService = {
      resolveDecryptedAccount: vi.fn().mockResolvedValue(null),
    } as unknown as AccountsService;

    const discordClient = {
      fetchAvailableQuests: vi.fn(),
    } as unknown as DiscordAccountClient;

    const service = new QuestsService(accountsService, discordClient);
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

    const service = new QuestsService(accountsService, discordClient);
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

    const service = new QuestsService(accountsService, discordClient);
    const now = new Date('2026-11-23T20:05:00.000Z');
    const result = await service.fetchQuestsForOwner(new Types.ObjectId(), undefined, now);

    expect(result.source).toBe('discord');
    expect(result.quests.map((quest) => quest.id)).toEqual([
      activeQuest.id,
      expiredCompletedQuest.id,
    ]);
  });
});
