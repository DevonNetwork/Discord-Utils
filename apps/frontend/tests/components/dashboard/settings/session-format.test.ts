import type { AccountSession } from '@discord-utils/shared';
import { describe, expect, it } from 'vitest';
import {
  ACTIVE_NOW_WINDOW_MS,
  formatSessionDeviceName,
  isSessionActiveNow,
  sortSessionsForDisplay,
} from '@/components/dashboard/settings/session-format';

const labels = {
  deviceOn: (browser: string, os: string) => `${browser} on ${os}`,
  unknownDevice: 'Unknown device',
};

function session(overrides: Partial<AccountSession>): AccountSession {
  return {
    sessionId: 'id',
    isCurrent: false,
    ipAddress: null,
    lastIpAddress: null,
    userAgent: null,
    device: { browser: null, browserVersion: null, os: null, deviceType: 'unknown' },
    firstLoginAt: '2026-11-20T00:00:00.000Z',
    lastActiveAt: '2026-11-20T00:00:00.000Z',
    expiresAt: '2026-11-27T00:00:00.000Z',
    ...overrides,
  };
}

describe('formatSessionDeviceName', () => {
  it('combines browser, version, and OS', () => {
    expect(
      formatSessionDeviceName(
        { browser: 'Chrome', browserVersion: '131', os: 'Windows', deviceType: 'desktop' },
        labels,
      ),
    ).toBe('Chrome 131 on Windows');
  });

  it('falls back to whichever part is known', () => {
    expect(
      formatSessionDeviceName(
        { browser: 'Firefox', browserVersion: null, os: null, deviceType: 'unknown' },
        labels,
      ),
    ).toBe('Firefox');
    expect(
      formatSessionDeviceName(
        { browser: null, browserVersion: null, os: 'Android', deviceType: 'mobile' },
        labels,
      ),
    ).toBe('Android');
  });

  it('uses the unknown label when nothing was parsed', () => {
    expect(
      formatSessionDeviceName(
        { browser: null, browserVersion: null, os: null, deviceType: 'unknown' },
        labels,
      ),
    ).toBe('Unknown device');
  });
});

describe('isSessionActiveNow', () => {
  const now = Date.parse('2026-11-27T12:00:00.000Z');

  it('is true inside the active window and false at its boundary', () => {
    expect(isSessionActiveNow(new Date(now - 1_000).toISOString(), now)).toBe(true);
    expect(isSessionActiveNow(new Date(now - ACTIVE_NOW_WINDOW_MS).toISOString(), now)).toBe(false);
  });

  it('is false for unparseable timestamps', () => {
    expect(isSessionActiveNow('not-a-date', now)).toBe(false);
  });
});

describe('sortSessionsForDisplay', () => {
  it('puts the current session first, then newest activity', () => {
    const sorted = sortSessionsForDisplay([
      session({ sessionId: 'old', lastActiveAt: '2026-11-01T00:00:00.000Z' }),
      session({ sessionId: 'current', isCurrent: true, lastActiveAt: '2026-10-01T00:00:00.000Z' }),
      session({ sessionId: 'new', lastActiveAt: '2026-11-26T00:00:00.000Z' }),
    ]);
    expect(sorted.map((item) => item.sessionId)).toEqual(['current', 'new', 'old']);
  });

  it('does not mutate the input', () => {
    const input = [session({ sessionId: 'a' }), session({ sessionId: 'b', isCurrent: true })];
    sortSessionsForDisplay(input);
    expect(input.map((item) => item.sessionId)).toEqual(['a', 'b']);
  });
});
