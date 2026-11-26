import { describe, expect, it } from 'vitest';
import {
  AccountSessionsResponseSchema,
  parseUserAgent,
  RevokeSessionsResponseSchema,
} from './sessions';

const UA = {
  chromeWindows:
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
  edgeWindows:
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36 Edg/131.0.2903.70',
  firefoxLinux: 'Mozilla/5.0 (X11; Linux x86_64; rv:133.0) Gecko/20100101 Firefox/133.0',
  safariMac:
    'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Safari/605.1.15',
  safariIphone:
    'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1',
  chromeIpad:
    'Mozilla/5.0 (iPad; CPU OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/131.0.6778.73 Mobile/15E148 Safari/604.1',
  chromeAndroidPhone:
    'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36',
  samsungAndroidTablet:
    'Mozilla/5.0 (Linux; Android 13; SM-X710) AppleWebKit/537.36 (KHTML, like Gecko) SamsungBrowser/26.0 Chrome/122.0.0.0 Safari/537.36',
  operaMac:
    'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Safari/537.36 OPR/115.0.0.0',
  discordDesktop:
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) discord/1.0.9175 Chrome/128.0.6613.186 Electron/32.2.7 Safari/537.36',
  chromeOs:
    'Mozilla/5.0 (X11; CrOS x86_64 14541.0.0) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
};

describe('parseUserAgent', () => {
  it.each([
    ['chromeWindows', 'Chrome', '131', 'Windows', 'desktop'],
    ['edgeWindows', 'Edge', '131', 'Windows', 'desktop'],
    ['firefoxLinux', 'Firefox', '133', 'Linux', 'desktop'],
    ['safariMac', 'Safari', '18', 'macOS', 'desktop'],
    ['safariIphone', 'Safari', '18', 'iOS', 'mobile'],
    ['chromeIpad', 'Chrome', '131', 'iPadOS', 'tablet'],
    ['chromeAndroidPhone', 'Chrome', '131', 'Android', 'mobile'],
    ['samsungAndroidTablet', 'Samsung Internet', '26', 'Android', 'tablet'],
    ['operaMac', 'Opera', '115', 'macOS', 'desktop'],
    ['discordDesktop', 'Discord', '1', 'Windows', 'desktop'],
    ['chromeOs', 'Chrome', '131', 'ChromeOS', 'desktop'],
  ] as const)('parses %s', (key, browser, browserVersion, os, deviceType) => {
    expect(parseUserAgent(UA[key])).toEqual({ browser, browserVersion, os, deviceType });
  });

  it('returns an unknown device for empty or missing input', () => {
    const unknown = { browser: null, browserVersion: null, os: null, deviceType: 'unknown' };
    expect(parseUserAgent(null)).toEqual(unknown);
    expect(parseUserAgent(undefined)).toEqual(unknown);
    expect(parseUserAgent('   ')).toEqual(unknown);
  });

  it('keeps unrecognized parts null instead of guessing', () => {
    expect(parseUserAgent('curl/8.5.0')).toEqual({
      browser: null,
      browserVersion: null,
      os: null,
      deviceType: 'unknown',
    });
  });
});

describe('session response schemas', () => {
  it('accepts a sessions list with nullable network and device fields', () => {
    const parsed = AccountSessionsResponseSchema.parse({
      currentSessionId: 'a',
      sessions: [
        {
          sessionId: 'a',
          isCurrent: true,
          ipAddress: null,
          lastIpAddress: '203.0.113.5',
          userAgent: null,
          device: { browser: null, browserVersion: null, os: null, deviceType: 'unknown' },
          firstLoginAt: '2026-11-01T00:00:00.000Z',
          lastActiveAt: '2026-11-27T00:00:00.000Z',
          expiresAt: '2026-12-04T00:00:00.000Z',
        },
      ],
    });
    expect(parsed.sessions).toHaveLength(1);
  });

  it('rejects unknown device types and negative revoke counts', () => {
    expect(() =>
      AccountSessionsResponseSchema.parse({
        currentSessionId: 'a',
        sessions: [
          {
            sessionId: 'a',
            isCurrent: true,
            ipAddress: null,
            lastIpAddress: null,
            userAgent: null,
            device: { browser: null, browserVersion: null, os: null, deviceType: 'watch' },
            firstLoginAt: '',
            lastActiveAt: '',
            expiresAt: '',
          },
        ],
      }),
    ).toThrow();
    expect(() => RevokeSessionsResponseSchema.parse({ revokedCount: -1, revokedAt: '' })).toThrow();
  });
});
