import { describe, expect, it } from 'vitest';
import { BOOST_TENURE_TIERS, NITRO_TENURE_TIERS, resolveBadgeProgress } from '@/lib/discord-badges';

describe('resolveBadgeProgress', () => {
  it('returns no current badge before the first Nitro threshold', () => {
    const progress = resolveBadgeProgress(0, NITRO_TENURE_TIERS);
    expect(progress.current).toBeNull();
    expect(progress.next?.months).toBe(1);
    expect(progress.monthsRemaining).toBe(1);
    expect(progress.progress).toBe(0);
  });

  it('tracks months remaining until the next Nitro badge', () => {
    const progress = resolveBadgeProgress(8, NITRO_TENURE_TIERS);
    expect(progress.current?.months).toBe(6);
    expect(progress.next?.months).toBe(12);
    expect(progress.monthsRemaining).toBe(4);
    expect(progress.progress).toBeCloseTo(2 / 6);
  });

  it('marks the highest Nitro badge as maxed', () => {
    const progress = resolveBadgeProgress(80, NITRO_TENURE_TIERS);
    expect(progress.current?.months).toBe(72);
    expect(progress.next).toBeNull();
    expect(progress.maxed).toBe(true);
    expect(progress.progress).toBe(1);
  });

  it('resolves Boost badge progress across ordered tiers', () => {
    const progress = resolveBadgeProgress(10, BOOST_TENURE_TIERS);
    expect(progress.current?.months).toBe(9);
    expect(progress.next?.months).toBe(12);
    expect(progress.monthsRemaining).toBe(2);
  });
});
