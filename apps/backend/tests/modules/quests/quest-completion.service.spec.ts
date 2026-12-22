import { BadRequestException, NotFoundException } from '@nestjs/common';
import { DiscordQuestRewardType, type DiscordQuest } from '@discord-utils/shared';
import { Types } from 'mongoose';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { AccountsService } from '../../../src/modules/accounts/accounts.service';
import type { DiscordAccountClient } from '../../../src/modules/accounts/discord-account.client';
import {
  QuestExpiredException,
  type QuestCompletionClient,
} from '../../../src/modules/quests/quest-completion.client';
import { QuestCompletionService } from '../../../src/modules/quests/quest-completion.service';

const QUEST_ID = '1553154139435835392';
const APP_ID = '545364944258990091';
const OWNER_ID = new Types.ObjectId();
const TOKEN = 'decrypted-discord-token';

function makeQuest(
  tasks: Record<string, { type: string; target: number; applications?: { id: string }[] }>,
  overrides: { enrolled?: boolean; completed?: boolean; joinOperator?: 'or' | 'and' } = {},
): DiscordQuest {
  return {
    id: QUEST_ID,
    config: {
      id: QUEST_ID,
      config_version: 2,
      starts_at: '2026-10-14T17:00:00+00:00',
      expires_at: '2026-11-29T00:00:00+00:00',
      features: [],
      application: { id: APP_ID, name: 'Test App' },
      assets: {},
      colors: { primary: '#5865F2', secondary: '#111216' },
      messages: {
        quest_name: 'Test Quest',
        game_title: 'Test Game',
        game_publisher: 'Test Publisher',
      },
      task_config_v2: { tasks, join_operator: overrides.joinOperator ?? 'or' },
      rewards_config: {
        assignment_method: 1,
        rewards: [
          {
            type: DiscordQuestRewardType.VIRTUAL_CURRENCY,
            sku_id: '1287881739531976815',
            messages: { name: '200 Orbs', name_with_article: '200 Orbs' },
            orb_quantity: 200,
          },
        ],
        platforms: [],
      },
    },
    user_status: {
      enrolled_at: overrides.enrolled ? '2026-11-23T19:00:00+00:00' : null,
      completed_at: overrides.completed ? '2026-11-23T19:05:00+00:00' : null,
    },
    targeted_content: [],
    ad_context: null,
    preview: false,
  };
}

class ImmediateQuestCompletionService extends QuestCompletionService {
  readonly waits: number[] = [];
  serverNowMs = Date.parse('2026-11-24T00:00:00.000Z');

  protected override async wait(ms: number): Promise<void> {
    if (ms > 0) {
      this.waits.push(ms);
      this.serverNowMs += ms;
    }
    return Promise.resolve();
  }

  protected override getServerNowMs(): number {
    return this.serverNowMs;
  }
}

describe('QuestCompletionService', () => {
  let accountsService: AccountsService;
  let discordAccountClient: DiscordAccountClient;
  let completionClient: QuestCompletionClient;
  let service: QuestCompletionService;

  beforeEach(() => {
    accountsService = {
      resolveDecryptedAccount: vi.fn().mockResolvedValue({
        account: { id: 'account-1' },
        token: TOKEN,
      }),
    } as unknown as AccountsService;
    discordAccountClient = {
      fetchAvailableQuests: vi.fn(),
    } as unknown as DiscordAccountClient;
    completionClient = {
      enrollQuest: vi.fn().mockResolvedValue(undefined),
      reportVideoProgress: vi.fn().mockResolvedValue(undefined),
      sendHeartbeat: vi.fn().mockResolvedValue(null),
      requestApplicationAuthCode: vi.fn().mockResolvedValue('auth-code'),
      requestProxyTicket: vi.fn().mockResolvedValue('proxy-ticket'),
      completeAchievementQuest: vi.fn().mockResolvedValue(true),
    } as unknown as QuestCompletionClient;
    service = new ImmediateQuestCompletionService(
      accountsService,
      discordAccountClient,
      completionClient,
    );
  });

  function setQuest(quest: DiscordQuest): void {
    vi.mocked(discordAccountClient.fetchAvailableQuests).mockResolvedValue([quest]);
  }

  it('enrolls and reports incremental video timestamps up to the task target', async () => {
    vi.spyOn(Math, 'random').mockReturnValue(0);
    setQuest(makeQuest({ WATCH_VIDEO: { type: 'WATCH_VIDEO', target: 12 } }));

    const result = await service.completeQuestForOwner(OWNER_ID, QUEST_ID);

    expect(completionClient.enrollQuest).toHaveBeenCalledWith(TOKEN, QUEST_ID, {
      trafficMetadataSealed: null,
    });
    expect(completionClient.reportVideoProgress).toHaveBeenCalledTimes(2);
    expect(completionClient.reportVideoProgress).toHaveBeenNthCalledWith(1, TOKEN, QUEST_ID, 6);
    expect(completionClient.reportVideoProgress).toHaveBeenNthCalledWith(2, TOKEN, QUEST_ID, 12);
    expect(result).toEqual({
      questId: QUEST_ID,
      status: 'completed',
      taskType: 'WATCH_VIDEO',
      message: 'Completed the watch video quest.',
    });
    vi.restoreAllMocks();
  });

  it('sends heartbeats until the play target is reached and finishes with a terminal heartbeat', async () => {
    setQuest(
      makeQuest(
        {
          PLAY_ON_DESKTOP: {
            type: 'PLAY_ON_DESKTOP',
            target: 8,
            applications: [{ id: APP_ID }],
          },
        },
        { enrolled: true },
      ),
    );
    vi.mocked(completionClient.sendHeartbeat)
      .mockResolvedValueOnce({
        quest_id: QUEST_ID,
        progress: { PLAY_ON_DESKTOP: { value: 8 } },
      })
      .mockResolvedValueOnce({ quest_id: QUEST_ID });

    const result = await service.completeQuestForOwner(OWNER_ID, QUEST_ID);

    expect(completionClient.enrollQuest).not.toHaveBeenCalled();
    expect(completionClient.sendHeartbeat).toHaveBeenCalledTimes(2);
    expect(completionClient.sendHeartbeat).toHaveBeenNthCalledWith(1, TOKEN, QUEST_ID, {
      applicationId: APP_ID,
      applicationName: 'Test App',
      terminal: false,
    });
    expect(completionClient.sendHeartbeat).toHaveBeenNthCalledWith(2, TOKEN, QUEST_ID, {
      applicationId: APP_ID,
      applicationName: 'Test App',
      terminal: true,
    });
    expect(result.status).toBe('completed');
  });

  it('completes achievement quests through the application proxy', async () => {
    setQuest(
      makeQuest({
        ACHIEVEMENT_IN_ACTIVITY: {
          type: 'ACHIEVEMENT_IN_ACTIVITY',
          target: 60,
          applications: [{ id: APP_ID }],
        },
      }),
    );

    const result = await service.completeQuestForOwner(OWNER_ID, QUEST_ID);

    expect(completionClient.requestApplicationAuthCode).toHaveBeenCalledWith(TOKEN, APP_ID);
    expect(completionClient.requestProxyTicket).toHaveBeenCalledWith(TOKEN, APP_ID);
    expect(completionClient.completeAchievementQuest).toHaveBeenCalledWith({
      applicationId: APP_ID,
      authCode: 'auth-code',
      progress: 60,
      questId: QUEST_ID,
      proxyTicket: 'proxy-ticket',
    });
    expect(result.status).toBe('completed');
  });

  it('skips quests that are already completed or cannot be auto-completed', async () => {
    setQuest(makeQuest({ WATCH_VIDEO: { type: 'WATCH_VIDEO', target: 30 } }, { completed: true }));
    const completed = await service.completeQuestForOwner(OWNER_ID, QUEST_ID);
    expect(completed.status).toBe('already_completed');

    setQuest(makeQuest({ STREAM_ON_DESKTOP: { type: 'STREAM_ON_DESKTOP', target: 30 } }));
    const unsupported = await service.completeQuestForOwner(OWNER_ID, QUEST_ID);
    expect(unsupported.status).toBe('unsupported');
    expect(completionClient.enrollQuest).not.toHaveBeenCalled();
  });

  it('reports failure when the activity proxy rejects the progress', async () => {
    setQuest(
      makeQuest({
        ACHIEVEMENT_IN_ACTIVITY: {
          type: 'ACHIEVEMENT_IN_ACTIVITY',
          target: 60,
          applications: [{ id: APP_ID }],
        },
      }),
    );
    vi.mocked(completionClient.completeAchievementQuest).mockResolvedValue(false);

    const result = await service.completeQuestForOwner(OWNER_ID, QUEST_ID);
    expect(result.status).toBe('failed');
  });

  it('requires a connected token account', async () => {
    vi.mocked(accountsService.resolveDecryptedAccount).mockResolvedValue(null);

    await expect(service.completeQuestForOwner(OWNER_ID, QUEST_ID)).rejects.toThrow(
      'Connect a Discord account token before completing quests.',
    );
    expect(discordAccountClient.fetchAvailableQuests).not.toHaveBeenCalled();
  });

  it('retries enrollment with a targeted surface fallback when initial enroll returns 404', async () => {
    vi.spyOn(Math, 'random').mockReturnValue(0);
    const targetedQuest = makeQuest({ WATCH_VIDEO: { type: 'WATCH_VIDEO', target: 6 } });
    targetedQuest.targeted_content = [24];
    targetedQuest.traffic_metadata_sealed = 'sealed-token';
    setQuest(targetedQuest);
    vi.mocked(completionClient.enrollQuest)
      .mockRejectedValueOnce(
        new NotFoundException('Could not enroll in the quest: Discord returned status 404.'),
      )
      .mockResolvedValueOnce({ quest_id: QUEST_ID, enrolled_at: '2026-11-24T00:00:00+00:00' });

    const result = await service.completeQuestForOwner(OWNER_ID, QUEST_ID);

    expect(completionClient.enrollQuest).toHaveBeenCalledTimes(2);
    expect(completionClient.enrollQuest).toHaveBeenNthCalledWith(1, TOKEN, QUEST_ID, {
      trafficMetadataSealed: 'sealed-token',
    });
    expect(completionClient.enrollQuest).toHaveBeenNthCalledWith(2, TOKEN, QUEST_ID, {
      location: 24,
      isTargeted: true,
      trafficMetadataSealed: 'sealed-token',
    });
    expect(result.status).toBe('completed');
    vi.restoreAllMocks();
  });

  it('skips enrollment for preview-only quests', async () => {
    const previewQuest = makeQuest({ WATCH_VIDEO: { type: 'WATCH_VIDEO', target: 30 } });
    previewQuest.preview = true;
    setQuest(previewQuest);

    const result = await service.completeQuestForOwner(OWNER_ID, QUEST_ID);

    expect(result.status).toBe('failed');
    expect(result.message).toContain('preview');
    expect(completionClient.enrollQuest).not.toHaveBeenCalled();
  });

  it('skips enrollment when the quest has already expired on Discord server time', async () => {
    const expiredQuest = makeQuest({ PLAY_ON_DESKTOP: { type: 'PLAY_ON_DESKTOP', target: 900 } });
    expiredQuest.config.expires_at = '2026-11-23T23:59:59+00:00';
    setQuest(expiredQuest);

    const result = await service.completeQuestForOwner(OWNER_ID, QUEST_ID);

    expect(result.status).toBe('failed');
    expect(result.message).toContain('expired');
    expect(completionClient.enrollQuest).not.toHaveBeenCalled();
  });

  it('does not retry enrollment with fallback options when Discord returns QuestExpiredException', async () => {
    const targetedQuest = makeQuest({ WATCH_VIDEO: { type: 'WATCH_VIDEO', target: 6 } });
    targetedQuest.targeted_content = [24];
    targetedQuest.traffic_metadata_sealed = 'sealed-token';
    setQuest(targetedQuest);
    vi.mocked(completionClient.enrollQuest).mockRejectedValueOnce(
      new QuestExpiredException(
        'Could not enroll in the quest: This quest has expired on Discord (status 404).',
      ),
    );

    await expect(service.completeQuestForOwner(OWNER_ID, QUEST_ID)).rejects.toThrow(
      QuestExpiredException,
    );
    expect(completionClient.enrollQuest).toHaveBeenCalledTimes(1);
  });

  it('resumes already-enrolled video quests from their existing Discord progress', async () => {
    vi.spyOn(Math, 'random').mockReturnValue(0);
    const inProgressQuest = makeQuest(
      { WATCH_VIDEO: { type: 'WATCH_VIDEO', target: 30 } },
      { enrolled: true },
    );
    inProgressQuest.user_status = {
      enrolled_at: '2026-11-23T19:00:00+00:00',
      completed_at: null,
      progress: {
        WATCH_VIDEO: { value: 24 },
      },
    };
    setQuest(inProgressQuest);

    const result = await service.completeQuestForOwner(OWNER_ID, QUEST_ID);

    expect(completionClient.enrollQuest).not.toHaveBeenCalled();
    expect(completionClient.reportVideoProgress).toHaveBeenCalledTimes(1);
    expect(completionClient.reportVideoProgress).toHaveBeenCalledWith(TOKEN, QUEST_ID, 30);
    expect(result.status).toBe('completed');
    vi.restoreAllMocks();
  });

  it('paces freshly enrolled watch quests so timestamps stay within Discord lookahead limits', async () => {
    vi.spyOn(Math, 'random').mockReturnValue(0);
    const immediateService = service as ImmediateQuestCompletionService;
    setQuest(makeQuest({ WATCH_VIDEO: { type: 'WATCH_VIDEO', target: 18 } }));
    vi.mocked(completionClient.enrollQuest).mockResolvedValue({
      quest_id: QUEST_ID,
      enrolled_at: new Date(immediateService.serverNowMs).toISOString(),
    });

    const result = await immediateService.completeQuestForOwner(OWNER_ID, QUEST_ID);

    expect(result.status).toBe('completed');
    expect(completionClient.reportVideoProgress).toHaveBeenNthCalledWith(1, TOKEN, QUEST_ID, 6);
    expect(completionClient.reportVideoProgress).toHaveBeenNthCalledWith(2, TOKEN, QUEST_ID, 12);
    expect(completionClient.reportVideoProgress).toHaveBeenNthCalledWith(3, TOKEN, QUEST_ID, 18);
    // Step 1 (6s) fits within the 9s lookahead immediately; steps 2 (12s) and 3 (18s) wait for pacing.
    expect(immediateService.waits.some((ms) => ms >= 2_500)).toBe(true);
    vi.restoreAllMocks();
  });

  it('backs off and retries when Discord returns 400 Bad Request during video progress', async () => {
    vi.spyOn(Math, 'random').mockReturnValue(0);
    setQuest(makeQuest({ WATCH_VIDEO: { type: 'WATCH_VIDEO', target: 6 } }));
    vi.mocked(completionClient.reportVideoProgress)
      .mockRejectedValueOnce(new BadRequestException('400: Bad Request'))
      .mockResolvedValueOnce({
        quest_id: QUEST_ID,
        completed_at: '2026-11-24T00:00:10.000Z',
      });

    const result = await service.completeQuestForOwner(OWNER_ID, QUEST_ID);

    expect(completionClient.reportVideoProgress).toHaveBeenCalledTimes(2);
    expect(result.status).toBe('completed');
    vi.restoreAllMocks();
  });

  it('treats exhausted 400 retries as completed if Discord already recorded completed_at', async () => {
    vi.spyOn(Math, 'random').mockReturnValue(0);
    const initialQuest = makeQuest({ WATCH_VIDEO: { type: 'WATCH_VIDEO', target: 6 } });
    const completedQuest = makeQuest(
      { WATCH_VIDEO: { type: 'WATCH_VIDEO', target: 6 } },
      { enrolled: true, completed: true },
    );
    vi.mocked(discordAccountClient.fetchAvailableQuests)
      .mockResolvedValueOnce([initialQuest])
      .mockResolvedValueOnce([completedQuest]);
    vi.mocked(completionClient.reportVideoProgress).mockRejectedValue(
      new BadRequestException('400: Bad Request'),
    );

    const result = await service.completeQuestForOwner(OWNER_ID, QUEST_ID);

    expect(result.status).toBe('completed');
    vi.restoreAllMocks();
  });

  it('delegates Local Mode achievement proxy relay without needing a Discord account token', async () => {
    vi.mocked(completionClient.completeAchievementQuest).mockResolvedValue(true);

    const completed = await service.completeAchievementViaProxy(QUEST_ID, {
      applicationId: APP_ID,
      authCode: 'OAuthCode123',
      progress: 50,
      proxyTicket: 'ticket-abc',
    });

    expect(completed).toBe(true);
    expect(completionClient.completeAchievementQuest).toHaveBeenCalledWith({
      applicationId: APP_ID,
      authCode: 'OAuthCode123',
      progress: 50,
      questId: QUEST_ID,
      proxyTicket: 'ticket-abc',
    });
  });

  it('relays Local Mode play-quest heartbeats using the owner account token and forwarded browser telemetry', async () => {
    vi.mocked(completionClient.sendHeartbeat).mockResolvedValue({
      quest_id: QUEST_ID,
      progress: { PLAY_ON_DESKTOP: { value: 30 } },
    });

    const userStatus = await service.sendHeartbeatForOwner(OWNER_ID, QUEST_ID, {
      accountId: 'account-1',
      applicationId: APP_ID,
      applicationName: 'Test App',
      executablePath: 'win64/localgame.exe',
      locale: 'tr-TR',
      timezone: 'Europe/Istanbul',
      clientSessionId: '11111111-2222-4333-8444-555555555555',
      clientBuildNumber: 698_700,
      browser: 'Chrome',
      browserVersion: '152.0.7977.167',
      browserUserAgent: 'Mozilla/5.0 Chrome/152.0.7977.167 Safari/537.36',
      os: 'Windows',
      osVersion: '10',
      terminal: false,
    });

    expect(accountsService.resolveDecryptedAccount).toHaveBeenCalledWith(OWNER_ID, 'account-1');
    expect(completionClient.sendHeartbeat).toHaveBeenCalledWith(TOKEN, QUEST_ID, {
      applicationId: APP_ID,
      applicationName: 'Test App',
      executablePath: 'win64/localgame.exe',
      locale: 'tr-TR',
      timezone: 'Europe/Istanbul',
      clientSessionId: '11111111-2222-4333-8444-555555555555',
      clientBuildNumber: 698_700,
      browser: 'Chrome',
      browserVersion: '152.0.7977.167',
      browserUserAgent: 'Mozilla/5.0 Chrome/152.0.7977.167 Safari/537.36',
      os: 'Windows',
      osVersion: '10',
      terminal: false,
    });
    expect(userStatus?.progress?.['PLAY_ON_DESKTOP']?.value).toBe(30);
  });

  it('rejects Local Mode heartbeat relay when no connected account exists', async () => {
    vi.mocked(accountsService.resolveDecryptedAccount).mockResolvedValue(null);

    await expect(service.sendHeartbeatForOwner(OWNER_ID, QUEST_ID, {})).rejects.toThrow(
      'Connect a Discord account token before completing quests.',
    );
    expect(completionClient.sendHeartbeat).not.toHaveBeenCalled();
  });
});
