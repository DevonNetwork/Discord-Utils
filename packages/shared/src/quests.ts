import { z } from 'zod';
import { ConnectedAccountSummarySchema } from './accounts';

export const DISCORD_CDN_ORIGIN = 'https://cdn.discordapp.com';

export const DiscordQuestRewardType = {
  REWARD_CODE: 1,
  IN_GAME: 2,
  COLLECTIBLE: 3,
  VIRTUAL_CURRENCY: 4,
  FRACTIONAL_PREMIUM: 5,
} as const;

export const DiscordQuestApplicationSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  link: z.string().nullable().optional(),
});
export type DiscordQuestApplication = z.infer<typeof DiscordQuestApplicationSchema>;

export const DiscordQuestAssetsSchema = z.object({
  hero: z.string().nullable().optional(),
  hero_video: z.string().nullable().optional(),
  quest_bar_hero: z.string().nullable().optional(),
  quest_bar_hero_video: z.string().nullable().optional(),
  quest_bar_hero_blurhash: z.string().nullable().optional(),
  game_tile: z.string().nullable().optional(),
  game_tile_light: z.string().nullable().optional(),
  game_tile_dark: z.string().nullable().optional(),
  logotype: z.string().nullable().optional(),
  logotype_light: z.string().nullable().optional(),
  logotype_dark: z.string().nullable().optional(),
});
export type DiscordQuestAssets = z.infer<typeof DiscordQuestAssetsSchema>;

export const DiscordQuestColorsSchema = z.object({
  primary: z.string().min(1).default('#5865F2'),
  secondary: z.string().min(1).default('#111216'),
});
export type DiscordQuestColors = z.infer<typeof DiscordQuestColorsSchema>;

export const DiscordQuestMessagesSchema = z.object({
  quest_name: z.string().min(1),
  game_title: z.string().min(1),
  game_publisher: z.string().min(1),
});
export type DiscordQuestMessages = z.infer<typeof DiscordQuestMessagesSchema>;

export const DiscordQuestVideoVariantSchema = z.object({
  url: z.string().min(1),
  width: z.number().positive().optional(),
  height: z.number().positive().optional(),
  thumbnail: z.string().nullable().optional(),
  caption: z.string().nullable().optional(),
});

export const DiscordQuestTaskSchema = z.object({
  type: z.string().min(1),
  target: z.number().positive(),
  applications: z
    .array(z.object({ id: z.string().min(1) }))
    .nullable()
    .optional(),
  assets: z
    .object({
      video: DiscordQuestVideoVariantSchema.nullable().optional(),
      video_low_res: DiscordQuestVideoVariantSchema.nullable().optional(),
      video_hls: DiscordQuestVideoVariantSchema.nullable().optional(),
    })
    .nullable()
    .optional(),
  messages: z
    .object({
      video_title: z.string().nullable().optional(),
    })
    .nullable()
    .optional(),
});
export type DiscordQuestTask = z.infer<typeof DiscordQuestTaskSchema>;

export const DiscordQuestTaskConfigV2Schema = z.object({
  tasks: z.record(z.string(), DiscordQuestTaskSchema),
  join_operator: z.enum(['or', 'and']).default('or'),
});
export type DiscordQuestTaskConfigV2 = z.infer<typeof DiscordQuestTaskConfigV2Schema>;

export const DiscordQuestRewardSchema = z.object({
  type: z.number().int(),
  sku_id: z.string().min(1),
  asset: z.string().nullable().optional(),
  asset_video: z.string().nullable().optional(),
  orb_quantity: z.number().int().positive().nullable().optional(),
  premium_orb_quantity: z.number().int().positive().nullable().optional(),
  messages: z.object({
    name: z.string().min(1),
    name_with_article: z.string().min(1),
    redemption_instructions_by_platform: z.record(z.string(), z.string()).nullable().optional(),
  }),
  expires_at: z.string().nullable().optional(),
  expires_at_premium: z.string().nullable().optional(),
  duration_label: z.string().nullable().optional(),
});
export type DiscordQuestReward = z.infer<typeof DiscordQuestRewardSchema>;

export const DiscordQuestRewardsConfigSchema = z.object({
  assignment_method: z.number().int().default(1),
  rewards: z.array(DiscordQuestRewardSchema).min(1),
  rewards_expire_at: z.string().nullable().optional(),
  platforms: z.array(z.number().int()).default([]),
});
export type DiscordQuestRewardsConfig = z.infer<typeof DiscordQuestRewardsConfigSchema>;

export const DiscordQuestCtaConfigSchema = z.object({
  link: z.string().nullable().optional(),
  button_label: z.string().nullable().optional(),
  subtitle: z.string().nullable().optional(),
  android: z.object({ android_app_id: z.string() }).nullable().optional(),
  ios: z.object({ ios_app_id: z.string() }).nullable().optional(),
});
export type DiscordQuestCtaConfig = z.infer<typeof DiscordQuestCtaConfigSchema>;

export const DiscordQuestConfigSchema = z.object({
  id: z.string().min(1),
  config_version: z.number().int().default(2),
  starts_at: z.string(),
  expires_at: z.string(),
  features: z.array(z.number().int()).default([]),
  application: DiscordQuestApplicationSchema,
  assets: DiscordQuestAssetsSchema,
  colors: DiscordQuestColorsSchema.optional().default({
    primary: '#5865F2',
    secondary: '#111216',
  }),
  messages: DiscordQuestMessagesSchema,
  task_config_v2: DiscordQuestTaskConfigV2Schema.optional(),
  task_config: DiscordQuestTaskConfigV2Schema.optional(),
  rewards_config: DiscordQuestRewardsConfigSchema,
  share_policy: z.string().nullable().optional(),
  cta_config: DiscordQuestCtaConfigSchema.nullable().optional(),
});
export type DiscordQuestConfig = z.infer<typeof DiscordQuestConfigSchema>;

export const DiscordQuestUserProgressEntrySchema = z.object({
  event_name: z.string().optional(),
  value: z.number().nonnegative(),
  updated_at: z.string().nullable().optional(),
  completed_at: z.string().nullable().optional(),
});

export const DiscordQuestUserStatusSchema = z.object({
  stream_progress_seconds: z.number().nonnegative().optional(),
  user_id: z.string().optional(),
  quest_id: z.string().optional(),
  enrolled_at: z.string().nullable().optional(),
  completed_at: z.string().nullable().optional(),
  claimed_at: z.string().nullable().optional(),
  progress: z.record(z.string(), DiscordQuestUserProgressEntrySchema).nullable().optional(),
});
export type DiscordQuestUserStatus = z.infer<typeof DiscordQuestUserStatusSchema>;

export const DiscordQuestSchema = z.object({
  id: z.string().min(1),
  config: DiscordQuestConfigSchema,
  user_status: DiscordQuestUserStatusSchema.nullable().optional().default(null),
  targeted_content: z.array(z.unknown()).default([]),
  ad_context: z.unknown().nullable().optional(),
  preview: z.boolean().default(false),
  traffic_metadata_sealed: z.string().nullable().optional(),
  provenance_metadata_sealed: z.string().nullable().optional(),
});
export type DiscordQuest = z.infer<typeof DiscordQuestSchema>;

export const DiscordQuestsResponseSchema = z.object({
  quests: z.array(DiscordQuestSchema),
});
export type DiscordQuestsResponse = z.infer<typeof DiscordQuestsResponseSchema>;

export const LiveQuestsResponseSchema = z.object({
  source: z.enum(['discord', 'static']),
  account: ConnectedAccountSummarySchema.nullable(),
  fetchedAt: z.string(),
  quests: z.array(DiscordQuestSchema),
});
export type LiveQuestsResponse = z.infer<typeof LiveQuestsResponseSchema>;

export const QuestCompletionStatusSchema = z.enum([
  'completed',
  'already_completed',
  'unsupported',
  'failed',
]);
export type QuestCompletionStatus = z.infer<typeof QuestCompletionStatusSchema>;

export const QuestCompletionResponseSchema = z.object({
  questId: z.string().min(1),
  status: QuestCompletionStatusSchema,
  taskType: z.string().min(1),
  message: z.string(),
});
export type QuestCompletionResponse = z.infer<typeof QuestCompletionResponseSchema>;

export const QuestRewardCategorySchema = z.enum(['orbs', 'decoration', 'in_game']);
export type QuestRewardCategory = z.infer<typeof QuestRewardCategorySchema>;

export const QuestTaskCategorySchema = z.enum(['play', 'watch_video', 'launch_activity']);
export type QuestTaskCategory = z.infer<typeof QuestTaskCategorySchema>;

export const QuestOrbThemeSchema = z.enum(['purple', 'teal']);
export type QuestOrbTheme = z.infer<typeof QuestOrbThemeSchema>;

export const QuestSortOptionSchema = z.enum([
  'suggested',
  'ending_soon',
  'highest_reward',
  'newest',
]);
export type QuestSortOption = z.infer<typeof QuestSortOptionSchema>;

export interface NormalizedQuest {
  id: string;
  eyebrow: string;
  questName: string;
  gameTitle: string;
  sponsor: string;
  startsAt: string;
  expiresAt: string;
  endsLabel: string;
  heroUrl: string | null;
  heroVideoUrl: string | null;
  logotypeUrl: string | null;
  gameTileUrl: string | null;
  primaryColor: string;
  secondaryColor: string;
  taskCategory: QuestTaskCategory;
  taskTypes: string[];
  taskTargetSeconds: number;
  mobileOnlyVideo: boolean;
  rewardCategory: QuestRewardCategory;
  rewardName: string;
  rewardNameWithArticle: string;
  rewardHeading: string;
  orbQuantity: number | null;
  premiumOrbQuantity: number | null;
  orbTheme: QuestOrbTheme;
  rewardAssetUrl: string | null;
  descriptionBeforeHighlight: string;
  highlightText: string | null;
  descriptionAfterHighlight: string;
  secondaryCtaLabel: string;
  secondaryCtaLink: string | null;
  secondaryCtaSubtitle: string | null;
  primaryCtaLabel: string;
  hasVideoPreview: boolean;
  isEnrolled: boolean;
  isCompleted: boolean;
  isClaimed: boolean;
  suggestedRank: number;
}

export interface QuestFilterCriteria {
  rewardCategories: readonly QuestRewardCategory[];
  taskCategories: readonly QuestTaskCategory[];
  hiddenIds?: ReadonlySet<string>;
}

/**
 * Resolves a Discord Quest relative asset path (e.g. `quests/<id>/<asset>.jpg`)
 * to its CDN URL. Returns null for empty strings or `"PLACEHOLDER"` sentinels.
 */
export function buildDiscordQuestAssetUrl(assetPath: string | null | undefined): string | null {
  const trimmed = assetPath?.trim();
  if (!trimmed || trimmed.toUpperCase() === 'PLACEHOLDER') {
    return null;
  }

  if (trimmed.startsWith('https://') || trimmed.startsWith('http://') || trimmed.startsWith('/')) {
    return trimmed;
  }

  const normalized = trimmed.replace(/^\/+/, '');
  return `${DISCORD_CDN_ORIGIN}/${normalized}`;
}

/**
 * Formats an ISO expiration timestamp into Discord's compact `MM/DD` label (UTC).
 */
export function formatQuestEndsLabel(isoTimestamp: string): string {
  const parsed = new Date(isoTimestamp);
  if (Number.isNaN(parsed.getTime())) {
    return isoTimestamp;
  }

  const month = parsed.getUTCMonth() + 1;
  const day = parsed.getUTCDate();
  return `${month}/${String(day).padStart(2, '0')}`;
}

function classifyQuestTask(tasks: Record<string, DiscordQuestTask>): {
  taskCategory: QuestTaskCategory;
  taskTargetSeconds: number;
  mobileOnlyVideo: boolean;
} {
  const entries = Object.values(tasks);
  const firstTarget = entries[0]?.target ?? 30;

  const hasActivity = entries.some(
    (task) => task.type === 'PLAY_ACTIVITY' || task.type === 'ACHIEVEMENT_IN_ACTIVITY',
  );
  if (hasActivity) {
    const activityTask = entries.find(
      (task) => task.type === 'PLAY_ACTIVITY' || task.type === 'ACHIEVEMENT_IN_ACTIVITY',
    );
    return {
      taskCategory: 'launch_activity',
      taskTargetSeconds: activityTask?.target ?? firstTarget,
      mobileOnlyVideo: false,
    };
  }

  const hasDesktopVideo = entries.some((task) => task.type === 'WATCH_VIDEO');
  const hasMobileVideo = entries.some((task) => task.type === 'WATCH_VIDEO_ON_MOBILE');
  if (hasDesktopVideo || hasMobileVideo) {
    const videoTask = entries.find(
      (task) => task.type === 'WATCH_VIDEO' || task.type === 'WATCH_VIDEO_ON_MOBILE',
    );
    return {
      taskCategory: 'watch_video',
      taskTargetSeconds: videoTask?.target ?? firstTarget,
      mobileOnlyVideo: !hasDesktopVideo && hasMobileVideo,
    };
  }

  return {
    taskCategory: 'play',
    taskTargetSeconds: firstTarget,
    mobileOnlyVideo: false,
  };
}

function formatPrimaryCtaLabel(taskCategory: QuestTaskCategory, targetSeconds: number): string {
  if (taskCategory === 'launch_activity') {
    return 'Launch Quest';
  }
  if (taskCategory === 'watch_video') {
    return targetSeconds >= 30 ? 'Watch 30s+' : `Watch ${targetSeconds}s`;
  }
  return 'Complete Quests';
}

function buildQuestDescription(
  taskCategory: QuestTaskCategory,
  targetSeconds: number,
  gameTitle: string,
  rewardCategory: QuestRewardCategory,
  reward: DiscordQuestReward,
  mobileOnlyVideo: boolean,
): {
  before: string;
  highlight: string | null;
  after: string;
} {
  if (taskCategory === 'watch_video') {
    if (rewardCategory === 'decoration') {
      const duration = reward.duration_label ?? '2 months';
      return {
        before: `Watch the video to unlock ${reward.messages.name_with_article} for ${duration}. Keep it with Nitro!`,
        highlight: null,
        after: '',
      };
    }

    const platformHint = mobileOnlyVideo ? ' on mobile' : '';
    return {
      before: `Watch the video${platformHint} to win ${reward.messages.name}!`,
      highlight: null,
      after: '',
    };
  }

  if (taskCategory === 'launch_activity') {
    return {
      before: `Complete your ${gameTitle} activity shift and win ${reward.messages.name}!`,
      highlight: null,
      after: '',
    };
  }

  const minutes = Math.max(1, Math.round(targetSeconds / 60));
  return {
    before: 'Play ',
    highlight: gameTitle,
    after: ` for ${minutes} minutes and win ${reward.messages.name}.`,
  };
}

/**
 * Normalizes a raw Discord Quest API object into a display-ready view model.
 */
export function normalizeDiscordQuest(quest: DiscordQuest, suggestedRank = 0): NormalizedQuest {
  const { config, user_status: userStatus } = quest;
  const primaryReward = config.rewards_config.rewards[0];

  if (!primaryReward) {
    throw new Error(`Quest ${quest.id} is missing a reward definition.`);
  }

  const taskMap = config.task_config_v2?.tasks ?? config.task_config?.tasks ?? {};
  const { taskCategory, taskTargetSeconds, mobileOnlyVideo } = classifyQuestTask(taskMap);

  const rewardCategory: QuestRewardCategory =
    primaryReward.type === DiscordQuestRewardType.VIRTUAL_CURRENCY ||
    typeof primaryReward.orb_quantity === 'number'
      ? 'orbs'
      : primaryReward.type === DiscordQuestRewardType.COLLECTIBLE
        ? 'decoration'
        : 'in_game';

  const orbQuantity = rewardCategory === 'orbs' ? (primaryReward.orb_quantity ?? null) : null;
  const premiumOrbQuantity =
    rewardCategory === 'orbs' ? (primaryReward.premium_orb_quantity ?? null) : null;
  const orbTheme: QuestOrbTheme = orbQuantity !== null && orbQuantity >= 500 ? 'purple' : 'teal';

  const rewardHeading =
    rewardCategory === 'orbs'
      ? `Claim ${primaryReward.messages.name}`
      : `Claim ${primaryReward.messages.name_with_article}`;

  const description = buildQuestDescription(
    taskCategory,
    taskTargetSeconds,
    config.messages.game_title,
    rewardCategory,
    primaryReward,
    mobileOnlyVideo,
  );

  const heroUrl =
    buildDiscordQuestAssetUrl(config.assets.hero) ??
    buildDiscordQuestAssetUrl(config.assets.quest_bar_hero);
  const heroVideoUrl =
    buildDiscordQuestAssetUrl(config.assets.hero_video) ??
    buildDiscordQuestAssetUrl(config.assets.quest_bar_hero_video);
  const logotypeUrl =
    buildDiscordQuestAssetUrl(config.assets.logotype_dark) ??
    buildDiscordQuestAssetUrl(config.assets.logotype_light) ??
    buildDiscordQuestAssetUrl(config.assets.logotype);
  const gameTileUrl =
    buildDiscordQuestAssetUrl(config.assets.game_tile_dark) ??
    buildDiscordQuestAssetUrl(config.assets.game_tile_light) ??
    buildDiscordQuestAssetUrl(config.assets.game_tile);

  const rawQuestName = config.messages.quest_name.trim();
  const eyebrow = rawQuestName.toUpperCase().endsWith('QUEST')
    ? rawQuestName.toUpperCase()
    : `${rawQuestName.toUpperCase()} QUEST`;

  return {
    id: quest.id,
    eyebrow,
    questName: rawQuestName,
    gameTitle: config.messages.game_title,
    sponsor: config.messages.game_publisher,
    startsAt: config.starts_at,
    expiresAt: config.expires_at,
    endsLabel: formatQuestEndsLabel(config.expires_at),
    heroUrl,
    heroVideoUrl,
    logotypeUrl,
    gameTileUrl,
    primaryColor: config.colors?.primary ?? '#5865F2',
    secondaryColor: config.colors?.secondary ?? '#111216',
    taskCategory,
    taskTypes: Object.keys(taskMap),
    taskTargetSeconds,
    mobileOnlyVideo,
    rewardCategory,
    rewardName: primaryReward.messages.name,
    rewardNameWithArticle: primaryReward.messages.name_with_article,
    rewardHeading,
    orbQuantity,
    premiumOrbQuantity,
    orbTheme,
    rewardAssetUrl: buildDiscordQuestAssetUrl(primaryReward.asset),
    descriptionBeforeHighlight: description.before,
    highlightText: description.highlight,
    descriptionAfterHighlight: description.after,
    secondaryCtaLabel: config.cta_config?.button_label?.trim() || 'Learn More',
    secondaryCtaLink: config.cta_config?.link?.trim() || config.application.link?.trim() || null,
    secondaryCtaSubtitle: config.cta_config?.subtitle?.trim() || null,
    primaryCtaLabel: formatPrimaryCtaLabel(taskCategory, taskTargetSeconds),
    hasVideoPreview: Boolean(heroVideoUrl) || taskCategory === 'watch_video',
    isEnrolled: Boolean(userStatus?.enrolled_at),
    isCompleted: Boolean(userStatus?.completed_at),
    isClaimed: Boolean(userStatus?.claimed_at),
    suggestedRank,
  };
}

const DECORATION_SORT_WEIGHT = 1000;
const IN_GAME_SORT_WEIGHT = 500;

export function getQuestRewardSortValue(quest: NormalizedQuest): number {
  if (quest.rewardCategory === 'orbs') {
    return quest.orbQuantity ?? 0;
  }
  if (quest.rewardCategory === 'decoration') {
    return DECORATION_SORT_WEIGHT;
  }
  return IN_GAME_SORT_WEIGHT;
}

export function countActiveQuestFilters(criteria: QuestFilterCriteria): number {
  return criteria.rewardCategories.length + criteria.taskCategories.length;
}

export function filterAndSortQuests(
  quests: readonly NormalizedQuest[],
  criteria: QuestFilterCriteria,
  sortBy: QuestSortOption,
): NormalizedQuest[] {
  const filtered = quests.filter((quest) => {
    if (criteria.hiddenIds?.has(quest.id)) {
      return false;
    }

    if (
      criteria.rewardCategories.length > 0 &&
      !criteria.rewardCategories.includes(quest.rewardCategory)
    ) {
      return false;
    }

    if (
      criteria.taskCategories.length > 0 &&
      !criteria.taskCategories.includes(quest.taskCategory)
    ) {
      return false;
    }

    return true;
  });

  return [...filtered].sort((left, right) => {
    switch (sortBy) {
      case 'ending_soon': {
        const delta = Date.parse(left.expiresAt) - Date.parse(right.expiresAt);
        return delta !== 0 ? delta : left.suggestedRank - right.suggestedRank;
      }
      case 'highest_reward': {
        const delta = getQuestRewardSortValue(right) - getQuestRewardSortValue(left);
        return delta !== 0 ? delta : left.suggestedRank - right.suggestedRank;
      }
      case 'newest': {
        const delta = Date.parse(right.startsAt) - Date.parse(left.startsAt);
        return delta !== 0 ? delta : left.suggestedRank - right.suggestedRank;
      }
      case 'suggested':
      default:
        return left.suggestedRank - right.suggestedRank;
    }
  });
}
