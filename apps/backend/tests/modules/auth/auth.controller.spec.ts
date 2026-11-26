import { HttpStatus, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Test } from '@nestjs/testing';
import type { FastifyReply, FastifyRequest } from 'fastify';
import { describe, expect, it, vi } from 'vitest';
import { AuthController } from '../../../src/modules/auth/auth.controller';
import { AuthService } from '../../../src/modules/auth/auth.service';

function createConfigValueMap() {
  const map: Record<string, unknown> = {
    NODE_ENV: 'test',
    FRONTEND_URL: 'http://localhost:3000',
    SESSION_COOKIE_NAME: 'du_session',
    SESSION_TTL_MS: 604_800_000,
  };

  return {
    get: (key: string) => map[key],
  };
}

function createReplyStub() {
  return {
    setCookie: vi.fn().mockReturnThis(),
    clearCookie: vi.fn().mockReturnThis(),
    redirect: vi.fn().mockReturnThis(),
  } as unknown as FastifyReply & {
    setCookie: ReturnType<typeof vi.fn>;
    clearCookie: ReturnType<typeof vi.fn>;
    redirect: ReturnType<typeof vi.fn>;
  };
}

describe('AuthController', () => {
  it('redirects to login error page if Discord OAuth is not configured', async () => {
    const authServiceMock = {
      isDiscordOAuthConfigured: vi.fn().mockReturnValue(false),
    };

    const moduleRef = await Test.createTestingModule({
      controllers: [AuthController],
      providers: [
        { provide: AuthService, useValue: authServiceMock },
        { provide: ConfigService, useValue: createConfigValueMap() },
      ],
    }).compile();

    const controller = moduleRef.get(AuthController);
    const reply = createReplyStub();

    controller.startDiscordLogin(reply);

    expect(reply.redirect).toHaveBeenCalledWith(
      'http://localhost:3000/login?error=oauth_not_configured',
      HttpStatus.FOUND,
    );
  });

  it('sets OAuth state cookie and redirects to Discord when configured', async () => {
    const authServiceMock = {
      isDiscordOAuthConfigured: vi.fn().mockReturnValue(true),
      createAuthorizationRequest: vi.fn().mockReturnValue({
        state: 'state-hex-token',
        authorizeUrl: 'https://discord.com/oauth2/authorize?client_id=123&state=state-hex-token',
      }),
    };

    const moduleRef = await Test.createTestingModule({
      controllers: [AuthController],
      providers: [
        { provide: AuthService, useValue: authServiceMock },
        { provide: ConfigService, useValue: createConfigValueMap() },
      ],
    }).compile();

    const controller = moduleRef.get(AuthController);
    const reply = createReplyStub();

    controller.startDiscordLogin(reply);

    expect(reply.setCookie).toHaveBeenCalledWith(
      'du_oauth_state',
      'state-hex-token',
      expect.objectContaining({ httpOnly: true, sameSite: 'lax', path: '/' }),
    );
    expect(reply.redirect).toHaveBeenCalledWith(
      'https://discord.com/oauth2/authorize?client_id=123&state=state-hex-token',
      HttpStatus.FOUND,
    );
  });

  it('sets HTTP-only session cookie and redirects to /dashboard on successful callback', async () => {
    const authServiceMock = {
      verifyOAuthState: vi.fn().mockReturnValue(true),
      completeDiscordCallback: vi.fn().mockResolvedValue({
        rawToken: 'new-session-token',
        auth: { authenticated: true },
      }),
    };

    const moduleRef = await Test.createTestingModule({
      controllers: [AuthController],
      providers: [
        { provide: AuthService, useValue: authServiceMock },
        { provide: ConfigService, useValue: createConfigValueMap() },
      ],
    }).compile();

    const controller = moduleRef.get(AuthController);
    const reply = createReplyStub();
    const request = {
      cookies: { du_oauth_state: 'expected-state' },
      ip: '127.0.0.1',
      headers: { 'user-agent': 'Vitest' },
    } as unknown as FastifyRequest;

    await controller.handleDiscordCallback(
      'valid-code',
      'expected-state',
      undefined,
      request,
      reply,
    );

    expect(reply.clearCookie).toHaveBeenCalledWith('du_oauth_state', expect.any(Object));
    expect(reply.setCookie).toHaveBeenCalledWith(
      'du_session',
      'new-session-token',
      expect.objectContaining({ httpOnly: true, sameSite: 'lax', path: '/' }),
    );
    expect(reply.redirect).toHaveBeenCalledWith(
      'http://localhost:3000/dashboard',
      HttpStatus.FOUND,
    );
  });

  it('clears stale session cookie on 401 from /auth/me and clears cookie on /auth/logout', async () => {
    const authServiceMock = {
      getAuthenticatedProfile: vi.fn().mockRejectedValue(new UnauthorizedException('Expired')),
      logout: vi.fn().mockResolvedValue({
        success: true,
        loggedOutAt: '2026-11-23T06:00:00.000Z',
      }),
    };

    const moduleRef = await Test.createTestingModule({
      controllers: [AuthController],
      providers: [
        { provide: AuthService, useValue: authServiceMock },
        { provide: ConfigService, useValue: createConfigValueMap() },
      ],
    }).compile();

    const controller = moduleRef.get(AuthController);
    const reply = createReplyStub();
    const request = {
      cookies: { du_session: 'stale-token' },
      ip: '127.0.0.1',
      headers: {},
    } as unknown as FastifyRequest;

    await expect(controller.getCurrentUser(request, reply)).rejects.toThrow(UnauthorizedException);
    expect(reply.clearCookie).toHaveBeenCalledWith('du_session', expect.any(Object));

    const logoutResult = await controller.logout(request, reply);
    expect(logoutResult.success).toBe(true);
    expect(authServiceMock.logout).toHaveBeenCalledWith('stale-token', '127.0.0.1');
  });

  it('records the real visitor IP instead of Cloudflare IP on Railway requests', async () => {
    const authServiceMock = {
      verifyOAuthState: vi.fn().mockReturnValue(true),
      completeDiscordCallback: vi.fn().mockResolvedValue({
        rawToken: 'new-session-token',
        auth: { authenticated: true },
      }),
      getAuthenticatedProfile: vi.fn().mockResolvedValue({ authenticated: true }),
      logout: vi.fn().mockResolvedValue({
        success: true,
        loggedOutAt: '2026-11-24T19:00:00.000Z',
      }),
    };

    const moduleRef = await Test.createTestingModule({
      controllers: [AuthController],
      providers: [
        { provide: AuthService, useValue: authServiceMock },
        { provide: ConfigService, useValue: createConfigValueMap() },
      ],
    }).compile();

    const controller = moduleRef.get(AuthController);
    const reply = createReplyStub();
    const railwayCloudflareRequest = {
      cookies: {
        du_oauth_state: 'expected-state',
        du_session: 'active-token',
      },
      ip: '172.70.114.88',
      headers: {
        'user-agent': 'Vitest',
        'x-forwarded-for': '172.70.114.88',
        'x-real-ip': '172.70.114.88',
        'cf-connecting-ip': '203.0.113.55',
      },
    } as unknown as FastifyRequest;

    await controller.handleDiscordCallback(
      'valid-code',
      'expected-state',
      undefined,
      railwayCloudflareRequest,
      reply,
    );
    await controller.getCurrentUser(railwayCloudflareRequest, reply);
    await controller.logout(railwayCloudflareRequest, reply);

    expect(authServiceMock.completeDiscordCallback).toHaveBeenCalledWith('valid-code', {
      ipAddress: '203.0.113.55',
      userAgent: 'Vitest',
    });
    expect(authServiceMock.getAuthenticatedProfile).toHaveBeenCalledWith(
      'active-token',
      '203.0.113.55',
    );
    expect(authServiceMock.logout).toHaveBeenCalledWith('active-token', '203.0.113.55');
  });

  it('forwards forceRefresh when /auth/me is called with refresh=true or refresh=1', async () => {
    const authServiceMock = {
      getAuthenticatedProfile: vi.fn().mockResolvedValue({ authenticated: true }),
    };

    const moduleRef = await Test.createTestingModule({
      controllers: [AuthController],
      providers: [
        { provide: AuthService, useValue: authServiceMock },
        { provide: ConfigService, useValue: createConfigValueMap() },
      ],
    }).compile();

    const controller = moduleRef.get(AuthController);
    const reply = createReplyStub();
    const request = {
      cookies: { du_session: 'active-token' },
      ip: '127.0.0.1',
      headers: {},
    } as unknown as FastifyRequest;

    await controller.getCurrentUser(request, reply, 'true');
    await controller.getCurrentUser(request, reply, '1');
    await controller.getCurrentUser(request, reply, 'false');

    expect(authServiceMock.getAuthenticatedProfile).toHaveBeenNthCalledWith(
      1,
      'active-token',
      '127.0.0.1',
      { forceRefresh: true },
    );
    expect(authServiceMock.getAuthenticatedProfile).toHaveBeenNthCalledWith(
      2,
      'active-token',
      '127.0.0.1',
      { forceRefresh: true },
    );
    expect(authServiceMock.getAuthenticatedProfile).toHaveBeenNthCalledWith(
      3,
      'active-token',
      '127.0.0.1',
    );
  });

  it('persists preferred language via PATCH /auth/language and redirects Arabic users to /ar/dashboard', async () => {
    const authServiceMock = {
      verifyOAuthState: vi.fn().mockReturnValue(true),
      completeDiscordCallback: vi.fn().mockResolvedValue({
        rawToken: 'new-session-token',
        auth: {
          authenticated: true,
          user: { preferredLanguage: 'ar' },
        },
      }),
      updatePreferredLanguage: vi.fn().mockResolvedValue({ preferredLanguage: 'ar' }),
    };

    const moduleRef = await Test.createTestingModule({
      controllers: [AuthController],
      providers: [
        { provide: AuthService, useValue: authServiceMock },
        { provide: ConfigService, useValue: createConfigValueMap() },
      ],
    }).compile();

    const controller = moduleRef.get(AuthController);
    const reply = createReplyStub();
    const request = {
      cookies: { du_oauth_state: 'expected-state', du_session: 'active-token' },
      ip: '127.0.0.1',
      headers: { 'user-agent': 'Vitest' },
    } as unknown as FastifyRequest;

    const updated = await controller.updateLanguagePreference({ language: 'ar' }, request, reply);
    expect(updated).toEqual({ preferredLanguage: 'ar' });
    expect(authServiceMock.updatePreferredLanguage).toHaveBeenCalledWith(
      'active-token',
      '127.0.0.1',
      'ar',
    );

    await controller.handleDiscordCallback(
      'valid-code',
      'expected-state',
      undefined,
      request,
      reply,
    );
    expect(reply.redirect).toHaveBeenCalledWith(
      'http://localhost:3000/ar/dashboard',
      HttpStatus.FOUND,
    );
  });

  it('clears the session cookie when listing sessions with a stale cookie', async () => {
    const authServiceMock = {
      listSessions: vi.fn().mockRejectedValue(new UnauthorizedException('Session is invalid')),
    };

    const moduleRef = await Test.createTestingModule({
      controllers: [AuthController],
      providers: [
        { provide: AuthService, useValue: authServiceMock },
        { provide: ConfigService, useValue: createConfigValueMap() },
      ],
    }).compile();

    const controller = moduleRef.get(AuthController);
    const reply = createReplyStub();
    const request = {
      cookies: { du_session: 'stale-token' },
      headers: {},
      ip: '127.0.0.1',
      socket: { remoteAddress: '127.0.0.1' },
    } as unknown as FastifyRequest;

    await expect(controller.listSessions(request, reply)).rejects.toBeInstanceOf(
      UnauthorizedException,
    );
    expect(authServiceMock.listSessions).toHaveBeenCalledWith('stale-token', expect.anything());
    expect(reply.clearCookie).toHaveBeenCalledWith('du_session', expect.any(Object));
  });

  it('passes the session ID through when revoking another session', async () => {
    const authServiceMock = {
      revokeSession: vi
        .fn()
        .mockResolvedValue({ revokedCount: 1, revokedAt: '2026-11-27T00:00:00.000Z' }),
    };

    const moduleRef = await Test.createTestingModule({
      controllers: [AuthController],
      providers: [
        { provide: AuthService, useValue: authServiceMock },
        { provide: ConfigService, useValue: createConfigValueMap() },
      ],
    }).compile();

    const controller = moduleRef.get(AuthController);
    const reply = createReplyStub();
    const request = {
      cookies: { du_session: 'token' },
      headers: {},
      ip: '127.0.0.1',
      socket: { remoteAddress: '127.0.0.1' },
    } as unknown as FastifyRequest;
    const sessionId = '3f2b8c1e-7d4a-4c9b-9a2e-1b5d6f7a8c9d';

    const result = await controller.revokeSession(sessionId, request, reply);

    expect(result.revokedCount).toBe(1);
    expect(authServiceMock.revokeSession).toHaveBeenCalledWith(
      'token',
      expect.anything(),
      sessionId,
    );
    expect(reply.clearCookie).not.toHaveBeenCalled();
  });
});
