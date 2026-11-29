export function startOfDay(date: Date): Date {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate());
}

export function isSameDay(a: Date, b: Date): boolean {
  return (
    a.getFullYear() === b.getFullYear() &&
    a.getMonth() === b.getMonth() &&
    a.getDate() === b.getDate()
  );
}

export function addDays(date: Date, days: number): Date {
  const next = new Date(date);
  next.setDate(next.getDate() + days);
  return next;
}

export function addMonths(
  year: number,
  month: number,
  delta: number,
): { year: number; month: number } {
  const total = year * 12 + month + delta;
  return { year: Math.floor(total / 12), month: ((total % 12) + 12) % 12 };
}

export function buildMonthGrid(year: number, month: number, weekStart: number): Date[] {
  const first = new Date(year, month, 1);
  const offset = (first.getDay() - weekStart + 7) % 7;
  const start = new Date(year, month, 1 - offset);
  return Array.from({ length: 42 }, (_, index) => addDays(start, index));
}

export function withDay(base: Date, day: Date): Date {
  return new Date(
    day.getFullYear(),
    day.getMonth(),
    day.getDate(),
    base.getHours(),
    base.getMinutes(),
  );
}

export function withTime(base: Date, hours: number, minutes: number): Date {
  const clampedHours = Math.min(23, Math.max(0, Math.trunc(hours)));
  const clampedMinutes = Math.min(59, Math.max(0, Math.trunc(minutes)));
  return new Date(
    base.getFullYear(),
    base.getMonth(),
    base.getDate(),
    clampedHours,
    clampedMinutes,
  );
}

export type DatePresetKey = 'inOneHour' | 'tonight' | 'tomorrowNoon' | 'nextWeek';

export function resolvePreset(key: DatePresetKey, now: Date): Date {
  switch (key) {
    case 'inOneHour': {
      const next = new Date(now.getTime() + 3_600_000);
      next.setSeconds(0, 0);
      return next;
    }
    case 'tonight': {
      const tonight = withTime(now, 20, 0);
      return tonight.getTime() > now.getTime() ? tonight : withTime(addDays(now, 1), 20, 0);
    }
    case 'tomorrowNoon':
      return withTime(addDays(now, 1), 12, 0);
    case 'nextWeek':
      return withTime(addDays(now, 7), now.getHours(), now.getMinutes());
  }
}
