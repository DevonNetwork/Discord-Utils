import { describe, expect, it } from 'vitest';
import {
  AddConnectedAccountRequestSchema,
  ConnectedAccountsListResponseSchema,
  DiscordAccountProfileSchema,
  extractDiscordUserIdFromToken,
  LocalAccountTokenResponseSchema,
  sanitizeDiscordTokenInput,
} from './accounts';

describe('connected accounts shared schemas and helpers', () => {
  it('sanitizes surrounding quotes, whitespace, and Bearer prefixes from pasted tokens', () => {
    expect(sanitizeDiscordTokenInput('  "mfa.example_token_value_123456"  ')).toBe(
      'mfa.example_token_value_123456',
    );
    expect(sanitizeDiscordTokenInput("'token_value_single_quoted_12345'")).toBe(
      'token_value_single_quoted_12345',
    );
    expect(sanitizeDiscordTokenInput('Bearer token_value_prefixed_1234567')).toBe(
      'token_value_prefixed_1234567',
    );
  });

  it('validates and trims AddConnectedAccountRequestSchema payloads', () => {
    const valid = AddConnectedAccountRequestSchema.safeParse({
      token: '  "sample.discord.token.value.1234567890"  ',
    });
    expect(valid.success).toBe(true);
    if (valid.success) {
      expect(valid.data.token).toBe('sample.discord.token.value.1234567890');
    }

    const tooShort = AddConnectedAccountRequestSchema.safeParse({ token: 'short' });
    expect(tooShort.success).toBe(false);
  });

  it('validates ConnectedAccountsListResponseSchema without exposing any token fields', () => {
    const parsed = ConnectedAccountsListResponseSchema.safeParse({
      activeAccountId: '660000000000000000000001',
      accounts: [
        {
          id: '660000000000000000000001',
          discordId: '175928847299117063',
          username: 'devon',
          globalName: 'Devon',
          displayName: 'Devon',
          avatar: null,
          avatarUrl: 'https://cdn.discordapp.com/embed/avatars/0.png',
          banner: null,
          accentColor: null,
          isActive: true,
          addedAt: '2026-11-23T18:00:00.000Z',
          lastUsedAt: null,
        },
      ],
    });
    expect(parsed.success).toBe(true);
  });

  it('accepts an optional browser-verified Discord profile in AddConnectedAccountRequestSchema', () => {
    const profile = DiscordAccountProfileSchema.parse({
      id: '175928847299117063',
      username: 'devon',
      global_name: 'Devon',
      discriminator: '0',
      avatar: 'abc123',
      banner: null,
      accent_color: 0x5865f2,
    });

    const parsed = AddConnectedAccountRequestSchema.safeParse({
      token: 'sample.discord.token.value.1234567890',
      verifiedProfile: profile,
    });
    expect(parsed.success).toBe(true);
    if (parsed.success) {
      expect(parsed.data.verifiedProfile?.id).toBe('175928847299117063');
    }
  });

  it('validates LocalAccountTokenResponseSchema for in-memory Local Mode handoff', () => {
    const parsed = LocalAccountTokenResponseSchema.safeParse({
      account: {
        id: '660000000000000000000001',
        discordId: '175928847299117063',
        username: 'devon',
        globalName: 'Devon',
        displayName: 'Devon',
        avatar: null,
        avatarUrl: 'https://cdn.discordapp.com/embed/avatars/0.png',
      },
      token: 'sample.discord.token.value.1234567890',
    });
    expect(parsed.success).toBe(true);
  });

  it('extracts embedded Discord Snowflake user IDs from standard tokens and returns null for mfa or opaque tokens', () => {
    // Base64("175928847299117063") === "MTc1OTI4ODQ3Mjk5MTE3MDYz"
    const encodedId = 'MTc1OTI4ODQ3Mjk5MTE3MDYz';
    expect(extractDiscordUserIdFromToken(`${encodedId}.G1a2b3.hmac_signature_value`)).toBe(
      '175928847299117063',
    );
    expect(
      extractDiscordUserIdFromToken(`  "Bearer ${encodedId}.G1a2b3.hmac_signature_value"  `),
    ).toBe('175928847299117063');
    expect(extractDiscordUserIdFromToken('mfa.example_mfa_token_value_1234567890')).toBeNull();
    expect(extractDiscordUserIdFromToken('sample.discord.token.value.1234567890')).toBeNull();
    expect(extractDiscordUserIdFromToken('not-base64!!!.part2.part3')).toBeNull();
  });
});
