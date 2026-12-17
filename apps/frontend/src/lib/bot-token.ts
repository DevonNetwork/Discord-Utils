import { normalizeBotToken, SaveBotTokenRequestSchema } from '@discord-utils/shared';

export type BotTokenCheck =
  { status: 'ok'; token: string } | { status: 'invalid' } | { status: 'account' };

function readTokenOwnerId(token: string): string | null {
  const encoded = token.split('.')[0] ?? '';
  try {
    const decoded = atob(encoded.replace(/-/g, '+').replace(/_/g, '/'));
    return /^\d{17,20}$/.test(decoded) ? decoded : null;
  } catch {
    return null;
  }
}

export function checkBotToken(raw: string, ownDiscordIds: readonly string[]): BotTokenCheck {
  const parsed = SaveBotTokenRequestSchema.safeParse({ botToken: normalizeBotToken(raw) });
  if (!parsed.success) return { status: 'invalid' };
  const token = parsed.data.botToken;
  const ownerId = readTokenOwnerId(token);
  if (ownerId !== null && ownDiscordIds.includes(ownerId)) return { status: 'account' };
  return { status: 'ok', token };
}
