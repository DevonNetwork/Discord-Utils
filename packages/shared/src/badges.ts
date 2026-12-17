import { z } from 'zod';
import { ConnectedAccountSummarySchema } from './accounts';
import { decodeSnowflake, SnowflakeIdSchema } from './snowflake';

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

export const BadgeUnlockSourceSchema = z.enum(['quest_milestone', 'sync', 'discord']);
export type BadgeUnlockSource = z.infer<typeof BadgeUnlockSourceSchema>;

export const BadgeUnlockSchema = z.object({
  badgeId: z.string().min(1),
  unlockedAt: z.string().datetime(),
  source: BadgeUnlockSourceSchema,
});
export type BadgeUnlock = z.infer<typeof BadgeUnlockSchema>;

export const DiscordBadgeTierRequirementSchema = z.object({
  progress_type: z.number().optional(),
  threshold: z.number().optional(),
});
export type DiscordBadgeTierRequirement = z.infer<typeof DiscordBadgeTierRequirementSchema>;

export const DiscordRawBadgeTierSchema = z.object({
  key: z.string().min(1),
  name: z.string().min(1),
  rarity: z.number().nullable().optional(),
  simple_icon_url: z.string().nullable().optional(),
  simple_icon_raster_url: z.string().nullable().optional(),
  complex_icon_static_url: z.string().nullable().optional(),
  requirements: z.array(DiscordBadgeTierRequirementSchema).optional().default([]),
  owned: z.boolean().optional().default(false),
  milestone_text: z.string().nullable().optional(),
});
export type DiscordRawBadgeTier = z.infer<typeof DiscordRawBadgeTierSchema>;

export const DiscordRawBadgeSchema = z.object({
  badge_id: z.union([z.number(), z.string()]),
  name: z.string().min(1),
  description: z.string().nullable().optional(),
  leveling_instructions: z.string().nullable().optional(),
  info_label: z.string().nullable().optional(),
  rarity: z.number().nullable().optional(),
  simple_icon_url: z.string().nullable().optional(),
  simple_icon_raster_url: z.string().nullable().optional(),
  complex_icon_static_url: z.string().nullable().optional(),
  is_earnable: z.boolean().optional().default(false),
  owned: z.boolean().optional().default(false),
  obtained_at: z.string().nullable().optional(),
  current_tier: z.string().nullable().optional(),
  next_tier: z.string().nullable().optional(),
  tier_obtained_at: z.record(z.string(), z.string()).nullable().optional(),
  tiers: z.array(DiscordRawBadgeTierSchema).optional().default([]),
  progress: z.unknown().nullable().optional(),
});
export type DiscordRawBadge = z.infer<typeof DiscordRawBadgeSchema>;

export const DiscordProfileBadgeSchema = z.object({
  id: z.string().min(1),
  description: z.string().optional().default(''),
  icon: z.string().nullable().optional(),
  link: z.string().nullable().optional(),
});
export type DiscordProfileBadge = z.infer<typeof DiscordProfileBadgeSchema>;

export const DiscordUserProfileBadgesPayloadSchema = z.object({
  badges: z.array(DiscordProfileBadgeSchema).optional().default([]),
  premium_type: z.number().int().nullable().optional(),
  premium_since: z.string().nullable().optional(),
  premium_guild_since: z.string().nullable().optional(),
});
export type DiscordUserProfileBadgesPayload = z.infer<typeof DiscordUserProfileBadgesPayloadSchema>;

export const DiscordBadgeTierSummarySchema = z.object({
  key: z.string().min(1),
  name: z.string().min(1),
  rarity: z.number().nullable(),
  iconUrl: z.string().nullable(),
  owned: z.boolean(),
  milestoneText: z.string().nullable(),
  obtainedAt: z.string().nullable(),
});
export type DiscordBadgeTierSummary = z.infer<typeof DiscordBadgeTierSummarySchema>;

export const DiscordUserBadgeSchema = z.object({
  id: z.string().min(1),
  badgeId: z.string().nullable(),
  name: z.string().min(1),
  description: z.string().nullable(),
  levelingInstructions: z.string().nullable(),
  infoLabel: z.string().nullable(),
  rarity: z.number().nullable(),
  iconUrl: z.string().nullable(),
  simpleIconUrl: z.string().nullable(),
  complexIconUrl: z.string().nullable(),
  isEarnable: z.boolean(),
  owned: z.boolean(),
  obtainedAt: z.string().nullable(),
  currentTierKey: z.string().nullable(),
  currentTierName: z.string().nullable(),
  nextTierKey: z.string().nullable(),
  tiers: z.array(DiscordBadgeTierSummarySchema),
});
export type DiscordUserBadge = z.infer<typeof DiscordUserBadgeSchema>;

export const DiscordTenureBadgeStatusSchema = z.object({
  active: z.boolean(),
  months: z.number().int().nonnegative().nullable(),
  currentBadgeId: z.string().nullable(),
  unlockedBadgeIds: z.array(z.string().min(1)),
  since: z.string().nullable(),
});
export type DiscordTenureBadgeStatus = z.infer<typeof DiscordTenureBadgeStatusSchema>;

export const DiscordBadgesSnapshotSchema = z.object({
  status: z.enum(['loaded', 'unavailable', 'no_account']),
  fetchedAt: z.string().nullable(),
  badges: z.array(DiscordUserBadgeSchema),
  nitro: DiscordTenureBadgeStatusSchema,
  boost: DiscordTenureBadgeStatusSchema,
});
export type DiscordBadgesSnapshot = z.infer<typeof DiscordBadgesSnapshotSchema>;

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
  discord: DiscordBadgesSnapshotSchema.optional(),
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

const ALLOWED_BADGE_ICON_URL_PATTERN =
  /^https:\/\/(?:cdn\.discordapp\.com|media\.discordapp\.net)\/[^\s"'<>]+$/i;
const DISCORD_BADGE_ICON_HASH_PATTERN = /^[a-zA-Z0-9_-]{1,128}$/;

const BOOST_LEVEL_TO_MONTHS: readonly number[] = [1, 2, 3, 6, 9, 12, 15, 18, 24];

const NITRO_TIER_NAME_TO_MONTHS: Readonly<Record<string, number>> = {
  bronze: 1,
  silver: 3,
  gold: 6,
  platinum: 12,
  diamond: 24,
  emerald: 36,
  ruby: 60,
  opal: 72,
  fire: 72,
};

const PROFILE_BADGE_LABELS: Readonly<Record<string, string>> = {
  staff: 'Discord Staff',
  partner: 'Partnered Server Owner',
  certified_moderator: 'Moderator Programs Alumni',
  hypesquad: 'HypeSquad Events',
  hypesquad_house_1: 'HypeSquad Bravery',
  hypesquad_house_2: 'HypeSquad Brilliance',
  hypesquad_house_3: 'HypeSquad Balance',
  bug_hunter_level_1: 'Bug Hunter',
  bug_hunter_level_2: 'Bug Hunter Gold',
  active_developer: 'Active Developer',
  verified_developer: 'Early Verified Bot Developer',
  early_supporter: 'Early Supporter',
  legacy_username: 'Legacy Username',
  quest_completed: 'Completed a Quest',
  orb: 'Orbs',
  nitro: 'Nitro',
};

const LOCAL_DISCORD_BADGE_ICONS: Readonly<Record<string, string>> = {
  staff: '/discord-badges/staff.png',
  'discord staff': '/discord-badges/staff.png',
  partner: '/discord-badges/partner.png',
  'partnered server owner': '/discord-badges/partner.png',
  certified_moderator: '/discord-badges/certified_moderator.png',
  'moderator programs alumni': '/discord-badges/certified_moderator.png',
  hypesquad: '/discord-badges/hypesquad.png',
  'hypesquad events': '/discord-badges/hypesquad.png',
  hypesquad_house_1: '/discord-badges/hypesquad_house_1.png',
  'hypesquad bravery': '/discord-badges/hypesquad_house_1.png',
  hypesquad_house_2: '/discord-badges/hypesquad_house_2.png',
  'hypesquad brilliance': '/discord-badges/hypesquad_house_2.png',
  hypesquad_house_3: '/discord-badges/hypesquad_house_3.png',
  'hypesquad balance': '/discord-badges/hypesquad_house_3.png',
  bug_hunter_level_1: '/discord-badges/bug_hunter_level_1.png',
  'bug hunter': '/discord-badges/bug_hunter_level_1.png',
  'bug hunter level 1': '/discord-badges/bug_hunter_level_1.png',
  bug_hunter_level_2: '/discord-badges/bug_hunter_level_2.png',
  'bug hunter gold': '/discord-badges/bug_hunter_level_2.png',
  'bug hunter level 2': '/discord-badges/bug_hunter_level_2.png',
  active_developer: '/discord-badges/active_developer.png',
  'active developer': '/discord-badges/active_developer.png',
  verified_developer: '/discord-badges/verified_developer.png',
  'early verified bot developer': '/discord-badges/verified_developer.png',
  early_supporter: '/discord-badges/early_supporter.png',
  'early supporter': '/discord-badges/early_supporter.png',
  legacy_username: '/discord-badges/legacy_username.png',
  'legacy username': '/discord-badges/legacy_username.png',
  quest_completed: '/discord-badges/quest_completed.png',
  'completed a quest': '/discord-badges/quest_completed.png',
  nitro: '/nitro/premium.png',
};

const LOCAL_GIFTING_TIER_ICONS: Readonly<Record<string, string>> = {
  patron: '/discord-badges/gifting_patron.png',
  champion: '/discord-badges/gifting_champion.png',
  luminary: '/discord-badges/gifting_luminary.png',
  icon: '/discord-badges/gifting_icon.png',
  hero: '/discord-badges/gifting_hero.png',
  legend: '/discord-badges/gifting_legend.png',
};

export function resolveLocalDiscordBadgeIcon(identifier: {
  id?: string | null;
  name?: string | null;
  tierName?: string | null;
}): string | null {
  const idKey = identifier.id?.trim().toLowerCase() ?? '';
  const nameKey = identifier.name?.trim().toLowerCase() ?? '';
  const tierKey = identifier.tierName?.trim().toLowerCase() ?? '';

  if (idKey) {
    const byId = LOCAL_DISCORD_BADGE_ICONS[idKey];
    if (byId) {
      return byId;
    }
    const nitroMatch = idKey.match(/^premium_tenure_(\d+)_month/);
    if (nitroMatch?.[1]) {
      const months = Number.parseInt(nitroMatch[1], 10);
      const found = NITRO_BADGE_CATALOG.find((entry) => entry.requiredMonths === months);
      if (found) {
        return found.src;
      }
    }
    const boostMatch = idKey.match(/^guild_booster_lvl([1-9])$/);
    if (boostMatch?.[1]) {
      const found = BOOST_BADGE_CATALOG[Number.parseInt(boostMatch[1], 10) - 1];
      if (found) {
        return found.src;
      }
    }
  }

  if (nameKey === 'gifting' && tierKey) {
    const giftingIcon = LOCAL_GIFTING_TIER_ICONS[tierKey];
    if (giftingIcon) {
      return giftingIcon;
    }
  }

  if (nameKey) {
    const byName = LOCAL_DISCORD_BADGE_ICONS[nameKey];
    if (byName) {
      return byName;
    }
  }

  return null;
}

export function createEmptyDiscordBadgesSnapshot(
  status: DiscordBadgesSnapshot['status'] = 'no_account',
): DiscordBadgesSnapshot {
  return {
    status,
    fetchedAt: null,
    badges: [],
    nitro: {
      active: false,
      months: null,
      currentBadgeId: null,
      unlockedBadgeIds: [],
      since: null,
    },
    boost: {
      active: false,
      months: null,
      currentBadgeId: null,
      unlockedBadgeIds: [],
      since: null,
    },
  };
}

export function sanitizeDiscordBadgeIconUrl(rawUrl: string | null | undefined): string | null {
  if (!rawUrl || typeof rawUrl !== 'string') {
    return null;
  }

  const trimmed = rawUrl.trim();
  if (trimmed.length === 0) {
    return null;
  }

  if (trimmed.startsWith('/') && !trimmed.startsWith('//') && !/\s/.test(trimmed)) {
    return trimmed;
  }

  return ALLOWED_BADGE_ICON_URL_PATTERN.test(trimmed) ? trimmed : null;
}

export function buildDiscordBadgeIconUrl(iconHash: string | null | undefined): string | null {
  if (!iconHash || typeof iconHash !== 'string') {
    return null;
  }
  const trimmed = iconHash.trim();
  if (!DISCORD_BADGE_ICON_HASH_PATTERN.test(trimmed)) {
    return null;
  }
  return `https://cdn.discordapp.com/badge-icons/${trimmed}.png`;
}

export function calculateCompletedMonths(
  isoTimestamp: string | null | undefined,
  nowMs: number = Date.now(),
): number | null {
  if (!isoTimestamp || typeof isoTimestamp !== 'string') {
    return null;
  }
  const start = new Date(isoTimestamp);
  if (Number.isNaN(start.getTime())) {
    return null;
  }
  const now = new Date(nowMs);
  if (Number.isNaN(now.getTime()) || now.getTime() < start.getTime()) {
    return 0;
  }

  let months =
    (now.getUTCFullYear() - start.getUTCFullYear()) * 12 +
    (now.getUTCMonth() - start.getUTCMonth());
  if (now.getUTCDate() < start.getUTCDate()) {
    months -= 1;
  }
  return Math.max(0, months);
}

export function parseMonthsFromMilestoneText(
  text: string | null | undefined,
  kind: 'nitro' | 'boost',
): number | null {
  if (!text || typeof text !== 'string') {
    return null;
  }

  const trimmed = text.trim();
  if (trimmed.length === 0) {
    return null;
  }

  const yearMatch = trimmed.match(/(\d+)\s*(?:yr|year)s?\b/i);
  if (yearMatch?.[1]) {
    const years = Number.parseInt(yearMatch[1], 10);
    if (Number.isSafeInteger(years) && years >= 0) {
      return years * 12;
    }
  }

  const monthMatch = trimmed.match(/(\d+)\s*(?:mo|month)s?\b/i);
  if (monthMatch?.[1]) {
    const months = Number.parseInt(monthMatch[1], 10);
    if (Number.isSafeInteger(months) && months >= 0) {
      return months;
    }
  }

  if (kind === 'nitro') {
    const lower = trimmed.toLowerCase();
    for (const [tierName, months] of Object.entries(NITRO_TIER_NAME_TO_MONTHS)) {
      if (lower.includes(tierName)) {
        return months;
      }
    }
  }

  return null;
}

export function resolveNitroBadgeIds(active: boolean, months: number | null): string[] {
  if (!active) {
    return [];
  }

  const unlocked: string[] = [];
  for (const badge of NITRO_BADGE_CATALOG) {
    if (badge.requiredMonths === null) {
      unlocked.push(badge.id);
    } else if (months !== null && months >= badge.requiredMonths) {
      unlocked.push(badge.id);
    }
  }
  return unlocked;
}

export function resolveBoostBadgeIds(active: boolean, months: number | null): string[] {
  if (!active) {
    return [];
  }

  const effectiveMonths = Math.max(1, months ?? 1);
  return BOOST_BADGE_CATALOG.filter((badge) => (badge.requiredMonths ?? 1) <= effectiveMonths).map(
    (badge) => badge.id,
  );
}

export function parseDiscordUserBadgesPayload(
  payload: unknown,
): { badges: DiscordRawBadge[]; skippedIssues: string[] } | null {
  if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
    return null;
  }

  const rawBadges = (payload as { badges?: unknown }).badges;
  if (!Array.isArray(rawBadges)) {
    return null;
  }

  const badges: DiscordRawBadge[] = [];
  const skippedIssues: string[] = [];

  for (let index = 0; index < rawBadges.length; index += 1) {
    const parsed = DiscordRawBadgeSchema.safeParse(rawBadges[index]);
    if (parsed.success) {
      badges.push(parsed.data);
    } else {
      const firstIssue = parsed.error.issues[0];
      skippedIssues.push(`[${index}]: ${firstIssue?.message ?? 'invalid badge entry'}`);
    }
  }

  return { badges, skippedIssues };
}

export function parseDiscordUserProfileBadgesPayload(
  payload: unknown,
): DiscordUserProfileBadgesPayload | null {
  const parsed = DiscordUserProfileBadgesPayloadSchema.safeParse(payload);
  return parsed.success ? parsed.data : null;
}

function isNitroSubscriptionRawBadge(badge: Pick<DiscordRawBadge, 'name' | 'info_label'>): boolean {
  const name = badge.name.trim();
  if (/gift/i.test(name)) {
    return false;
  }
  if (/^nitro\b/i.test(name) || /\bnitro\s*(?:subscriber|tenure)\b/i.test(name)) {
    return true;
  }
  return typeof badge.info_label === 'string' && /subscriber since/i.test(badge.info_label);
}

function isServerBoostRawBadge(badge: Pick<DiscordRawBadge, 'name' | 'info_label'>): boolean {
  const name = badge.name.trim();
  if (/(?:server|guild)\s*boost/i.test(name) || /^boost(?:er|ing)?$/i.test(name)) {
    return true;
  }
  return typeof badge.info_label === 'string' && /boosting since/i.test(badge.info_label);
}

function resolveTierMonthsFromRawBadge(
  badge: DiscordRawBadge,
  kind: 'nitro' | 'boost',
  nowMs: number,
): number | null {
  let maxMonths: number | null = null;
  const recordMonths = (value: number | null) => {
    if (value !== null && (maxMonths === null || value > maxMonths)) {
      maxMonths = value;
    }
  };

  const currentTierIndex =
    badge.current_tier && badge.tiers.length > 0
      ? badge.tiers.findIndex((tier) => tier.key === badge.current_tier)
      : -1;

  for (let index = 0; index < badge.tiers.length; index += 1) {
    const tier = badge.tiers[index];
    if (!tier) {
      continue;
    }
    const isOwnedTier = tier.owned || (currentTierIndex >= 0 && index <= currentTierIndex);
    if (!isOwnedTier) {
      continue;
    }

    recordMonths(parseMonthsFromMilestoneText(tier.milestone_text, kind));
    recordMonths(parseMonthsFromMilestoneText(tier.name, kind));

    for (const req of tier.requirements) {
      if (
        typeof req.threshold === 'number' &&
        Number.isFinite(req.threshold) &&
        req.threshold > 0
      ) {
        const knownMilestones =
          kind === 'nitro' ? [1, 3, 6, 12, 24, 36, 60, 72] : BOOST_LEVEL_TO_MONTHS;
        if (knownMilestones.includes(req.threshold)) {
          recordMonths(req.threshold);
        }
      }
    }
  }

  recordMonths(parseMonthsFromMilestoneText(badge.info_label, kind));
  recordMonths(calculateCompletedMonths(badge.obtained_at, nowMs));

  return maxMonths;
}

function normalizeRawDiscordBadge(badge: DiscordRawBadge): DiscordUserBadge {
  const tierObtainedMap = badge.tier_obtained_at ?? {};
  const tiers: DiscordBadgeTierSummary[] = badge.tiers.map((tier) => {
    const simpleIcon =
      sanitizeDiscordBadgeIconUrl(tier.simple_icon_raster_url) ??
      sanitizeDiscordBadgeIconUrl(tier.simple_icon_url);
    const complexIcon = sanitizeDiscordBadgeIconUrl(tier.complex_icon_static_url);
    const isCurrent = badge.current_tier !== null && tier.key === badge.current_tier;
    return {
      key: tier.key,
      name: tier.name,
      rarity: tier.rarity ?? null,
      iconUrl: complexIcon ?? simpleIcon,
      owned: Boolean(tier.owned || isCurrent),
      milestoneText: tier.milestone_text ?? null,
      obtainedAt: tierObtainedMap[tier.key] ?? null,
    };
  });

  const currentTier =
    (badge.current_tier ? tiers.find((tier) => tier.key === badge.current_tier) : null) ??
    [...tiers].reverse().find((tier) => tier.owned) ??
    null;

  const simpleIconUrl =
    sanitizeDiscordBadgeIconUrl(badge.simple_icon_raster_url) ??
    sanitizeDiscordBadgeIconUrl(badge.simple_icon_url);
  const complexIconUrl = sanitizeDiscordBadgeIconUrl(badge.complex_icon_static_url);
  const localFallback = resolveLocalDiscordBadgeIcon({
    name: badge.name,
    tierName: currentTier?.name ?? null,
  });
  const iconUrl = simpleIconUrl ?? complexIconUrl ?? currentTier?.iconUrl ?? localFallback;

  return {
    id: `discord-badge-${String(badge.badge_id)}`,
    badgeId: String(badge.badge_id),
    name: badge.name,
    description: badge.description ?? null,
    levelingInstructions: badge.leveling_instructions ?? null,
    infoLabel: badge.info_label ?? null,
    rarity: badge.rarity ?? null,
    iconUrl,
    simpleIconUrl,
    complexIconUrl,
    isEarnable: badge.is_earnable,
    owned: badge.owned,
    obtainedAt: badge.obtained_at ?? null,
    currentTierKey: badge.current_tier ?? currentTier?.key ?? null,
    currentTierName: currentTier?.name ?? null,
    nextTierKey: badge.next_tier ?? null,
    tiers,
  };
}

function resolveProfileBadgeKind(profileBadgeId: string): 'nitro' | 'boost' | 'other' {
  const lower = profileBadgeId.toLowerCase();
  if (lower === 'nitro' || /^premium_tenure_\d+_month/.test(lower)) {
    return 'nitro';
  }
  if (/^guild_booster_lvl[1-9]$/.test(lower)) {
    return 'boost';
  }
  return 'other';
}

function formatProfileBadgeFallbackName(profileBadge: DiscordProfileBadge): string {
  const mapped = PROFILE_BADGE_LABELS[profileBadge.id.toLowerCase()];
  if (mapped) {
    return mapped;
  }
  const kind = resolveProfileBadgeKind(profileBadge.id);
  if (kind === 'nitro') {
    return 'Nitro';
  }
  if (kind === 'boost') {
    return 'Server Boosting';
  }
  if (profileBadge.description.trim().length > 0) {
    return profileBadge.description.trim();
  }
  return profileBadge.id
    .split('_')
    .filter(Boolean)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(' ');
}

function normalizeBadgeNameForDedup(name: string): string {
  return name.toLowerCase().replace(/[^a-z0-9]+/g, '');
}

function badgeWords(value: string): Set<string> {
  return new Set(
    value
      .toLowerCase()
      .split(/[^a-z0-9]+/)
      .filter(Boolean)
      .map((word) => (word.length > 3 ? word.replace(/s$/, '') : word)),
  );
}

/**
 * Whether a profile badge and a badge from the account's collection are the same badge. Discord
 * names them differently in the two responses (`quest_completed` / "Completed a Quest" on the
 * profile is "Quests" in the collection).
 */
export function isSameDiscordBadge(
  profileBadge: { id: string; description: string },
  collectionBadge: Pick<DiscordUserBadge, 'badgeId' | 'name' | 'infoLabel'>,
): boolean {
  const profileId = profileBadge.id.toLowerCase();
  if (profileId === collectionBadge.badgeId?.toLowerCase()) return true;

  const named = { name: collectionBadge.name, info_label: collectionBadge.infoLabel };
  const kind = resolveProfileBadgeKind(profileId);
  if (kind === 'nitro') return isNitroSubscriptionRawBadge(named);
  if (kind === 'boost') return isServerBoostRawBadge(named);

  const collectionName = normalizeBadgeNameForDedup(collectionBadge.name);
  if (!collectionName) return false;
  const label = PROFILE_BADGE_LABELS[profileId];
  if (
    collectionName === normalizeBadgeNameForDedup(label ?? '') ||
    collectionName === normalizeBadgeNameForDedup(profileBadge.description)
  ) {
    return true;
  }
  // Labelled badges have a fixed name, so only Quests and Orbs are matched loosely.
  if (label && profileId !== 'quest_completed' && profileId !== 'orb') return false;

  const profileWords = badgeWords(`${profileBadge.id} ${profileBadge.description}`);
  return [...badgeWords(collectionBadge.name)].every((word) => profileWords.has(word));
}

export interface BuildDiscordBadgesSnapshotInput {
  rawBadges?: readonly DiscordRawBadge[] | null;
  profile?: DiscordUserProfileBadgesPayload | null;
  now?: Date;
}

export function buildDiscordBadgesSnapshot(
  input: BuildDiscordBadgesSnapshotInput,
): DiscordBadgesSnapshot {
  const now = input.now ?? new Date();
  const nowMs = now.getTime();
  const hasAnySource = Boolean(input.rawBadges || input.profile);

  if (!hasAnySource) {
    return createEmptyDiscordBadgesSnapshot('unavailable');
  }

  let nitroActive = false;
  let nitroMonths: number | null = null;
  let nitroSince: string | null = null;

  let boostActive = false;
  let boostMonths: number | null = null;
  let boostSince: string | null = null;

  const updateNitroMonths = (value: number | null) => {
    if (value !== null && (nitroMonths === null || value > nitroMonths)) {
      nitroMonths = value;
    }
  };
  const updateBoostMonths = (value: number | null) => {
    if (value !== null && (boostMonths === null || value > boostMonths)) {
      boostMonths = value;
    }
  };

  const normalizedBadges: DiscordUserBadge[] = [];
  let hasNitroInBadges = false;
  let hasBoostInBadges = false;
  const seenNormalizedNames = new Set<string>();
  const ownedCollection: DiscordUserBadge[] = [];

  for (const raw of input.rawBadges ?? []) {
    const normalized = normalizeRawDiscordBadge(raw);
    normalizedBadges.push(normalized);
    seenNormalizedNames.add(normalizeBadgeNameForDedup(normalized.name));
    if (normalized.owned) ownedCollection.push(normalized);

    if (raw.owned && isNitroSubscriptionRawBadge(raw)) {
      hasNitroInBadges = true;
      nitroActive = true;
      if (raw.obtained_at && !nitroSince) {
        nitroSince = raw.obtained_at;
      }
      updateNitroMonths(resolveTierMonthsFromRawBadge(raw, 'nitro', nowMs));
    } else if (raw.owned && isServerBoostRawBadge(raw)) {
      hasBoostInBadges = true;
      boostActive = true;
      if (raw.obtained_at && !boostSince) {
        boostSince = raw.obtained_at;
      }
      updateBoostMonths(resolveTierMonthsFromRawBadge(raw, 'boost', nowMs));
    }
  }

  const profile = input.profile;
  if (profile) {
    if (typeof profile.premium_type === 'number' && profile.premium_type > 0) {
      nitroActive = true;
    }
    if (profile.premium_since) {
      nitroActive = true;
      nitroSince = nitroSince ?? profile.premium_since;
      updateNitroMonths(calculateCompletedMonths(profile.premium_since, nowMs));
    }
    if (profile.premium_guild_since) {
      boostActive = true;
      boostSince = boostSince ?? profile.premium_guild_since;
      updateBoostMonths(
        Math.max(1, calculateCompletedMonths(profile.premium_guild_since, nowMs) ?? 1),
      );
    }

    for (const profileBadge of profile.badges) {
      const lowerId = profileBadge.id.toLowerCase();
      const kind = resolveProfileBadgeKind(lowerId);

      if (kind === 'nitro') {
        nitroActive = true;
        const tenureMatch = lowerId.match(/^premium_tenure_(\d+)_month/);
        if (tenureMatch?.[1]) {
          const parsedMonths = Number.parseInt(tenureMatch[1], 10);
          if (Number.isSafeInteger(parsedMonths) && parsedMonths >= 0) {
            updateNitroMonths(parsedMonths);
          }
        }
        if (hasNitroInBadges) {
          continue;
        }
        hasNitroInBadges = true;
      } else if (kind === 'boost') {
        boostActive = true;
        const lvlMatch = lowerId.match(/^guild_booster_lvl([1-9])$/);
        if (lvlMatch?.[1]) {
          const levelIndex = Number.parseInt(lvlMatch[1], 10) - 1;
          const mappedMonths = BOOST_LEVEL_TO_MONTHS[levelIndex] ?? null;
          updateBoostMonths(mappedMonths);
        }
        if (hasBoostInBadges) {
          continue;
        }
        hasBoostInBadges = true;
      }

      // The collection lists every current badge, so a profile badge we have no name for is one it
      // already covers under a different identifier.
      const isUnnamed = kind === 'other' && !PROFILE_BADGE_LABELS[lowerId];
      if (
        ownedCollection.some((badge) => isSameDiscordBadge(profileBadge, badge)) ||
        (isUnnamed && ownedCollection.length > 0)
      ) {
        continue;
      }

      const displayName = formatProfileBadgeFallbackName(profileBadge);
      const dedupKey = normalizeBadgeNameForDedup(displayName);
      if (seenNormalizedNames.has(dedupKey)) {
        continue;
      }
      seenNormalizedNames.add(dedupKey);

      const iconUrl =
        buildDiscordBadgeIconUrl(profileBadge.icon) ??
        resolveLocalDiscordBadgeIcon({ id: profileBadge.id, name: displayName });
      normalizedBadges.push({
        id: `discord-profile-${profileBadge.id}`,
        badgeId: profileBadge.id,
        name: displayName,
        description: profileBadge.description.trim() || null,
        levelingInstructions: null,
        infoLabel: profileBadge.description.trim() || null,
        rarity: null,
        iconUrl,
        simpleIconUrl: iconUrl,
        complexIconUrl: null,
        isEarnable: false,
        owned: true,
        obtainedAt: kind === 'nitro' ? nitroSince : kind === 'boost' ? boostSince : null,
        currentTierKey: null,
        currentTierName: null,
        nextTierKey: null,
        tiers: [],
      });
    }
  }

  const nitroUnlockedIds = resolveNitroBadgeIds(nitroActive, nitroMonths);
  const boostUnlockedIds = resolveBoostBadgeIds(boostActive, boostMonths);
  const currentNitroBadgeId = nitroUnlockedIds[nitroUnlockedIds.length - 1] ?? null;
  const currentBoostBadgeId = boostUnlockedIds[boostUnlockedIds.length - 1] ?? null;

  return {
    status: 'loaded',
    fetchedAt: now.toISOString(),
    badges: normalizedBadges,
    nitro: {
      active: nitroActive,
      months: nitroActive ? nitroMonths : null,
      currentBadgeId: currentNitroBadgeId,
      unlockedBadgeIds: nitroUnlockedIds,
      since: nitroActive ? nitroSince : null,
    },
    boost: {
      active: boostActive,
      months: boostActive ? (boostMonths ?? 1) : null,
      currentBadgeId: currentBoostBadgeId,
      unlockedBadgeIds: boostUnlockedIds,
      since: boostActive ? boostSince : null,
    },
  };
}

export interface OverviewProfileBadgeItem {
  id: string;
  name: string;
  tooltip: string;
  iconUrl: string;
}

/**
 * Produces a clean, deduplicated list of owned Discord badges suitable for
 * compact display inside the Overview profile header (alongside avatar & banner).
 */
export function selectOverviewProfileBadges(
  snapshot: DiscordBadgesSnapshot | null | undefined,
): OverviewProfileBadgeItem[] {
  if (!snapshot || snapshot.status !== 'loaded') {
    return [];
  }

  const items: OverviewProfileBadgeItem[] = [];
  const seenKinds = new Set<string>();

  for (const badge of snapshot.badges) {
    if (!badge.owned) {
      continue;
    }

    const isNitro = isNitroSubscriptionRawBadge({ name: badge.name, info_label: badge.infoLabel });
    const isBoost = isServerBoostRawBadge({ name: badge.name, info_label: badge.infoLabel });

    if (isNitro) {
      seenKinds.add('nitro');
    } else if (isBoost) {
      seenKinds.add('boost');
    }

    let iconUrl = badge.simpleIconUrl ?? badge.iconUrl ?? badge.complexIconUrl;
    if (!iconUrl && isNitro && snapshot.nitro.currentBadgeId) {
      iconUrl =
        NITRO_BADGE_CATALOG.find((entry) => entry.id === snapshot.nitro.currentBadgeId)?.src ??
        null;
    }
    if (!iconUrl && isBoost && snapshot.boost.currentBadgeId) {
      iconUrl =
        BOOST_BADGE_CATALOG.find((entry) => entry.id === snapshot.boost.currentBadgeId)?.src ??
        null;
    }

    if (!iconUrl) {
      continue;
    }

    const detail = badge.currentTierName
      ? `${badge.name} · ${badge.currentTierName}${badge.infoLabel ? ` (${badge.infoLabel})` : ''}`
      : badge.infoLabel && badge.infoLabel !== badge.name
        ? `${badge.name} · ${badge.infoLabel}`
        : badge.name;

    items.push({
      id: badge.id,
      name: badge.name,
      tooltip: detail,
      iconUrl,
    });
  }

  if (snapshot.nitro.active && snapshot.nitro.currentBadgeId && !seenKinds.has('nitro')) {
    const nitroDef = NITRO_BADGE_CATALOG.find(
      (entry) => entry.id === snapshot.nitro.currentBadgeId,
    );
    if (nitroDef) {
      items.unshift({
        id: `overview-${nitroDef.id}`,
        name: `Nitro · ${nitroDef.label}`,
        tooltip: nitroDef.requiredMonths ? `Nitro · ${nitroDef.label}` : nitroDef.label,
        iconUrl: nitroDef.src,
      });
    }
  }

  if (snapshot.boost.active && snapshot.boost.currentBadgeId && !seenKinds.has('boost')) {
    const boostDef = BOOST_BADGE_CATALOG.find(
      (entry) => entry.id === snapshot.boost.currentBadgeId,
    );
    if (boostDef) {
      items.push({
        id: `overview-${boostDef.id}`,
        name: `Server Boost · ${boostDef.label}`,
        tooltip: `Server Boost · ${boostDef.label}`,
        iconUrl: boostDef.src,
      });
    }
  }

  return items;
}

export interface BadgeCountdownParts {
  totalMs: number;
  years: number;
  months: number;
  days: number;
  hours: number;
  minutes: number;
  seconds: number;
}

export interface NextBadgeUnlock {
  badgeId: string;
  label: string;
  iconUrl: string | null;
  unlockAt: string;
}

function addUtcMonthsToDate(base: Date, monthsToAdd: number): Date {
  const totalMonths = base.getUTCFullYear() * 12 + base.getUTCMonth() + monthsToAdd;
  const targetYear = Math.floor(totalMonths / 12);
  const targetMonth = ((totalMonths % 12) + 12) % 12;
  const daysInTargetMonth = new Date(Date.UTC(targetYear, targetMonth + 1, 0)).getUTCDate();
  const clampedDay = Math.min(base.getUTCDate(), daysInTargetMonth);

  return new Date(
    Date.UTC(
      targetYear,
      targetMonth,
      clampedDay,
      base.getUTCHours(),
      base.getUTCMinutes(),
      base.getUTCSeconds(),
      base.getUTCMilliseconds(),
    ),
  );
}

/**
 * Adds whole UTC calendar months to an ISO timestamp while clamping month-end
 * dates (e.g. Jan 31 + 1 month -> Feb 28/29) and preserving time-of-day.
 */
export function addUtcMonths(
  isoTimestamp: string | null | undefined,
  monthsToAdd: number,
): Date | null {
  if (!isoTimestamp || !Number.isInteger(monthsToAdd) || monthsToAdd < 0) {
    return null;
  }
  const base = new Date(isoTimestamp);
  if (Number.isNaN(base.getTime())) {
    return null;
  }
  return addUtcMonthsToDate(base, monthsToAdd);
}

/**
 * Breaks the remaining time until `unlockAtIso` into calendar-accurate years,
 * months, days, hours, minutes, and seconds.
 */
export function getBadgeCountdownParts(
  unlockAtIso: string | null | undefined,
  nowMs: number = Date.now(),
): BadgeCountdownParts | null {
  if (!unlockAtIso) {
    return null;
  }
  const target = new Date(unlockAtIso);
  if (Number.isNaN(target.getTime()) || !Number.isFinite(nowMs)) {
    return null;
  }

  const totalMs = target.getTime() - nowMs;
  if (totalMs <= 0) {
    return {
      totalMs: 0,
      years: 0,
      months: 0,
      days: 0,
      hours: 0,
      minutes: 0,
      seconds: 0,
    };
  }

  const now = new Date(nowMs);
  let totalMonths =
    (target.getUTCFullYear() - now.getUTCFullYear()) * 12 +
    (target.getUTCMonth() - now.getUTCMonth());

  if (totalMonths < 0) {
    totalMonths = 0;
  }

  let cursor = addUtcMonthsToDate(now, totalMonths);
  while (totalMonths > 0 && cursor.getTime() > target.getTime()) {
    totalMonths -= 1;
    cursor = addUtcMonthsToDate(now, totalMonths);
  }
  while (addUtcMonthsToDate(now, totalMonths + 1).getTime() <= target.getTime()) {
    totalMonths += 1;
    cursor = addUtcMonthsToDate(now, totalMonths);
  }

  const remainingMs = Math.max(0, target.getTime() - cursor.getTime());
  const days = Math.floor(remainingMs / 86_400_000);
  const hours = Math.floor((remainingMs % 86_400_000) / 3_600_000);
  const minutes = Math.floor((remainingMs % 3_600_000) / 60_000);
  const seconds = Math.floor((remainingMs % 60_000) / 1_000);

  return {
    totalMs,
    years: Math.floor(totalMonths / 12),
    months: totalMonths % 12,
    days,
    hours,
    minutes,
    seconds,
  };
}

/**
 * Resolves the next locked Nitro or Server Boost milestone badge along with
 * its exact UTC unlock timestamp derived from `tenure.since`.
 */
export function resolveNextTenureBadgeUnlock(
  catalog: readonly BadgeDefinition[],
  tenure: DiscordTenureBadgeStatus | null | undefined,
  nowMs: number = Date.now(),
): NextBadgeUnlock | null {
  if (!tenure || !tenure.active || !tenure.since) {
    return null;
  }

  const unlockedSet = new Set(tenure.unlockedBadgeIds);
  let firstDueLocked: NextBadgeUnlock | null = null;

  for (const badge of catalog) {
    if (badge.requiredMonths === null || unlockedSet.has(badge.id)) {
      continue;
    }
    const targetDate = addUtcMonths(tenure.since, badge.requiredMonths);
    if (!targetDate) {
      continue;
    }

    const candidate: NextBadgeUnlock = {
      badgeId: badge.id,
      label: badge.label,
      iconUrl: badge.src,
      unlockAt: targetDate.toISOString(),
    };

    if (targetDate.getTime() > nowMs) {
      return candidate;
    }
    if (!firstDueLocked) {
      firstDueLocked = candidate;
    }
  }

  return firstDueLocked;
}

/**
 * Computes the exact unlock ISO timestamp for every locked milestone badge
 * in a Nitro or Server Boost catalog when tenure start time is known.
 */
export function resolveCatalogUnlockDates(
  catalog: readonly BadgeDefinition[],
  tenure: DiscordTenureBadgeStatus | null | undefined,
): ReadonlyMap<string, string> {
  const result = new Map<string, string>();
  if (!tenure || !tenure.active || !tenure.since) {
    return result;
  }

  const unlockedSet = new Set(tenure.unlockedBadgeIds);
  for (const badge of catalog) {
    if (badge.requiredMonths === null || unlockedSet.has(badge.id)) {
      continue;
    }
    const targetDate = addUtcMonths(tenure.since, badge.requiredMonths);
    if (targetDate) {
      result.set(badge.id, targetDate.toISOString());
    }
  }
  return result;
}

/**
 * Resolves the next time-based tier unlock for evolving Discord profile badges
 * whose milestones specify months or years (such as Account Age).
 */
export function resolveNextDiscordBadgeTierUnlock(
  badge: DiscordUserBadge,
  options: { discordUserId?: string | null; nowMs?: number } = {},
): NextBadgeUnlock | null {
  if (!badge.owned || badge.tiers.length === 0) {
    return null;
  }

  const nextTier =
    (badge.nextTierKey
      ? badge.tiers.find((tier) => tier.key === badge.nextTierKey && !tier.owned)
      : undefined) ?? badge.tiers.find((tier) => !tier.owned);

  if (!nextTier) {
    return null;
  }

  const targetMonths =
    parseMonthsFromMilestoneText(nextTier.milestoneText, 'nitro') ??
    parseMonthsFromMilestoneText(nextTier.name, 'nitro');
  if (targetMonths === null || targetMonths <= 0) {
    return null;
  }

  let baseTimestamp: string | null = null;
  if (/account\s*age/i.test(badge.name) && options.discordUserId) {
    const parsedId = SnowflakeIdSchema.safeParse(options.discordUserId);
    if (parsedId.success) {
      baseTimestamp = decodeSnowflake(parsedId.data).isoTimestamp;
    }
  } else if (
    (isNitroSubscriptionRawBadge({ name: badge.name, info_label: badge.infoLabel }) ||
      isServerBoostRawBadge({ name: badge.name, info_label: badge.infoLabel })) &&
    badge.obtainedAt
  ) {
    baseTimestamp = badge.obtainedAt;
  }

  if (!baseTimestamp) {
    return null;
  }

  const targetDate = addUtcMonths(baseTimestamp, targetMonths);
  if (!targetDate) {
    return null;
  }

  return {
    badgeId: nextTier.key,
    label: nextTier.milestoneText ? `${nextTier.name} · ${nextTier.milestoneText}` : nextTier.name,
    iconUrl: nextTier.iconUrl,
    unlockAt: targetDate.toISOString(),
  };
}
