import { describe, expect, it } from 'vitest';
import {
  accountLevelBadgeSrc,
  getAccountLevelProgress,
  getFireStrength,
} from '@/lib/account-level';

describe('account-level', () => {
  it('starts at level 1 with nothing completed', () => {
    expect(getAccountLevelProgress(0)).toMatchObject({
      level: 1,
      nextThreshold: 3,
      progress: 0,
      remaining: 3,
    });
  });

  it('levels up exactly at each threshold', () => {
    expect(getAccountLevelProgress(2).level).toBe(1);
    expect(getAccountLevelProgress(3).level).toBe(2);
    expect(getAccountLevelProgress(8).level).toBe(3);
    expect(getAccountLevelProgress(15).level).toBe(4);
    expect(getAccountLevelProgress(25).level).toBe(5);
    expect(getAccountLevelProgress(40).level).toBe(6);
  });

  it('reports progress toward the next level', () => {
    expect(getAccountLevelProgress(5)).toMatchObject({
      level: 2,
      currentThreshold: 3,
      nextThreshold: 8,
      progress: 0.4,
      remaining: 3,
    });
  });

  it('caps at level 6 with full progress', () => {
    expect(getAccountLevelProgress(500)).toMatchObject({
      level: 6,
      nextThreshold: null,
      progress: 1,
      remaining: 0,
    });
  });

  it('treats negative and fractional counts safely', () => {
    expect(getAccountLevelProgress(-4).level).toBe(1);
    expect(getAccountLevelProgress(2.9).completed).toBe(2);
  });

  it('starts as an empty void and grows with every completed Quest', () => {
    const strengths = [0, 1, 2, 3, 8, 20, 40].map((count) =>
      getFireStrength(getAccountLevelProgress(count)),
    );
    expect(strengths[0]?.heat).toBe(0);
    expect(strengths[0]?.height).toBeLessThan(0.05);
    for (let i = 1; i < strengths.length; i += 1) {
      expect(strengths[i]?.height).toBeGreaterThan(strengths[i - 1]?.height ?? 0);
      expect(strengths[i]?.intensity).toBeGreaterThan(strengths[i - 1]?.intensity ?? 0);
    }
    expect(strengths.at(-1)).toMatchObject({ heat: 1, height: 0.8, intensity: 1 });
  });

  it('builds the badge path', () => {
    expect(accountLevelBadgeSrc(3)).toBe('/badges/level-3.webp');
  });
});
