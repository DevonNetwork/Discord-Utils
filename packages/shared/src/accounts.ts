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

const BASE64_ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';

function decodeBase64Ascii(encoded: string): string | null {
  const normalized = encoded.replace(/-/g, '+').replace(/_/g, '/');
  const paddingNeeded = (4 - (normalized.length % 4)) % 4;
  const padded = `${normalized}${'='.repeat(paddingNeeded)}`;
  if (!/^[A-Za-z0-9+/]+={0,2}$/.test(padded)) {
    return null;
  }

  let output = '';
  for (let index = 0; index < padded.length; index += 4) {
    const c1 = BASE64_ALPHABET.indexOf(padded.charAt(index));
    const c2 = BASE64_ALPHABET.indexOf(padded.charAt(index + 1));
    const ch3 = padded.charAt(index + 2);
    const ch4 = padded.charAt(index + 3);
    const c3 = ch3 === '=' ? 0 : BASE64_ALPHABET.indexOf(ch3);
    const c4 = ch4 === '=' ? 0 : BASE64_ALPHABET.indexOf(ch4);

    if (c1 < 0 || c2 < 0 || c3 < 0 || c4 < 0) {
      return null;
    }

    const triple = (c1 << 18) | (c2 << 12) | (c3 << 6) | c4;
    output += String.fromCharCode((triple >> 16) & 0xff);
    if (ch3 !== '=') {
      output += String.fromCharCode((triple >> 8) & 0xff);
    }
    if (ch4 !== '=') {
      output += String.fromCharCode(triple & 0xff);
    }
  }

  return output;
}

/**
 * Extracts the embedded Discord user Snowflake ID from a standard 3-segment
 * Discord user token (`base64(userId).timestamp.hmac`) without contacting
 * Discord. Returns `null` for `mfa.*` tokens or tokens whose first segment
 * does not decode to a valid Discord Snowflake.
 */
export function extractDiscordUserIdFromToken(rawToken: string): string | null {
  const sanitized = sanitizeDiscordTokenInput(rawToken);
  const segments = sanitized.split('.');
  if (segments.length !== 3) {
    return null;
  }

  const firstSegment = segments[0];
  if (!firstSegment || firstSegment.toLowerCase() === 'mfa') {
    return null;
  }

  const decoded = decodeBase64Ascii(firstSegment);
  if (!decoded) {
    return null;
  }

  const parsed = SnowflakeIdSchema.safeParse(decoded);
  return parsed.success ? parsed.data : null;
}
