import { z } from 'zod';
import { SnowflakeIdSchema } from './snowflake';

export const ConnectedAccountSummarySchema = z.object({
  id: z.string().min(1),
  discordId: SnowflakeIdSchema,
  username: z.string().min(1),
  globalName: z.string().nullable(),
  displayName: z.string().min(1),
  avatar: z.string().nullable(),
  avatarUrl: z.string().url(),
});
export type ConnectedAccountSummary = z.infer<typeof ConnectedAccountSummarySchema>;

export const ConnectedAccountSchema = ConnectedAccountSummarySchema.extend({
  banner: z.string().nullable().default(null),
  accentColor: z.number().int().nullable().default(null),
  isActive: z.boolean(),
  addedAt: z.string(),
  lastUsedAt: z.string().nullable(),
});
export type ConnectedAccount = z.infer<typeof ConnectedAccountSchema>;

export const DiscordAccountProfileSchema = z.object({
  id: SnowflakeIdSchema,
  username: z.string().min(1),
  global_name: z.string().nullable().optional(),
  discriminator: z.string().nullable().optional(),
  avatar: z.string().nullable().optional(),
  banner: z.string().nullable().optional(),
  accent_color: z.number().int().nullable().optional(),
});
export type DiscordAccountProfile = z.infer<typeof DiscordAccountProfileSchema>;

export const AddConnectedAccountRequestSchema = z.object({
  token: z
    .string()
    .transform((value) => sanitizeDiscordTokenInput(value))
    .pipe(z.string().min(20, 'Enter a valid Discord account token.').max(512)),
  verifiedProfile: DiscordAccountProfileSchema.optional(),
});
export type AddConnectedAccountRequest = z.infer<typeof AddConnectedAccountRequestSchema>;

export const LocalAccountTokenResponseSchema = z.object({
  account: ConnectedAccountSummarySchema,
  token: z.string().min(1),
});
export type LocalAccountTokenResponse = z.infer<typeof LocalAccountTokenResponseSchema>;

export const ConnectedAccountsListResponseSchema = z.object({
  accounts: z.array(ConnectedAccountSchema),
  activeAccountId: z.string().nullable(),
});
export type ConnectedAccountsListResponse = z.infer<typeof ConnectedAccountsListResponseSchema>;

export const AddConnectedAccountResponseSchema = z.object({
  account: ConnectedAccountSchema,
  accounts: z.array(ConnectedAccountSchema),
  activeAccountId: z.string().min(1),
});
export type AddConnectedAccountResponse = z.infer<typeof AddConnectedAccountResponseSchema>;

export const RemoveConnectedAccountResponseSchema = z.object({
  removedId: z.string().min(1),
  accounts: z.array(ConnectedAccountSchema),
  activeAccountId: z.string().nullable(),
});
export type RemoveConnectedAccountResponse = z.infer<typeof RemoveConnectedAccountResponseSchema>;

/**
 * Strips whitespace, accidental surrounding quotes, and an optional `Bearer `
 * prefix from a pasted Discord token without altering the token payload.
 */
export function sanitizeDiscordTokenInput(raw: string): string {
  let cleaned = raw.trim();

  if (
    (cleaned.startsWith('"') && cleaned.endsWith('"')) ||
    (cleaned.startsWith("'") && cleaned.endsWith("'"))
  ) {
    cleaned = cleaned.slice(1, -1).trim();
  }

  if (/^bearer\s+/i.test(cleaned)) {
    cleaned = cleaned.replace(/^bearer\s+/i, '').trim();
  }

  return cleaned;
}
