import { describe, expect, it } from 'vitest';
import {
  DiscordRateLimitSchema,
  DiscordWebhookInfoSchema,
  DiscordWebhookMessageSchema,
} from './webhooks';

describe('Discord webhook schemas', () => {
  it('accepts webhook info with nullable fields and optional guild', () => {
    const parsed = DiscordWebhookInfoSchema.parse({
      id: '1',
      type: 1,
      name: null,
      avatar: null,
      channel_id: '2',
    });
    expect(parsed.guild_id).toBeUndefined();
  });

  it('rejects webhook info without an id', () => {
    expect(() =>
      DiscordWebhookInfoSchema.parse({ type: 1, name: 'x', avatar: null, channel_id: '2' }),
    ).toThrow();
  });

  it('validates sent messages and rate limit bodies', () => {
    expect(DiscordWebhookMessageSchema.parse({ id: '9', channel_id: '2', extra: 1 }).id).toBe('9');
    expect(() => DiscordRateLimitSchema.parse({ retry_after: -1 })).toThrow();
  });
});
