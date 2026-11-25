export interface BadgeTier {
  id: string;
  months: number;
  label: string;
  src: string;
}

/** Discord Nitro premium tenure badge thresholds. */
export const NITRO_TENURE_TIERS: readonly BadgeTier[] = [
  {
    id: 'nitro-1',
    months: 1,
    label: '1 month',
    src: '/nitro/premium_tenure_1_month_v2.png',
  },
  {
    id: 'nitro-3',
    months: 3,
    label: '3 months',
    src: '/nitro/premium_tenure_3_month_v2.png',
  },
  {
    id: 'nitro-6',
    months: 6,
    label: '6 months',
    src: '/nitro/premium_tenure_6_month_v2.png',
  },
  {
    id: 'nitro-12',
    months: 12,
    label: '1 year',
    src: '/nitro/premium_tenure_12_month_v2.png',
  },
  {
    id: 'nitro-24',
    months: 24,
    label: '2 years',
    src: '/nitro/premium_tenure_24_month_v2.png',
  },
  {
    id: 'nitro-36',
    months: 36,
    label: '3 years',
    src: '/nitro/premium_tenure_36_month_v2.png',
  },
  {
    id: 'nitro-60',
    months: 60,
    label: '5 years',
    src: '/nitro/premium_tenure_60_month_v2.png',
  },
  {
    id: 'nitro-72',
    months: 72,
    label: '6 years',
    src: '/nitro/premium_tenure_72_month_v2.png',
  },
] as const;

export const NITRO_BASE_BADGE = {
  id: 'nitro',
  label: 'Nitro',
  src: '/nitro/premium.png',
} as const;

/** Discord Server Boosting badge thresholds (icon_1 … icon_9). */
export const BOOST_TENURE_TIERS: readonly BadgeTier[] = [
  { id: 'boost-1', months: 1, label: '1 month', src: '/boost/icon_1_done.png' },
  { id: 'boost-2', months: 2, label: '2 months', src: '/boost/icon_2_done.png' },
  { id: 'boost-3', months: 3, label: '3 months', src: '/boost/icon_3_done.png' },
  { id: 'boost-6', months: 6, label: '6 months', src: '/boost/icon_4_done.png' },
  { id: 'boost-9', months: 9, label: '9 months', src: '/boost/icon_5_done.png' },
  { id: 'boost-12', months: 12, label: '1 year', src: '/boost/icon_6_done.png' },
  { id: 'boost-15', months: 15, label: '15 months', src: '/boost/icon_7_done.png' },
  { id: 'boost-18', months: 18, label: '18 months', src: '/boost/icon_8_done.png' },
  { id: 'boost-24', months: 24, label: '2 years', src: '/boost/icon_9_done.png' },
] as const;

export interface BadgeProgress {
  months: number;
  current: BadgeTier | null;
  next: BadgeTier | null;
  previousMonths: number;
  nextMonths: number | null;
  monthsRemaining: number | null;
  progress: number;
  maxed: boolean;
}

export function resolveBadgeProgress(months: number, tiers: readonly BadgeTier[]): BadgeProgress {
  const safeMonths = Number.isFinite(months) ? Math.max(0, Math.floor(months)) : 0;
  const sorted = [...tiers].sort((a, b) => a.months - b.months);
  let current: BadgeTier | null = null;

  for (const tier of sorted) {
    if (safeMonths >= tier.months) current = tier;
  }

  const currentIndex = current ? sorted.findIndex((tier) => tier.id === current.id) : -1;
  const next = currentIndex >= 0 ? (sorted[currentIndex + 1] ?? null) : (sorted[0] ?? null);
  const previousMonths = current?.months ?? 0;
  const nextMonths = next?.months ?? null;

  if (!next || nextMonths === null) {
    return {
      months: safeMonths,
      current,
      next: null,
      previousMonths,
      nextMonths: null,
      monthsRemaining: null,
      progress: 1,
      maxed: Boolean(current),
    };
  }

  const span = Math.max(1, nextMonths - previousMonths);
  const gained = Math.min(span, Math.max(0, safeMonths - previousMonths));
  const monthsRemaining = Math.max(0, nextMonths - safeMonths);

  return {
    months: safeMonths,
    current,
    next,
    previousMonths,
    nextMonths,
    monthsRemaining,
    progress: Math.min(1, gained / span),
    maxed: false,
  };
}
