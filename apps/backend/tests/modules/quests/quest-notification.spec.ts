import type { ConfigService } from '@nestjs/config';
import { DiscordQuestRewardType, type DiscordQuest } from '@discord-utils/shared';
import { Types, type Model } from 'mongoose';
import { describe, expect, it, vi } from 'vitest';
import type { AppEnv } from '../../../src/config/env.validation';
import type { AccountsService } from '../../../src/modules/accounts/accounts.service';
import type { DiscordWebhookClient } from '../../../src/modules/quests/discord-webhook.client';
import { QuestBannerColorService } from '../../../src/modules/quests/quest-banner-color.service';
import {
  computeNextDelayMs,
  QUEST_NOTIFICATION_INTERVAL_MS,
} from '../../../src/modules/quests/quest-notification.scheduler';
import {
  MAX_NOTIFICATIONS_PER_TICK,
  QuestNotificationService,
  WEBHOOK_GONE_REASON,
} from '../../../src/modules/quests/quest-notification.service';
import type { QuestWebhookDocument } from '../../../src/modules/quests/schemas/quest-webhook.schema';
import type { SeenQuestsDocument } from '../../../src/modules/quests/schemas/seen-quests.schema';
import { TokenCryptoService } from '../../../src/modules/oauth/token-crypto.service';

const OWNER_ID = new Types.ObjectId();
const ACCOUNT_ID = new Types.ObjectId();
const WEBHOOK_URL =
  'https://discord.com/api/webhooks/123456789012345678/abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789_-';

function buildQuest(id: string, questName = 'Firefox Browser'): DiscordQuest {
  return {
    id,
    config: {
      id,
      config_version: 2,
      starts_at: '2026-10-14T17:00:00+00:00',
      expires_at: '2027-12-29T00:00:00+00:00',
      features: [15],
      application: {
        id: '545364944258990091',
        name: 'Discord',
      },
      assets: {
        hero: `quests/${id}/1557503614157725716.jpg`,
      },
      colors: {
        primary: '#4752C4',
        secondary: '#000000',
      },
      messages: {
        quest_name: questName,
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
}

function createWebhookModel(options: {
  webhookDocument?: Record<string, unknown> | null;
  onUpdate?: (filter: unknown, update: unknown) => void;
}): Model<QuestWebhookDocument> {
  return {
    findOne: vi.fn(() => ({ exec: () => Promise.resolve(options.webhookDocument ?? null) })),
    findOneAndUpdate: vi.fn((_filter: unknown, update: { $set: Record<string, unknown> }) => ({
      exec: () =>
        Promise.resolve({
          ...(options.webhookDocument ?? {}),
          ownerUserId: OWNER_ID,
          connectedAccountId: ACCOUNT_ID,
          ...update.$set,
        }),
    })),
    updateOne: vi.fn((filter: unknown, update: unknown) => {
      options.onUpdate?.(filter, update);
      return { exec: () => Promise.resolve({ acknowledged: true }) };
    }),
    deleteOne: vi.fn(() => ({ exec: () => Promise.resolve({ acknowledged: true }) })),
    find: vi.fn(() => ({ limit: () => ({ exec: () => Promise.resolve([]) }) })),
  } as unknown as Model<QuestWebhookDocument>;
}

function createSeenQuestsModel(options: {
  seenDocument?: { questIds: string[] } | null;
  onUpdate?: (filter: unknown, update: unknown) => void;
}): Model<SeenQuestsDocument> {
  return {
    findOne: vi.fn(() => ({ exec: () => Promise.resolve(options.seenDocument ?? null) })),
    updateOne: vi.fn((filter: unknown, update: unknown) => {
      options.onUpdate?.(filter, update);
      return { exec: () => Promise.resolve({ acknowledged: true }) };
    }),
  } as unknown as Model<SeenQuestsDocument>;
}

function createService(options: {
  send?: (url: string, payload: unknown) => Promise<string>;
  account?: boolean;
  webhookDocument?: Record<string, unknown> | null;
  seenDocument?: { questIds: string[]; questAccentColors?: Record<string, number> } | null;
  accentColor?: number | null;
}) {
  const webhookUpdates: { filter: unknown; update: unknown }[] = [];
  const seenUpdates: { filter: unknown; update: unknown }[] = [];

  const webhookModel = createWebhookModel({
    webhookDocument: options.webhookDocument,
    onUpdate: (filter, update) => webhookUpdates.push({ filter, update }),
  });
  const seenQuestsModel = createSeenQuestsModel({
    seenDocument: options.seenDocument,
    onUpdate: (filter, update) => seenUpdates.push({ filter, update }),
  });

  const tokenCrypto = new TokenCryptoService({
    get: () => 'test-encryption-key-for-quest-notifications',
  } as unknown as ConfigService<AppEnv, true>);

  const webhookClient = {
    send: vi.fn(options.send ?? (async () => 'sent')),
  } as unknown as DiscordWebhookClient;

  const bannerColor = {
    extractAccentColor: vi.fn().mockResolvedValue(options.accentColor ?? null),
  } as unknown as QuestBannerColorService;

  const accountsService = {
    resolveAccountSummary: vi
      .fn()
      .mockResolvedValue(
        options.account === false
          ? null
          : { id: ACCOUNT_ID.toString(), provider: 'discord', displayName: 'Kevy' },
      ),
  } as unknown as AccountsService;

  const service = new QuestNotificationService(
    accountsService,
    tokenCrypto,
    webhookClient,
    bannerColor,
    webhookModel,
    seenQuestsModel,
  );

  return {
    service,
    webhookClient,
    bannerColor,
    tokenCrypto,
    webhookUpdates,
    seenUpdates,
    webhookModel,
  };
}

function readSavedWebhook(webhookModel: Model<QuestWebhookDocument>): {
  encryptedWebhookUrl: string;
  mentionType: string;
  mentionId: string | null;
} {
  const findOneAndUpdate = webhookModel.findOneAndUpdate as unknown as {
    mock: {
      calls: [unknown, { $set: Record<string, unknown> }][];
    };
  };

  const update = findOneAndUpdate.mock.calls[0]?.[1].$set ?? {};

  return {
    encryptedWebhookUrl: String(update.encryptedWebhookUrl),
    mentionType: String(update.mentionType),
    mentionId: (update.mentionId ?? null) as string | null,
  };
}

const TARGET = {
  ownerUserId: OWNER_ID,
  connectedAccountId: ACCOUNT_ID,
  webhookUrl: WEBHOOK_URL,
  mention: { type: 'none' as const, id: null },
};

describe('QuestNotificationService webhook settings', () => {
  it('stores the webhook encrypted and never returns it in plain text', async () => {
    const { service, tokenCrypto, webhookModel } = createService({});

    const settings = await service.saveSettings(OWNER_ID, { webhookUrl: WEBHOOK_URL });

    expect(settings.enabled).toBe(true);
    expect(settings.maskedWebhookUrl).toContain('123456789012345678');
    expect(settings.maskedWebhookUrl).not.toContain('abcdefghijklmnopqrstuvwxyz');

    const stored = readSavedWebhook(webhookModel);
    expect(stored.encryptedWebhookUrl).not.toContain('abcdefghijklmnopqrstuvwxyz');
    expect(stored.encryptedWebhookUrl.startsWith('v1:')).toBe(true);
    expect(tokenCrypto.decrypt(stored.encryptedWebhookUrl)).toBe(WEBHOOK_URL);
  });

  it('trims the URL and stores the chosen mention', async () => {
    const { service, tokenCrypto, webhookModel } = createService({});

    const settings = await service.saveSettings(OWNER_ID, {
      webhookUrl: `  ${WEBHOOK_URL}  `,
      mention: { type: 'role', id: '123456789012345678' },
    });

    const stored = readSavedWebhook(webhookModel);
    expect(tokenCrypto.decrypt(stored.encryptedWebhookUrl)).toBe(WEBHOOK_URL);
    expect(stored.mentionType).toBe('role');
    expect(stored.mentionId).toBe('123456789012345678');
    expect(settings.mention).toEqual({ type: 'role', id: '123456789012345678' });
  });

  it('changes only the mention when no URL is sent', async () => {
    const { service, webhookModel } = createService({
      webhookDocument: {
        ownerUserId: OWNER_ID,
        connectedAccountId: ACCOUNT_ID,
        encryptedWebhookUrl: new TokenCryptoService({
          get: () => 'test-encryption-key-for-quest-notifications',
        } as unknown as ConfigService<AppEnv, true>).encrypt(WEBHOOK_URL),
        enabled: true,
        disabledReason: null,
        mentionType: 'none',
        mentionId: null,
      },
    });

    const settings = await service.saveSettings(OWNER_ID, {
      mention: { type: 'everyone', id: null },
    });

    const findOneAndUpdate = webhookModel.findOneAndUpdate as unknown as {
      mock: { calls: [unknown, { $set: Record<string, unknown> }, unknown][] };
    };
    const update = findOneAndUpdate.mock.calls[0]?.[1].$set ?? {};

    expect(update.encryptedWebhookUrl).toBeUndefined();
    expect(update.mentionType).toBe('everyone');
    expect(settings.mention).toEqual({ type: 'everyone', id: null });
  });

  it('returns empty settings when the account cannot be resolved', async () => {
    const { service } = createService({ account: false });

    const settings = await service.getSettings(OWNER_ID);

    expect(settings).toEqual({
      accountId: null,
      enabled: false,
      maskedWebhookUrl: null,
      disabledReason: null,
      mention: { type: 'none', id: null },
    });
  });

  it('removes the stored webhook', async () => {
    const { service, webhookModel } = createService({});

    const settings = await service.removeSettings(OWNER_ID);

    expect(webhookModel.deleteOne).toHaveBeenCalledTimes(1);
    expect(settings.maskedWebhookUrl).toBeNull();
    expect(settings.enabled).toBe(false);
    expect(settings.mention).toEqual({ type: 'none', id: null });
  });
});

describe('QuestNotificationService delivery', () => {
  it('reports nothing on the first sync and records the quest list', async () => {
    const { service, webhookClient, seenUpdates } = createService({ seenDocument: null });

    const sentCount = await service.notifyNewQuests(TARGET, [buildQuest('1'), buildQuest('2')]);

    expect(sentCount).toBe(0);
    expect(webhookClient.send).not.toHaveBeenCalled();
    expect(seenUpdates).toHaveLength(1);
  });

  it('posts one Components V2 message per unseen quest and skips the seen ones', async () => {
    const { service, webhookClient } = createService({
      seenDocument: { questIds: ['1'] },
    });

    const sentCount = await service.notifyNewQuests(TARGET, [
      buildQuest('1'),
      buildQuest('2', 'Rocket League'),
    ]);

    expect(sentCount).toBe(1);
    expect(webhookClient.send).toHaveBeenCalledTimes(1);

    const calls = (webhookClient.send as unknown as { mock: { calls: unknown[][] } }).mock.calls;
    const firstCall = (calls[0] ?? []) as unknown[];
    const url = firstCall[0] as string;
    const payload = firstCall[1] as {
      flags: number;
      allowed_mentions: { parse: string[] };
      components: { type: number; components?: { type: number; content?: string }[] }[];
    };

    expect(url).toBe(WEBHOOK_URL);
    expect(payload).not.toHaveProperty('username');
    expect(payload.flags).toBe(32768);
    expect(payload.allowed_mentions).toEqual({ parse: [] });
    expect(payload.components[0]?.type).toBe(17);
    expect(payload.components[0]?.components?.[0]?.content).toContain('Rocket League');
  });

  it('includes the saved mention in the message', async () => {
    const { service, webhookClient } = createService({ seenDocument: { questIds: [] } });

    await service.notifyNewQuests({ ...TARGET, mention: { type: 'everyone', id: null } }, [
      buildQuest('1'),
    ]);

    const calls = (webhookClient.send as unknown as { mock: { calls: unknown[][] } }).mock.calls;
    const payload = ((calls[0] ?? []) as unknown[])[1] as {
      allowed_mentions: { parse: string[] };
      components: { components?: { type: number; content?: string }[] }[];
    };

    expect(payload.allowed_mentions).toEqual({ parse: ['everyone'] });
    expect(payload.components[0]?.components?.[0]).toEqual({ type: 10, content: '@everyone' });
  });

  it('omits the accent colour when the banner cannot be read', async () => {
    const { service, webhookClient, seenUpdates } = createService({
      seenDocument: { questIds: [] },
      accentColor: null,
    });

    await service.notifyNewQuests(TARGET, [buildQuest('1')]);

    const calls = (webhookClient.send as unknown as { mock: { calls: unknown[][] } }).mock.calls;
    const payload = ((calls[0] ?? []) as unknown[])[1] as {
      components: { accent_color?: number }[];
    };

    expect(payload.components[0]?.accent_color).toBeUndefined();
    expect(JSON.stringify(seenUpdates[0]?.update)).not.toContain('questAccentColors');
  });

  it('uses the banner colour and caches it with the seen record', async () => {
    const { service, webhookClient, seenUpdates } = createService({
      seenDocument: { questIds: [] },
      accentColor: 0x2f6f8f,
    });

    await service.notifyNewQuests(TARGET, [buildQuest('1')]);

    const calls = (webhookClient.send as unknown as { mock: { calls: unknown[][] } }).mock.calls;
    const payload = ((calls[0] ?? []) as unknown[])[1] as {
      components: { accent_color?: number }[];
    };

    expect(payload.components[0]?.accent_color).toBe(0x2f6f8f);
    expect(JSON.stringify(seenUpdates[0]?.update)).toContain('questAccentColors');
  });

  it('reuses a cached colour instead of decoding the banner again', async () => {
    const { service, bannerColor } = createService({
      seenDocument: { questIds: ['1'], questAccentColors: { '1': 0x2f6f8f } },
      accentColor: 0x123456,
    });

    await service.notifyNewQuests(TARGET, [buildQuest('1')]);

    expect(bannerColor.extractAccentColor).not.toHaveBeenCalled();
  });

  it('caps notifications per tick', async () => {
    const { service, webhookClient } = createService({ seenDocument: { questIds: [] } });
    const quests = Array.from({ length: 9 }, (_, index) => buildQuest(`${index + 1}`));

    const sentCount = await service.notifyNewQuests(TARGET, quests);

    expect(sentCount).toBe(MAX_NOTIFICATIONS_PER_TICK);
    expect(webhookClient.send).toHaveBeenCalledTimes(MAX_NOTIFICATIONS_PER_TICK);
  });

  it('disables the webhook for the account when Discord reports it gone', async () => {
    const { service, webhookClient, webhookUpdates, seenUpdates } = createService({
      seenDocument: { questIds: [] },
      send: async () => 'gone',
    });

    const sentCount = await service.notifyNewQuests(TARGET, [buildQuest('1'), buildQuest('2')]);

    expect(sentCount).toBe(0);
    expect(webhookClient.send).toHaveBeenCalledTimes(1);
    expect(webhookUpdates).toHaveLength(1);
    expect(webhookUpdates[0]?.update).toEqual({
      $set: { enabled: false, disabledReason: WEBHOOK_GONE_REASON },
    });
    expect(seenUpdates).toHaveLength(0);
  });

  it('stops without disabling when the webhook is rate limited', async () => {
    const { service, webhookUpdates, seenUpdates } = createService({
      seenDocument: { questIds: [] },
      send: async () => 'rate_limited',
    });

    const sentCount = await service.notifyNewQuests(TARGET, [buildQuest('1')]);

    expect(sentCount).toBe(0);
    expect(webhookUpdates).toHaveLength(0);
    expect(seenUpdates).toHaveLength(0);
  });
});

describe('computeNextDelayMs', () => {
  it('uses the five minute base interval with no jitter at random 0', () => {
    expect(computeNextDelayMs(0, 0)).toBe(QUEST_NOTIFICATION_INTERVAL_MS);
  });

  it('adds at most fifty percent jitter', () => {
    expect(computeNextDelayMs(0, 1)).toBe(QUEST_NOTIFICATION_INTERVAL_MS * 1.5);
    expect(computeNextDelayMs(0, 0.5)).toBe(QUEST_NOTIFICATION_INTERVAL_MS * 1.25);
  });

  it('backs off after consecutive failures and caps the factor at four', () => {
    expect(computeNextDelayMs(1, 0)).toBe(QUEST_NOTIFICATION_INTERVAL_MS);
    expect(computeNextDelayMs(2, 0)).toBe(QUEST_NOTIFICATION_INTERVAL_MS * 2);
    expect(computeNextDelayMs(3, 0)).toBe(QUEST_NOTIFICATION_INTERVAL_MS * 4);
    expect(computeNextDelayMs(9, 0)).toBe(QUEST_NOTIFICATION_INTERVAL_MS * 4);
  });
});

describe('QuestBannerColorService', () => {
  it('returns null when the quest has no banner', async () => {
    const service = new QuestBannerColorService();

    await expect(service.extractAccentColor(null)).resolves.toBeNull();
    await expect(service.extractAccentColor('')).resolves.toBeNull();
  });
});
