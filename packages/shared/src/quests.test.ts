import { describe, expect, it } from 'vitest';
import {
  resolveOrbTheme,
  buildDiscordQuestAssetUrl,
  countActiveQuestFilters,
  DiscordQuestRewardType,
  DiscordQuestSchema,
  DiscordQuestsResponseSchema,
  filterActiveDiscordQuests,
  filterAndSortQuests,
  findUnseenQuestIds,
  DiscordWebhookUrlSchema,
  maskDiscordWebhookUrl,
  buildQuestNotificationPayload,
  buildQuestAllowedMentions,
  buildQuestMentionContent,
  describeQuestDurationWindow,
  describeQuestFeatures,
  describeQuestPlatforms,
  describeQuestRegions,
  describeRewardType,
  describeQuestTask,
  formatQuestExpiryRelative,
  NO_QUEST_MENTION,
  QuestMentionSchema,
  QUEST_NOTIFICATION_MAX_COMPONENTS,
  QUEST_NOTIFICATION_MAX_TEXT_CHARS,
  averageColorFromPixels,
  darkenColorForDiscord,
  QUEST_NOTIFICATION_FLAGS,
  SaveQuestWebhookRequestSchema,
  formatQuestDuration,
  formatQuestEndsLabel,
  isDiscordQuestCompleted,
  isDiscordQuestExpired,
  isQuestExpired,
  normalizeDiscordQuest,
  type DiscordQuest,
} from './quests';

const FIREFOX_QUEST: DiscordQuest = {
  id: '1553154139435835392',
  config: {
    id: '1553154139435835392',
    config_version: 2,
    starts_at: '2026-10-14T17:00:00+00:00',
    expires_at: '2026-10-29T00:00:00+00:00',
    features: [15],
    application: {
      link: 'https://www.firefox.com/',
      id: '545364944258990091',
      name: 'Discord',
    },
    assets: {
      hero: 'quests/1553154139435835392/1557503614157725716.jpg',
      hero_video: 'quests/1553154139435835392/1557482657049223228_720.mp4',
      quest_bar_hero: 'quests/1553154139435835392/1557503614157725716.jpg',
      game_tile: 'PLACEHOLDER',
      logotype: 'PLACEHOLDER',
      game_tile_dark: 'quests/1553154139435835392/1557481357066903602.png',
      logotype_dark: 'quests/1553154139435835392/1557481357008052315.png',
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
          premium_orb_quantity: 240,
        },
      ],
      rewards_expire_at: '2026-11-28T00:00:00+00:00',
      platforms: [0],
    },
    cta_config: {
      link: 'https://www.firefox.com/',
      button_label: 'Download',
      subtitle: 'Try Firefox today',
    },
  },
  user_status: null,
  targeted_content: [],
  ad_context: null,
  preview: false,
};

const PLAY_QUEST: DiscordQuest = {
  id: '1559001000000000001',
  config: {
    id: '1559001000000000001',
    config_version: 2,
    starts_at: '2026-11-10T17:00:00+00:00',
    expires_at: '2026-11-25T23:59:00+00:00',
    features: [15],
    application: {
      id: '545364944258990092',
      name: 'Arknights: Endfield',
    },
    assets: {
      hero: 'PLACEHOLDER',
      logotype: 'PLACEHOLDER',
    },
    colors: {
      primary: '#5865F2',
      secondary: '#111216',
    },
    messages: {
      quest_name: 'New Operator: Argent Flow',
      game_title: 'Arknights: Endfield',
      game_publisher: 'GRYPHLINE',
    },
    task_config_v2: {
      tasks: {
        PLAY_ON_DESKTOP: {
          type: 'PLAY_ON_DESKTOP',
          target: 900,
        },
      },
      join_operator: 'or',
    },
    rewards_config: {
      assignment_method: 1,
      rewards: [
        {
          type: DiscordQuestRewardType.VIRTUAL_CURRENCY,
          sku_id: '1287881739531976816',
          messages: {
            name: '700 Orbs',
            name_with_article: '700 Orbs',
          },
          orb_quantity: 700,
        },
      ],
      platforms: [0],
    },
    cta_config: {
      link: 'https://endfield.gryphline.com/',
      button_label: 'Play Now',
    },
  },
  user_status: null,
  targeted_content: [],
  ad_context: null,
  preview: false,
};

const DECORATION_QUEST: DiscordQuest = {
  id: '1559001000000000003',
  config: {
    id: '1559001000000000003',
    config_version: 2,
    starts_at: '2026-11-12T17:00:00+00:00',
    expires_at: '2026-11-26T23:59:00+00:00',
    features: [15],
    application: {
      id: '545364944258990093',
      name: 'NBA 2K27',
    },
    assets: {
      hero: 'PLACEHOLDER',
      logotype: 'PLACEHOLDER',
    },
    colors: {
      primary: '#8B5CF6',
      secondary: '#111216',
    },
    messages: {
      quest_name: 'NBA 2K27 Vice City Edition',
      game_title: 'NBA 2K27',
      game_publisher: 'NBA 2K27',
    },
    task_config_v2: {
      tasks: {
        WATCH_VIDEO: {
          type: 'WATCH_VIDEO',
          target: 30,
        },
      },
      join_operator: 'or',
    },
    rewards_config: {
      assignment_method: 1,
      rewards: [
        {
          type: DiscordQuestRewardType.COLLECTIBLE,
          sku_id: '1287881739531976817',
          messages: {
            name: 'NBA 2K27 Expert Player Medal',
            name_with_article: 'a NBA 2K27 Expert Player Medal',
          },
          duration_label: '2 months',
        },
      ],
      platforms: [0],
    },
    cta_config: {
      link: 'https://nba.2k.com/',
      button_label: 'Learn More',
    },
  },
  user_status: null,
  targeted_content: [],
  ad_context: null,
  preview: false,
};

describe('Discord quests schemas and normalization helpers', () => {
  it('validates real Discord /quests/@me response payloads', () => {
    const parsed = DiscordQuestsResponseSchema.safeParse({
      quests: [FIREFOX_QUEST, PLAY_QUEST, DECORATION_QUEST],
    });
    expect(parsed.success).toBe(true);
  });

  it('builds Discord CDN URLs and ignores PLACEHOLDER sentinels', () => {
    expect(buildDiscordQuestAssetUrl('quests/1553154139435835392/hero.jpg')).toBe(
      'https://cdn.discordapp.com/quests/1553154139435835392/hero.jpg',
    );
    expect(buildDiscordQuestAssetUrl('PLACEHOLDER')).toBeNull();
    expect(buildDiscordQuestAssetUrl('')).toBeNull();
    expect(buildDiscordQuestAssetUrl(null)).toBeNull();
  });

  it('formats ISO expiration timestamps as compact MM/DD labels', () => {
    expect(formatQuestEndsLabel('2026-10-29T00:00:00+00:00')).toBe('10/29');
    expect(formatQuestEndsLabel('2026-11-05T23:59:00+00:00')).toBe('11/05');
  });

  it('normalizes raw Discord quest objects into display view models', () => {
    const normalizedVideo = normalizeDiscordQuest(FIREFOX_QUEST, 0);
    expect(normalizedVideo.eyebrow).toBe('FIREFOX BROWSER QUEST');
    expect(normalizedVideo.sponsor).toBe('Mozilla');
    expect(normalizedVideo.endsLabel).toBe('10/29');
    expect(normalizedVideo.heroUrl).toBe(
      'https://cdn.discordapp.com/quests/1553154139435835392/1557503614157725716.jpg',
    );
    expect(normalizedVideo.logotypeUrl).toBe(
      'https://cdn.discordapp.com/quests/1553154139435835392/1557481357008052315.png',
    );
    expect(normalizedVideo.taskCategory).toBe('watch_video');
    expect(normalizedVideo.rewardCategory).toBe('orbs');
    expect(normalizedVideo.orbQuantity).toBe(200);
    expect(normalizedVideo.orbTheme).toBe('teal');
    expect(normalizedVideo.primaryCtaLabel).toBe('Watch 30s+');
    expect(normalizedVideo.secondaryCtaLabel).toBe('Download');

    const normalizedPlay = normalizeDiscordQuest(PLAY_QUEST, 1);
    expect(normalizedPlay.taskCategory).toBe('play');
    expect(normalizedPlay.orbTheme).toBe('purple');
    expect(normalizedPlay.highlightText).toBe('Arknights: Endfield');
    expect(normalizedPlay.primaryCtaLabel).toBe('Complete Quests');
  });

  it('filters and sorts normalized quests deterministically', () => {
    const normalized = [FIREFOX_QUEST, PLAY_QUEST, DECORATION_QUEST].map((quest, index) =>
      normalizeDiscordQuest(quest, index),
    );

    const onlyOrbs = filterAndSortQuests(
      normalized,
      { rewardCategories: ['orbs'], taskCategories: [] },
      'highest_reward',
    );
    expect(onlyOrbs.map((q) => q.id)).toEqual([PLAY_QUEST.id, FIREFOX_QUEST.id]);

    const endingSoon = filterAndSortQuests(
      normalized,
      { rewardCategories: [], taskCategories: [] },
      'ending_soon',
    );
    expect(endingSoon.map((q) => q.id)).toEqual([
      FIREFOX_QUEST.id,
      PLAY_QUEST.id,
      DECORATION_QUEST.id,
    ]);

    const newest = filterAndSortQuests(
      normalized,
      { rewardCategories: [], taskCategories: [] },
      'newest',
    );
    expect(newest.map((q) => q.id)).toEqual([DECORATION_QUEST.id, PLAY_QUEST.id, FIREFOX_QUEST.id]);

    expect(
      countActiveQuestFilters({
        rewardCategories: ['orbs'],
        taskCategories: ['play', 'watch_video'],
      }),
    ).toBe(3);

    expect(
      countActiveQuestFilters({
        rewardCategories: [],
        taskCategories: [],
        hideActivityQuests: true,
      }),
    ).toBe(1);

    const activityQuest: DiscordQuest = {
      ...PLAY_QUEST,
      id: '1559001000000000004',
      config: {
        ...PLAY_QUEST.config,
        id: '1559001000000000004',
        task_config_v2: {
          tasks: {
            PLAY_ACTIVITY: { type: 'PLAY_ACTIVITY', target: 300 },
          },
          join_operator: 'or',
        },
      },
    };
    const withActivity = [...normalized, normalizeDiscordQuest(activityQuest, normalized.length)];

    const withoutActivity = filterAndSortQuests(
      withActivity,
      { rewardCategories: [], taskCategories: [], hideActivityQuests: true },
      'suggested',
    );
    expect(withoutActivity.map((q) => q.id)).toEqual([
      FIREFOX_QUEST.id,
      PLAY_QUEST.id,
      DECORATION_QUEST.id,
    ]);

    const includingActivity = filterAndSortQuests(
      withActivity,
      { rewardCategories: [], taskCategories: [], hideActivityQuests: false },
      'suggested',
    );
    expect(includingActivity.map((q) => q.id)).toContain(activityQuest.id);
  });

  it('parses real Discord watch video quests with nullable video_hls metadata and empty game labels', () => {
    const rawWatchQuest = {
      id: '1561000000000000001',
      config: {
        id: '1561000000000000001',
        config_version: 2,
        starts_at: '2026-11-15T17:00:00+00:00',
        expires_at: '2026-11-30T00:00:00+00:00',
        features: [15],
        application: {
          id: '545364944258990091',
          name: 'Discord',
          link: null,
        },
        assets: {
          hero: 'quests/1561000000000000001/hero.jpg',
        },
        colors: null,
        messages: {
          quest_name: 'Autumn Trailer',
          game_title: '',
          game_publisher: '',
        },
        task_config_v2: {
          tasks: {
            WATCH_VIDEO: {
              target: 142,
              assets: {
                video_hls: {
                  url: 'quests/1561000000000000001/master.m3u8',
                  width: null,
                  height: null,
                  thumbnail: null,
                  caption: null,
                },
              },
            },
          },
          join_operator: 'OR',
        },
        rewards_config: {
          assignment_method: 1,
          rewards: [
            {
              type: DiscordQuestRewardType.VIRTUAL_CURRENCY,
              sku_id: null,
              orb_quantity: 200,
              messages: {
                name: '200 Orbs',
                name_with_article: null,
                redemption_instructions_by_platform: { '0': null },
              },
            },
          ],
          platforms: [0],
        },
      },
      user_status: {
        stream_progress_seconds: null,
        enrolled_at: '2026-11-20T12:00:00+00:00',
        completed_at: null,
        claimed_at: null,
        progress: {
          WATCH_VIDEO: {
            event_name: 'WATCH_VIDEO',
            value: 71,
          },
        },
      },
      targeted_content: null,
      preview: null,
    };

    const parsed = DiscordQuestSchema.safeParse(rawWatchQuest);
    expect(parsed.success).toBe(true);
    if (!parsed.success) {
      return;
    }

    const normalized = normalizeDiscordQuest(parsed.data, 0);
    expect(normalized.taskCategory).toBe('watch_video');
    expect(normalized.questName).toBe('Autumn Trailer');
    expect(normalized.gameTitle).toBe('Autumn Trailer');
    expect(normalized.sponsor).toBe('Discord');
    expect(normalized.isEnrolled).toBe(true);
    expect(normalized.isCompleted).toBe(false);
    expect(normalized.progressSeconds).toBe(71);
    expect(normalized.progressPercent).toBe(50);
  });

  it('extracts real progress seconds and percentages for enrolled, stream fallback, and completed quests', () => {
    const enrolledPlay: DiscordQuest = {
      ...PLAY_QUEST,
      user_status: {
        enrolled_at: '2026-11-23T19:00:00+00:00',
        completed_at: null,
        claimed_at: null,
        progress: {
          PLAY_ON_DESKTOP: { value: 300 },
        },
      },
    };
    const normalizedEnrolled = normalizeDiscordQuest(enrolledPlay, 0);
    expect(normalizedEnrolled.progressSeconds).toBe(300);
    expect(normalizedEnrolled.progressPercent).toBe(33);

    const streamFallback: DiscordQuest = {
      ...PLAY_QUEST,
      user_status: {
        enrolled_at: '2026-11-23T19:00:00+00:00',
        stream_progress_seconds: 450,
        progress: null,
      },
    };
    const normalizedStream = normalizeDiscordQuest(streamFallback, 0);
    expect(normalizedStream.progressSeconds).toBe(450);
    expect(normalizedStream.progressPercent).toBe(50);

    const completedQuest: DiscordQuest = {
      ...PLAY_QUEST,
      user_status: {
        enrolled_at: '2026-11-23T19:00:00+00:00',
        completed_at: '2026-11-23T19:15:00+00:00',
        claimed_at: null,
      },
    };
    const normalizedCompleted = normalizeDiscordQuest(completedQuest, 0);
    expect(normalizedCompleted.progressSeconds).toBe(900);
    expect(normalizedCompleted.progressPercent).toBe(100);
  });

  it('formats quest durations into compact readable labels', () => {
    expect(formatQuestDuration(0)).toBe('0s');
    expect(formatQuestDuration(45)).toBe('45s');
    expect(formatQuestDuration(60)).toBe('1m');
    expect(formatQuestDuration(142)).toBe('2m 22s');
    expect(formatQuestDuration(900)).toBe('15m');
  });

  it('detects expired quests and filters out uncompleted expired or preview quests while preserving completed ones', () => {
    const nowMs = Date.parse('2026-11-20T12:00:00.000Z');
    expect(isQuestExpired('2026-10-29T00:00:00+00:00', nowMs)).toBe(true);
    expect(isQuestExpired('2026-11-20T12:00:00.000Z', nowMs)).toBe(true);
    expect(isQuestExpired('2026-11-25T23:59:00+00:00', nowMs)).toBe(false);
    expect(isQuestExpired('not-a-timestamp', nowMs)).toBe(false);

    expect(isDiscordQuestExpired(FIREFOX_QUEST, nowMs)).toBe(true);
    expect(isDiscordQuestExpired(PLAY_QUEST, nowMs)).toBe(false);
    expect(isDiscordQuestCompleted(FIREFOX_QUEST)).toBe(false);

    const completedExpired: DiscordQuest = {
      ...FIREFOX_QUEST,
      id: '1553154139435835399',
      user_status: {
        enrolled_at: '2026-10-15T12:00:00+00:00',
        completed_at: '2026-10-15T12:05:00+00:00',
      },
    };
    const previewQuest: DiscordQuest = {
      ...DECORATION_QUEST,
      id: '1559001000000000099',
      preview: true,
    };

    expect(isDiscordQuestCompleted(completedExpired)).toBe(true);

    const filteredRaw = filterActiveDiscordQuests(
      [FIREFOX_QUEST, PLAY_QUEST, completedExpired, previewQuest],
      nowMs,
    );
    expect(filteredRaw.map((quest) => quest.id)).toEqual([PLAY_QUEST.id, completedExpired.id]);

    const normalized = [FIREFOX_QUEST, PLAY_QUEST, completedExpired, previewQuest].map(
      (quest, index) => normalizeDiscordQuest(quest, index),
    );
    const filteredNormalized = filterAndSortQuests(
      normalized,
      {
        rewardCategories: [],
        taskCategories: [],
        hideExpiredUncompleted: true,
        nowMs,
      },
      'suggested',
    );
    expect(filteredNormalized.map((quest) => quest.id)).toEqual([
      PLAY_QUEST.id,
      completedExpired.id,
    ]);
  });
});

describe('resolveOrbTheme', () => {
  it('matches Discord reward artwork tiers by Orbs amount', () => {
    expect(resolveOrbTheme(200)).toBe('teal');
    expect(resolveOrbTheme(700)).toBe('purple');
    expect(resolveOrbTheme(840)).toBe('purple');
    expect(resolveOrbTheme(1200)).toBe('pink');
    expect(resolveOrbTheme(null)).toBe('teal');
  });
});

function makeUnseenTestQuest(
  id: string,
  options: { expiresAt?: string; completedAt?: string } = {},
): DiscordQuest {
  return {
    ...FIREFOX_QUEST,
    id,
    config: {
      ...FIREFOX_QUEST.config,
      id,
      expires_at: options.expiresAt ?? '2099-01-01T00:00:00+00:00',
    },
    user_status: options.completedAt ? { completed_at: options.completedAt } : null,
  };
}

describe('findUnseenQuestIds', () => {
  it('counts every active quest when nothing has been seen yet', () => {
    const quests = [
      makeUnseenTestQuest('1553154139435835392'),
      makeUnseenTestQuest('1553154139435835393'),
    ];

    expect(findUnseenQuestIds(quests, [])).toEqual(['1553154139435835392', '1553154139435835393']);
  });

  it('returns nothing when every quest was already seen', () => {
    const quests = [
      makeUnseenTestQuest('1553154139435835392'),
      makeUnseenTestQuest('1553154139435835393'),
    ];

    expect(findUnseenQuestIds(quests, ['1553154139435835392', '1553154139435835393'])).toEqual([]);
  });

  it('returns only the quest that is new', () => {
    const quests = [
      makeUnseenTestQuest('1553154139435835392'),
      makeUnseenTestQuest('1553154139435835393'),
      makeUnseenTestQuest('1553154139435835394'),
    ];

    expect(findUnseenQuestIds(quests, ['1553154139435835392', '1553154139435835393'])).toEqual([
      '1553154139435835394',
    ]);
  });

  it('ignores an unseen quest that has already expired', () => {
    const quests = [
      makeUnseenTestQuest('1553154139435835392'),
      makeUnseenTestQuest('1553154139435835393', { expiresAt: '2026-01-01T00:00:00+00:00' }),
    ];

    expect(
      findUnseenQuestIds(quests, [], { nowMs: Date.parse('2026-06-01T00:00:00+00:00') }),
    ).toEqual(['1553154139435835392']);
  });

  it('ignores an unseen quest the owner already completed', () => {
    const quests = [
      makeUnseenTestQuest('1553154139435835392'),
      makeUnseenTestQuest('1553154139435835393', { completedAt: '2026-05-01T00:00:00+00:00' }),
    ];

    expect(
      findUnseenQuestIds(quests, [], { nowMs: Date.parse('2026-06-01T00:00:00+00:00') }),
    ).toEqual(['1553154139435835392']);
  });

  it('returns nothing on a first sync so a new account is not greeted with a full badge', () => {
    const quests = [
      makeUnseenTestQuest('1553154139435835392'),
      makeUnseenTestQuest('1553154139435835393'),
    ];

    expect(findUnseenQuestIds(quests, [], { hasHistory: false })).toEqual([]);
  });
});

describe('Discord webhook URL validation', () => {
  const VALID =
    'https://discord.com/api/webhooks/123456789012345678/abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789_-';

  it('accepts a canonical Discord webhook URL', () => {
    expect(DiscordWebhookUrlSchema.safeParse(VALID).success).toBe(true);
  });

  it('accepts discordapp.com, ptb and canary hosts', () => {
    const token = 'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789_-';

    expect(
      DiscordWebhookUrlSchema.safeParse(
        `https://discordapp.com/api/webhooks/123456789012345678/${token}`,
      ).success,
    ).toBe(true);
    expect(
      DiscordWebhookUrlSchema.safeParse(
        `https://ptb.discord.com/api/webhooks/123456789012345678/${token}`,
      ).success,
    ).toBe(true);
    expect(
      DiscordWebhookUrlSchema.safeParse(
        `https://canary.discord.com/api/webhooks/123456789012345678/${token}`,
      ).success,
    ).toBe(true);
  });

  it('rejects lookalike hosts and plain http', () => {
    const token = 'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789_-';

    expect(
      DiscordWebhookUrlSchema.safeParse(
        `http://discord.com/api/webhooks/123456789012345678/${token}`,
      ).success,
    ).toBe(false);
    expect(
      DiscordWebhookUrlSchema.safeParse(
        `https://discord.com.evil.example/api/webhooks/123456789012345678/${token}`,
      ).success,
    ).toBe(false);
    expect(DiscordWebhookUrlSchema.safeParse('https://example.com/hook').success).toBe(false);
    expect(DiscordWebhookUrlSchema.safeParse('').success).toBe(false);
  });

  it('rejects a truncated token', () => {
    expect(
      DiscordWebhookUrlSchema.safeParse('https://discord.com/api/webhooks/123456789012345678/short')
        .success,
    ).toBe(false);
  });

  it('requires a webhookUrl field on the save request', () => {
    expect(SaveQuestWebhookRequestSchema.safeParse({ webhookUrl: VALID }).success).toBe(true);
    expect(SaveQuestWebhookRequestSchema.safeParse({}).success).toBe(false);
  });
});

describe('maskDiscordWebhookUrl', () => {
  const VALID =
    'https://discord.com/api/webhooks/123456789012345678/abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789_-';

  it('keeps the webhook id and hides the token', () => {
    const masked = maskDiscordWebhookUrl(VALID);

    expect(masked).toContain('123456789012345678');
    expect(masked).not.toContain('abcdefghijklmnopqrstuvwxyz');
  });

  it('returns a plain message for an invalid URL', () => {
    expect(maskDiscordWebhookUrl('not a webhook')).toBe('Invalid webhook URL');
  });
});

const NOTIFICATION_QUEST: DiscordQuest = {
  id: '1580662862848725113',
  config: {
    id: '1580662862848725113',
    config_version: 2,
    starts_at: '2026-12-20T00:00:00+00:00',
    expires_at: '2027-02-22T00:00:00+00:00',
    features: [15],
    application: { id: '545364944258990091', name: 'Discord', icon: 'a_9f8e7d6c5b4a3210' },
    assets: {
      hero: 'quests/1580662862848725113/1582214007895490570.jpg',
      game_tile: 'quests/1580662862848725113/game-tile.png',
    },
    colors: { primary: '#4752C4', secondary: '#000000' },
    messages: {
      quest_name: 'Great Ideas Start on Mac',
      game_title: 'Mac Is Built for Everything University Throws at You',
      game_publisher: 'Apple',
    },
    task_config_v2: {
      tasks: { WATCH_VIDEO: { type: 'WATCH_VIDEO', target: 0 } },
      join_operator: 'or',
    },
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
      platforms: [0],
    },
    cta_config: {},
  },
};

const NOTIFICATION_NOW = Date.parse('2026-12-28T11:48:00.000Z');

function buildNotification(
  mention = NO_QUEST_MENTION,
): ReturnType<typeof buildQuestNotificationPayload> {
  return buildQuestNotificationPayload(NOTIFICATION_QUEST, mention, NOTIFICATION_NOW);
}

describe('buildQuestNotificationPayload', () => {
  it('sends a Components V2 container instead of content or embeds', () => {
    const payload = buildNotification();

    expect(payload.flags).toBe(QUEST_NOTIFICATION_FLAGS);
    expect(payload.flags).toBe(32768);
    expect(payload).not.toHaveProperty('username');
    expect(payload.components).toHaveLength(1);
    expect(payload.components[0]?.type).toBe(17);
    expect(payload.components[0]).not.toHaveProperty('accent_color');
    expect(payload).not.toHaveProperty('content');
    expect(payload).not.toHaveProperty('embeds');
  });

  it('heads the card with the quest name linked to the quest page', () => {
    const children = buildNotification().components[0]?.components;

    expect(children?.[0]).toEqual({
      type: 10,
      content:
        '## New Quest - [Great Ideas Start on Mac](https://discord.com/quests/1580662862848725113)',
    });
  });

  it('shows the quest artwork as its own full-width media gallery', () => {
    const children = buildNotification().components[0]?.components;
    const gallery = children?.find((component) => component.type === 12);

    expect(gallery).toEqual({
      type: 12,
      items: [
        {
          media: {
            url: 'https://cdn.discordapp.com/quests/1580662862848725113/1582214007895490570.jpg',
          },
          description: 'Great Ideas Start on Mac quest artwork',
        },
      ],
    });
  });

  it('lists quest info, tasks, rewards and the quest id', () => {
    const text = JSON.stringify(buildNotification());

    expect(text).toContain('-# Mac Is Built for Everything University Throws at You');
    expect(text).toContain('**Quest Info**');
    expect(text).toContain('**Duration** 64 days');
    expect(text).toContain('**Started** <t:1797724800:F>');
    expect(text).toContain('**Ends** <t:1803254400:R> (<t:1803254400:F>)');
    expect(text).toContain('**Platforms** Desktop');
    expect(text).toContain('**Application** Discord');
    expect(text).toContain('**Features** 15');
    expect(text).toContain('**Tasks**');
    expect(text).toContain('- Watch a video');
    expect(text).toContain('**Rewards**');
    expect(text).toContain('200 Orbs');
    expect(text).toContain('-# Quest ID 1580662862848725113 · <t:');
    expect(text).toContain('"type":14');
  });

  it('puts the reward icon in a Section accessory when the quest carries one', () => {
    const withAsset: DiscordQuest = {
      ...NOTIFICATION_QUEST,
      config: {
        ...NOTIFICATION_QUEST.config,
        rewards_config: {
          ...NOTIFICATION_QUEST.config.rewards_config,
          rewards: [
            {
              ...NOTIFICATION_QUEST.config.rewards_config.rewards[0]!,
              asset: 'quests/1580662862848725113/reward.png',
            },
          ],
        },
      },
    };

    const children = buildQuestNotificationPayload(withAsset, NO_QUEST_MENTION, NOTIFICATION_NOW)
      .components[0]?.components;
    const section = children?.find(
      (component) =>
        component.type === 9 && component.components[0]?.content.startsWith('**Rewards**'),
    );

    expect(section).toEqual({
      type: 9,
      components: [
        {
          type: 10,
          content:
            '**Rewards**\n**Type** Virtual currency\n**Name** 200 Orbs\n**Amount** 200\n**SKU ID** 1287881739531976815',
        },
      ],
      accessory: {
        type: 11,
        media: { url: 'https://cdn.discordapp.com/quests/1580662862848725113/reward.png' },
        description: '200 Orbs',
      },
    });
  });

  it('omits the reward accessory when the quest has no reward asset', () => {
    const children = buildNotification().components?.[0]?.components;

    const rewardsSection = children?.find(
      (component) =>
        component.type === 9 && component.components[0]?.content.startsWith('**Rewards**'),
    );
    expect(rewardsSection).toBeUndefined();
  });

  it('uses the banner colour only when one was extracted', () => {
    const withColor = buildQuestNotificationPayload(
      NOTIFICATION_QUEST,
      NO_QUEST_MENTION,
      NOTIFICATION_NOW,
      0x2f6f8f,
    );

    expect(withColor.components[0]?.accent_color).toBe(0x2f6f8f);
  });

  it('gives the quest video its own block after Rewards and before the quest id', () => {
    const netflix: DiscordQuest = {
      id: '1577499624099545128',
      config: {
        id: '1577499624099545128',
        config_version: 2,
        starts_at: '2026-12-01T00:00:00+00:00',
        expires_at: '2027-01-15T00:00:00+00:00',
        features: [15],
        application: { id: '545364944258990091', name: 'Discord' },
        assets: {
          hero: 'https://cdn.discordapp.com/quests/1577499624099545128/1585014801518694560.jpg',
        },
        colors: { primary: '#E50914', secondary: '#000000' },
        messages: {
          quest_name: 'Netflix | Party Games',
          game_title: 'Netflix Party Games',
          game_publisher: 'Netflix',
        },
        task_config_v2: {
          tasks: {
            WATCH_VIDEO: {
              type: 'WATCH_VIDEO',
              target: 30,
              assets: {
                video:
                  'https://cdn.discordapp.com/quests/1577499624099545128/1584971746065514598.mp4',
              },
            },
          },
          join_operator: 'or',
        },
        rewards_config: {
          assignment_method: 1,
          rewards: [
            {
              type: DiscordQuestRewardType.COLLECTIBLE,
              sku_id: '1287881739531976815',
              messages: {
                name: 'Netflix Minigolf Avatar Decoration',
                name_with_article: 'the decoration',
              },
            },
          ],
          platforms: [0],
        },
        cta_config: {},
      },
    };

    const children =
      buildQuestNotificationPayload(netflix, NO_QUEST_MENTION, NOTIFICATION_NOW).components[0]
        ?.components ?? [];
    const galleries = children.filter((component) => component.type === 12);
    const rewardsIndex = children.findIndex(
      (component) => component.type === 10 && component.content.startsWith('**Rewards**'),
    );
    const videoIndex = children.findIndex(
      (component) =>
        component.type === 12 && component.items.some((item) => item.media.url.endsWith('.mp4')),
    );
    const questIdIndex = children.findIndex(
      (component) => component.type === 10 && component.content.includes('Quest ID'),
    );

    expect(galleries).toHaveLength(2);
    expect(galleries[0]?.items).toHaveLength(1);
    expect(galleries[0]?.items[0]?.media.url).toContain('1585014801518694560.jpg');
    expect(galleries[1]?.items[0]?.media.url).toBe(
      'https://cdn.discordapp.com/quests/1577499624099545128/1584971746065514598.mp4',
    );
    expect(rewardsIndex).toBeGreaterThan(-1);
    expect(videoIndex).toBeGreaterThan(rewardsIndex);
    expect(questIdIndex).toBeGreaterThan(videoIndex);
  });

  it('stays inside the component and text limits', () => {
    const huge: DiscordQuest = {
      ...NOTIFICATION_QUEST,
      config: {
        ...NOTIFICATION_QUEST.config,
        messages: {
          ...NOTIFICATION_QUEST.config.messages,
          game_title: 'x'.repeat(5000),
        },
      },
    };

    const payload = buildQuestNotificationPayload(huge, NO_QUEST_MENTION, NOTIFICATION_NOW);
    const children = payload.components[0]?.components ?? [];
    const textLength = children.reduce(
      (total, component) =>
        total +
        (component.type === 10
          ? component.content.length
          : component.type === 9
            ? component.components.reduce((inner, text) => inner + text.content.length, 0)
            : 0),
      0,
    );

    expect(children.length).toBeLessThanOrEqual(QUEST_NOTIFICATION_MAX_COMPONENTS);
    expect(textLength).toBeLessThanOrEqual(QUEST_NOTIFICATION_MAX_TEXT_CHARS);
  });

  it('never sends a username override, because Discord rejects ones containing "discord"', () => {
    const payload = buildNotification();
    const offenders: string[] = [];

    const walk = (value: unknown): void => {
      if (typeof value === 'string') {
        const withoutUrls = value.replace(/https?:\/\/\S+/g, '');
        if (withoutUrls.toLowerCase().includes('discord-utils')) {
          offenders.push(value);
        }
        return;
      }
      if (Array.isArray(value)) {
        value.forEach(walk);
        return;
      }
      if (value && typeof value === 'object') {
        Object.values(value as Record<string, unknown>).forEach(walk);
      }
    };

    walk(payload);

    expect(payload).not.toHaveProperty('username');
    expect(offenders).toEqual([]);
  });

  it('puts the publisher logotype on the Quest Info accessory when the quest has one', () => {
    const withLogotype: DiscordQuest = {
      ...NOTIFICATION_QUEST,
      config: {
        ...NOTIFICATION_QUEST.config,
        assets: {
          ...NOTIFICATION_QUEST.config.assets,
          logotype_dark: 'quests/1580662862848725113/logotype-dark.png',
        },
      },
    };

    const children =
      buildQuestNotificationPayload(withLogotype, NO_QUEST_MENTION, NOTIFICATION_NOW).components[0]
        ?.components ?? [];
    const infoSection = children.find(
      (component) =>
        component.type === 9 && component.components[0]?.content.startsWith('**Quest Info**'),
    );

    expect(infoSection?.accessory).toEqual({
      type: 11,
      media: { url: 'https://cdn.discordapp.com/quests/1580662862848725113/logotype-dark.png' },
      description: 'Apple logo',
    });
  });

  it('falls back to the game tile when the quest carries no logotype', () => {
    const children = buildNotification().components[0]?.components ?? [];
    const infoSection = children.find(
      (component) =>
        component.type === 9 && component.components[0]?.content.startsWith('**Quest Info**'),
    );

    expect(infoSection?.accessory).toEqual({
      type: 11,
      media: { url: 'https://cdn.discordapp.com/quests/1580662862848725113/game-tile.png' },
      description: 'Apple logo',
    });
  });

  it('omits the Quest Info accessory when the quest carries no logo and no game tile', () => {
    const bare: DiscordQuest = {
      ...NOTIFICATION_QUEST,
      config: {
        ...NOTIFICATION_QUEST.config,
        assets: { hero: 'quests/1580662862848725113/1582214007895490570.jpg' },
      },
    };

    const children =
      buildQuestNotificationPayload(bare, NO_QUEST_MENTION, NOTIFICATION_NOW).components[0]
        ?.components ?? [];
    const infoText = children.find(
      (component) => component.type === 10 && component.content.startsWith('**Quest Info**'),
    );

    expect(infoText).toBeDefined();
    expect(children.some((component) => component.type === 9)).toBe(false);
  });

  it('carries exactly two Section accessories: the company logo and the reward asset', () => {
    const withAsset: DiscordQuest = {
      ...NOTIFICATION_QUEST,
      config: {
        ...NOTIFICATION_QUEST.config,
        rewards_config: {
          ...NOTIFICATION_QUEST.config.rewards_config,
          rewards: [
            {
              ...NOTIFICATION_QUEST.config.rewards_config.rewards[0]!,
              asset: 'quests/1580662862848725113/reward.png',
            },
          ],
        },
      },
    };

    const children =
      buildQuestNotificationPayload(withAsset, NO_QUEST_MENTION, NOTIFICATION_NOW).components[0]
        ?.components ?? [];
    const accessories = children.flatMap((component) =>
      component.type === 9 && component.accessory ? [component.accessory.media.url] : [],
    );

    expect(accessories).toEqual([
      'https://cdn.discordapp.com/quests/1580662862848725113/game-tile.png',
      'https://cdn.discordapp.com/quests/1580662862848725113/reward.png',
    ]);
  });

  it('carries no emoji in any text component', () => {
    const emoji = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}\u{2B00}-\u{2BFF}]/u;
    const payload = buildNotification();
    const texts: string[] = [];

    const walk = (components: readonly unknown[]): void => {
      for (const component of components as {
        type: number;
        content?: string;
        components?: unknown[];
      }[]) {
        if (component.type === 10 && typeof component.content === 'string') {
          texts.push(component.content);
        }
        if (Array.isArray(component.components)) {
          walk(component.components);
        }
      }
    };

    walk(payload.components);
    expect(texts.length).toBeGreaterThan(0);
    expect(texts.filter((text) => emoji.test(text))).toEqual([]);
  });

  it('sends no mention at all by default', () => {
    const payload = buildNotification();
    const text = JSON.stringify(payload);

    expect(payload.allowed_mentions).toEqual({ parse: [] });
    expect(text).not.toContain('@everyone');
    expect(text).not.toContain('@here');
  });

  it('mentions only what the user picked', () => {
    const everyone = buildNotification({ type: 'everyone', id: null });
    expect(everyone.allowed_mentions).toEqual({ parse: ['everyone'] });
    expect(everyone.components[0]?.components[0]).toEqual({ type: 10, content: '@everyone' });

    const role = buildNotification({ type: 'role', id: '123456789012345678' });
    expect(role.allowed_mentions).toEqual({ parse: ['roles'] });
    expect(role.components[0]?.components[0]).toEqual({
      type: 10,
      content: '<@&123456789012345678>',
    });

    const user = buildNotification({ type: 'user', id: '123456789012345678' });
    expect(user.allowed_mentions).toEqual({ parse: ['users'] });
    expect(user.components[0]?.components[0]).toEqual({
      type: 10,
      content: '<@123456789012345678>',
    });
  });
});

describe('quest mention settings', () => {
  it('defaults to no mention', () => {
    expect(QuestMentionSchema.parse({})).toEqual({ type: 'none', id: null });
    expect(buildQuestMentionContent(NO_QUEST_MENTION)).toBeNull();
    expect(buildQuestAllowedMentions(NO_QUEST_MENTION)).toEqual({ parse: [] });
  });

  it('requires an id for a user or role mention', () => {
    expect(QuestMentionSchema.safeParse({ type: 'user', id: null }).success).toBe(false);
    expect(QuestMentionSchema.safeParse({ type: 'role', id: null }).success).toBe(false);
    expect(QuestMentionSchema.safeParse({ type: 'role', id: '123456789012345678' }).success).toBe(
      true,
    );
  });
});

describe('describeQuestTask', () => {
  it('describes the common task types', () => {
    expect(describeQuestTask('WATCH_VIDEO', 142, 'Firefox')).toBe('Watch a 2m 22s video');
    expect(describeQuestTask('WATCH_VIDEO', 0, 'Firefox')).toBe('Watch a video');
    expect(describeQuestTask('WATCH_VIDEO_ON_MOBILE', 30, 'Firefox')).toBe(
      'Watch a 30s video on mobile',
    );
    expect(describeQuestTask('PLAY_ACTIVITY', 0, 'Firefox')).toBe('Play Firefox in Discord');
    expect(describeQuestTask('ACHIEVEMENT_IN_ACTIVITY', 0, 'Firefox')).toBe(
      'Earn an achievement in Firefox',
    );
    expect(describeQuestTask('PLAY_ON_DESKTOP', 900, 'Firefox')).toBe('Play Firefox for 15m');
  });
});

describe('describeQuestPlatforms', () => {
  it('labels only the platform it can state with confidence', () => {
    expect(describeQuestPlatforms([0])).toBe('Desktop');
    expect(describeQuestPlatforms([0, 3])).toBe('Desktop and other platforms');
    expect(describeQuestPlatforms([3])).toBe('Another platform');
    expect(describeQuestPlatforms([])).toBeNull();
    expect(describeQuestPlatforms(null)).toBeNull();
  });
});

describe('formatQuestExpiryRelative', () => {
  const now = Date.parse('2026-12-28T11:48:00.000Z');

  it('labels hours and days', () => {
    expect(formatQuestExpiryRelative('2026-12-28T12:48:00.000Z', now)).toBe('in 1 hour');
    expect(formatQuestExpiryRelative('2026-12-29T11:48:00.000Z', now)).toBe('in 1 day');
    expect(formatQuestExpiryRelative('2027-01-02T11:48:00.000Z', now)).toBe('in 5 days');
  });

  it('returns null for a past or missing expiry', () => {
    expect(formatQuestExpiryRelative('2026-12-01T00:00:00.000Z', now)).toBeNull();
    expect(formatQuestExpiryRelative(null, now)).toBeNull();
  });
});

describe('banner colour helpers', () => {
  it('averages the pixels and ignores near black and near white', () => {
    const pixels = new Uint8Array([0, 0, 0, 255, 255, 255, 0x20, 0x40, 0x60, 0x20, 0x40, 0x60]);

    expect(averageColorFromPixels(pixels)).toBe(0x204060);
  });

  it('returns null when every pixel is ignored', () => {
    expect(averageColorFromPixels(new Uint8Array([0, 0, 0, 255, 255, 255]))).toBeNull();
  });

  it('darkens a bright colour and leaves a dark one alone', () => {
    expect(darkenColorForDiscord(0x204060)).toBe(0x204060);
    const bright = darkenColorForDiscord(0xffd700);
    const brightness =
      (((bright >> 16) & 0xff) * 299 + ((bright >> 8) & 0xff) * 587 + (bright & 0xff) * 114) / 1000;
    expect(brightness).toBeLessThanOrEqual(141);
  });
});

describe('quest info rows', () => {
  it('renders the duration window between start and expiry', () => {
    const start = Date.parse('2026-12-20T00:00:00.000Z');
    const end = Date.parse('2027-02-22T00:00:00.000Z');

    expect(describeQuestDurationWindow(start, end)).toBe('**Duration** 64 days');
    expect(describeQuestDurationWindow(Number.NaN, end)).toBeNull();
    expect(describeQuestDurationWindow(end, start)).toBeNull();
  });

  it('labels reward types and feature ids', () => {
    expect(describeRewardType(DiscordQuestRewardType.VIRTUAL_CURRENCY)).toBe(
      '**Type** Virtual currency',
    );
    expect(describeRewardType(DiscordQuestRewardType.COLLECTIBLE)).toBe('**Type** Collectible');
    expect(describeRewardType(null)).toBeNull();
    expect(describeQuestFeatures([15, 16])).toBe('**Features** 15, 16');
    expect(describeQuestFeatures([])).toBeNull();
  });
});

describe('describeQuestRegions', () => {
  it('returns nothing when the quest has no regional restriction', () => {
    expect(describeQuestRegions({ targeted_content: [] })).toBeNull();
    expect(describeQuestRegions({ targeted_content: null })).toBeNull();
  });

  it('names a single country', () => {
    expect(describeQuestRegions({ targeted_content: [{ type: 1, values: ['US'] }] })).toBe(
      '**Regions** United States',
    );
  });

  it('names several countries and keeps unknown values raw', () => {
    expect(
      describeQuestRegions({
        targeted_content: [
          { type: 1, values: ['US', 'GB'] },
          { type: 1, values: ['EU_REGION'] },
        ],
      }),
    ).toBe('**Regions** United States, United Kingdom, EU_REGION');
  });
});
