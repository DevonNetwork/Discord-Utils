import { z } from 'zod';
import { ConnectedAccountSummarySchema } from './accounts';
import { SnowflakeIdSchema } from './snowflake';

export const MAX_SYNC_BADGE_QUEST_IDS = 500;

export const AccountLevelSchema = z.union([
  z.literal(1),
  z.literal(2),
  z.literal(3),
  z.literal(4),
  z.literal(5),
  z.literal(6),
]);
export type AccountLevel = z.infer<typeof AccountLevelSchema>;

/** Completed Quests needed to reach each level, index 0 = level 1. */
export const LEVEL_THRESHOLDS: readonly number[] = [0, 3, 8, 15, 25, 40];

export interface AccountLevelProgress {
  level: AccountLevel;
  completed: number;
  currentThreshold: number;
  nextThreshold: number | null;
  /** 0–1 progress toward the next level; 1 at the max level. */
  progress: number;
  remaining: number;
}

export function getAccountLevelProgress(completedQuests: number): AccountLevelProgress {
  const completed = Math.max(0, Math.floor(completedQuests));
  let index = 0;
  for (let i = LEVEL_THRESHOLDS.length - 1; i >= 0; i -= 1) {
    if (completed >= (LEVEL_THRESHOLDS[i] ?? 0)) {
      index = i;
      break;
    }
  }

  const currentThreshold = LEVEL_THRESHOLDS[index] ?? 0;
  const nextThreshold = LEVEL_THRESHOLDS[index + 1] ?? null;
  const progress =
    nextThreshold === null
      ? 1
      : (completed - currentThreshold) / (nextThreshold - currentThreshold);

  return {
    level: (index + 1) as AccountLevel,
    completed,
    currentThreshold,
    nextThreshold,
    progress,
    remaining: nextThreshold === null ? 0 : nextThreshold - completed,
  };
}

export function accountLevelBadgeSrc(level: AccountLevel): string {
  return `/badges/level-${level}.webp`;
}

export const BadgeCategorySchema = z.enum(['level', 'nitro', 'boost']);
export type BadgeCategory = z.infer<typeof BadgeCategorySchema>;

export const BadgeDefinitionSchema = z.object({
  id: z.string().min(1),
  category: BadgeCategorySchema,
  label: z.string().min(1),
  description: z.string().min(1),
  src: z.string().min(1),
  requiredCompletedQuests: z.number().int().nonnegative().nullable(),
  requiredMonths: z.number().int().nonnegative().nullable(),
});
export type BadgeDefinition = z.infer<typeof BadgeDefinitionSchema>;

export const BadgeUnlockSchema = z.object({
  badgeId: z.string().min(1),
  unlockedAt: z.string().datetime(),
  source: z.enum(['quest_milestone', 'sync']),
});
export type BadgeUnlock = z.infer<typeof BadgeUnlockSchema>;

export const AccountLevelProgressSchema = z.object({
  level: AccountLevelSchema,
  completed: z.number().int().nonnegative(),
  currentThreshold: z.number().int().nonnegative(),
  nextThreshold: z.number().int().nonnegative().nullable(),
  progress: z.number().min(0).max(1),
  remaining: z.number().int().nonnegative(),
});

export const UserBadgesResponseSchema = z.object({
  account: ConnectedAccountSummarySchema.nullable(),
  completedQuests: z.number().int().nonnegative(),
  level: AccountLevelProgressSchema,
  catalog: z.array(BadgeDefinitionSchema),
  unlocked: z.array(BadgeUnlockSchema),
  newlyUnlocked: z.array(z.string().min(1)).default([]),
});
export type UserBadgesResponse = z.infer<typeof UserBadgesResponseSchema>;

export const SyncBadgesRequestSchema = z.object({
  questIds: z.array(SnowflakeIdSchema).max(MAX_SYNC_BADGE_QUEST_IDS),
});
export type SyncBadgesRequest = z.infer<typeof SyncBadgesRequestSchema>;

const LEVEL_BADGE_NAMES = [
  'Spark',
  'Kindling',
  'Blaze',
  'Inferno',
  'Starfire',
  'Supernova',
] as const;

export const LEVEL_BADGE_CATALOG: readonly BadgeDefinition[] = LEVEL_THRESHOLDS.map(
  (threshold, index) => {
    const level = (index + 1) as AccountLevel;
    return {
      id: `level-${level}`,
      category: 'level' as const,
      label: LEVEL_BADGE_NAMES[index] ?? `Level ${level}`,
      description: `Reach ${threshold} completed Discord Quests.`,
      src: accountLevelBadgeSrc(level),
      requiredCompletedQuests: threshold,
      requiredMonths: null,
    };
  },
);

export const NITRO_BADGE_CATALOG: readonly BadgeDefinition[] = [
  {
    id: 'nitro',
    category: 'nitro',
    label: 'Nitro',
    description: 'Discord Nitro subscriber badge.',
    src: '/nitro/premium.png',
    requiredCompletedQuests: null,
    requiredMonths: null,
  },
  {
    id: 'nitro-1',
    category: 'nitro',
    label: '1 month',
    description: 'Nitro tenure badge after 1 month.',
    src: '/nitro/premium_tenure_1_month_v2.png',
    requiredCompletedQuests: null,
    requiredMonths: 1,
  },
  {
    id: 'nitro-3',
    category: 'nitro',
    label: '3 months',
    description: 'Nitro tenure badge after 3 months.',
    src: '/nitro/premium_tenure_3_month_v2.png',
    requiredCompletedQuests: null,
    requiredMonths: 3,
  },
  {
    id: 'nitro-6',
    category: 'nitro',
    label: '6 months',
    description: 'Nitro tenure badge after 6 months.',
    src: '/nitro/premium_tenure_6_month_v2.png',
    requiredCompletedQuests: null,
    requiredMonths: 6,
  },
  {
    id: 'nitro-12',
    category: 'nitro',
    label: '1 year',
    description: 'Nitro tenure badge after 1 year.',
    src: '/nitro/premium_tenure_12_month_v2.png',
    requiredCompletedQuests: null,
    requiredMonths: 12,
  },
  {
    id: 'nitro-24',
    category: 'nitro',
    label: '2 years',
    description: 'Nitro tenure badge after 2 years.',
    src: '/nitro/premium_tenure_24_month_v2.png',
    requiredCompletedQuests: null,
    requiredMonths: 24,
  },
  {
    id: 'nitro-36',
    category: 'nitro',
    label: '3 years',
    description: 'Nitro tenure badge after 3 years.',
    src: '/nitro/premium_tenure_36_month_v2.png',
    requiredCompletedQuests: null,
    requiredMonths: 36,
  },
  {
    id: 'nitro-60',
    category: 'nitro',
    label: '5 years',
    description: 'Nitro tenure badge after 5 years.',
    src: '/nitro/premium_tenure_60_month_v2.png',
    requiredCompletedQuests: null,
    requiredMonths: 60,
  },
  {
    id: 'nitro-72',
    category: 'nitro',
    label: '6 years',
    description: 'Nitro tenure badge after 6 years.',
    src: '/nitro/premium_tenure_72_month_v2.png',
    requiredCompletedQuests: null,
    requiredMonths: 72,
  },
];

export const BOOST_BADGE_CATALOG: readonly BadgeDefinition[] = [
  {
    id: 'boost-1',
    category: 'boost',
    label: '1 month',
    description: 'Server Boosting badge after 1 month.',
    src: '/boost/icon_1_done.png',
    requiredCompletedQuests: null,
    requiredMonths: 1,
  },
  {
    id: 'boost-2',
    category: 'boost',
    label: '2 months',
    description: 'Server Boosting badge after 2 months.',
    src: '/boost/icon_2_done.png',
    requiredCompletedQuests: null,
    requiredMonths: 2,
  },
  {
    id: 'boost-3',
    category: 'boost',
    label: '3 months',
    description: 'Server Boosting badge after 3 months.',
    src: '/boost/icon_3_done.png',
    requiredCompletedQuests: null,
    requiredMonths: 3,
  },
  {
    id: 'boost-6',
    category: 'boost',
    label: '6 months',
    description: 'Server Boosting badge after 6 months.',
    src: '/boost/icon_4_done.png',
    requiredCompletedQuests: null,
    requiredMonths: 6,
  },
  {
    id: 'boost-9',
    category: 'boost',
    label: '9 months',
    description: 'Server Boosting badge after 9 months.',
    src: '/boost/icon_5_done.png',
    requiredCompletedQuests: null,
    requiredMonths: 9,
  },
  {
    id: 'boost-12',
    category: 'boost',
    label: '1 year',
    description: 'Server Boosting badge after 1 year.',
    src: '/boost/icon_6_done.png',
    requiredCompletedQuests: null,
    requiredMonths: 12,
  },
  {
    id: 'boost-15',
    category: 'boost',
    label: '15 months',
    description: 'Server Boosting badge after 15 months.',
    src: '/boost/icon_7_done.png',
    requiredCompletedQuests: null,
    requiredMonths: 15,
  },
  {
    id: 'boost-18',
    category: 'boost',
    label: '18 months',
    description: 'Server Boosting badge after 18 months.',
    src: '/boost/icon_8_done.png',
    requiredCompletedQuests: null,
    requiredMonths: 18,
  },
  {
    id: 'boost-24',
    category: 'boost',
    label: '2 years',
    description: 'Server Boosting badge after 2 years.',
    src: '/boost/icon_9_done.png',
    requiredCompletedQuests: null,
    requiredMonths: 24,
  },
];

export const BADGE_CATALOG: readonly BadgeDefinition[] = [
  ...LEVEL_BADGE_CATALOG,
  ...NITRO_BADGE_CATALOG,
  ...BOOST_BADGE_CATALOG,
];

export function resolveLevelBadgeIds(completedQuests: number): string[] {
  const progress = getAccountLevelProgress(completedQuests);
  return LEVEL_BADGE_CATALOG.filter(
    (badge) => (badge.requiredCompletedQuests ?? Number.POSITIVE_INFINITY) <= progress.completed,
  ).map((badge) => badge.id);
}
