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
