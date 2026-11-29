import { z } from 'zod';
import { decodeSnowflake, SnowflakeIdSchema } from './snowflake';
import { buildGuildTagBadgeUrl } from './user-lookup';

const nullableString = z.string().nullable().optional().default(null);

export const DiscordInvitePayloadSchema = z.object({
  code: z.string().min(1),
  approximate_member_count: z.number().int().nonnegative().optional(),
  approximate_presence_count: z.number().int().nonnegative().optional(),
  guild: z.object({
    id: SnowflakeIdSchema,
    name: z.string().min(1),
    icon: nullableString,
    banner: nullableString,
    description: nullableString,
  }),
  profile: z
    .object({
      tag: nullableString,
      badge_hash: nullableString,
    })
    .nullable()
    .optional()
    .default(null),
});
export type DiscordInvitePayload = z.infer<typeof DiscordInvitePayloadSchema>;

export const InvitePreviewSchema = z.object({
  code: z.string(),
  guildId: SnowflakeIdSchema,
  name: z.string(),
  iconUrl: z.string().url().nullable(),
  bannerUrl: z.string().url().nullable(),
  description: z.string().nullable(),
  memberCount: z.number().int().nullable(),
  onlineCount: z.number().int().nullable(),
  tag: z.string().nullable(),
  tagBadgeUrl: z.string().url().nullable(),
  createdAt: z.string(),
});
export type InvitePreview = z.infer<typeof InvitePreviewSchema>;

const ASSET_HASH = /^(a_)?[a-f0-9]{32}$/i;

function guildAssetUrl(
  kind: 'icons' | 'banners',
  guildId: string,
  hash: string | null,
): string | null {
  if (!hash || !ASSET_HASH.test(hash)) return null;
  const ext = hash.startsWith('a_') ? 'gif' : 'png';
  const size = kind === 'icons' ? 128 : 600;
  return `https://cdn.discordapp.com/${kind}/${guildId}/${hash}.${ext}?size=${size}`;
}

export function toInvitePreview(payload: DiscordInvitePayload): InvitePreview {
  const { guild, profile } = payload;
  return {
    code: payload.code,
    guildId: guild.id,
    name: guild.name,
    iconUrl: guildAssetUrl('icons', guild.id, guild.icon),
    bannerUrl: guildAssetUrl('banners', guild.id, guild.banner),
    description: guild.description?.trim() || null,
    memberCount: payload.approximate_member_count ?? null,
    onlineCount: payload.approximate_presence_count ?? null,
    tag: profile?.tag?.trim() || null,
    tagBadgeUrl: profile?.tag ? buildGuildTagBadgeUrl(guild.id, profile.badge_hash) : null,
    createdAt: decodeSnowflake(guild.id).isoTimestamp,
  };
}
