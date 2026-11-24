import { describe, expect, it } from 'vitest';
import {
  clampSidebarWidth,
  parseStoredSidebarWidth,
  SIDEBAR_DEFAULT_WIDTH,
  SIDEBAR_MAX_WIDTH,
  SIDEBAR_MIN_WIDTH,
} from '@/components/dashboard/sidebar-layout';

describe('sidebar-layout helpers', () => {
  it('clamps widths into the allowed min/max range and rounds decimals', () => {
    expect(clampSidebarWidth(120)).toBe(SIDEBAR_MIN_WIDTH);
    expect(clampSidebarWidth(900)).toBe(SIDEBAR_MAX_WIDTH);
    expect(clampSidebarWidth(312.6)).toBe(313);
    expect(clampSidebarWidth(SIDEBAR_MIN_WIDTH)).toBe(SIDEBAR_MIN_WIDTH);
    expect(clampSidebarWidth(SIDEBAR_MAX_WIDTH)).toBe(SIDEBAR_MAX_WIDTH);
  });

  it('falls back to default width for non-finite numbers', () => {
    expect(clampSidebarWidth(Number.NaN)).toBe(SIDEBAR_DEFAULT_WIDTH);
    expect(clampSidebarWidth(Number.POSITIVE_INFINITY)).toBe(SIDEBAR_DEFAULT_WIDTH);
    expect(clampSidebarWidth(Number.NEGATIVE_INFINITY)).toBe(SIDEBAR_DEFAULT_WIDTH);
  });

  it('parses stored width strings safely with clamping and fallbacks', () => {
    expect(parseStoredSidebarWidth(null)).toBe(SIDEBAR_DEFAULT_WIDTH);
    expect(parseStoredSidebarWidth('')).toBe(SIDEBAR_DEFAULT_WIDTH);
    expect(parseStoredSidebarWidth('   ')).toBe(SIDEBAR_DEFAULT_WIDTH);
    expect(parseStoredSidebarWidth('not-a-number')).toBe(SIDEBAR_DEFAULT_WIDTH);
    expect(parseStoredSidebarWidth('100')).toBe(SIDEBAR_MIN_WIDTH);
    expect(parseStoredSidebarWidth('520')).toBe(SIDEBAR_MAX_WIDTH);
    expect(parseStoredSidebarWidth('348')).toBe(348);
  });
});
