import { Injectable, ServiceUnavailableException, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { SnowflakeIdSchema } from '@discord-utils/shared';
import { z } from 'zod';
import type { AppEnv } from '../../config/env.validation';

const DISCORD_AUTHORIZE_URL = 'https://discord.com/oauth2/authorize';
const DISCORD_TOKEN_URL = 'https://discord.com/api/v10/oauth2/token';
const DISCORD_CURRENT_USER_URL = 'https://discord.com/api/v10/users/@me';
const REQUEST_TIMEOUT_MS = 10_000;

const DiscordTokenResponseSchema = z.object({
  access_token: z.string().min(1),
  token_type: z.string().min(1),
  expires_in: z.number().int().positive(),
  refresh_token: z.string().min(1).optional(),
  scope: z.string(),
});

const DiscordUserProfileSchema = z.object({
  id: SnowflakeIdSchema,
  username: z.string().min(1),
  global_name: z.string().nullable().optional(),
  discriminator: z.string().nullable().optional(),
  avatar: z.string().nullable().optional(),
  banner: z.string().nullable().optional(),
  accent_color: z.number().int().nullable().optional(),
  email: z.string().email().nullable().optional(),
  verified: z.boolean().nullable().optional(),
  locale: z.string().nullable().optional(),
  flags: z.number().int().nullable().optional(),
  public_flags: z.number().int().nullable().optional(),
  premium_type: z.number().int().nullable().optional(),
});

export type DiscordTokenResponse = z.infer<typeof DiscordTokenResponseSchema>;
export type DiscordUserProfile = z.infer<typeof DiscordUserProfileSchema>;

@Injectable()
export class DiscordOAuthClient {
  constructor(private readonly configService: ConfigService<AppEnv, true>) {}

  isConfigured(): boolean {
    const clientId = this.configService.get('DISCORD_CLIENT_ID', { infer: true });
    const clientSecret = this.configService.get('DISCORD_CLIENT_SECRET', { infer: true });
    return Boolean(clientId && clientSecret);
  }

  buildAuthorizeUrl(state: string): string {
    const { clientId, redirectUri, scopes } = this.requireCredentials();

    const params = new URLSearchParams({
      client_id: clientId,
      redirect_uri: redirectUri,
      response_type: 'code',
      scope: scopes.join(' '),
      state,
    });

    return `${DISCORD_AUTHORIZE_URL}?${params.toString()}`;
  }

  async exchangeCodeForTokens(code: string): Promise<DiscordTokenResponse> {
    const { clientId, clientSecret, redirectUri } = this.requireCredentials();

    const body = new URLSearchParams({
      client_id: clientId,
      client_secret: clientSecret,
      grant_type: 'authorization_code',
      code,
      redirect_uri: redirectUri,
    });

    return this.requestToken(body, 'Discord token exchange');
  }

  async refreshAccessToken(refreshToken: string): Promise<DiscordTokenResponse> {
    const { clientId, clientSecret } = this.requireCredentials();

    const body = new URLSearchParams({
      client_id: clientId,
      client_secret: clientSecret,
      grant_type: 'refresh_token',
      refresh_token: refreshToken,
    });

    return this.requestToken(body, 'Discord token refresh');
  }

  async fetchCurrentUser(accessToken: string): Promise<DiscordUserProfile> {
    const response = await fetch(DISCORD_CURRENT_USER_URL, {
      method: 'GET',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        Accept: 'application/json',
      },
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    });

    if (response.status === 401) {
      throw new UnauthorizedException('Discord profile lookup failed with status 401');
    }

    if (!response.ok) {
      throw new ServiceUnavailableException(
        `Discord profile lookup failed with status ${response.status}`,
      );
    }

    const payload: unknown = await response.json();
    const parsed = DiscordUserProfileSchema.safeParse(payload);
    if (!parsed.success) {
      throw new ServiceUnavailableException(
        'Received an unexpected user profile payload from Discord',
      );
    }

    return parsed.data;
  }

  private async requestToken(
    body: URLSearchParams,
    errorLabel: string,
  ): Promise<DiscordTokenResponse> {
    const response = await fetch(DISCORD_TOKEN_URL, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/x-www-form-urlencoded',
        Accept: 'application/json',
      },
      body: body.toString(),
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    });

    if (!response.ok) {
      throw new UnauthorizedException(`${errorLabel} failed with status ${response.status}`);
    }

    const payload: unknown = await response.json();
    const parsed = DiscordTokenResponseSchema.safeParse(payload);
    if (!parsed.success) {
      throw new UnauthorizedException('Received an unexpected token response from Discord');
    }

    return parsed.data;
  }

  private requireCredentials(): {
    clientId: string;
    clientSecret: string;
    redirectUri: string;
    scopes: string[];
  } {
    const clientId = this.configService.get('DISCORD_CLIENT_ID', { infer: true });
    const clientSecret = this.configService.get('DISCORD_CLIENT_SECRET', { infer: true });
    const redirectUri = this.configService.get('DISCORD_REDIRECT_URI', { infer: true });
    const scopes = this.configService.get('DISCORD_OAUTH_SCOPES', { infer: true });

    if (!clientId || !clientSecret) {
      throw new ServiceUnavailableException(
        'Discord OAuth2 credentials are not configured on the backend',
      );
    }

    return { clientId, clientSecret, redirectUri, scopes };
  }
}
