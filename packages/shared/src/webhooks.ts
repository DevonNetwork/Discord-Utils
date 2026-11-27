import { z } from 'zod';

export const DiscordWebhookInfoSchema = z.object({
  id: z.string().min(1),
  type: z.number().int(),
  name: z.string().nullable(),
  avatar: z.string().nullable(),
  channel_id: z.string().nullable(),
  guild_id: z.string().nullable().optional(),
});
export type DiscordWebhookInfo = z.infer<typeof DiscordWebhookInfoSchema>;

export const DiscordWebhookMessageSchema = z.object({
  id: z.string().min(1),
  channel_id: z.string().min(1),
});
export type DiscordWebhookMessage = z.infer<typeof DiscordWebhookMessageSchema>;

export const DiscordRateLimitSchema = z.object({
  retry_after: z.number().nonnegative(),
});
