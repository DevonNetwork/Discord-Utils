import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { AppEnv } from '../../config/env.validation';
import { DISCORD_API_BASE } from '../accounts/discord-desktop-headers';
import type { DiscordLookupResult } from '../accounts/discord-account.client';

const REQUEST_TIMEOUT_MS = 10_000;

@Injectable()
export class DiscordBotClient {
  constructor(private readonly configService: ConfigService<AppEnv, true>) {}

  isConfigured(): boolean {
    return Boolean(this.configService.get('DISCORD_BOT_TOKEN', { infer: true }));
  }

  async fetchUser(userId: string): Promise<DiscordLookupResult<unknown>> {
    const token = this.configService.get('DISCORD_BOT_TOKEN', { infer: true });
    if (!token) return { status: 'unauthorized' };
    return this.fetchUserWithToken(userId, token);
  }

  async fetchUserWithToken(userId: string, token: string): Promise<DiscordLookupResult<unknown>> {
    let response: Response;
    try {
      response = await fetch(`${DISCORD_API_BASE}/users/${userId}`, {
        method: 'GET',
        headers: { Authorization: `Bot ${token}` },
        signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
      });
    } catch {
      return { status: 'error' };
    }

    if (response.ok) {
      try {
        return { status: 'ok', payload: (await response.json()) as unknown };
      } catch {
        return { status: 'error' };
      }
    }
    if (response.status === 404) return { status: 'not_found' };
    if (response.status === 401) return { status: 'unauthorized' };
    if (response.status === 429) {
      return {
        status: 'rate_limited',
        retryAfter: Number(response.headers.get('retry-after')) || 5,
      };
    }
    return { status: 'error' };
  }
}
