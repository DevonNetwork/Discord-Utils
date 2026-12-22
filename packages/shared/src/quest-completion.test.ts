import { describe, expect, it } from 'vitest';
import {
  CompleteAchievementProxyRequestSchema,
  deriveFallbackExecutablePath,
  extractDiscordAuthCodeFromAuthorizePayload,
  extractDiscordProxyTicket,
  extractDiscordQuestUserStatus,
  parseDiscordApiErrorDetail,
  parseDiscordQuestsPayload,
  QUEST_HOME_DESKTOP_LOCATION,
  QUEST_HOME_MOBILE_LOCATION,
  QuestExecutionModeSchema,
  QuestHeartbeatProxyRequestSchema,
  QuestHeartbeatProxyResponseSchema,
  resolveExistingQuestProgress,
  resolveFallbackQuestEnrollOptions,
  resolveQuestCompletionTask,
  resolveWindowsExecutablePath,
} from './quest-completion';
import { DiscordQuestRewardType, type DiscordQuest } from './quests';

function makeQuest(overrides: Partial<DiscordQuest> = {}): DiscordQuest {
  return {
    id: '1553154139435835392',
    config: {
      id: '1553154139435835392',
      config_version: 2,
      starts_at: '2026-10-14T17:00:00+00:00',
      expires_at: '2026-11-29T00:00:00+00:00',
      features: [],
      application: { id: '545364944258990091', name: 'Test Game' },
      assets: {},
      colors: { primary: '#5865F2', secondary: '#111216' },
      messages: { quest_name: 'Test Quest', game_title: 'Test Game' },
      task_config_v2: {
        tasks: {
          PLAY_ON_DESKTOP: { type: 'PLAY_ON_DESKTOP', target: 900 },
          WATCH_VIDEO: { type: 'WATCH_VIDEO', target: 45 },
        },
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
    user_status: null,
    targeted_content: [],
    preview: false,
    ...overrides,
  };
}

describe('shared quest completion helpers', () => {
  it('validates execution mode values', () => {
    expect(QuestExecutionModeSchema.safeParse('local').success).toBe(true);
    expect(QuestExecutionModeSchema.safeParse('server').success).toBe(true);
    expect(QuestExecutionModeSchema.safeParse('hybrid').success).toBe(false);
  });

  it('prefers WATCH_VIDEO over PLAY_ON_DESKTOP for OR quests and skips multi-task AND quests', () => {
    const quest = makeQuest();
    const chosen = resolveQuestCompletionTask(quest);
    expect(chosen?.type).toBe('WATCH_VIDEO');
    expect(chosen?.kind).toBe('watch');
    expect(chosen?.target).toBe(45);

    const andQuest = makeQuest({
      config: {
        ...quest.config,
        task_config_v2: {
          tasks: {
            PLAY_ON_DESKTOP: { type: 'PLAY_ON_DESKTOP', target: 900 },
            WATCH_VIDEO: { type: 'WATCH_VIDEO', target: 45 },
          },
          join_operator: 'and',
        },
      },
    });
    expect(resolveQuestCompletionTask(andQuest)).toBeNull();
  });

  it('resolves existing progress from task map or stream_progress_seconds', () => {
    expect(
      resolveExistingQuestProgress(
        { progress: { WATCH_VIDEO: { value: 18 } }, stream_progress_seconds: 5 },
        'WATCH_VIDEO',
      ),
    ).toBe(18);
    expect(resolveExistingQuestProgress({ stream_progress_seconds: 120 }, 'PLAY_ON_DESKTOP')).toBe(
      120,
    );
    expect(resolveExistingQuestProgress(null, 'WATCH_VIDEO')).toBe(0);
  });

  it('computes fallback enroll options for targeted, mobile, and sealed metadata quests', () => {
    const task = {
      type: 'WATCH_VIDEO_ON_MOBILE',
      kind: 'watch' as const,
      target: 30,
      applicationId: null,
      applicationName: null,
    };

    expect(
      resolveFallbackQuestEnrollOptions(
        makeQuest({ targeted_content: [19], traffic_metadata_sealed: 'sealed-1' }),
        task,
      ),
    ).toEqual({ location: 19, isTargeted: true, trafficMetadataSealed: 'sealed-1' });

    expect(resolveFallbackQuestEnrollOptions(makeQuest(), task)).toEqual({
      location: QUEST_HOME_MOBILE_LOCATION,
      isTargeted: false,
      trafficMetadataSealed: null,
    });

    expect(
      resolveFallbackQuestEnrollOptions(makeQuest({ traffic_metadata_sealed: 'sealed-2' }), {
        ...task,
        type: 'PLAY_ON_DESKTOP',
        kind: 'play',
      }),
    ).toEqual({
      location: QUEST_HOME_DESKTOP_LOCATION,
      isTargeted: true,
      trafficMetadataSealed: 'sealed-2',
    });
  });

  it('parses Discord quests payloads while skipping malformed and excluded uncompleted entries', () => {
    const valid = makeQuest();
    const excludedUncompleted = makeQuest({ id: '1553154139435835393' });
    const excludedCompleted = makeQuest({
      id: '1553154139435835394',
      user_status: { completed_at: '2026-11-24T00:00:00Z' },
    });
    const parsed = parseDiscordQuestsPayload({
      quests: [valid, excludedUncompleted, excludedCompleted, { broken: true }],
      excluded_quests: [{ id: excludedUncompleted.id }, { id: excludedCompleted.id }, 'ignored'],
    });
    expect(parsed?.quests.map((quest) => quest.id)).toEqual([valid.id, excludedCompleted.id]);
    expect(parsed?.skippedIssues).toHaveLength(1);
    expect(parseDiscordQuestsPayload({ invalid: true })).toBeNull();
  });

  it('extracts user status, API error details, executable paths, auth codes, and proxy tickets', () => {
    expect(
      extractDiscordQuestUserStatus({ user_status: { enrolled_at: '2026-11-24T00:00:00Z' } })
        ?.enrolled_at,
    ).toBe('2026-11-24T00:00:00Z');
    expect(parseDiscordApiErrorDetail('{"code":260017,"message":"Quest expired"}')).toEqual({
      code: 260017,
      message: 'Quest expired',
    });
    expect(
      resolveWindowsExecutablePath([
        {
          executables: [
            { name: '>bin/launcher.exe', os: 'win32', is_launcher: true },
            { name: '>bin/game.exe', os: 'win32', is_launcher: false },
          ],
        },
      ]),
    ).toBe('bin/game.exe');
    expect(deriveFallbackExecutablePath('Cool Game!')).toBe('win64/coolgame.exe');
    expect(
      extractDiscordAuthCodeFromAuthorizePayload({
        location: 'https://example.com/callback?code=Abc123XYZ',
      }),
    ).toBe('Abc123XYZ');
    expect(extractDiscordProxyTicket({ ticket: 'proxy-ticket-abc' })).toBe('proxy-ticket-abc');
  });

  it('validates CompleteAchievementProxyRequestSchema', () => {
    expect(
      CompleteAchievementProxyRequestSchema.safeParse({
        applicationId: '545364944258990091',
        authCode: 'ValidCode123',
        progress: 100,
        proxyTicket: 'ticket-xyz',
      }).success,
    ).toBe(true);

    expect(
      CompleteAchievementProxyRequestSchema.safeParse({
        applicationId: '545364944258990091',
        authCode: 'bad-code!',
        progress: 100,
      }).success,
    ).toBe(false);
  });

  it('validates QuestHeartbeatProxyRequestSchema and QuestHeartbeatProxyResponseSchema', () => {
    expect(
      QuestHeartbeatProxyRequestSchema.safeParse({
        accountId: 'acc-1',
        applicationId: '545364944258990091',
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
      }).success,
    ).toBe(true);

    expect(
      QuestHeartbeatProxyRequestSchema.safeParse({
        applicationId: 'not-a-snowflake',
      }).success,
    ).toBe(false);

    expect(
      QuestHeartbeatProxyRequestSchema.safeParse({
        locale: 'invalid locale!',
      }).success,
    ).toBe(false);

    expect(
      QuestHeartbeatProxyRequestSchema.safeParse({
        timezone: 'Bad Timezone/Space',
      }).success,
    ).toBe(false);

    expect(
      QuestHeartbeatProxyRequestSchema.safeParse({
        clientSessionId: 'not-a-uuid',
      }).success,
    ).toBe(false);

    expect(
      QuestHeartbeatProxyRequestSchema.safeParse({
        clientBuildNumber: 0,
      }).success,
    ).toBe(false);

    expect(
      QuestHeartbeatProxyResponseSchema.safeParse({
        userStatus: {
          quest_id: '1553154139435835392',
          progress: { PLAY_ON_DESKTOP: { value: 30 } },
        },
      }).success,
    ).toBe(true);
    expect(QuestHeartbeatProxyResponseSchema.safeParse({ userStatus: null }).success).toBe(true);
  });
});
