export type BadgeQuantityUnit = 'hours' | 'games' | 'months' | 'days' | 'count';

export interface BadgeQuantity {
  unit: BadgeQuantityUnit;
  value: number;
}

export interface BadgeTierProgress {
  unit: BadgeQuantityUnit;
  current: number;
  target: number;
  fraction: number;
}

const UNIT_PATTERN =
  /(\d+(?:[.,]\d+)?)\s*(years?|yrs?|months?|mos?|weeks?|days?|hours?|hrs?|games?|streams?|times?)\b/gi;

function normalizeUnit(raw: string): { unit: BadgeQuantityUnit; factor: number } {
  const word = raw.toLowerCase();
  if (word.startsWith('y')) return { unit: 'months', factor: 12 };
  if (word.startsWith('mo')) return { unit: 'months', factor: 1 };
  if (word.startsWith('w')) return { unit: 'days', factor: 7 };
  if (word.startsWith('d')) return { unit: 'days', factor: 1 };
  if (word.startsWith('h')) return { unit: 'hours', factor: 1 };
  if (word.startsWith('g')) return { unit: 'games', factor: 1 };
  return { unit: 'count', factor: 1 };
}

export function parseBadgeQuantity(text: string | null | undefined): BadgeQuantity | null {
  if (!text) return null;
  let unit: BadgeQuantityUnit | null = null;
  let value = 0;
  for (const match of text.matchAll(UNIT_PATTERN)) {
    const amount = Number((match[1] ?? '').replace(',', '.'));
    const normalized = normalizeUnit(match[2] ?? '');
    if (!Number.isFinite(amount)) continue;
    let nextUnit = normalized.unit;
    let nextValue = amount * normalized.factor;
    if (unit === 'months' && nextUnit === 'days') {
      nextUnit = 'months';
      nextValue = amount / 30;
    }
    if (unit && unit !== nextUnit) break;
    unit = nextUnit;
    value += nextValue;
  }
  return unit ? { unit, value } : null;
}

export interface BadgeTierProgressInput {
  currentText: string | null | undefined;
  currentTierText: string | null | undefined;
  nextTierText: string | null | undefined;
  currentMonthsOverride?: number | null;
}

export function computeBadgeTierProgress(input: BadgeTierProgressInput): BadgeTierProgress | null {
  const target = parseBadgeQuantity(input.nextTierText);
  if (!target || target.value <= 0) return null;

  const parsedCurrent = parseBadgeQuantity(input.currentText);
  const current =
    parsedCurrent && parsedCurrent.unit === target.unit
      ? parsedCurrent.value
      : target.unit === 'months' && typeof input.currentMonthsOverride === 'number'
        ? input.currentMonthsOverride
        : null;
  if (current === null) return null;

  const floor = parseBadgeQuantity(input.currentTierText);
  const start = floor && floor.unit === target.unit && floor.value < target.value ? floor.value : 0;
  const fraction = Math.min(1, Math.max(0, (current - start) / (target.value - start)));
  return { unit: target.unit, current, target: target.value, fraction };
}
