import { ServiceUnavailableException, UnauthorizedException } from '@nestjs/common';
import type { ConfigService } from '@nestjs/config';
import { afterEach, beforeEach, describe, expect, it, vi, type Mock } from 'vitest';
import type { AppEnv } from '../../../src/config/env.validation';
import { DiscordOAuthClient } from '../../../src/modules/auth/discord-oauth.client';

function createConfigStub(): ConfigService<AppEnv, true> {
  const values: Partial<AppEnv> = {
    DISCORD_CLIENT_ID: '123456789012345678',
    DISCORD_CLIENT_SECRET: 'test-client-secret',
    DISCORD_REDIRECT_URI: 'http://localhost:4000/api/v1/auth/discord/callback',
    DISCORD_OAUTH_SCOPES: ['identify', 'email'],
  };

  return {
    get: (key: keyof AppEnv) => values[key],
  } as unknown as ConfigService<AppEnv, true>;
}

describe('DiscordOAuthClient', () => {
  let fetchMock: Mock<typeof fetch>;

  beforeEach(() => {
    fetchMock = vi.fn<typeof fetch>();
    vi.stubGlobal('fetch', fetchMock);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('refreshes OAuth access tokens using grant_type=refresh_token', async () => {
    fetchMock.mockResolvedValueOnce(
      Response.json({
        access_token: 'fresh-access-token',
        refresh_token: 'fresh-refresh-token',
        token_type: 'Bearer',
        expires_in: 604800,
        scope: 'identify email',
      }),
    );

    const client = new DiscordOAuthClient(createConfigStub());
    const result = await client.refreshAccessToken('existing-refresh-token');

    expect(result.access_token).toBe('fresh-access-token');
    expect(result.refresh_token).toBe('fresh-refresh-token');
    const [url, init] = fetchMock.mock.calls[0] ?? [];
    expect(url).toBe('https://discord.com/api/v10/oauth2/token');
    expect(init?.method).toBe('POST');
    const params = new URLSearchParams(String(init?.body ?? ''));
    expect(params.get('grant_type')).toBe('refresh_token');
    expect(params.get('refresh_token')).toBe('existing-refresh-token');
    expect(params.get('client_id')).toBe('123456789012345678');
  });

  it('throws UnauthorizedException on 401 and ServiceUnavailableException on 429/5xx in fetchCurrentUser', async () => {
    fetchMock
      .mockResolvedValueOnce(new Response(null, { status: 401 }))
      .mockResolvedValueOnce(new Response(null, { status: 429 }))
      .mockResolvedValueOnce(new Response(null, { status: 503 }));

    const client = new DiscordOAuthClient(createConfigStub());

    await expect(client.fetchCurrentUser('expired-token')).rejects.toBeInstanceOf(
      UnauthorizedException,
    );
    await expect(client.fetchCurrentUser('rate-limited-token')).rejects.toBeInstanceOf(
      ServiceUnavailableException,
    );
    await expect(client.fetchCurrentUser('server-error-token')).rejects.toBeInstanceOf(
      ServiceUnavailableException,
    );
  });
});
