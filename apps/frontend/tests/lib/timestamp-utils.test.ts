import { describe, expect, it } from 'vitest';
import {
  buildDiscordTimestampFormats,
  formatRelativeTimestamp,
  formatUtcTimestamp,
  toLocalDateTimeInputValue,
} from '@/lib/timestamp-utils';

describe('timestamp-utils', () => {
  it('generates all seven official Discord timestamp formats', () => {
    const target = new Date('2026-11-23T15:30:00.000Z');
    const reference = new Date('2026-11-23T13:30:00.000Z');
    const formats = buildDiscordTimestampFormats(target, reference, 'UTC');

    expect(formats).toHaveLength(7);
    expect(formats.map((item) => item.style)).toEqual(['t', 'T', 'd', 'D', 'f', 'F', 'R']);

    const unixSeconds = Math.floor(target.getTime() / 1000);
    expect(formats[0]?.tag).toBe(`<t:${unixSeconds}:t>`);
    expect(formats[6]?.tag).toBe(`<t:${unixSeconds}:R>`);
    expect(formats[6]?.preview).toBe('in 2 hours');
  });

  it('formats relative past and future timestamps accurately', () => {
    const now = Date.UTC(2026, 10, 23, 12, 0, 0);
    expect(formatRelativeTimestamp(now + 120_000, now)).toBe('in 2 minutes');
    expect(formatRelativeTimestamp(now - 86_400_000, now)).toBe('yesterday');
  });

  it('formats local datetime-local input strings with zero-padded fields', () => {
    const sample = new Date(2026, 0, 5, 8, 7);
    expect(toLocalDateTimeInputValue(sample)).toBe('2026-01-05T08:07');
  });

  it('handles valid and invalid ISO timestamps gracefully in formatUtcTimestamp', () => {
    expect(formatUtcTimestamp('2026-11-23T15:30:00.000Z')).toContain('2026');
    expect(formatUtcTimestamp('not-a-date')).toBe('not-a-date');
  });
});
