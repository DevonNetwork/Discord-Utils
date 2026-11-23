import { UnauthorizedException } from '@nestjs/common';
import { Types } from 'mongoose';
import { describe, expect, it, vi } from 'vitest';
import { AuthService } from '../../../src/modules/auth/auth.service';
import type { DiscordOAuthClient } from '../../../src/modules/auth/discord-oauth.client';
import type { OAuthService } from '../../../src/modules/oauth/oauth.service';
import type { SessionsService } from '../../../src/modules/sessions/sessions.service';
import type { UsersService } from '../../../src/modules/users/users.service';

describe('AuthService', () => {
  it('verifies OAuth state tokens with constant-time comparison', () => {
    const service = new AuthService(
      {} as DiscordOAuthClient,
      {} as UsersService,
      {} as OAuthService,
      {} as SessionsService,
    );

    expect(service.verifyOAuthState('abc123', 'abc123')).toBe(true);
    expect(service.verifyOAuthState('abc123', 'abc124')).toBe(false);
    expect(service.verifyOAuthState('abc123', 'short')).toBe(false);
    expect(service.verifyOAuthState(undefined, 'abc123')).toBe(false);
  });

  it('persists user, OAuth record, and active session on Discord callback', async () => {
    const userId = new Types.ObjectId();
    const firstLoginAt = new Date('2026-11-23T04:00:00.000Z');
    const lastLoginAt = new Date('2026-11-23T05:00:00.000Z');
    const expiresAt = new Date('2026-11-30T05:00:00.000Z');

    const discordClient = {
      exchangeCodeForTokens: vi.fn().mockResolvedValue({
        access_token: 'discord-access-token',
        refresh_token: 'discord-refresh-token',
        token_type: 'Bearer',
        expires_in: 604800,
        scope: 'identify email',
      }),
      fetchCurrentUser: vi.fn().mockResolvedValue({
        id: '175928847299117063',
        username: 'devon',
        global_name: 'Devon',
        discriminator: '0',
        avatar: 'abc123',
        email: 'devon@example.com',
        verified: true,
      }),
    } as unknown as DiscordOAuthClient;

    const usersService = {
      upsertFromDiscord: vi.fn().mockResolvedValue({
        _id: userId,
        discordId: '175928847299117063',
        username: 'devon',
        globalName: 'Devon',
        displayName: 'Devon',
        avatar: 'abc123',
        avatarUrl: 'https://cdn.discordapp.com/avatars/175928847299117063/abc123.png?size=128',
        banner: 'banner789',
        accentColor: 0x5865f2,
        firstLoginAt,
        lastLoginAt,
      }),
    } as unknown as UsersService;

    const oauthService = {
      upsertDiscordTokens: vi.fn().mockResolvedValue({}),
    } as unknown as OAuthService;

    const sessionsService = {
      createSession: vi.fn().mockResolvedValue({
        rawToken: 'session-cookie-token',
        session: {
          sessionId: 'session-uuid-1',
          isActive: true,
          status: 'active',
          firstLoginAt: lastLoginAt,
          lastActiveAt: lastLoginAt,
          expiresAt,
        },
      }),
    } as unknown as SessionsService;

    const service = new AuthService(discordClient, usersService, oauthService, sessionsService);
    const result = await service.completeDiscordCallback('oauth-code-123', {
      ipAddress: '203.0.113.5',
      userAgent: 'TestAgent/1.0',
    });

    expect(result.rawToken).toBe('session-cookie-token');
    expect(result.auth.user.displayName).toBe('Devon');
    expect(result.auth.user.banner).toBe('banner789');
    expect(result.auth.user.accentColor).toBe(0x5865f2);
    expect(result.auth.session.isActive).toBe(true);
    expect(usersService.upsertFromDiscord).toHaveBeenCalledTimes(1);
    expect(oauthService.upsertDiscordTokens).toHaveBeenCalledWith(
      expect.objectContaining({
        userId,
        discordId: '175928847299117063',
        accessToken: 'discord-access-token',
        refreshToken: 'discord-refresh-token',
        scopes: ['identify', 'email'],
      }),
      expect.any(Date),
    );
    expect(sessionsService.createSession).toHaveBeenCalledWith(
      {
        userId,
        discordId: '175928847299117063',
        ipAddress: '203.0.113.5',
        userAgent: 'TestAgent/1.0',
      },
      expect.any(Date),
    );
  });

  it('rejects unauthenticated requests when no session cookie or active session exists', async () => {
    const sessionsService = {
      validateAndTouchSession: vi.fn().mockResolvedValue(null),
    } as unknown as SessionsService;

    const service = new AuthService(
      {} as DiscordOAuthClient,
      {} as UsersService,
      {} as OAuthService,
      sessionsService,
    );

    await expect(service.getAuthenticatedProfile(undefined, null)).rejects.toThrow(
      UnauthorizedException,
    );
    await expect(service.getAuthenticatedProfile('stale-token', '127.0.0.1')).rejects.toThrow(
      UnauthorizedException,
    );
  });
});
