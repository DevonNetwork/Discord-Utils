import type { ConfigService } from '@nestjs/config';
import { describe, expect, it } from 'vitest';
import {
  extractDiscordDebugHeaders,
  formatLogPayload,
  isDevLogMode,
  sanitizeForLog,
} from '../../../src/common/logging/log-utils';
import type { AppEnv } from '../../../src/config/env.validation';

describe('log-utils', () => {
  it('detects dev log mode from ConfigService', () => {
    const devConfig = { get: () => 'dev' } as unknown as ConfigService<AppEnv, true>;
    const normalConfig = { get: () => 'normal' } as unknown as ConfigService<AppEnv, true>;

    expect(isDevLogMode(devConfig)).toBe(true);
    expect(isDevLogMode(normalConfig)).toBe(false);
    expect(isDevLogMode(undefined)).toBe(false);
  });

  it('redacts sensitive keys recursively while preserving non-sensitive fields', () => {
    const sanitized = sanitizeForLog({
      questId: '123',
      token: 'super-secret-token',
      authCode: 'oauth-secret-code',
      proxyTicket: 'ticket-secret',
      nested: {
        authorization: 'Bearer abc',
        access_token: 'xyz',
        retryAfter: 5,
      },
    });

    expect(sanitized).toEqual({
      questId: '123',
      token: '[REDACTED]',
      authCode: '[REDACTED]',
      proxyTicket: '[REDACTED]',
      nested: {
        authorization: '[REDACTED]',
        access_token: '[REDACTED]',
        retryAfter: 5,
      },
    });
  });

  it('extracts Discord rate-limit and proxy debug headers', () => {
    const headers = new Headers({
      'retry-after': '12.5',
      'x-ratelimit-bucket': 'bucket-1',
      'x-ratelimit-remaining': '0',
      'x-custom-ignored': 'skip',
    });

    expect(extractDiscordDebugHeaders(headers)).toEqual({
      'retry-after': '12.5',
      'x-ratelimit-remaining': '0',
      'x-ratelimit-bucket': 'bucket-1',
    });
  });

  it('formats sanitized payloads as single-line JSON', () => {
    expect(formatLogPayload({ ok: true, token: 'secret' })).toBe(
      '{"ok":true,"token":"[REDACTED]"}',
    );
  });

  it('redacts email, password, MFA codes, and login frame data', () => {
    const sanitized = sanitizeForLog({
      email: 'user@example.com',
      password: 'my-secret-password',
      mfaCode: '123456',
      frameDataUrl: 'data:image/jpeg;base64,abc',
    });

    expect(sanitized).toEqual({
      email: '[REDACTED]',
      password: '[REDACTED]',
      mfaCode: '[REDACTED]',
      frameDataUrl: '[REDACTED]',
    });
  });
});
