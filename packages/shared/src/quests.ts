import { z } from 'zod';
import { ConnectedAccountSummarySchema } from './accounts';
import { SnowflakeIdSchema } from './snowflake';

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
  name: z.string().nullable().optional(),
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
  primary: z.string().nullable().optional(),
  secondary: z.string().nullable().optional(),
});
export type DiscordQuestColors = z.infer<typeof DiscordQuestColorsSchema>;

export const DiscordQuestMessagesSchema = z.object({
  quest_name: z.string().nullable().optional(),
  game_title: z.string().nullable().optional(),
  game_publisher: z.string().nullable().optional(),
});
export type DiscordQuestMessages = z.infer<typeof DiscordQuestMessagesSchema>;

export const DiscordQuestVideoVariantSchema = z.union([
  z.string(),
  z.object({
    url: z.string().nullable().optional(),
    width: z.number().nonnegative().nullable().optional(),
    height: z.number().nonnegative().nullable().optional(),
    thumbnail: z.string().nullable().optional(),
    caption: z.string().nullable().optional(),
  }),
]);

export const DiscordQuestTaskSchema = z.object({
  type: z.string().min(1).nullable().optional(),
  target: z.number().nonnegative(),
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

const QuestJoinOperatorSchema = z
  .string()
  .nullable()
  .optional()
  .transform((value): 'or' | 'and' => (value?.toLowerCase() === 'and' ? 'and' : 'or'));

export const DiscordQuestTaskConfigV2Schema = z.object({
  tasks: z.record(z.string(), DiscordQuestTaskSchema),
  join_operator: QuestJoinOperatorSchema,
});
export type DiscordQuestTaskConfigV2 = z.infer<typeof DiscordQuestTaskConfigV2Schema>;

export const DiscordQuestRewardSchema = z.object({
  type: z.number().int(),
  sku_id: z.string().nullable().optional(),
  asset: z.string().nullable().optional(),
  asset_video: z.string().nullable().optional(),
  orb_quantity: z.number().int().nonnegative().nullable().optional(),
  premium_orb_quantity: z.number().int().nonnegative().nullable().optional(),
  messages: z.object({
    name: z.string().min(1),
    name_with_article: z.string().nullable().optional(),
    redemption_instructions_by_platform: z
      .record(z.string(), z.string().nullable())
      .nullable()
      .optional(),
  }),
  expires_at: z.string().nullable().optional(),
  expires_at_premium: z.string().nullable().optional(),
  duration_label: z.string().nullable().optional(),
});
export type DiscordQuestReward = z.infer<typeof DiscordQuestRewardSchema>;

export const DiscordQuestRewardsConfigSchema = z.object({
  assignment_method: z.number().int().nullable().optional().default(1),
  rewards: z.array(DiscordQuestRewardSchema).min(1),
  rewards_expire_at: z.string().nullable().optional(),
  platforms: z.array(z.number().int()).nullable().optional().default([]),
});
export type DiscordQuestRewardsConfig = z.infer<typeof DiscordQuestRewardsConfigSchema>;

export const DiscordQuestCtaConfigSchema = z.object({
  link: z.string().nullable().optional(),
  button_label: z.string().nullable().optional(),
  subtitle: z.string().nullable().optional(),
  android: z.object({ android_app_id: z.string().nullable().optional() }).nullable().optional(),
  ios: z.object({ ios_app_id: z.string().nullable().optional() }).nullable().optional(),
});
export type DiscordQuestCtaConfig = z.infer<typeof DiscordQuestCtaConfigSchema>;

export const DiscordQuestConfigSchema = z.object({
  id: z.string().min(1),
  config_version: z.number().int().nullable().optional().default(2),
  starts_at: z.string(),
  expires_at: z.string(),
  features: z.array(z.number().int()).nullable().optional().default([]),
  application: DiscordQuestApplicationSchema.nullable().optional(),
  assets: DiscordQuestAssetsSchema.nullable().optional(),
  colors: DiscordQuestColorsSchema.nullable().optional(),
  messages: DiscordQuestMessagesSchema,
  task_config_v2: DiscordQuestTaskConfigV2Schema.nullable().optional(),
  task_config: DiscordQuestTaskConfigV2Schema.nullable().optional(),
  rewards_config: DiscordQuestRewardsConfigSchema,
  share_policy: z.string().nullable().optional(),
  cta_config: DiscordQuestCtaConfigSchema.nullable().optional(),
});
export type DiscordQuestConfig = z.infer<typeof DiscordQuestConfigSchema>;

export const DiscordQuestUserProgressEntrySchema = z.object({
  event_name: z.string().nullable().optional(),
  value: z.number().nonnegative().nullable().optional().default(0),
  updated_at: z.string().nullable().optional(),
  completed_at: z.string().nullable().optional(),
});

export const DiscordQuestUserStatusSchema = z.object({
  stream_progress_seconds: z.number().nonnegative().nullable().optional(),
  user_id: z.string().nullable().optional(),
  quest_id: z.string().nullable().optional(),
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
  targeted_content: z.array(z.unknown()).nullable().optional().default([]),
  ad_context: z.unknown().nullable().optional(),
  preview: z.boolean().nullable().optional().default(false),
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

export const QuestOrbThemeSchema = z.enum(['teal', 'purple', 'pink']);
export type QuestOrbTheme = z.infer<typeof QuestOrbThemeSchema>;

export function resolveOrbTheme(orbQuantity: number | null): QuestOrbTheme {
  if (orbQuantity !== null && orbQuantity >= 1000) return 'pink';
  if (orbQuantity !== null && orbQuantity >= 500) return 'purple';
  return 'teal';
}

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
  progressSeconds: number;
  progressPercent: number;
  mobileOnlyVideo: boolean;
  rewardCategory: QuestRewardCategory;
  rewardName: string;
  rewardNameWithArticle: string;
  rewardHeading: string;
  rewardDurationLabel: string | null;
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
  isPreview: boolean;
  suggestedRank: number;
}

export interface QuestFilterCriteria {
  rewardCategories: readonly QuestRewardCategory[];
  taskCategories: readonly QuestTaskCategory[];
  hideActivityQuests?: boolean;
  hideExpiredUncompleted?: boolean;
  nowMs?: number;
  hiddenIds?: ReadonlySet<string>;
}

/**
 * Returns true when an ISO expiration timestamp is valid and has elapsed at or
 * before `nowMs`. Invalid timestamps return false so malformed metadata never
 * hides a quest unexpectedly.
 */
export function isQuestExpired(expiresAt: string, nowMs: number = Date.now()): boolean {
  const expiresAtMs = Date.parse(expiresAt);
  return Number.isFinite(expiresAtMs) && expiresAtMs <= nowMs;
}

/**
 * Returns true when the user has already completed or claimed a Discord quest.
 */
export function isDiscordQuestCompleted(quest: Pick<DiscordQuest, 'user_status'>): boolean {
  return Boolean(quest.user_status?.completed_at || quest.user_status?.claimed_at);
}

/**
 * Returns true when a raw Discord quest's `config.expires_at` has elapsed at or
 * before `nowMs`.
 */
export function isDiscordQuestExpired(
  quest: Pick<DiscordQuest, 'config'>,
  nowMs: number = Date.now(),
): boolean {
  return isQuestExpired(quest.config.expires_at, nowMs);
}

/**
 * Filters raw Discord `/quests/@me` quests to exclude uncompleted quests that
 * have already expired or are still in preview and therefore cannot be enrolled
 * in. Completed and claimed quests are retained so they remain visible in the
 * Completed Quests section.
 */
export function filterActiveDiscordQuests(
  quests: readonly DiscordQuest[],
  nowMs: number = Date.now(),
): DiscordQuest[] {
  return quests.filter((quest) => {
    if (isDiscordQuestCompleted(quest)) {
      return true;
    }
    if (quest.preview) {
      return false;
    }
    return !isDiscordQuestExpired(quest, nowMs);
  });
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

/**
 * Formats a quest task duration in seconds into a compact human-readable label
 * (for example `45s`, `15m`, or `2m 22s`).
 */
export function formatQuestDuration(seconds: number): string {
  const whole = Math.max(0, Math.round(Number.isFinite(seconds) ? seconds : 0));
  if (whole < 60) {
    return `${whole}s`;
  }

  const minutes = Math.floor(whole / 60);
  const remainder = whole % 60;
  return remainder === 0 ? `${minutes}m` : `${minutes}m ${remainder}s`;
}

/**
 * Resolves a task's canonical type string, falling back to its map key when
 * Discord omits the nested `type` property.
 */
export function resolveQuestTaskType(taskKey: string, task: DiscordQuestTask): string {
  return task.type?.trim() || taskKey;
}

function classifyQuestTask(tasks: Record<string, DiscordQuestTask>): {
  taskCategory: QuestTaskCategory;
  taskTargetSeconds: number;
  mobileOnlyVideo: boolean;
} {
  const entries = Object.entries(tasks).map(([key, task]) => ({
    type: resolveQuestTaskType(key, task),
    target: task.target,
  }));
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

function extractQuestProgressSeconds(
  taskMap: Record<string, DiscordQuestTask>,
  taskTargetSeconds: number,
  userStatus: DiscordQuestUserStatus | null | undefined,
  isCompletedOrClaimed: boolean,
): number {
  if (isCompletedOrClaimed) {
    return taskTargetSeconds;
  }
  if (!userStatus) {
    return 0;
  }

  let bestProgress = 0;
  const progressMap = userStatus.progress;
  if (progressMap) {
    const taskKeys = new Set<string>();
    for (const [key, task] of Object.entries(taskMap)) {
      taskKeys.add(key);
      taskKeys.add(resolveQuestTaskType(key, task));
    }

    let matchedTaskEntry = false;
    for (const [key, entry] of Object.entries(progressMap)) {
      const value = entry.value ?? 0;
      if (!Number.isFinite(value) || value < 0) {
        continue;
      }
      if (taskKeys.has(key)) {
        matchedTaskEntry = true;
        bestProgress = Math.max(bestProgress, value);
      }
    }

    if (!matchedTaskEntry) {
      for (const entry of Object.values(progressMap)) {
        const value = entry.value ?? 0;
        if (Number.isFinite(value) && value > bestProgress) {
          bestProgress = value;
        }
      }
    }
  }

  if (
    bestProgress === 0 &&
    typeof userStatus.stream_progress_seconds === 'number' &&
    Number.isFinite(userStatus.stream_progress_seconds) &&
    userStatus.stream_progress_seconds > 0
  ) {
    bestProgress = userStatus.stream_progress_seconds;
  }

  if (taskTargetSeconds <= 0) {
    return 0;
  }
  return Math.min(taskTargetSeconds, Math.max(0, bestProgress));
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
  rewardNameWithArticle: string,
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
        before: `Watch the video to unlock ${rewardNameWithArticle} for ${duration}. Keep it with Nitro!`,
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
    (typeof primaryReward.orb_quantity === 'number' && primaryReward.orb_quantity > 0)
      ? 'orbs'
      : primaryReward.type === DiscordQuestRewardType.COLLECTIBLE
        ? 'decoration'
        : 'in_game';

  const orbQuantity = rewardCategory === 'orbs' ? (primaryReward.orb_quantity ?? null) : null;
  const premiumOrbQuantity =
    rewardCategory === 'orbs' ? (primaryReward.premium_orb_quantity ?? null) : null;
  const orbTheme = resolveOrbTheme(orbQuantity);

  const rewardNameWithArticle =
    primaryReward.messages.name_with_article?.trim() || primaryReward.messages.name;
  const rewardHeading =
    rewardCategory === 'orbs'
      ? `Claim ${primaryReward.messages.name}`
      : `Claim ${rewardNameWithArticle}`;

  const rawQuestName =
    config.messages.quest_name?.trim() ||
    config.messages.game_title?.trim() ||
    config.application?.name?.trim() ||
    'Discord Quest';
  const gameTitle = config.messages.game_title?.trim() || rawQuestName;
  const sponsor =
    config.messages.game_publisher?.trim() || config.application?.name?.trim() || 'Discord';

  const description = buildQuestDescription(
    taskCategory,
    taskTargetSeconds,
    gameTitle,
    rewardCategory,
    primaryReward,
    rewardNameWithArticle,
    mobileOnlyVideo,
  );

  const assets = config.assets ?? {};
  const heroUrl =
    buildDiscordQuestAssetUrl(assets.hero) ?? buildDiscordQuestAssetUrl(assets.quest_bar_hero);
  const heroVideoUrl =
    buildDiscordQuestAssetUrl(assets.hero_video) ??
    buildDiscordQuestAssetUrl(assets.quest_bar_hero_video);
  const logotypeUrl =
    buildDiscordQuestAssetUrl(assets.logotype_dark) ??
    buildDiscordQuestAssetUrl(assets.logotype_light) ??
    buildDiscordQuestAssetUrl(assets.logotype);
  const gameTileUrl =
    buildDiscordQuestAssetUrl(assets.game_tile_dark) ??
    buildDiscordQuestAssetUrl(assets.game_tile_light) ??
    buildDiscordQuestAssetUrl(assets.game_tile);

  const eyebrow = rawQuestName.toUpperCase().endsWith('QUEST')
    ? rawQuestName.toUpperCase()
    : `${rawQuestName.toUpperCase()} QUEST`;

  const isEnrolled = Boolean(userStatus?.enrolled_at);
  const isCompleted = Boolean(userStatus?.completed_at);
  const isClaimed = Boolean(userStatus?.claimed_at);
  const progressSeconds = extractQuestProgressSeconds(
    taskMap,
    taskTargetSeconds,
    userStatus,
    isCompleted || isClaimed,
  );
  const progressPercent =
    isCompleted || isClaimed
      ? 100
      : taskTargetSeconds > 0
        ? Math.min(100, Math.max(0, Math.round((progressSeconds / taskTargetSeconds) * 100)))
        : 0;

  return {
    id: quest.id,
    eyebrow,
    questName: rawQuestName,
    gameTitle,
    sponsor,
    startsAt: config.starts_at,
    expiresAt: config.expires_at,
    endsLabel: formatQuestEndsLabel(config.expires_at),
    heroUrl,
    heroVideoUrl,
    logotypeUrl,
    gameTileUrl,
    primaryColor: config.colors?.primary?.trim() || '#5865F2',
    secondaryColor: config.colors?.secondary?.trim() || '#111216',
    taskCategory,
    taskTypes: Object.entries(taskMap).map(([key, task]) => resolveQuestTaskType(key, task)),
    taskTargetSeconds,
    progressSeconds,
    progressPercent,
    mobileOnlyVideo,
    rewardCategory,
    rewardName: primaryReward.messages.name,
    rewardNameWithArticle,
    rewardHeading,
    rewardDurationLabel: primaryReward.duration_label?.trim() || null,
    orbQuantity,
    premiumOrbQuantity,
    orbTheme,
    rewardAssetUrl: buildDiscordQuestAssetUrl(primaryReward.asset),
    descriptionBeforeHighlight: description.before,
    highlightText: description.highlight,
    descriptionAfterHighlight: description.after,
    secondaryCtaLabel: config.cta_config?.button_label?.trim() || 'Learn More',
    secondaryCtaLink: config.cta_config?.link?.trim() || config.application?.link?.trim() || null,
    secondaryCtaSubtitle: config.cta_config?.subtitle?.trim() || null,
    primaryCtaLabel: formatPrimaryCtaLabel(taskCategory, taskTargetSeconds),
    hasVideoPreview: Boolean(heroVideoUrl) || taskCategory === 'watch_video',
    isEnrolled,
    isCompleted,
    isClaimed,
    isPreview: Boolean(quest.preview),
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
  return (
    criteria.rewardCategories.length +
    criteria.taskCategories.length +
    (criteria.hideActivityQuests ? 1 : 0)
  );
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
      criteria.hideExpiredUncompleted &&
      !quest.isCompleted &&
      !quest.isClaimed &&
      (quest.isPreview || isQuestExpired(quest.expiresAt, criteria.nowMs))
    ) {
      return false;
    }

    if (criteria.hideActivityQuests && quest.taskCategory === 'launch_activity') {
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

export const MAX_SEEN_QUEST_IDS = 500;

export const SeenQuestsResponseSchema = z.object({
  accountId: z.string().nullable(),
  questIds: z.array(SnowflakeIdSchema),
  hasHistory: z.boolean(),
});
export type SeenQuestsResponse = z.infer<typeof SeenQuestsResponseSchema>;

export const SaveSeenQuestsRequestSchema = z.object({
  questIds: z.array(SnowflakeIdSchema).max(MAX_SEEN_QUEST_IDS),
});
export type SaveSeenQuestsRequest = z.infer<typeof SaveSeenQuestsRequestSchema>;

/**
 * Returns the IDs of quests the owner has not seen yet. Expired and completed
 * quests never count as new, so the badge cannot point at a quest that is
 * already gone or already finished.
 */
export interface UnseenQuestOptions {
  nowMs?: number;
  hasHistory?: boolean;
}

export function findUnseenQuestIds(
  quests: readonly DiscordQuest[],
  seenQuestIds: Iterable<string>,
  options: UnseenQuestOptions = {},
): string[] {
  const { nowMs = Date.now(), hasHistory = true } = options;
  if (!hasHistory) {
    return [];
  }

  const seen = new Set(seenQuestIds);
  const unseenQuestIds: string[] = [];

  for (const quest of quests) {
    if (
      seen.has(quest.id) ||
      isDiscordQuestCompleted(quest) ||
      isDiscordQuestExpired(quest, nowMs)
    ) {
      continue;
    }

    unseenQuestIds.push(quest.id);
  }

  return unseenQuestIds;
}
