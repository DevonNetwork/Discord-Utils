import { afterEach, beforeEach, describe, expect, it, vi, type Mock } from 'vitest';
import {
  ApiClientError,
  fetchAccountSessions,
  revokeAccountSession,
  revokeOtherAccountSessions,
} from '@/lib/api-client';

const SESSION = {
  sessionId: '3f2b8c1e-7d4a-4c9b-9a2e-1b5d6f7a8c9d',
  isCurrent: true,
  ipAddress: '203.0.113.5',
  lastIpAddress: '203.0.113.9',
  userAgent: 'Mozilla/5.0',
  device: { browser: 'Chrome', browserVersion: '131', os: 'Windows', deviceType: 'desktop' },
  firstLoginAt: '2026-11-20T10:00:00.000Z',
  lastActiveAt: '2026-11-27T09:00:00.000Z',
  expiresAt: '2026-12-04T10:00:00.000Z',
};

describe('session management API client', () => {
  let fetchMock: Mock<typeof fetch>;

  beforeEach(() => {
    fetchMock = vi.fn<typeof fetch>();
    vi.stubGlobal('fetch', fetchMock);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('loads and validates open sessions with the session cookie', async () => {
    fetchMock.mockResolvedValue(
      Response.json({ currentSessionId: SESSION.sessionId, sessions: [SESSION] }),
    );

    const result = await fetchAccountSessions();

    const [url, init] = fetchMock.mock.calls[0] ?? [];
    expect(String(url)).toMatch(/\/auth\/sessions$/);
    expect(init?.credentials).toBe('include');
    expect(init?.cache).toBe('no-store');
    expect(result.sessions[0]?.device.browser).toBe('Chrome');
  });

  it('rejects malformed session payloads', async () => {
    fetchMock.mockResolvedValue(Response.json({ sessions: 'nope' }));

    await expect(fetchAccountSessions()).rejects.toThrow();
  });

  it('sends DELETE with an encoded session ID when revoking one session', async () => {
    fetchMock.mockResolvedValue(
      Response.json({ revokedCount: 1, revokedAt: '2026-11-27T09:00:00.000Z' }),
    );

    await revokeAccountSession('a/b');

    const [url, init] = fetchMock.mock.calls[0] ?? [];
    expect(String(url)).toMatch(/\/auth\/sessions\/a%2Fb$/);
    expect(init?.method).toBe('DELETE');
  });

  it('surfaces backend error messages as ApiClientError', async () => {
    fetchMock.mockResolvedValue(
      Response.json(
        {
          statusCode: 404,
          error: 'Not Found',
          message: 'That session was not found or has already ended.',
          path: '/api/v1/auth/sessions/x',
          timestamp: '2026-11-27T09:00:00.000Z',
        },
        { status: 404 },
      ),
    );

    const error = await revokeAccountSession(SESSION.sessionId).catch((caught: unknown) => caught);
    expect(error).toBeInstanceOf(ApiClientError);
    expect((error as ApiClientError).status).toBe(404);
    expect((error as ApiClientError).message).toBe(
      'That session was not found or has already ended.',
    );
  });

  it('posts to revoke-others and returns the revoked count', async () => {
    fetchMock.mockResolvedValue(
      Response.json({ revokedCount: 4, revokedAt: '2026-11-27T09:00:00.000Z' }),
    );

    const result = await revokeOtherAccountSessions();

    const [url, init] = fetchMock.mock.calls[0] ?? [];
    expect(String(url)).toMatch(/\/auth\/sessions\/revoke-others$/);
    expect(init?.method).toBe('POST');
    expect(result.revokedCount).toBe(4);
  });
});
