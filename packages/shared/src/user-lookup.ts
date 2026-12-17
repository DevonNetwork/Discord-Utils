import { z } from 'zod';
import { buildDiscordBannerUrl } from './auth';
import { DiscordUserBadgeSchema } from './badges';
import { SnowflakeIdSchema } from './snowflake';

export const UserLookupModeSchema = z.enum(['basic', 'advanced']);
export type UserLookupMode = z.infer<typeof UserLookupModeSchema>;

export const BOT_TOKEN_PATTERN = /^[\w-]{20,40}\.[\w-]{5,10}\.[\w-]{25,120}$/;

export const SaveBotTokenRequestSchema = z.object({
  botToken: z.string().regex(BOT_TOKEN_PATTERN),
});
export type SaveBotTokenRequest = z.infer<typeof SaveBotTokenRequestSchema>;

export const SavedBotSchema = z.object({
  id: SnowflakeIdSchema,
  username: z.string(),
  avatarUrl: z.string().url(),
  savedAt: z.string(),
});
export type SavedBot = z.infer<typeof SavedBotSchema>;

export const SavedBotResponseSchema = z.object({ bot: SavedBotSchema.nullable() });
export type SavedBotResponse = z.infer<typeof SavedBotResponseSchema>;

export function normalizeBotToken(raw: string): string {
  return raw.trim().replace(/^Bot\s+/i, '');
}

export const PUBLIC_USER_FLAGS = [
  { key: 'STAFF', bit: 0, icon: '5e74e9b61934fc1f67c65515d1f7e60d' },
  { key: 'PARTNER', bit: 1, icon: '3f9748e53446a137a052f3454e2de41e' },
  { key: 'HYPESQUAD', bit: 2, icon: 'bf01d1073931f921909045f3a39fd264' },
  { key: 'BUG_HUNTER_LEVEL_1', bit: 3, icon: '2717692c7dca7289b35297368a940dd0' },
  { key: 'HYPESQUAD_ONLINE_HOUSE_1', bit: 6, icon: '8a88d63823d8a71cd5e390baa45efa02' },
  { key: 'HYPESQUAD_ONLINE_HOUSE_2', bit: 7, icon: '011940fd013da3f7fb926e4a1cd2e618' },
  { key: 'HYPESQUAD_ONLINE_HOUSE_3', bit: 8, icon: '3aa41de486fa12454c3761e8e223442e' },
  { key: 'PREMIUM_EARLY_SUPPORTER', bit: 9, icon: '7060786766c9c840eb3019e725d2b358' },
  { key: 'BUG_HUNTER_LEVEL_2', bit: 14, icon: '848f79194d4be5ff5f81505cbd0ce1e6' },
  { key: 'VERIFIED_BOT', bit: 16, icon: null },
  { key: 'VERIFIED_DEVELOPER', bit: 17, icon: '6df5892e0f35b051f8b61eace34f4967' },
  { key: 'CERTIFIED_MODERATOR', bit: 18, icon: 'fee1624003e2fee35cb398e125dc479b' },
  { key: 'BOT_HTTP_INTERACTIONS', bit: 19, icon: null },
  { key: 'ACTIVE_DEVELOPER', bit: 22, icon: '6bdc42827a38498929a4920da12695d9' },
] as const;

export type PublicUserFlagKey = (typeof PUBLIC_USER_FLAGS)[number]['key'];

export function decodePublicUserFlags(flags: number): PublicUserFlagKey[] {
  const value = BigInt(Math.max(0, Math.trunc(flags)));
  return PUBLIC_USER_FLAGS.filter((flag) => (value >> BigInt(flag.bit)) & 1n).map(
    (flag) => flag.key,
  );
}

export function buildBadgeIconUrl(icon: string): string {
  return `https://cdn.discordapp.com/badge-icons/${icon}.png`;
}

export function buildAvatarDecorationUrl(asset: string): string {
  return `https://cdn.discordapp.com/avatar-decoration-presets/${asset}.png?size=160&passthrough=true`;
}

export function parseUserLookupQuery(raw: string): string | null {
  const trimmed = raw.trim();
  const mention = /^<@!?(\d{17,20})>$/.exec(trimmed);
  const candidate = mention?.[1] ?? trimmed;
  const parsed = SnowflakeIdSchema.safeParse(candidate);
  return parsed.success ? parsed.data : null;
}

const nullableString = z.string().nullable().optional().default(null);
const nullableNumber = z.number().nullable().optional().default(null);

export const DiscordLookupUserPayloadSchema = z.object({
  id: SnowflakeIdSchema,
  username: z.string(),
  global_name: nullableString,
  discriminator: z.string().optional().default('0'),
  avatar: nullableString,
  banner: nullableString,
  accent_color: nullableNumber,
  bot: z.boolean().optional().default(false),
  system: z.boolean().optional().default(false),
  public_flags: z.number().int().optional().default(0),
  avatar_decoration_data: z.object({ asset: z.string() }).nullable().optional().default(null),
  primary_guild: z
    .object({
      tag: z.string().nullable().optional().default(null),
      identity_enabled: z.boolean().nullable().optional().default(null),
      identity_guild_id: z.string().nullable().optional().default(null),
      badge: z.string().nullable().optional().default(null),
    })
    .nullable()
    .optional()
    .default(null),
});
export type DiscordLookupUserPayload = z.infer<typeof DiscordLookupUserPayloadSchema>;

export const DiscordLookupProfilePayloadSchema = z.object({
  user: DiscordLookupUserPayloadSchema.extend({ bio: nullableString }),
  user_profile: z
    .object({
      bio: nullableString,
      pronouns: nullableString,
      accent_color: nullableNumber,
      theme_colors: z.array(z.number()).nullable().optional().default(null),
    })
    .nullable()
    .optional()
    .default(null),
  badges: z
    .array(
      z.object({
        id: z.string(),
        description: z.string(),
        icon: z.string(),
        link: z.string().nullable().optional(),
      }),
    )
    .optional()
    .default([]),
  premium_type: nullableNumber,
  premium_since: nullableString,
  premium_guild_since: nullableString,
  legacy_username: nullableString,
});
export type DiscordLookupProfilePayload = z.infer<typeof DiscordLookupProfilePayloadSchema>;

export const LookupBadgeSchema = z.object({
  id: z.string(),
  description: z.string(),
  iconUrl: z.string().url().nullable(),
  link: z.string().nullable(),
});
export type LookupBadge = z.infer<typeof LookupBadgeSchema>;

export const LookupUserSchema = z.object({
  id: SnowflakeIdSchema,
  username: z.string(),
  globalName: z.string().nullable(),
  discriminator: z.string(),
  avatarUrl: z.string().url(),
  bannerUrl: z.string().url().nullable(),
  accentColor: z.number().int().nullable(),
  avatarDecorationUrl: z.string().url().nullable(),
  guildTag: z.string().nullable(),
  guildTagBadgeUrl: z.string().nullable().default(null),
  bot: z.boolean(),
  system: z.boolean(),
  publicFlags: z.number().int(),
  createdAt: z.string(),
});
export type LookupUser = z.infer<typeof LookupUserSchema>;

export const LookupProfileSchema = z.object({
  bio: z.string().nullable(),
  pronouns: z.string().nullable(),
  themeColors: z.tuple([z.number().int(), z.number().int()]).nullable(),
  premiumType: z.number().int().nullable(),
  premiumSince: z.string().nullable(),
  boostingSince: z.string().nullable(),
  legacyUsername: z.string().nullable(),
});
export type LookupProfile = z.infer<typeof LookupProfileSchema>;

export const UserLookupResponseSchema = z.object({
  mode: UserLookupModeSchema,
  user: LookupUserSchema,
  badges: z.array(LookupBadgeSchema),
  profile: LookupProfileSchema.nullable(),
  collection: z.array(DiscordUserBadgeSchema).default([]),
  privateProfile: z.boolean().default(false),
});
export type UserLookupResponse = z.infer<typeof UserLookupResponseSchema>;

export function buildGuildTagBadgeUrl(
  guildId: string | null | undefined,
  badge: string | null | undefined,
): string | null {
  if (!guildId || !badge) return null;
  if (!SnowflakeIdSchema.safeParse(guildId).success || !/^[\w-]{1,64}$/.test(badge)) return null;
  return `https://cdn.discordapp.com/guild-tag-badges/${guildId}/${badge}.png?size=32`;
}

function snowflakeCreatedAt(id: string): string {
  return new Date(Number((BigInt(id) >> 22n) + 1420070400000n)).toISOString();
}

function avatarUrl(user: DiscordLookupUserPayload): string {
  if (user.avatar) {
    const ext = user.avatar.startsWith('a_') ? 'gif' : 'png';
    return `https://cdn.discordapp.com/avatars/${user.id}/${user.avatar}.${ext}?size=256`;
  }
  if (user.discriminator && user.discriminator !== '0' && /^\d+$/.test(user.discriminator)) {
    return `https://cdn.discordapp.com/embed/avatars/${Number(user.discriminator) % 5}.png`;
  }
  return `https://cdn.discordapp.com/embed/avatars/${Number((BigInt(user.id) >> 22n) % 6n)}.png`;
}

export function toLookupUser(user: DiscordLookupUserPayload): LookupUser {
  return {
    id: user.id,
    username: user.username,
    globalName: user.global_name,
    discriminator: user.discriminator,
    avatarUrl: avatarUrl(user),
    bannerUrl: buildDiscordBannerUrl(user.id, user.banner),
    accentColor: user.accent_color,
    avatarDecorationUrl: user.avatar_decoration_data
      ? buildAvatarDecorationUrl(user.avatar_decoration_data.asset)
      : null,
    guildTag: user.primary_guild?.identity_enabled ? (user.primary_guild.tag ?? null) : null,
    guildTagBadgeUrl: user.primary_guild?.identity_enabled
      ? buildGuildTagBadgeUrl(user.primary_guild.identity_guild_id, user.primary_guild.badge)
      : null,
    bot: user.bot,
    system: user.system,
    publicFlags: user.public_flags,
    createdAt: snowflakeCreatedAt(user.id),
  };
}

export function badgesFromPublicFlags(flags: number): LookupBadge[] {
  return decodePublicUserFlags(flags).map((key) => {
    const flag = PUBLIC_USER_FLAGS.find((item) => item.key === key);
    return {
      id: key,
      description: key,
      iconUrl: flag?.icon ? buildBadgeIconUrl(flag.icon) : null,
      link: null,
    };
  });
}

export function buildBasicLookupResponse(user: DiscordLookupUserPayload): UserLookupResponse {
  return {
    mode: 'basic',
    user: toLookupUser(user),
    badges: badgesFromPublicFlags(user.public_flags),
    profile: null,
    collection: [],
    privateProfile: false,
  };
}

export function isRestrictedProfile(
  payload: DiscordLookupProfilePayload,
  badgesFieldPresent = true,
): boolean {
  if (!badgesFieldPresent) return true;
  const hasPublicBadges = decodePublicUserFlags(payload.user.public_flags).length > 0;
  if (payload.badges.length === 0 && hasPublicBadges) return true;
  return (
    typeof payload.premium_type === 'number' && payload.premium_type > 0 && !payload.premium_since
  );
}

export function buildAdvancedLookupResponse(
  payload: DiscordLookupProfilePayload,
  badgesFieldPresent = true,
): UserLookupResponse {
  const themeColors = payload.user_profile?.theme_colors;
  const accentColor = payload.user_profile?.accent_color ?? payload.user.accent_color;
  const privateProfile = isRestrictedProfile(payload, badgesFieldPresent);
  const profileBadges = payload.badges.map((badge) => ({
    id: badge.id,
    description: badge.description,
    iconUrl: buildBadgeIconUrl(badge.icon),
    link: badge.link ?? null,
  }));
  return {
    mode: 'advanced',
    user: toLookupUser({ ...payload.user, accent_color: accentColor }),
    badges:
      profileBadges.length > 0 ? profileBadges : badgesFromPublicFlags(payload.user.public_flags),
    profile: {
      bio: payload.user_profile?.bio || payload.user.bio || null,
      pronouns: payload.user_profile?.pronouns || null,
      themeColors:
        themeColors && themeColors.length >= 2
          ? [Math.trunc(themeColors[0] ?? 0), Math.trunc(themeColors[1] ?? 0)]
          : null,
      premiumType: payload.premium_type,
      premiumSince: payload.premium_since,
      boostingSince: payload.premium_guild_since,
      legacyUsername: payload.legacy_username,
    },
    collection: [],
    privateProfile,
  };
}
