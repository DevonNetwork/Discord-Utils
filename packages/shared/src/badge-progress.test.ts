import { describe, expect, it } from 'vitest';
import { computeBadgeTierProgress, parseBadgeQuantity } from './badge-progress';

describe('parseBadgeQuantity', () => {
  it('reads hours, games and combined durations', () => {
    expect(parseBadgeQuantity('404 hours of games played')).toEqual({ unit: 'hours', value: 404 });
    expect(parseBadgeQuantity('16 games played')).toEqual({ unit: 'games', value: 16 });
    expect(parseBadgeQuantity('6 years, 10 months')).toEqual({ unit: 'months', value: 82 });
    expect(parseBadgeQuantity('1 year')).toEqual({ unit: 'months', value: 12 });
  });

  it('returns null without a quantity', () => {
    expect(parseBadgeQuantity('Subscriber since 3/8/26')).toBeNull();
    expect(parseBadgeQuantity(null)).toBeNull();
  });
});

describe('computeBadgeTierProgress', () => {
  it('measures progress from the current tier to the next', () => {
    const progress = computeBadgeTierProgress({
      currentText: '404 hours of games played',
      currentTierText: '300 hours',
      nextTierText: '500 hours',
    });
    expect(progress).toMatchObject({ unit: 'hours', current: 404, target: 500 });
    expect(progress?.fraction).toBeCloseTo(0.52);
  });

  it('uses a month override when the summary has no quantity', () => {
    const progress = computeBadgeTierProgress({
      currentText: 'Subscriber since 3/8/26',
      currentTierText: '6 months',
      nextTierText: '1 year',
      currentMonthsOverride: 9,
    });
    expect(progress?.fraction).toBeCloseTo(0.5);
  });

  it('clamps and rejects mismatched units', () => {
    expect(
      computeBadgeTierProgress({
        currentText: '600 hours',
        currentTierText: null,
        nextTierText: '500 hours',
      })?.fraction,
    ).toBe(1);
    expect(
      computeBadgeTierProgress({
        currentText: '16 games',
        currentTierText: null,
        nextTierText: '500 hours',
      }),
    ).toBeNull();
  });
});
