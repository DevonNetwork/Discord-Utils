import {
  BadRequestException,
  NotFoundException,
  ServiceUnavailableException,
  UnauthorizedException,
} from '@nestjs/common';
import { Types } from 'mongoose';
import { describe, expect, it, vi } from 'vitest';
import { AuthService } from '../../../src/modules/auth/auth.service';
import type { DiscordOAuthClient } from '../../../src/modules/auth/discord-oauth.client';
import type { OAuthService } from '../../../src/modules/oauth/oauth.service';
import type { SessionsService } from '../../../src/modules/sessions/sessions.service';
import type { UsersService } from '../../../src/modules/users/users.service';

function createSessionFixture(userId: Types.ObjectId, discordId: string) {
  return {
    sessionId: 'session-uuid-1',
    userId,
    discordId,
    isActive: true,
    status: 'active' as const,
    firstLoginAt: new Date('2026-11-23T05:00:00.000Z'),
    lastActiveAt: new Date('2026-11-25T10:00:00.000Z'),
    expiresAt: new Date('2026-11-30T05:00:00.000Z'),
  };
}

function createUserFixture(
  userId: Types.ObjectId,
  overrides: Partial<{
    avatar: string | null;
    avatarUrl: string;
    banner: string | null;
    displayName: string;
    profileSyncedAt: Date | null;
  }> = {},
) {
  return {
    _id: userId,
    discordId: '175928847299117063',
    username: 'devon',
    globalName: overrides.displayName ?? 'Devon',
    displayName: overrides.displayName ?? 'Devon',
    avatar: overrides.avatar !== undefined ? overrides.avatar : 'old_avatar_hash',
    avatarUrl:
      overrides.avatarUrl ??
      'https://cdn.discordapp.com/avatars/175928847299117063/old_avatar_hash.png?size=128',
    banner: overrides.banner !== undefined ? overrides.banner : null,
    accentColor: 0x5865f2,
    firstLoginAt: new Date('2026-11-23T04:00:00.000Z'),
    lastLoginAt: new Date('2026-11-23T05:00:00.000Z'),
    profileSyncedAt: overrides.profileSyncedAt !== undefined ? overrides.profileSyncedAt : null,
  };
}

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

  it('automatically syncs stale Discord avatar and profile metadata on getAuthenticatedProfile', async () => {
    const userId = new Types.ObjectId();
    const staleUser = createUserFixture(userId, { profileSyncedAt: null });
    const freshUser = createUserFixture(userId, {
      avatar: 'new_avatar_hash',
      avatarUrl:
        'https://cdn.discordapp.com/avatars/175928847299117063/new_avatar_hash.png?size=128',
      banner: 'new_banner_hash',
      displayName: 'Devon Updated',
      profileSyncedAt: new Date(),
    });

    const discordClient = {
      isConfigured: vi.fn().mockReturnValue(true),
      fetchCurrentUser: vi.fn().mockResolvedValue({
        id: staleUser.discordId,
        username: 'devon',
        global_name: 'Devon Updated',
        discriminator: '0',
        avatar: 'new_avatar_hash',
        banner: 'new_banner_hash',
        accent_color: 0x5865f2,
      }),
      refreshAccessToken: vi.fn(),
    } as unknown as DiscordOAuthClient;

    const usersService = {
      findById: vi.fn().mockResolvedValue(staleUser),
      touchLastActive: vi.fn().mockResolvedValue(undefined),
      syncFromDiscord: vi.fn().mockResolvedValue(freshUser),
    } as unknown as UsersService;

    const oauthService = {
      findDecryptedDiscordTokens: vi.fn().mockResolvedValue({
        accessToken: 'valid-access-token',
        refreshToken: 'valid-refresh-token',
        tokenType: 'Bearer',
        scopes: ['identify', 'email'],
        expiresAt: new Date(Date.now() + 60 * 60 * 1000),
      }),
      upsertDiscordTokens: vi.fn(),
    } as unknown as OAuthService;

    const sessionsService = {
      validateAndTouchSession: vi
        .fn()
        .mockResolvedValue(createSessionFixture(userId, staleUser.discordId)),
    } as unknown as SessionsService;

    const service = new AuthService(discordClient, usersService, oauthService, sessionsService);
    const result = await service.getAuthenticatedProfile('active-session-token', '127.0.0.1');

    expect(discordClient.fetchCurrentUser).toHaveBeenCalledWith('valid-access-token');
    expect(discordClient.refreshAccessToken).not.toHaveBeenCalled();
    expect(usersService.syncFromDiscord).toHaveBeenCalledWith(
      expect.objectContaining({
        discordId: staleUser.discordId,
        avatar: 'new_avatar_hash',
        banner: 'new_banner_hash',
        globalName: 'Devon Updated',
      }),
      expect.any(Date),
    );
    expect(result.user.avatar).toBe('new_avatar_hash');
    expect(result.user.avatarUrl).toContain('new_avatar_hash.png');
    expect(result.user.banner).toBe('new_banner_hash');
  });

  it('skips Discord sync when profile is fresh unless forceRefresh bypasses the 5-minute TTL', async () => {
    const userId = new Types.ObjectId();
    const recentlySyncedUser = createUserFixture(userId, {
      profileSyncedAt: new Date(Date.now() - 60_000),
    });
    const refreshedUser = createUserFixture(userId, {
      avatar: 'forced_avatar_hash',
      avatarUrl:
        'https://cdn.discordapp.com/avatars/175928847299117063/forced_avatar_hash.png?size=128',
      profileSyncedAt: new Date(),
    });

    const discordClient = {
      isConfigured: vi.fn().mockReturnValue(true),
      fetchCurrentUser: vi.fn().mockResolvedValue({
        id: recentlySyncedUser.discordId,
        username: 'devon',
        global_name: 'Devon',
        discriminator: '0',
        avatar: 'forced_avatar_hash',
      }),
    } as unknown as DiscordOAuthClient;

    const usersService = {
      findById: vi.fn().mockResolvedValue(recentlySyncedUser),
      touchLastActive: vi.fn().mockResolvedValue(undefined),
      syncFromDiscord: vi.fn().mockResolvedValue(refreshedUser),
    } as unknown as UsersService;

    const oauthService = {
      findDecryptedDiscordTokens: vi.fn().mockResolvedValue({
        accessToken: 'valid-access-token',
        refreshToken: 'valid-refresh-token',
        tokenType: 'Bearer',
        scopes: ['identify'],
        expiresAt: new Date(Date.now() + 60 * 60 * 1000),
      }),
    } as unknown as OAuthService;

    const sessionsService = {
      validateAndTouchSession: vi
        .fn()
        .mockResolvedValue(createSessionFixture(userId, recentlySyncedUser.discordId)),
    } as unknown as SessionsService;

    const service = new AuthService(discordClient, usersService, oauthService, sessionsService);

    const cachedResult = await service.getAuthenticatedProfile('active-session-token', '127.0.0.1');
    expect(cachedResult.user.avatar).toBe('old_avatar_hash');
    expect(discordClient.fetchCurrentUser).not.toHaveBeenCalled();

    const forcedResult = await service.getAuthenticatedProfile(
      'active-session-token',
      '127.0.0.1',
      {
        forceRefresh: true,
      },
    );
    expect(forcedResult.user.avatar).toBe('forced_avatar_hash');
    expect(discordClient.fetchCurrentUser).toHaveBeenCalledTimes(1);
  });

  it('refreshes an expired OAuth access token and persists rotated tokens before syncing profile', async () => {
    const userId = new Types.ObjectId();
    const staleUser = createUserFixture(userId, { profileSyncedAt: null });
    const freshUser = createUserFixture(userId, {
      avatar: 'refreshed_avatar_hash',
      avatarUrl:
        'https://cdn.discordapp.com/avatars/175928847299117063/refreshed_avatar_hash.png?size=128',
      profileSyncedAt: new Date(),
    });

    const discordClient = {
      isConfigured: vi.fn().mockReturnValue(true),
      refreshAccessToken: vi.fn().mockResolvedValue({
        access_token: 'rotated-access-token',
        refresh_token: 'rotated-refresh-token',
        token_type: 'Bearer',
        expires_in: 604800,
        scope: 'identify email',
      }),
      fetchCurrentUser: vi.fn().mockResolvedValue({
        id: staleUser.discordId,
        username: 'devon',
        global_name: 'Devon',
        discriminator: '0',
        avatar: 'refreshed_avatar_hash',
      }),
    } as unknown as DiscordOAuthClient;

    const usersService = {
      findById: vi.fn().mockResolvedValue(staleUser),
      touchLastActive: vi.fn().mockResolvedValue(undefined),
      syncFromDiscord: vi.fn().mockResolvedValue(freshUser),
    } as unknown as UsersService;

    const oauthService = {
      findDecryptedDiscordTokens: vi.fn().mockResolvedValue({
        accessToken: 'expired-access-token',
        refreshToken: 'stored-refresh-token',
        tokenType: 'Bearer',
        scopes: ['identify', 'email'],
        expiresAt: new Date(Date.now() - 5_000),
      }),
      upsertDiscordTokens: vi.fn().mockResolvedValue({}),
    } as unknown as OAuthService;

    const sessionsService = {
      validateAndTouchSession: vi
        .fn()
        .mockResolvedValue(createSessionFixture(userId, staleUser.discordId)),
    } as unknown as SessionsService;

    const service = new AuthService(discordClient, usersService, oauthService, sessionsService);
    const result = await service.getAuthenticatedProfile('active-session-token', '127.0.0.1');

    expect(discordClient.refreshAccessToken).toHaveBeenCalledWith('stored-refresh-token');
    expect(oauthService.upsertDiscordTokens).toHaveBeenCalledWith(
      expect.objectContaining({
        userId,
        discordId: staleUser.discordId,
        accessToken: 'rotated-access-token',
        refreshToken: 'rotated-refresh-token',
      }),
      expect.any(Date),
    );
    expect(discordClient.fetchCurrentUser).toHaveBeenCalledWith('rotated-access-token');
    expect(result.user.avatar).toBe('refreshed_avatar_hash');
  });

  it('refreshes OAuth token and retries once if Discord rejects an unexpired access token with 401', async () => {
    const userId = new Types.ObjectId();
    const staleUser = createUserFixture(userId, { profileSyncedAt: null });
    const freshUser = createUserFixture(userId, {
      avatar: 'retried_avatar_hash',
      avatarUrl:
        'https://cdn.discordapp.com/avatars/175928847299117063/retried_avatar_hash.png?size=128',
      profileSyncedAt: new Date(),
    });

    const discordClient = {
      isConfigured: vi.fn().mockReturnValue(true),
      fetchCurrentUser: vi
        .fn()
        .mockRejectedValueOnce(new UnauthorizedException('Discord profile lookup failed with 401'))
        .mockResolvedValueOnce({
          id: staleUser.discordId,
          username: 'devon',
          global_name: 'Devon',
          discriminator: '0',
          avatar: 'retried_avatar_hash',
        }),
      refreshAccessToken: vi.fn().mockResolvedValue({
        access_token: 'new-access-token',
        refresh_token: 'new-refresh-token',
        token_type: 'Bearer',
        expires_in: 604800,
        scope: 'identify',
      }),
    } as unknown as DiscordOAuthClient;

    const usersService = {
      findById: vi.fn().mockResolvedValue(staleUser),
      touchLastActive: vi.fn().mockResolvedValue(undefined),
      syncFromDiscord: vi.fn().mockResolvedValue(freshUser),
    } as unknown as UsersService;

    const oauthService = {
      findDecryptedDiscordTokens: vi.fn().mockResolvedValue({
        accessToken: 'revoked-early-token',
        refreshToken: 'valid-refresh-token',
        tokenType: 'Bearer',
        scopes: ['identify'],
        expiresAt: new Date(Date.now() + 60 * 60 * 1000),
      }),
      upsertDiscordTokens: vi.fn().mockResolvedValue({}),
    } as unknown as OAuthService;

    const sessionsService = {
      validateAndTouchSession: vi
        .fn()
        .mockResolvedValue(createSessionFixture(userId, staleUser.discordId)),
    } as unknown as SessionsService;

    const service = new AuthService(discordClient, usersService, oauthService, sessionsService);
    const result = await service.getAuthenticatedProfile('active-session-token', '127.0.0.1');

    expect(discordClient.refreshAccessToken).toHaveBeenCalledWith('valid-refresh-token');
    expect(discordClient.fetchCurrentUser).toHaveBeenCalledTimes(2);
    expect(result.user.avatar).toBe('retried_avatar_hash');
  });

  it('falls back to cached profile and backs off when Discord is temporarily unavailable', async () => {
    const userId = new Types.ObjectId();
    const staleUser = createUserFixture(userId, { profileSyncedAt: null });

    const discordClient = {
      isConfigured: vi.fn().mockReturnValue(true),
      fetchCurrentUser: vi
        .fn()
        .mockRejectedValue(new ServiceUnavailableException('Discord returned 503')),
      refreshAccessToken: vi.fn(),
    } as unknown as DiscordOAuthClient;

    const usersService = {
      findById: vi.fn().mockResolvedValue(staleUser),
      touchLastActive: vi.fn().mockResolvedValue(undefined),
      syncFromDiscord: vi.fn(),
    } as unknown as UsersService;

    const oauthService = {
      findDecryptedDiscordTokens: vi.fn().mockResolvedValue({
        accessToken: 'valid-access-token',
        refreshToken: 'valid-refresh-token',
        tokenType: 'Bearer',
        scopes: ['identify'],
        expiresAt: new Date(Date.now() + 60 * 60 * 1000),
      }),
    } as unknown as OAuthService;

    const sessionsService = {
      validateAndTouchSession: vi
        .fn()
        .mockResolvedValue(createSessionFixture(userId, staleUser.discordId)),
    } as unknown as SessionsService;

    const service = new AuthService(discordClient, usersService, oauthService, sessionsService);

    const first = await service.getAuthenticatedProfile('active-session-token', '127.0.0.1');
    expect(first.user.avatar).toBe('old_avatar_hash');
    expect(discordClient.refreshAccessToken).not.toHaveBeenCalled();

    const second = await service.getAuthenticatedProfile('active-session-token', '127.0.0.1');
    expect(second.user.avatar).toBe('old_avatar_hash');
    expect(discordClient.fetchCurrentUser).toHaveBeenCalledTimes(1);
  });

  it('deduplicates concurrent profile syncs for the same user', async () => {
    const userId = new Types.ObjectId();
    const staleUser = createUserFixture(userId, { profileSyncedAt: null });
    const freshUser = createUserFixture(userId, {
      avatar: 'dedup_avatar_hash',
      avatarUrl:
        'https://cdn.discordapp.com/avatars/175928847299117063/dedup_avatar_hash.png?size=128',
      profileSyncedAt: new Date(),
    });

    let resolveFetch!: (value: unknown) => void;
    const pendingFetch = new Promise((resolve) => {
      resolveFetch = resolve;
    });

    const discordClient = {
      isConfigured: vi.fn().mockReturnValue(true),
      fetchCurrentUser: vi.fn().mockReturnValue(pendingFetch),
    } as unknown as DiscordOAuthClient;

    const usersService = {
      findById: vi.fn().mockResolvedValue(staleUser),
      touchLastActive: vi.fn().mockResolvedValue(undefined),
      syncFromDiscord: vi.fn().mockResolvedValue(freshUser),
    } as unknown as UsersService;

    const oauthService = {
      findDecryptedDiscordTokens: vi.fn().mockResolvedValue({
        accessToken: 'valid-access-token',
        refreshToken: 'valid-refresh-token',
        tokenType: 'Bearer',
        scopes: ['identify'],
        expiresAt: new Date(Date.now() + 60 * 60 * 1000),
      }),
    } as unknown as OAuthService;

    const sessionsService = {
      validateAndTouchSession: vi
        .fn()
        .mockResolvedValue(createSessionFixture(userId, staleUser.discordId)),
    } as unknown as SessionsService;

    const service = new AuthService(discordClient, usersService, oauthService, sessionsService);

    const requestA = service.getAuthenticatedProfile('active-session-token', '127.0.0.1');
    const requestB = service.getAuthenticatedProfile('active-session-token', '127.0.0.1');

    await vi.waitFor(() => {
      expect(discordClient.fetchCurrentUser).toHaveBeenCalledTimes(1);
    });

    resolveFetch({
      id: staleUser.discordId,
      username: 'devon',
      global_name: 'Devon',
      discriminator: '0',
      avatar: 'dedup_avatar_hash',
    });

    const [resultA, resultB] = await Promise.all([requestA, requestB]);
    expect(resultA.user.avatar).toBe('dedup_avatar_hash');
    expect(resultB.user.avatar).toBe('dedup_avatar_hash');
    expect(discordClient.fetchCurrentUser).toHaveBeenCalledTimes(1);
  });

  it('updates preferredLanguage on the authenticated user record', async () => {
    const userId = new Types.ObjectId();
    const user = createUserFixture(userId, { profileSyncedAt: new Date() });

    const usersService = {
      findById: vi.fn().mockResolvedValue(user),
      touchLastActive: vi.fn().mockResolvedValue(undefined),
      updatePreferredLanguage: vi.fn().mockResolvedValue({ ...user, preferredLanguage: 'ar' }),
    } as unknown as UsersService;

    const sessionsService = {
      validateAndTouchSession: vi
        .fn()
        .mockResolvedValue(createSessionFixture(userId, user.discordId)),
    } as unknown as SessionsService;

    const service = new AuthService(
      {} as DiscordOAuthClient,
      usersService,
      {} as OAuthService,
      sessionsService,
    );

    const updated = await service.updatePreferredLanguage(
      'active-session-token',
      '127.0.0.1',
      'ar',
    );
    expect(updated).toEqual({ preferredLanguage: 'ar' });
    expect(usersService.updatePreferredLanguage).toHaveBeenCalledWith(userId, 'ar');
  });

  describe('session management', () => {
    const CHROME_WINDOWS =
      'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';

    function setup(overrides: Partial<Record<keyof SessionsService, unknown>> = {}) {
      const userId = new Types.ObjectId();
      const user = createUserFixture(userId, { profileSyncedAt: new Date() });
      const current = createSessionFixture(userId, user.discordId);
      const usersService = {
        findById: vi.fn().mockResolvedValue(user),
        touchLastActive: vi.fn().mockResolvedValue(undefined),
      } as unknown as UsersService;
      const sessionsService = {
        validateAndTouchSession: vi.fn().mockResolvedValue(current),
        ...overrides,
      } as unknown as SessionsService;
      const service = new AuthService(
        {} as DiscordOAuthClient,
        usersService,
        {} as OAuthService,
        sessionsService,
      );
      return { service, sessionsService, userId, current };
    }

    it('lists sessions with parsed devices and flags the current one', async () => {
      const userId = new Types.ObjectId();
      const other = {
        ...createSessionFixture(userId, '175928847299117063'),
        sessionId: 'session-uuid-2',
        ipAddress: '198.51.100.7',
        lastIpAddress: '198.51.100.8',
        userAgent: CHROME_WINDOWS,
      };
      const { service, current } = setup({
        listActiveSessionsForUser: vi
          .fn()
          .mockImplementation(() =>
            Promise.resolve([
              { ...current, ipAddress: null, lastIpAddress: null, userAgent: null },
              other,
            ]),
          ),
      });

      const result = await service.listSessions('token', '127.0.0.1');

      expect(result.currentSessionId).toBe('session-uuid-1');
      expect(result.sessions.map((session) => session.isCurrent)).toEqual([true, false]);
      expect(result.sessions[1]).toMatchObject({
        ipAddress: '198.51.100.7',
        lastIpAddress: '198.51.100.8',
        device: { browser: 'Chrome', browserVersion: '131', os: 'Windows', deviceType: 'desktop' },
      });
      expect(result.sessions[0]?.device.deviceType).toBe('unknown');
    });

    it('refuses to revoke the current session through the revoke endpoint', async () => {
      const revokeSessionForUser = vi.fn();
      const { service } = setup({ revokeSessionForUser });

      await expect(service.revokeSession('token', null, 'session-uuid-1')).rejects.toBeInstanceOf(
        BadRequestException,
      );
      expect(revokeSessionForUser).not.toHaveBeenCalled();
    });

    it('scopes revocation to the owner and reports missing sessions as not found', async () => {
      const revokeSessionForUser = vi
        .fn()
        .mockResolvedValueOnce({ sessionId: 'session-uuid-2' })
        .mockResolvedValueOnce(null);
      const { service, userId } = setup({ revokeSessionForUser });

      await expect(service.revokeSession('token', null, 'session-uuid-2')).resolves.toMatchObject({
        revokedCount: 1,
      });
      expect(revokeSessionForUser).toHaveBeenCalledWith(userId, 'session-uuid-2', expect.any(Date));
      await expect(service.revokeSession('token', null, 'session-uuid-3')).rejects.toBeInstanceOf(
        NotFoundException,
      );
    });

    it('revokes every other session while keeping the current one', async () => {
      const revokeOtherSessionsForUser = vi.fn().mockResolvedValue(2);
      const { service, userId } = setup({ revokeOtherSessionsForUser });

      const result = await service.revokeOtherSessions('token', null);

      expect(result.revokedCount).toBe(2);
      expect(revokeOtherSessionsForUser).toHaveBeenCalledWith(
        userId,
        'session-uuid-1',
        expect.any(Date),
      );
    });

    it('rejects session management without a valid session', async () => {
      const { service } = setup({ validateAndTouchSession: vi.fn().mockResolvedValue(null) });

      await expect(service.listSessions('token', null)).rejects.toBeInstanceOf(
        UnauthorizedException,
      );
      await expect(service.listSessions(undefined, null)).rejects.toBeInstanceOf(
        UnauthorizedException,
      );
    });
  });
});
