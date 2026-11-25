export type AccountLevel = 1 | 2 | 3 | 4 | 5 | 6;

export interface AccountLevelTheme {
  name: string;
  /** Ember, flame and core colors for the fire, coolest to hottest. */
  fireColors: readonly [string, string, string];
  accent: string;
}

/** Completed Quests needed to reach each level, index 0 = level 1. */
export const LEVEL_THRESHOLDS: readonly number[] = [0, 3, 8, 15, 25, 40];

export const LEVEL_THEMES: Record<AccountLevel, AccountLevelTheme> = {
  1: {
    name: 'Spark',
    fireColors: ['#3a3f4b', '#8a93a6', '#dfe4ee'],
    accent: '#b8c0d0',
  },
  2: {
    name: 'Kindling',
    fireColors: ['#0b5d3a', '#1fbf74', '#b4f5d4'],
    accent: '#3ddc97',
  },
  3: {
    name: 'Blaze',
    fireColors: ['#9a3c06', '#f59e0b', '#ffe08a'],
    accent: '#fbbf24',
  },
  4: {
    name: 'Inferno',
    fireColors: ['#1238a8', '#3b82f6', '#c7ddff'],
    accent: '#60a5fa',
  },
  5: {
    name: 'Starfire',
    fireColors: ['#5b1ab8', '#a855f7', '#f5c2ff'],
    accent: '#c084fc',
  },
  6: {
    name: 'Supernova',
    fireColors: ['#b4200a', '#ff6512', '#ffc04a'],
    accent: '#ff8a3d',
  },
};

export interface AccountLevelProgress {
  level: AccountLevel;
  completed: number;
  currentThreshold: number;
  nextThreshold: number | null;
  /** 0–1 progress toward the next level; 1 at the max level. */
  progress: number;
  remaining: number;
}

export function getAccountLevelProgress(completedQuests: number): AccountLevelProgress {
  const completed = Math.max(0, Math.floor(completedQuests));
  let index = 0;
  for (let i = LEVEL_THRESHOLDS.length - 1; i >= 0; i -= 1) {
    if (completed >= (LEVEL_THRESHOLDS[i] ?? 0)) {
      index = i;
      break;
    }
  }

  const currentThreshold = LEVEL_THRESHOLDS[index] ?? 0;
  const nextThreshold = LEVEL_THRESHOLDS[index + 1] ?? null;
  const progress =
    nextThreshold === null
      ? 1
      : (completed - currentThreshold) / (nextThreshold - currentThreshold);

  return {
    level: (index + 1) as AccountLevel,
    completed,
    currentThreshold,
    nextThreshold,
    progress,
    remaining: nextThreshold === null ? 0 : nextThreshold - completed,
  };
}

export function accountLevelBadgeSrc(level: AccountLevel): string {
  return `/badges/level-${level}.webp`;
}

export interface FireStrength {
  /** 0 is an empty void, 1 is a full blaze. */
  heat: number;
  height: number;
  intensity: number;
  speed: number;
}

const MAX_LEVEL_INDEX = LEVEL_THRESHOLDS.length - 1;

function lerp(from: number, to: number, amount: number): number {
  return from + (to - from) * amount;
}

/**
 * Fire grows continuously with every completed Quest: an empty void at zero,
 * a little higher with each Quest, and a full blaze at the max level.
 */
export function getFireStrength(progress: AccountLevelProgress): FireStrength {
  const heat = Math.min(1, Math.max(0, (progress.level - 1 + progress.progress) / MAX_LEVEL_INDEX));
  const rising = Math.sqrt(heat);
  return {
    heat,
    height: lerp(0.02, 0.8, rising),
    intensity: lerp(0.08, 1, rising),
    speed: lerp(0.25, 1.1, heat),
  };
}
