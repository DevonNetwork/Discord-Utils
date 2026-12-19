import {
  Logger,
  ServiceUnavailableException,
  type CallHandler,
  type ExecutionContext,
} from '@nestjs/common';
import type { ConfigService } from '@nestjs/config';
import { lastValueFrom, throwError } from 'rxjs';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { LoggingInterceptor } from '../../../src/common/interceptors/logging.interceptor';
import type { AppEnv } from '../../../src/config/env.validation';

function createHttpContext(
  overrides: {
    method?: string;
    url?: string;
    id?: string;
    query?: Record<string, unknown>;
    body?: unknown;
  } = {},
): ExecutionContext {
  const request = {
    method: overrides.method ?? 'POST',
    url: overrides.url ?? '/api/v1/quests/123/complete',
    id: overrides.id ?? 'req-1',
    params: {},
    query: overrides.query ?? {},
    body: overrides.body,
  };
  const reply = { statusCode: 200 };

  return {
    getType: () => 'http',
    switchToHttp: () => ({
      getRequest: () => request,
      getResponse: () => reply,
    }),
  } as unknown as ExecutionContext;
}

describe('LoggingInterceptor', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('includes HTTP status code and error message when a request fails', async () => {
    const warnSpy = vi.spyOn(Logger.prototype, 'warn').mockImplementation(() => undefined);
    const interceptor = new LoggingInterceptor();
    const next: CallHandler = {
      handle: () =>
        throwError(
          () =>
            new ServiceUnavailableException(
              'Could not enroll in the quest: Discord rate-limited the request.',
            ),
        ),
    };

    await expect(lastValueFrom(interceptor.intercept(createHttpContext(), next))).rejects.toThrow();

    expect(warnSpy).toHaveBeenCalledWith(
      expect.stringContaining('POST /api/v1/quests/123/complete 503 FAILED'),
    );
    expect(warnSpy).toHaveBeenCalledWith(
      expect.stringContaining('Could not enroll in the quest: Discord rate-limited the request.'),
    );
  });

  it('logs sanitized request and failure details when LOG_MODE=dev', async () => {
    const debugSpy = vi.spyOn(Logger.prototype, 'debug').mockImplementation(() => undefined);
    vi.spyOn(Logger.prototype, 'warn').mockImplementation(() => undefined);
    const devConfig = { get: () => 'dev' } as unknown as ConfigService<AppEnv, true>;
    const interceptor = new LoggingInterceptor(devConfig);
    const next: CallHandler = {
      handle: () => throwError(() => new ServiceUnavailableException('Rate limited')),
    };

    const ctx = createHttpContext({
      query: { accountId: 'acc-1' },
      body: { token: 'secret-user-token', questId: '123' },
    });

    await expect(lastValueFrom(interceptor.intercept(ctx, next))).rejects.toThrow();

    const debugMessages = debugSpy.mock.calls.map((call) => String(call[0]));
    expect(debugMessages.some((msg) => msg.includes('[REDACTED]'))).toBe(true);
    expect(debugMessages.some((msg) => msg.includes('secret-user-token'))).toBe(false);
    expect(debugMessages.some((msg) => msg.includes('failure details:'))).toBe(true);
  });

  it('never logs request bodies for /accounts/login-session routes even in LOG_MODE=dev', async () => {
    const debugSpy = vi.spyOn(Logger.prototype, 'debug').mockImplementation(() => undefined);
    vi.spyOn(Logger.prototype, 'warn').mockImplementation(() => undefined);
    const devConfig = { get: () => 'dev' } as unknown as ConfigService<AppEnv, true>;
    const interceptor = new LoggingInterceptor(devConfig);
    const next: CallHandler = {
      handle: () => throwError(() => new ServiceUnavailableException('Browser unavailable')),
    };

    const ctx = createHttpContext({
      url: '/api/v1/accounts/login-session',
      body: { email: 'private@example.com', password: 'do-not-log-password', text: '654321' },
    });

    await expect(lastValueFrom(interceptor.intercept(ctx, next))).rejects.toThrow();

    const debugMessages = debugSpy.mock.calls.map((call) => String(call[0])).join('\n');
    expect(debugMessages).not.toContain('private@example.com');
    expect(debugMessages).not.toContain('do-not-log-password');
    expect(debugMessages).not.toContain('654321');
  });
});
