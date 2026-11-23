import {
  DiscordQuestRewardType,
  normalizeDiscordQuest,
  type DiscordQuest,
  type DiscordQuestsResponse,
  type NormalizedQuest,
  type QuestRewardCategory,
  type QuestSortOption,
  type QuestTaskCategory,
} from '@discord-utils/shared';

/**
 * Static payload structured in Discord's exact `/quests/@me` response format.
 * Once live account quest fetching is wired up on the backend, the Quests page
 * can pass the live response directly through `normalizeDiscordQuest`.
 */
export const STATIC_DISCORD_QUESTS_RESPONSE: DiscordQuestsResponse = {
  quests: [
    {
      id: '1559010142891000001',
      config: {
        id: '1559010142891000001',
        config_version: 2,
        starts_at: '2026-11-11T17:00:00+00:00',
        expires_at: '2026-11-25T23:59:00+00:00',
        features: [15],
        application: {
          link: 'https://endfield.gryphline.com/',
          id: '1559010142891000101',
          name: 'Arknights: Endfield',
        },
        assets: {
          hero: 'PLACEHOLDER',
          quest_bar_hero: 'PLACEHOLDER',
          game_tile: 'PLACEHOLDER',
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
              sku_id: '1287881739531976815',
              messages: {
                name: '700 Orbs',
                name_with_article: '700 Orbs',
              },
              orb_quantity: 700,
              premium_orb_quantity: 840,
            },
          ],
          rewards_expire_at: '2026-12-25T23:59:00+00:00',
          platforms: [0],
        },
        share_policy: 'shareable_everywhere',
        cta_config: {
          link: 'https://endfield.gryphline.com/',
          button_label: 'Play Now',
          subtitle: 'Play Arknights: Endfield on desktop',
        },
      },
      user_status: null,
      targeted_content: [],
      ad_context: null,
      preview: false,
    },
    {
      id: '1559010142891000002',
      config: {
        id: '1559010142891000002',
        config_version: 2,
        starts_at: '2026-11-12T17:00:00+00:00',
        expires_at: '2026-11-26T23:59:00+00:00',
        features: [15],
        application: {
          link: 'https://www.roblox.com/',
          id: '1559010142891000102',
          name: 'Roblox',
        },
        assets: {
          hero: 'PLACEHOLDER',
          quest_bar_hero: 'PLACEHOLDER',
          game_tile: 'PLACEHOLDER',
          logotype: 'PLACEHOLDER',
        },
        colors: {
          primary: '#5865F2',
          secondary: '#0a1c4d',
        },
        messages: {
          quest_name: 'Illegal Soccer',
          game_title: 'Illegal Soccer on Roblox',
          game_publisher: 'ROBLOX',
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
              sku_id: '1287881739531976815',
              messages: {
                name: '700 Orbs',
                name_with_article: '700 Orbs',
              },
              orb_quantity: 700,
              premium_orb_quantity: 840,
            },
          ],
          rewards_expire_at: '2026-12-26T23:59:00+00:00',
          platforms: [0],
        },
        share_policy: 'shareable_everywhere',
        cta_config: {
          link: 'https://www.roblox.com/',
          button_label: 'Play Now',
          subtitle: 'Play Illegal Soccer with Discord open',
        },
      },
      user_status: null,
      targeted_content: [],
      ad_context: null,
      preview: false,
    },
    {
      id: '1559010142891000003',
      config: {
        id: '1559010142891000003',
        config_version: 2,
        starts_at: '2026-11-12T18:00:00+00:00',
        expires_at: '2026-11-26T23:59:00+00:00',
        features: [15],
        application: {
          link: 'https://nba.2k.com/',
          id: '1559010142891000103',
          name: 'NBA 2K27',
        },
        assets: {
          hero: 'PLACEHOLDER',
          quest_bar_hero: 'PLACEHOLDER',
          game_tile: 'PLACEHOLDER',
          logotype: 'PLACEHOLDER',
        },
        colors: {
          primary: '#5865F2',
          secondary: '#171126',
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
              sku_id: '1287881739531976901',
              messages: {
                name: 'NBA 2K27 Expert Player Medal',
                name_with_article: 'a NBA 2K27 Expert Player Medal',
              },
              duration_label: '2 months',
            },
          ],
          rewards_expire_at: '2026-12-26T23:59:00+00:00',
          platforms: [0],
        },
        share_policy: 'shareable_everywhere',
        cta_config: {
          link: 'https://nba.2k.com/',
          button_label: 'Learn More',
          subtitle: 'Unlock the NBA 2K27 Expert Player Medal',
        },
      },
      user_status: null,
      targeted_content: [],
      ad_context: null,
      preview: false,
    },
    {
      id: '1553154139435835392',
      config: {
        id: '1553154139435835392',
        config_version: 2,
        starts_at: '2026-10-14T17:00:00+00:00',
        expires_at: '2026-10-29T00:00:00+00:00',
        features: [15],
        application: {
          link: 'https://www.firefox.com/?utm_medium=paidvideo&utm_source=discord&utm_campaign=nova&utm_content=videoquest',
          id: '545364944258990091',
          name: 'Discord',
        },
        assets: {
          hero: 'quests/1553154139435835392/1557503614157725716.jpg',
          hero_video: 'quests/1553154139435835392/1557482657049223228_720.mp4',
          quest_bar_hero_blurhash: 'kFcGOoQjb4iRakeIApQlA4k=',
          quest_bar_hero: 'quests/1553154139435835392/1557503614157725716.jpg',
          quest_bar_hero_video: 'quests/1553154139435835392/1557482657049223228_720.mp4',
          game_tile: 'PLACEHOLDER',
          logotype: 'PLACEHOLDER',
          game_tile_light: 'quests/1553154139435835392/1557481357066903602.png',
          game_tile_dark: 'quests/1553154139435835392/1557481357066903602.png',
          logotype_light: 'quests/1553154139435835392/1557481357670617218.png',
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
              assets: {
                video: {
                  url: 'quests/1553154139435835392/1557493183628185660_1080.mp4',
                  width: 1920,
                  height: 1080,
                  thumbnail: 'quests/1553154139435835392/1557503614220632094.jpg',
                  caption: 'quests/1553154139435835392/1557481357696041090.vtt',
                },
                video_low_res: {
                  url: 'quests/1553154139435835392/1557493183628185660_720.mp4',
                  width: 1920,
                  height: 1080,
                  thumbnail: 'quests/1553154139435835392/1557503614220632094.jpg',
                  caption: 'quests/1553154139435835392/1557481357696041090.vtt',
                },
              },
              messages: {
                video_title: 'PLACEHOLDER',
              },
            },
            WATCH_VIDEO_ON_MOBILE: {
              type: 'WATCH_VIDEO_ON_MOBILE',
              target: 142,
              assets: {
                video: {
                  url: 'quests/1553154139435835392/1557493183628185660_1080.mp4',
                  width: 1920,
                  height: 1080,
                  thumbnail: 'quests/1553154139435835392/1557503614220632094.jpg',
                  caption: 'quests/1553154139435835392/1557481357696041090.vtt',
                },
              },
              messages: {
                video_title: 'PLACEHOLDER',
              },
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
                redemption_instructions_by_platform: {
                  '0': 'PLACEHOLDER',
                },
              },
              orb_quantity: 200,
              premium_orb_quantity: 240,
            },
          ],
          rewards_expire_at: '2026-11-28T00:00:00+00:00',
          platforms: [0],
        },
        share_policy: 'shareable_everywhere',
        cta_config: {
          link: 'https://www.firefox.com/?utm_medium=paidvideo&utm_source=discord&utm_campaign=nova&utm_content=videoquest',
          button_label: 'Download',
          subtitle: 'Try Firefox today',
        },
      },
      user_status: null,
      targeted_content: [],
      ad_context: null,
      preview: false,
    },
    {
      id: '1559010142891000005',
      config: {
        id: '1559010142891000005',
        config_version: 2,
        starts_at: '2026-11-14T17:00:00+00:00',
        expires_at: '2026-11-28T23:59:00+00:00',
        features: [15],
        application: {
          link: 'https://www.primevideo.com/',
          id: '1559010142891000105',
          name: 'Blade Runner 2099',
        },
        assets: {
          hero: 'PLACEHOLDER',
          quest_bar_hero: 'PLACEHOLDER',
          game_tile: 'PLACEHOLDER',
          logotype: 'PLACEHOLDER',
        },
        colors: {
          primary: '#5865F2',
          secondary: '#0d1318',
        },
        messages: {
          quest_name: 'Blade Runner 2099',
          game_title: 'index test',
          game_publisher: 'Amazon Prime Video',
        },
        task_config_v2: {
          tasks: {
            PLAY_ACTIVITY: {
              type: 'PLAY_ACTIVITY',
              target: 300,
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
                name: '700 Orbs',
                name_with_article: '700 Orbs',
              },
              orb_quantity: 700,
              premium_orb_quantity: 840,
            },
          ],
          rewards_expire_at: '2026-12-28T23:59:00+00:00',
          platforms: [0],
        },
        share_policy: 'shareable_everywhere',
        cta_config: {
          link: 'https://www.primevideo.com/',
          button_label: 'Watch More',
          subtitle: 'Complete your index test shift on Discord',
        },
      },
      user_status: null,
      targeted_content: [],
      ad_context: null,
      preview: false,
    },
    {
      id: '1558112706446368769',
      config: {
        id: '1558112706446368769',
        config_version: 2,
        starts_at: '2026-10-19T17:00:00+00:00',
        expires_at: '2026-10-24T23:00:00+00:00',
        features: [44, 15],
        application: {
          link: 'https://www.dreamgames.com/games/royal-match',
          id: '545364944258990091',
          name: 'Discord',
        },
        assets: {
          hero: 'quests/1558039850270203925/1558049215953903688.jpg',
          quest_bar_hero_blurhash: 'WZcJJIwgGWd7aomWZ3l2cHkIZw==',
          quest_bar_hero: 'quests/1558039850270203925/1558048886562619434.jpg',
          quest_bar_hero_video: 'quests/1558039850270203925/1558048991667687506_720.mp4',
          game_tile: 'PLACEHOLDER',
          logotype: 'PLACEHOLDER',
          game_tile_light: 'quests/1558039850270203925/1558048605724475412.png',
          game_tile_dark: 'quests/1558039850270203925/1558048605724475412.png',
          logotype_light: 'quests/1558039850270203925/1558048699530215445.png',
          logotype_dark: 'quests/1558039850270203925/1558048699530215445.png',
        },
        colors: {
          primary: '#4752C4',
          secondary: '#000000',
        },
        messages: {
          quest_name: 'Royal Match',
          game_title: 'Royal Match',
          game_publisher: 'Dream Games',
        },
        task_config_v2: {
          tasks: {
            WATCH_VIDEO_ON_MOBILE: {
              type: 'WATCH_VIDEO_ON_MOBILE',
              target: 58,
              assets: {
                video: {
                  url: 'quests/1558112706446368769/1560598818389491782_1080.mp4',
                  width: 1080,
                  height: 1920,
                  thumbnail: 'quests/1558039850270203925/1558052190264885248.jpg',
                },
                video_low_res: {
                  url: 'quests/1558112706446368769/1560598818389491782_720.mp4',
                  width: 1080,
                  height: 1920,
                  thumbnail: 'quests/1558039850270203925/1558052190264885248.jpg',
                },
              },
              messages: {
                video_title: 'PLACEHOLDER',
              },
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
                redemption_instructions_by_platform: {
                  '0': 'PLACEHOLDER',
                },
              },
              orb_quantity: 200,
              premium_orb_quantity: 240,
            },
          ],
          rewards_expire_at: '2026-11-23T23:00:00+00:00',
          platforms: [0],
        },
        share_policy: 'shareable_everywhere',
        cta_config: {
          android: {
            android_app_id: 'com.dreamgames.royalmatch',
          },
          ios: {
            ios_app_id: '1482155847',
          },
          link: 'https://www.dreamgames.com/games/royal-match',
          button_label: 'Download',
        },
      },
      user_status: null,
      targeted_content: [],
      ad_context: null,
      preview: false,
    },
  ] satisfies readonly DiscordQuest[],
};

export const STATIC_NORMALIZED_QUESTS: readonly NormalizedQuest[] =
  STATIC_DISCORD_QUESTS_RESPONSE.quests.map((quest, index) => normalizeDiscordQuest(quest, index));

export const QUEST_SORT_OPTIONS: readonly { value: QuestSortOption; label: string }[] = [
  { value: 'suggested', label: 'Suggested' },
  { value: 'ending_soon', label: 'Ending Soon' },
  { value: 'highest_reward', label: 'Highest Reward' },
  { value: 'newest', label: 'Newest' },
];

export const QUEST_REWARD_FILTER_OPTIONS: readonly { value: QuestRewardCategory; label: string }[] =
  [
    { value: 'orbs', label: 'Discord Orbs' },
    { value: 'decoration', label: 'Avatar Decoration' },
  ];

export const QUEST_TASK_FILTER_OPTIONS: readonly { value: QuestTaskCategory; label: string }[] = [
  { value: 'play', label: 'Play a Game' },
  { value: 'watch_video', label: 'Watch a Video' },
  { value: 'launch_activity', label: 'Launch Activity' },
];
