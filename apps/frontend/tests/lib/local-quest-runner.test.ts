import {
  DiscordQuestRewardType,
  type ConnectedAccountSummary,
  type DiscordQuest,
} from '@discord-utils/shared';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ApiClientError } from '@/lib/api-client';
import { DiscordLocalError } from '@/lib/discord-local-client';
import {
  completeQuestLocally,
  fetchQuestsForMode,
  type LocalQuestRunnerDeps,
} from '@/lib/local-quest-runner';
import {
  clearAllCachedLocalTokens,
  getCachedLocalToken,
  setCachedLocalToken,
} from '@/lib/local-token-store';

const QUEST_ID = '1553154139435835392';
const APP_ID = '545364944258990091';
const TOKEN = 'local.discord.token.value.1234567890';
const SAMPLE_ACCOUNT: ConnectedAccountSummary = {
  id: 'acc-1',
  discordId: '175928847299117063',
  username: 'devon',
  globalName: 'Devon',
  displayName: 'Devon',
  avatar: null,
  avatarUrl: 'https://cdn.discordapp.com/embed/avatars/0.png',
};

function makeQuest(
  tasks: Record<string, { type: string; target: number; applications?: Array<{ id: string }> }>,
  options: { enrolled?: boolean; completed?: boolean; preview?: boolean } = {},
): DiscordQuest {
  return {
    id: QUEST_ID,
    config: {
      id: QUEST_ID,
      config_version: 2,
      starts_at: '2026-10-14T17:00:00+00:00',
      expires_at: '2026-11-29T00:00:00+00:00',
      features: [],
      application: { id: APP_ID, name: 'Test Game' },
      assets: {},
      colors: { primary: '#5865F2', secondary: '#111216' },
      messages: { quest_name: 'Test Quest', game_title: 'Test Game' },
      task_config_v2: {
        tasks,
        join_operator: 'or',
      },
      rewards_config: {
        assignment_method: 1,
        rewards: [
          {
            type: DiscordQuestRewardType.VIRTUAL_CURRENCY,
            messages: { name: '200 Orbs' },
            orb_quantity: 200,
          },
        ],
        platforms: [],
      },
    },
    user_status: options.enrolled
      ? {
          enrolled_at: '2026-11-24T00:00:00.000Z',
          completed_at: options.completed ? '2026-11-24T00:05:00.000Z' : null,
          progress: {},
        }
      : null,
    targeted_content: [],
    preview: options.preview ?? false,
  };
}

function makeDeps(overrides: Partial<LocalQuestRunnerDeps> = {}): LocalQuestRunnerDeps {
  let serverNowMs = Date.parse('2026-11-24T00:00:00.000Z');
  let localNowMs = serverNowMs;

  return {
    fetchQuests: vi.fn().mockResolvedValue([]),
    enrollQuest: vi.fn().mockResolvedValue({
      quest_id: QUEST_ID,
      enrolled_at: new Date(serverNowMs).toISOString(),
    }),
    reportVideoProgress: vi.fn().mockResolvedValue({
      quest_id: QUEST_ID,
      progress: { WATCH_VIDEO: { value: 6 } },
    }),
    sendHeartbeat: vi.fn().mockResolvedValue(null),
    sendHeartbeatProxy: vi.fn().mockResolvedValue({ userStatus: null }),
    resolveExecutablePath: vi.fn().mockResolvedValue('win64/testgame.exe'),
    getClientContext: () => ({
      locale: 'en-US',
      timezone: 'Europe/Istanbul',
      clientSessionId: '11111111-2222-4333-8444-555555555555',
      clientBuildNumber: 698_700,
      browser: 'Chrome',
      browserVersion: '152.0.7977.167',
      userAgent: 'Mozilla/5.0 Chrome/152.0.7977.167 Safari/537.36',
      os: 'Windows',
      osVersion: '10',
    }),
    requestApplicationAuthCode: vi.fn().mockResolvedValue('Code123'),
    requestProxyTicket: vi.fn().mockResolvedValue('ticket-123'),
    completeAchievementProxy: vi.fn().mockResolvedValue({ completed: true }),
    getServerNowMs: () => serverNowMs,
    getLocalNowMs: () => localNowMs,
    wait: vi.fn(async (ms: number) => {
      serverNowMs += ms;
      localNowMs += ms;
    }),
    random: () => 0,
    ...overrides,
  };
}

describe('local-quest-runner', () => {
  afterEach(() => {
    clearAllCachedLocalTokens();
    vi.unstubAllGlobals();
  });

  it('enrolls and completes a watch video quest locally while emitting live status updates', async () => {
    const quest = makeQuest({ WATCH_VIDEO: { type: 'WATCH_VIDEO', target: 12 } });
    const deps = makeDeps({
      fetchQuests: vi.fn().mockResolvedValue([quest]),
      reportVideoProgress: vi
        .fn()
        .mockResolvedValueOnce({
          quest_id: QUEST_ID,
          progress: { WATCH_VIDEO: { value: 6 } },
        })
        .mockResolvedValueOnce({
          quest_id: QUEST_ID,
          completed_at: '2026-11-24T00:00:12.000Z',
          progress: { WATCH_VIDEO: { value: 12 } },
        }),
    });

    const onStatusUpdate = vi.fn();
    const result = await completeQuestLocally(TOKEN, QUEST_ID, {
      deps,
      onStatusUpdate,
    });

    expect(result.status).toBe('completed');
    expect(deps.enrollQuest).toHaveBeenCalledTimes(1);
    expect(deps.reportVideoProgress).toHaveBeenNthCalledWith(1, TOKEN, QUEST_ID, 6, undefined);
    expect(deps.reportVideoProgress).toHaveBeenNthCalledWith(2, TOKEN, QUEST_ID, 12, undefined);
    expect(onStatusUpdate).toHaveBeenCalledTimes(3);
  });

  it('completes a play quest via heartbeats and sends a terminal heartbeat', async () => {
    const quest = makeQuest(
      { PLAY_ON_DESKTOP: { type: 'PLAY_ON_DESKTOP', target: 60 } },
      { enrolled: true },
    );
    const deps = makeDeps({
      fetchQuests: vi.fn().mockResolvedValue([quest]),
      sendHeartbeat: vi
        .fn()
        .mockResolvedValueOnce({
          quest_id: QUEST_ID,
          progress: { PLAY_ON_DESKTOP: { value: 30 } },
        })
        .mockResolvedValueOnce({
          quest_id: QUEST_ID,
          completed_at: '2026-11-24T00:01:00.000Z',
          progress: { PLAY_ON_DESKTOP: { value: 60 } },
        })
        .mockResolvedValueOnce({
          quest_id: QUEST_ID,
          completed_at: '2026-11-24T00:01:00.000Z',
        }),
    });

    const result = await completeQuestLocally(TOKEN, QUEST_ID, { deps });

    expect(result.status).toBe('completed');
    expect(deps.sendHeartbeat).toHaveBeenCalledTimes(3);
    expect(deps.sendHeartbeat).toHaveBeenLastCalledWith(
      TOKEN,
      QUEST_ID,
      { applicationId: APP_ID, applicationName: 'Test Game', terminal: true },
      undefined,
    );
  });

  it('relays play-quest heartbeats through the backend desktop-header proxy when accountId is provided', async () => {
    const quest = makeQuest(
      { PLAY_ON_DESKTOP: { type: 'PLAY_ON_DESKTOP', target: 60 } },
      { enrolled: false },
    );
    const deps = makeDeps({
      fetchQuests: vi.fn().mockResolvedValue([quest]),
      sendHeartbeatProxy: vi
        .fn()
        .mockResolvedValueOnce({
          userStatus: {
            quest_id: QUEST_ID,
            progress: { PLAY_ON_DESKTOP: { value: 30 } },
          },
        })
        .mockResolvedValueOnce({
          userStatus: {
            quest_id: QUEST_ID,
            completed_at: '2026-11-24T00:01:00.000Z',
            progress: { PLAY_ON_DESKTOP: { value: 60 } },
          },
        })
        .mockResolvedValueOnce({
          userStatus: {
            quest_id: QUEST_ID,
            completed_at: '2026-11-24T00:01:00.000Z',
          },
        }),
    });

    const onStatusUpdate = vi.fn();
    const result = await completeQuestLocally(TOKEN, QUEST_ID, {
      accountId: 'acc-1',
      deps,
      onStatusUpdate,
    });

    expect(result.status).toBe('completed');
    expect(deps.enrollQuest).toHaveBeenCalledTimes(1);
    expect(deps.resolveExecutablePath).toHaveBeenCalledTimes(1);
    expect(deps.resolveExecutablePath).toHaveBeenCalledWith(TOKEN, APP_ID, 'Test Game', undefined);
    expect(deps.sendHeartbeat).not.toHaveBeenCalled();
    expect(deps.sendHeartbeatProxy).toHaveBeenCalledTimes(3);
    expect(deps.sendHeartbeatProxy).toHaveBeenNthCalledWith(
      1,
      QUEST_ID,
      {
        accountId: 'acc-1',
        applicationId: APP_ID,
        applicationName: 'Test Game',
        executablePath: 'win64/testgame.exe',
        locale: 'en-US',
        timezone: 'Europe/Istanbul',
        clientSessionId: '11111111-2222-4333-8444-555555555555',
        clientBuildNumber: 698_700,
        browser: 'Chrome',
        browserVersion: '152.0.7977.167',
        browserUserAgent: 'Mozilla/5.0 Chrome/152.0.7977.167 Safari/537.36',
        os: 'Windows',
        osVersion: '10',
        terminal: false,
      },
      undefined,
    );
    expect(deps.sendHeartbeatProxy).toHaveBeenLastCalledWith(
      QUEST_ID,
      {
        accountId: 'acc-1',
        applicationId: APP_ID,
        applicationName: 'Test Game',
        executablePath: 'win64/testgame.exe',
        locale: 'en-US',
        timezone: 'Europe/Istanbul',
        clientSessionId: '11111111-2222-4333-8444-555555555555',
        clientBuildNumber: 698_700,
        browser: 'Chrome',
        browserVersion: '152.0.7977.167',
        browserUserAgent: 'Mozilla/5.0 Chrome/152.0.7977.167 Safari/537.36',
        os: 'Windows',
        osVersion: '10',
        terminal: true,
      },
      undefined,
    );
    expect(onStatusUpdate).toHaveBeenCalledTimes(4);
  });

  it('fails fast when the heartbeat proxy rejects with 401 or 403', async () => {
    const quest = makeQuest(
      { PLAY_ON_DESKTOP: { type: 'PLAY_ON_DESKTOP', target: 60 } },
      { enrolled: true },
    );
    const deps = makeDeps({
      fetchQuests: vi.fn().mockResolvedValue([quest]),
      sendHeartbeatProxy: vi
        .fn()
        .mockRejectedValue(
          new ApiClientError('Could not send a quest heartbeat: Missing Access (status 403).', 403),
        ),
    });

    await expect(
      completeQuestLocally(TOKEN, QUEST_ID, { accountId: 'acc-1', deps }),
    ).rejects.toThrow('Could not send a quest heartbeat: Missing Access (status 403).');
    expect(deps.sendHeartbeatProxy).toHaveBeenCalledTimes(1);
  });

  it('completes ACHIEVEMENT_IN_ACTIVITY locally for Discord OAuth calls and relays only the proxy step', async () => {
    const quest = makeQuest(
      {
        ACHIEVEMENT_IN_ACTIVITY: {
          type: 'ACHIEVEMENT_IN_ACTIVITY',
          target: 100,
          applications: [{ id: APP_ID }],
        },
      },
      { enrolled: true },
    );
    const deps = makeDeps({
      fetchQuests: vi.fn().mockResolvedValue([quest]),
    });

    const result = await completeQuestLocally(TOKEN, QUEST_ID, { deps });

    expect(result.status).toBe('completed');
    expect(deps.requestApplicationAuthCode).toHaveBeenCalledWith(TOKEN, APP_ID, undefined);
    expect(deps.requestProxyTicket).toHaveBeenCalledWith(TOKEN, APP_ID, undefined);
    expect(deps.completeAchievementProxy).toHaveBeenCalledWith(
      QUEST_ID,
      {
        applicationId: APP_ID,
        authCode: 'Code123',
        progress: 100,
        proxyTicket: 'ticket-123',
      },
      undefined,
    );
  });

  it('retries enrollment with fallback options when Discord returns 404 on first attempt', async () => {
    const quest = makeQuest({ WATCH_VIDEO: { type: 'WATCH_VIDEO', target: 6 } });
    quest.targeted_content = [19];
    quest.traffic_metadata_sealed = 'sealed-xyz';

    const deps = makeDeps({
      fetchQuests: vi.fn().mockResolvedValue([quest]),
      enrollQuest: vi
        .fn()
        .mockRejectedValueOnce(new DiscordLocalError('Not found', 404))
        .mockResolvedValueOnce({
          quest_id: QUEST_ID,
          enrolled_at: '2026-11-24T00:00:00.000Z',
        }),
    });

    const result = await completeQuestLocally(TOKEN, QUEST_ID, { deps });

    expect(result.status).toBe('completed');
    expect(deps.enrollQuest).toHaveBeenNthCalledWith(
      2,
      TOKEN,
      QUEST_ID,
      { location: 19, isTargeted: true, trafficMetadataSealed: 'sealed-xyz' },
      undefined,
    );
  });

  it('returns already_completed or failed for already completed and preview quests', async () => {
    const completedQuest = makeQuest(
      { WATCH_VIDEO: { type: 'WATCH_VIDEO', target: 6 } },
      { enrolled: true, completed: true },
    );
    const completedResult = await completeQuestLocally(TOKEN, QUEST_ID, {
      deps: makeDeps({ fetchQuests: vi.fn().mockResolvedValue([completedQuest]) }),
    });
    expect(completedResult.status).toBe('already_completed');

    const previewQuest = makeQuest(
      { WATCH_VIDEO: { type: 'WATCH_VIDEO', target: 6 } },
      { preview: true },
    );
    const previewResult = await completeQuestLocally(TOKEN, QUEST_ID, {
      deps: makeDeps({ fetchQuests: vi.fn().mockResolvedValue([previewQuest]) }),
    });
    expect(previewResult.status).toBe('failed');
  });

  it('skips enrollment when the quest is already expired on Discord server time', async () => {
    const expiredQuest = makeQuest({ PLAY_ON_DESKTOP: { type: 'PLAY_ON_DESKTOP', target: 900 } });
    expiredQuest.config.expires_at = '2026-11-23T23:59:00+00:00';
    const deps = makeDeps({
      fetchQuests: vi.fn().mockResolvedValue([expiredQuest]),
    });

    const result = await completeQuestLocally(TOKEN, QUEST_ID, { deps });

    expect(result.status).toBe('failed');
    expect(result.message).toContain('expired');
    expect(deps.enrollQuest).not.toHaveBeenCalled();
  });

  it('does not retry enrollment with fallback options when Discord returns 404 code 260017', async () => {
    const quest = makeQuest({ WATCH_VIDEO: { type: 'WATCH_VIDEO', target: 6 } });
    quest.targeted_content = [19];
    quest.traffic_metadata_sealed = 'sealed-xyz';

    const deps = makeDeps({
      fetchQuests: vi.fn().mockResolvedValue([quest]),
      enrollQuest: vi
        .fn()
        .mockRejectedValueOnce(
          new DiscordLocalError(
            'Could not enroll in the quest: This quest has expired on Discord (status 404).',
            404,
            260017,
          ),
        ),
    });

    await expect(completeQuestLocally(TOKEN, QUEST_ID, { deps })).rejects.toThrow(
      'This quest has expired on Discord (status 404).',
    );
    expect(deps.enrollQuest).toHaveBeenCalledTimes(1);
  });

  it('keeps the cached token when /quests/@me returns 401 but /users/@me still succeeds', async () => {
    setCachedLocalToken(SAMPLE_ACCOUNT, TOKEN);
    const fetchMock = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(
        Response.json({ message: '401: Unauthorized', code: 0 }, { status: 401 }),
      )
      .mockResolvedValueOnce(
        Response.json({
          id: '175928847299117063',
          username: 'devon',
          global_name: 'Devon',
          discriminator: '0',
          avatar: 'abc',
          banner: null,
          accent_color: 0x5865f2,
        }),
      );
    vi.stubGlobal('fetch', fetchMock);

    const error = await fetchQuestsForMode(SAMPLE_ACCOUNT, 'local').catch(
      (caught: unknown) => caught,
    );

    expect(error).toBeInstanceOf(DiscordLocalError);
    expect((error as DiscordLocalError).isAuthError).toBe(false);
    expect((error as DiscordLocalError).isTokenRejected).toBe(true);
    expect((error as DiscordLocalError).message).toContain('token is still valid');
    expect(getCachedLocalToken(SAMPLE_ACCOUNT.id)?.token).toBe(TOKEN);
  });

  it('clears the cached token only when /quests/@me and /users/@me both return 401', async () => {
    setCachedLocalToken(SAMPLE_ACCOUNT, TOKEN);
    const fetchMock = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(
        Response.json({ message: '401: Unauthorized', code: 0 }, { status: 401 }),
      )
      .mockResolvedValueOnce(
        Response.json({ message: '401: Unauthorized', code: 0 }, { status: 401 }),
      );
    vi.stubGlobal('fetch', fetchMock);

    const error = await fetchQuestsForMode(SAMPLE_ACCOUNT, 'local').catch(
      (caught: unknown) => caught,
    );

    expect(error).toBeInstanceOf(DiscordLocalError);
    expect((error as DiscordLocalError).isAuthError).toBe(true);
    expect(getCachedLocalToken(SAMPLE_ACCOUNT.id)).toBeNull();
  });
});
