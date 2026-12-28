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
  icon: z.string().nullable().optional(),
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

export const DISCORD_WEBHOOK_URL_PATTERN =
  /^https:\/\/(?:ptb\.|canary\.)?discord(?:app)?\.com\/api\/webhooks\/(\d{17,20})\/([A-Za-z0-9_.-]{50,120})$/;

export const DiscordWebhookUrlSchema = z
  .string()
  .trim()
  .max(300)
  .regex(DISCORD_WEBHOOK_URL_PATTERN, 'Enter a valid Discord webhook URL.');

export const QuestMentionTypeSchema = z.enum(['none', 'everyone', 'here', 'user', 'role']);
export type QuestMentionType = z.infer<typeof QuestMentionTypeSchema>;

export const QuestMentionSchema = z
  .object({
    type: QuestMentionTypeSchema.default('none'),
    id: z.string().trim().min(1).nullable().default(null),
  })
  .refine(
    (mention) => (mention.type === 'user' || mention.type === 'role' ? Boolean(mention.id) : true),
    {
      message: 'A user or role mention needs an ID.',
      path: ['id'],
    },
  );
export type QuestMention = z.infer<typeof QuestMentionSchema>;

export const NO_QUEST_MENTION: QuestMention = { type: 'none', id: null };

export const QuestWebhookSettingsSchema = z.object({
  accountId: z.string().nullable(),
  enabled: z.boolean(),
  maskedWebhookUrl: z.string().nullable(),
  disabledReason: z.string().nullable(),
  mention: QuestMentionSchema,
});
export type QuestWebhookSettings = z.infer<typeof QuestWebhookSettingsSchema>;

export const SaveQuestWebhookRequestSchema = z
  .object({
    webhookUrl: DiscordWebhookUrlSchema.optional(),
    mention: QuestMentionSchema.optional(),
  })
  .refine((value) => Boolean(value.webhookUrl) || Boolean(value.mention), {
    message: 'Provide a webhook URL or a mention setting.',
  });
export type SaveQuestWebhookRequest = z.infer<typeof SaveQuestWebhookRequestSchema>;

/**
 * Reduces a webhook URL to the channel-identifying parts so Settings can show
 * what is saved without returning the secret token to the browser.
 */
export function maskDiscordWebhookUrl(webhookUrl: string): string {
  const match = DISCORD_WEBHOOK_URL_PATTERN.exec(webhookUrl.trim());
  if (!match) {
    return 'Invalid webhook URL';
  }

  return `https://discord.com/api/webhooks/${match[1]}/\u2022\u2022\u2022\u2022`;
}
/** Blurple, the color Discord uses for its own product surfaces. */
export const QUEST_NOTIFICATION_ACCENT_COLOR = 5793266;

/** IS_COMPONENTS_V2 (`1 << 15`): switches the message to the component layout. */
export const QUEST_NOTIFICATION_FLAGS = 1 << 15;

export type QuestMentionParse = 'users' | 'roles' | 'everyone';

export interface QuestTextDisplayComponent {
  type: 10;
  content: string;
}

export interface QuestSeparatorComponent {
  type: 14;
  divider: boolean;
  spacing: 1 | 2;
}

export interface QuestThumbnailComponent {
  type: 11;
  media: { url: string };
  description?: string;
}

export interface QuestMediaGalleryComponent {
  type: 12;
  items: { media: { url: string }; description?: string }[];
}

export interface QuestSectionComponent {
  type: 9;
  components: QuestTextDisplayComponent[];
  accessory?: QuestThumbnailComponent;
}

export interface QuestActionRowComponent {
  type: 1;
  components: { type: 2; style: 5; label: string; url: string }[];
}

export type QuestMessageComponent =
  | QuestActionRowComponent
  | QuestTextDisplayComponent
  | QuestSeparatorComponent
  | QuestThumbnailComponent
  | QuestMediaGalleryComponent
  | QuestSectionComponent;

export interface QuestContainerComponent {
  type: 17;
  accent_color?: number;
  components: QuestMessageComponent[];
}

export interface QuestNotificationPayload {
  flags: number;
  allowed_mentions: { parse: QuestMentionParse[] };
  components: QuestContainerComponent[];
}

/** Discord rejects a message with more than 40 components in total. */
export const QUEST_NOTIFICATION_MAX_COMPONENTS = 40;

/** Text Display content across a message is capped at 4000 characters. */
export const QUEST_NOTIFICATION_MAX_TEXT_CHARS = 4000;

/** Leaves headroom under the 4000 character cap for safety. */
export const QUEST_NOTIFICATION_TEXT_BUDGET = 3600;

/**
 * Darkens a colour until its perceived brightness sits comfortably on Discord's
 * dark background, so the container bar stays readable.
 */
export function darkenColorForDiscord(color: number): number {
  const red = (color >> 16) & 0xff;
  const green = (color >> 8) & 0xff;
  const blue = color & 0xff;
  const brightness = (red * 299 + green * 587 + blue * 114) / 1000;

  if (brightness <= 140) {
    return color;
  }

  const factor = 140 / brightness;
  const clamp = (channel: number): number =>
    Math.max(0, Math.min(255, Math.round(channel * factor)));

  return (clamp(red) << 16) | (clamp(green) << 8) | clamp(blue);
}

/**
 * Average colour of raw RGB pixels, ignoring near-black and near-white pixels so
 * a logo or a white background does not dominate the result.
 */
export function averageColorFromPixels(
  data: Uint8Array | readonly number[],
  channels = 3,
): number | null {
  let red = 0;
  let green = 0;
  let blue = 0;
  let counted = 0;

  for (let index = 0; index + 2 < data.length; index += channels) {
    const r = data[index] ?? 0;
    const g = data[index + 1] ?? 0;
    const b = data[index + 2] ?? 0;
    const brightness = (r * 299 + g * 587 + b * 114) / 1000;

    if (brightness < 20 || brightness > 235) {
      continue;
    }

    red += r;
    green += g;
    blue += b;
    counted += 1;
  }

  if (counted === 0) {
    return null;
  }

  return (
    (Math.round(red / counted) << 16) |
    (Math.round(green / counted) << 8) |
    Math.round(blue / counted)
  );
}

/**
 * Region row for Quest Info, read from the quest's targeted content. Returns
 * null when the quest carries no regional restriction, so global quests show no
 * row at all rather than the word "Global".
 */
export function describeQuestRegions(quest: Pick<DiscordQuest, 'targeted_content'>): string | null {
  const entries = quest.targeted_content ?? [];
  const rawValues: string[] = [];

  for (const entry of entries) {
    if (!entry || typeof entry !== 'object') {
      continue;
    }

    const values = (entry as { values?: unknown }).values;
    if (!Array.isArray(values)) {
      continue;
    }

    for (const value of values) {
      if (typeof value === 'string' && value.trim().length > 0) {
        rawValues.push(value.trim());
      }
    }
  }

  if (rawValues.length === 0) {
    return null;
  }

  const unique = Array.from(new Set(rawValues));
  return `**Regions** ${unique.map(formatRegionValue).join(', ')}`;
}

function formatRegionValue(value: string): string {
  const upper = value.toUpperCase();
  if (!/^[A-Z]{2}$/.test(upper)) {
    return value;
  }

  try {
    const names = new Intl.DisplayNames(['en'], { type: 'region' });
    return names.of(upper) ?? value;
  } catch {
    return value;
  }
}

/**
 * The company mark shown beside Quest Info: the publisher logotype when the
 * quest carries one, the game tile when it does not, and nothing when it has
 * neither. Absolute CDN URLs pass through buildDiscordQuestAssetUrl untouched.
 */
export function buildQuestCompanyLogoUrl(
  assets: DiscordQuestAssets | null | undefined,
): string | null {
  if (!assets) {
    return null;
  }

  return (
    buildDiscordQuestAssetUrl(assets.logotype_dark) ??
    buildDiscordQuestAssetUrl(assets.logotype_light) ??
    buildDiscordQuestAssetUrl(assets.logotype) ??
    buildDiscordQuestAssetUrl(assets.game_tile_dark) ??
    buildDiscordQuestAssetUrl(assets.game_tile_light) ??
    buildDiscordQuestAssetUrl(assets.game_tile)
  );
}

/**
 * The quest's own video when it carries one: the first task video, then the
 * hero video.
 */
export function resolveQuestVideoUrl(quest: Pick<DiscordQuest, 'config'>): string | null {
  const tasks = quest.config.task_config_v2?.tasks ?? quest.config.task_config?.tasks ?? {};

  for (const task of Object.values(tasks)) {
    const video = task.assets?.video;
    if (typeof video === 'string' && video.trim()) {
      return buildDiscordQuestAssetUrl(video);
    }
    if (video && typeof video === 'object' && video.url?.trim()) {
      return buildDiscordQuestAssetUrl(video.url);
    }
  }

  const heroVideo = quest.config.assets?.hero_video;
  if (typeof heroVideo === 'string' && heroVideo.trim()) {
    return buildDiscordQuestAssetUrl(heroVideo);
  }

  return null;
}

/**
 * The mention text placed in its own Text Display component, or null when the
 * user asked for no mention.
 */
export function buildQuestMentionContent(mention: QuestMention): string | null {
  switch (mention.type) {
    case 'everyone':
      return '@everyone';
    case 'here':
      return '@here';
    case 'user':
      return mention.id ? `<@${mention.id}>` : null;
    case 'role':
      return mention.id ? `<@&${mention.id}>` : null;
    default:
      return null;
  }
}

/**
 * `allowed_mentions` for the chosen mention so Discord pings nothing else that
 * happens to appear in the message.
 */
export function buildQuestAllowedMentions(mention: QuestMention): {
  parse: QuestMentionParse[];
} {
  switch (mention.type) {
    case 'everyone':
    case 'here':
      return { parse: ['everyone'] };
    case 'user':
      return { parse: ['users'] };
    case 'role':
      return { parse: ['roles'] };
    default:
      return { parse: [] };
  }
}

/**
 * Formats a quest's expiry as a relative label such as `in 4 days`. Returns
 * null when the timestamp is missing, unparseable, or already in the past so
 * callers can drop the line instead of printing "unknown".
 */
export function formatQuestExpiryRelative(
  isoTimestamp: string | null | undefined,
  nowMs: number = Date.now(),
): string | null {
  if (!isoTimestamp) {
    return null;
  }

  const expiresAtMs = Date.parse(isoTimestamp);
  if (!Number.isFinite(expiresAtMs) || expiresAtMs <= nowMs) {
    return null;
  }

  const totalMinutes = Math.round((expiresAtMs - nowMs) / 60_000);
  if (totalMinutes < 60) {
    return `in ${Math.max(1, totalMinutes)} minute${totalMinutes === 1 ? '' : 's'}`;
  }

  if (totalMinutes < 60 * 24) {
    const totalHours = Math.floor(totalMinutes / 60);
    return `in ${totalHours} hour${totalHours === 1 ? '' : 's'}`;
  }

  const totalDays = Math.floor(totalMinutes / (60 * 24));
  return `in ${totalDays} day${totalDays === 1 ? '' : 's'}`;
}

/**
 * One plain phrase for a single quest task, used in the Tasks block.
 */
export function describeQuestTask(
  taskType: string,
  targetSeconds: number,
  gameTitle: string,
): string {
  if (taskType === 'WATCH_VIDEO_ON_MOBILE') {
    return targetSeconds > 0
      ? `Watch a ${formatQuestDuration(targetSeconds)} video on mobile`
      : 'Watch a video on mobile';
  }
  if (taskType === 'WATCH_VIDEO') {
    return targetSeconds > 0
      ? `Watch a ${formatQuestDuration(targetSeconds)} video`
      : 'Watch a video';
  }
  if (taskType === 'PLAY_ACTIVITY') {
    return `Play ${gameTitle} in Discord`;
  }
  if (taskType === 'ACHIEVEMENT_IN_ACTIVITY') {
    return `Earn an achievement in ${gameTitle}`;
  }
  if (taskType.startsWith('STREAM_') && targetSeconds > 0) {
    return `Stream ${gameTitle} for ${formatQuestDuration(targetSeconds)}`;
  }
  if (taskType.startsWith('PLAY_') && targetSeconds > 0) {
    return `Play ${gameTitle} for ${formatQuestDuration(targetSeconds)}`;
  }
  if (taskType.startsWith('PLAY_')) {
    return `Play ${gameTitle}`;
  }

  return `Complete the ${taskType.toLowerCase().replace(/_/g, ' ')} task`;
}

/**
 * Discord only sends numeric platform ids. Only 0 has a label the project can
 * state with confidence, so anything else stays vague rather than invented.
 */
export function describeQuestPlatforms(
  platforms: readonly number[] | null | undefined,
): string | null {
  if (!platforms || platforms.length === 0) {
    return null;
  }

  const hasDesktop = platforms.includes(0);
  const hasOthers = platforms.some((platform) => platform !== 0);

  if (hasDesktop && !hasOthers) {
    return 'Desktop';
  }
  if (hasDesktop) {
    return 'Desktop and other platforms';
  }

  return 'Another platform';
}

/**
 * Builds the Components V2 payload posted when an unseen quest appears: one
 * container card with the artwork, quest info, tasks, rewards and the quest id.
 * Mentions are limited to the one the user picked.
 */
export function buildQuestNotificationPayload(
  quest: DiscordQuest,
  mention: QuestMention = NO_QUEST_MENTION,
  nowMs: number = Date.now(),
  accentColor?: number | null,
): QuestNotificationPayload {
  const config = quest.config;
  const questName =
    config.messages?.quest_name?.trim() ||
    config.messages?.game_title?.trim() ||
    'A new Discord quest';
  const tagline = config.messages?.game_title?.trim() || null;
  const publisher = config.messages?.game_publisher?.trim() || null;
  const gameTitle = tagline || config.application?.name?.trim() || questName;
  const questUrl = `https://discord.com/quests/${quest.id}`;
  const heroUrl = buildDiscordQuestAssetUrl(config.assets?.hero);
  const videoUrl = resolveQuestVideoUrl(quest);
  const companyLogoUrl = buildQuestCompanyLogoUrl(config.assets);
  const reward = config.rewards_config?.rewards?.[0];
  const rewardName = reward?.messages?.name?.trim() || null;
  const rewardAssetUrl = buildDiscordQuestAssetUrl(reward?.asset);
  const tasks = config.task_config_v2?.tasks ?? config.task_config?.tasks ?? {};
  const expiresAtMs = Date.parse(config.expires_at);
  const startsAtMs = Date.parse(config.starts_at);
  const platformLabel = describeQuestPlatforms(config.rewards_config?.platforms);
  const ctaLink = config.cta_config?.link?.trim() || null;
  const ctaLabel = config.cta_config?.button_label?.trim() || null;

  const children: QuestMessageComponent[] = [];
  let textBudget = QUEST_NOTIFICATION_TEXT_BUDGET;

  const clampText = (content: string): string => {
    const allowed = Math.max(0, Math.min(content.length, textBudget));
    const clipped =
      allowed < content.length
        ? `${content.slice(0, Math.max(0, allowed - 1)).trimEnd()}\u2026`
        : content;
    textBudget -= clipped.length;
    return clipped;
  };

  const pushText = (content: string): void => {
    if (textBudget <= 0 || content.trim().length === 0) {
      return;
    }

    children.push({ type: 10, content: clampText(content) });
  };

  const rows = (heading: string, entries: (string | null)[]): string =>
    [heading, ...entries.filter((entry): entry is string => Boolean(entry))].join('\n');

  const mentionContent = buildQuestMentionContent(mention);
  if (mentionContent) {
    pushText(mentionContent);
  }

  pushText(`## New Quest - [${questName}](${questUrl})`);

  if (tagline && tagline !== questName) {
    pushText(publisher ? `-# ${tagline} \u00b7 ${publisher}` : `-# ${tagline}`);
  } else if (publisher) {
    pushText(`-# ${publisher}`);
  }

  const infoText: QuestTextDisplayComponent = {
    type: 10,
    content: clampText(
      rows('**Quest Info**', [
        describeQuestDurationWindow(startsAtMs, expiresAtMs),
        Number.isFinite(startsAtMs) ? `**Started** <t:${Math.floor(startsAtMs / 1000)}:F>` : null,
        Number.isFinite(expiresAtMs)
          ? `**Ends** <t:${Math.floor(expiresAtMs / 1000)}:R> (<t:${Math.floor(expiresAtMs / 1000)}:F>)`
          : null,
        platformLabel ? `**Platforms** ${platformLabel}` : null,
        describeQuestRegions(quest),
        tagline ? `**Game** ${tagline}` : null,
        config.application?.name?.trim()
          ? `**Application** ${config.application.name.trim()}`
          : null,
        describeQuestFeatures(config.features),
      ]),
    ),
  };
  // Components V2 has no standalone image: an image is either a MediaGallery or a
  // Section accessory. The banner gets a gallery of its own at full width, which
  // is the layout that survives Discord mobile; the company logo is small, so it
  // rides the Quest Info accessory, and the reward asset rides Rewards.
  if (heroUrl) {
    children.push({
      type: 12,
      items: [{ media: { url: heroUrl }, description: `${questName} quest artwork` }],
    });
  }

  children.push({ type: 14, divider: true, spacing: 1 });

  if (companyLogoUrl) {
    children.push({
      type: 9,
      components: [infoText],
      accessory: {
        type: 11,
        media: { url: companyLogoUrl },
        description: `${publisher || gameTitle} logo`,
      },
    });
  } else {
    children.push(infoText);
  }

  const taskLines = Object.entries(tasks).map(
    ([key, task]) =>
      `- ${describeQuestTask(resolveQuestTaskType(key, task), task.target, gameTitle)}`,
  );
  if (taskLines.length > 0) {
    children.push({ type: 14, divider: true, spacing: 1 });
    pushText(rows('**Tasks**', taskLines));
  }

  if (reward) {
    children.push({ type: 14, divider: true, spacing: 1 });
    const rewardText: QuestTextDisplayComponent = {
      type: 10,
      content: clampText(
        rows('**Rewards**', [
          describeRewardType(reward.type),
          rewardName ? `**Name** ${rewardName}` : null,
          typeof reward.orb_quantity === 'number' ? `**Amount** ${reward.orb_quantity}` : null,
          reward.sku_id?.trim() ? `**SKU ID** ${reward.sku_id.trim()}` : null,
          reward.duration_label?.trim() ? `**Duration** ${reward.duration_label.trim()}` : null,
        ]),
      ),
    };
    if (rewardAssetUrl) {
      children.push({
        type: 9,
        components: [rewardText],
        accessory: {
          type: 11,
          media: { url: rewardAssetUrl },
          description: rewardName ?? `${questName} reward`,
        },
      });
    } else {
      children.push(rewardText);
    }
  }

  if (videoUrl) {
    children.push({ type: 14, divider: true, spacing: 1 });
    children.push({
      type: 12,
      items: [{ media: { url: videoUrl }, description: `${questName} quest video` }],
    });
  }

  if (ctaLink && ctaLabel) {
    children.push({
      type: 1,
      components: [{ type: 2, style: 5, label: ctaLabel.slice(0, 80), url: ctaLink }],
    });
  }

  children.push({ type: 14, divider: true, spacing: 1 });
  pushText(`-# Quest ID ${quest.id} \u00b7 <t:${Math.floor(nowMs / 1000)}:F>`);

  const container: QuestContainerComponent = {
    type: 17,
    components: children.slice(0, QUEST_NOTIFICATION_MAX_COMPONENTS),
  };
  if (typeof accentColor === 'number' && Number.isInteger(accentColor)) {
    container.accent_color = accentColor;
  }

  // No `username` override on purpose: Discord rejects any webhook username
  // containing "discord" with 400 "Username cannot contain \"discord\"", and the
  // webhook already carries the name the user chose for it. Do not add it back.
  return {
    flags: QUEST_NOTIFICATION_FLAGS,
    allowed_mentions: buildQuestAllowedMentions(mention),
    components: [container],
  };
}

/** Human duration between the quest's start and its expiry, e.g. `14 days`. */
export function describeQuestDurationWindow(
  startsAtMs: number,
  expiresAtMs: number,
): string | null {
  if (!Number.isFinite(startsAtMs) || !Number.isFinite(expiresAtMs) || expiresAtMs <= startsAtMs) {
    return null;
  }

  const totalDays = Math.max(1, Math.round((expiresAtMs - startsAtMs) / 86_400_000));
  return `**Duration** ${totalDays} day${totalDays === 1 ? '' : 's'}`;
}

/** Reward type id rendered as a readable label, or omitted when unknown. */
export function describeRewardType(type: number | null | undefined): string | null {
  switch (type) {
    case DiscordQuestRewardType.VIRTUAL_CURRENCY:
      return '**Type** Virtual currency';
    case DiscordQuestRewardType.REWARD_CODE:
      return '**Type** Reward code';
    case DiscordQuestRewardType.IN_GAME:
      return '**Type** In-game item';
    case DiscordQuestRewardType.FRACTIONAL_PREMIUM:
      return '**Type** Premium';
    case DiscordQuestRewardType.COLLECTIBLE:
      return '**Type** Collectible';
    default:
      return typeof type === 'number' ? `**Type** ${type}` : null;
  }
}

/** Quest feature ids. Discord does not publish labels for them. */
export function describeQuestFeatures(
  features: readonly number[] | null | undefined,
): string | null {
  if (!features || features.length === 0) {
    return null;
  }

  return `**Features** ${features.join(', ')}`;
}
