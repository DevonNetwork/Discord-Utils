import { z } from 'zod';
import { AppLanguageSchema } from './i18n';
import { SnowflakeIdSchema } from './snowflake';

export const SessionStatusSchema = z.enum(['active', 'logged_out', 'expired', 'revoked']);
export type SessionStatus = z.infer<typeof SessionStatusSchema>;

export const AuthErrorCodeSchema = z.enum([
  'access_denied',
  'invalid_state',
  'oauth_not_configured',
  'oauth_failed',
  'session_expired',
]);
export type AuthErrorCode = z.infer<typeof AuthErrorCodeSchema>;

export const AuthUserSchema = z.object({
  id: z.string().min(1),
  discordId: SnowflakeIdSchema,
  username: z.string().min(1),
  globalName: z.string().nullable(),
  displayName: z.string().min(1),
  avatar: z.string().nullable(),
  avatarUrl: z.string().url(),
  banner: z.string().nullable().default(null),
  accentColor: z.number().int().nullable().default(null),
  preferredLanguage: AppLanguageSchema.nullable().default(null),
  firstLoginAt: z.string(),
  lastLoginAt: z.string(),
});
export type AuthUser = z.infer<typeof AuthUserSchema>;

export const AuthSessionSummarySchema = z.object({
  sessionId: z.string().min(1),
  isActive: z.boolean(),
  status: SessionStatusSchema,
  firstLoginAt: z.string(),
  lastActiveAt: z.string(),
  expiresAt: z.string(),
});
export type AuthSessionSummary = z.infer<typeof AuthSessionSummarySchema>;

export const AuthMeResponseSchema = z.object({
  authenticated: z.literal(true),
  user: AuthUserSchema,
  session: AuthSessionSummarySchema,
});
export type AuthMeResponse = z.infer<typeof AuthMeResponseSchema>;

export const LogoutResponseSchema = z.object({
  success: z.literal(true),
  loggedOutAt: z.string(),
});
export type LogoutResponse = z.infer<typeof LogoutResponseSchema>;

export const DISCORD_AVATAR_4K_SIZE = 4096;

/**
 * Resolves a Discord CDN avatar URL (custom or default) from user identity fields.
 */
export function buildDiscordAvatarUrl(
  discordId: string,
  avatarHash: string | null | undefined,
  discriminator?: string | null,
): string {
  const normalizedId = SnowflakeIdSchema.parse(discordId);

  if (avatarHash && avatarHash.trim().length > 0) {
    const ext = avatarHash.startsWith('a_') ? 'gif' : 'png';
    return `https://cdn.discordapp.com/avatars/${normalizedId}/${avatarHash}.${ext}?size=128`;
  }

  if (discriminator && discriminator !== '0' && /^\d+$/.test(discriminator)) {
    const legacyIndex = Number(discriminator) % 5;
    return `https://cdn.discordapp.com/embed/avatars/${legacyIndex}.png`;
  }

  const defaultIndex = Number((BigInt(normalizedId) >> 22n) % 6n);
  return `https://cdn.discordapp.com/embed/avatars/${defaultIndex}.png`;
}

/**
 * Resolves a high-resolution 4K PNG Discord avatar URL (4096px for custom avatars,
 * or Discord's default embed PNG when the user has no custom avatar hash).
 */
export function buildDiscordAvatarPngUrl(
  discordId: string,
  avatarHash: string | null | undefined,
  fallbackAvatarUrl?: string | null,
): string {
  const normalizedId = SnowflakeIdSchema.parse(discordId);
  const trimmedHash = avatarHash?.trim();

  if (trimmedHash && trimmedHash.length > 0) {
    return `https://cdn.discordapp.com/avatars/${normalizedId}/${trimmedHash}.png?size=${DISCORD_AVATAR_4K_SIZE}`;
  }

  if (
    fallbackAvatarUrl &&
    /^https:\/\/cdn\.discordapp\.com\/embed\/avatars\/\d+\.png(?:\?.*)?$/.test(fallbackAvatarUrl)
  ) {
    return fallbackAvatarUrl;
  }

  const defaultIndex = Number((BigInt(normalizedId) >> 22n) % 6n);
  return `https://cdn.discordapp.com/embed/avatars/${defaultIndex}.png`;
}

/**
 * Resolves a high-resolution Discord CDN banner URL when the user has a custom banner hash.
 */
export function buildDiscordBannerUrl(
  discordId: string,
  bannerHash: string | null | undefined,
): string | null {
  const normalizedId = SnowflakeIdSchema.parse(discordId);
  const trimmedHash = bannerHash?.trim();

  if (!trimmedHash) {
    return null;
  }

  const ext = trimmedHash.startsWith('a_') ? 'gif' : 'png';
  return `https://cdn.discordapp.com/banners/${normalizedId}/${trimmedHash}.${ext}?size=${DISCORD_AVATAR_4K_SIZE}`;
}

/**
 * Converts a Discord 24-bit integer accent color to a CSS hex string (#rrggbb).
 */
export function formatDiscordAccentColor(accentColor: number | null | undefined): string | null {
  if (
    typeof accentColor !== 'number' ||
    !Number.isInteger(accentColor) ||
    accentColor < 0 ||
    accentColor > 0xffffff
  ) {
    return null;
  }

  return `#${accentColor.toString(16).padStart(6, '0')}`;
}
