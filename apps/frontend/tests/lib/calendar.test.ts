import { describe, expect, it } from 'vitest';
import { addMonths, buildMonthGrid, resolvePreset, withDay, withTime } from '@/lib/calendar';

describe('calendar helpers', () => {
  it('builds a 6-week grid starting on the given weekday', () => {
    const sundayGrid = buildMonthGrid(2026, 10, 0);
    expect(sundayGrid).toHaveLength(42);
    expect(sundayGrid[0]?.getDay()).toBe(0);
    expect(sundayGrid.some((day) => day.getMonth() === 10 && day.getDate() === 1)).toBe(true);
    expect(buildMonthGrid(2026, 10, 6)[0]?.getDay()).toBe(6);
  });

  it('wraps months across years', () => {
    expect(addMonths(2026, 11, 1)).toEqual({ year: 2027, month: 0 });
    expect(addMonths(2026, 0, -1)).toEqual({ year: 2025, month: 11 });
  });

  it('keeps the time when picking a day and clamps time input', () => {
    const base = new Date(2026, 10, 28, 17, 45);
    expect(withDay(base, new Date(2026, 11, 3)).toString()).toBe(
      new Date(2026, 11, 3, 17, 45).toString(),
    );
    expect(withTime(base, 30, -4).getHours()).toBe(23);
    expect(withTime(base, 30, -4).getMinutes()).toBe(0);
  });

  it('resolves presets relative to now', () => {
    const now = new Date(2026, 10, 28, 21, 10);
    expect(resolvePreset('tonight', now).getDate()).toBe(29);
    expect(resolvePreset('tonight', new Date(2026, 10, 28, 9)).getHours()).toBe(20);
    expect(resolvePreset('tomorrowNoon', now).getHours()).toBe(12);
    expect(resolvePreset('inOneHour', now).getHours()).toBe(22);
  });
});
