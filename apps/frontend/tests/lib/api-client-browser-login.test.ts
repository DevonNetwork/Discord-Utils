import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  ApiClientError,
  cancelAccountBrowserLoginSession,
  fetchAccountBrowserLoginSession,
  sendAccountBrowserLoginInput,
  startAccountBrowserLogin,
} from '@/lib/api-client';

const SAMPLE_SESSION = {
  sessionId: 'sess-abc',
  status: 'challenge' as const,
  challengeKind: 'captcha' as const,
  viewport: { width: 520, height: 680 },
  expiresAt: '2026-12-19T18:00:00.000Z',
  errorCode: null,
  errorMessage: null,
  accountResult: null,
  frameDataUrl: 'data:image/jpeg;base64,/9j/4AAQ',
};

describe('browser-login API client wrappers', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('starts a browser login session and validates the Zod response', async () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockResolvedValue(
      new Response(JSON.stringify(SAMPLE_SESSION), {
        status: 201,
        headers: { 'Content-Type': 'application/json' },
      }),
    );

    const result = await startAccountBrowserLogin({
      email: '  user@example.com  ',
      password: 'secret-password',
    });

    expect(result).toEqual(SAMPLE_SESSION);
    expect(fetchSpy).toHaveBeenCalledWith(
      expect.stringMatching(/\/accounts\/login-session$/),
      expect.objectContaining({
        method: 'POST',
        credentials: 'include',
        cache: 'no-store',
        body: JSON.stringify({ email: 'user@example.com', password: 'secret-password' }),
      }),
    );
  });

  it('polls session status with optional includeFrame query flag', async () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockResolvedValue(
      new Response(JSON.stringify(SAMPLE_SESSION), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      }),
    );

    const result = await fetchAccountBrowserLoginSession('sess-abc', { includeFrame: true });

    expect(result.sessionId).toBe('sess-abc');
    expect(fetchSpy).toHaveBeenCalledWith(
      expect.stringMatching(/\/accounts\/login-session\/sess-abc\?includeFrame=true$/),
      expect.objectContaining({ method: 'GET', credentials: 'include' }),
    );
  });

  it('forwards interactive actions and surfaces ApiClientError on failure', async () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
      new Response(JSON.stringify(SAMPLE_SESSION), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      }),
    );

    await sendAccountBrowserLoginInput('sess-abc', {
      type: 'click',
      x: 120,
      y: 240,
    });

    expect(fetchSpy).toHaveBeenCalledWith(
      expect.stringMatching(/\/accounts\/login-session\/sess-abc\/input$/),
      expect.objectContaining({
        method: 'POST',
        credentials: 'include',
        body: JSON.stringify({ type: 'click', x: 120, y: 240, button: 'left' }),
      }),
    );

    fetchSpy.mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          statusCode: 503,
          error: 'Service Unavailable',
          message: 'Embedded login browser is not ready.',
          timestamp: '2026-12-19T18:00:00.000Z',
          path: '/api/v1/accounts/login-session',
        }),
        { status: 503, headers: { 'Content-Type': 'application/json' } },
      ),
    );

    await expect(
      startAccountBrowserLogin({ email: 'user@example.com', password: 'secret' }),
    ).rejects.toThrowError(ApiClientError);
  });

  it('cancels an active browser login session with keepalive support', async () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockResolvedValue(
      new Response(JSON.stringify({ cancelled: true }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      }),
    );

    const result = await cancelAccountBrowserLoginSession('sess-abc', { keepalive: true });
    expect(result).toEqual({ cancelled: true });
    expect(fetchSpy).toHaveBeenCalledWith(
      expect.stringMatching(/\/accounts\/login-session\/sess-abc$/),
      expect.objectContaining({
        method: 'DELETE',
        keepalive: true,
        credentials: 'include',
      }),
    );
  });
});
