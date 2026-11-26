'use client';

import Image from 'next/image';
import { useT } from 'next-i18next/client';
import {
  accountLevelBadgeSrc,
  getAccountLevelProgress,
  getFireStrength,
  LEVEL_THEMES,
  LEVEL_THRESHOLDS,
  type AccountLevel,
} from '@/lib/account-level';
import { ShaderAnimeFire } from '@/components/ui/shader-anime-fire';
import { useAccountCompletedQuests } from './use-account-level';

const LEVELS: readonly AccountLevel[] = [1, 2, 3, 4, 5, 6];

export function LevelBadge({ level, className }: { level: AccountLevel; className: string }) {
  const { t } = useT('dashboard');

  return (
    <span className={`relative block shrink-0 ${className}`}>
      <Image
        src={accountLevelBadgeSrc(level)}
        alt={t('accountLevel.badgeAlt', { level })}
        fill
        sizes="96px"
        className="object-contain"
      />
    </span>
  );
}

export function AccountLevelCard() {
  const { t } = useT('dashboard');
  const { completed } = useAccountCompletedQuests();
  const progress = getAccountLevelProgress(completed);
  const theme = LEVEL_THEMES[progress.level];
  const fire = getFireStrength(progress);
  const nextLevel = progress.nextThreshold === null ? null : progress.level + 1;
  const levelName = t(`accountLevel.names.${progress.level}`, { defaultValue: theme.name });

  return (
    <section
      aria-labelledby="account-level-heading"
      className="relative isolate overflow-hidden rounded-2xl bg-[#08090c]"
    >
      <ShaderAnimeFire
        colors={theme.fireColors}
        intensity={fire.intensity}
        height={fire.height}
        speed={fire.speed}
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-gradient-to-r from-[#08090c] via-[#08090c]/70 to-transparent rtl:bg-gradient-to-l"
      />

      <div className="relative flex flex-col gap-6 p-6 sm:flex-row sm:items-center sm:p-8">
        <LevelBadge
          level={progress.level}
          className={`size-24 drop-shadow-[0_8px_24px_rgba(0,0,0,0.6)] ${progress.level >= 5 ? 'du-badge-pop' : ''}`}
        />

        <div className="min-w-0 flex-1">
          <p
            className="text-xs font-semibold tracking-[0.08em] uppercase"
            style={{ color: theme.accent }}
          >
            {t('accountLevel.levelLabel', { level: progress.level, name: levelName })}
          </p>
          <h2 id="account-level-heading" className="mt-1 text-2xl font-semibold tracking-[-0.02em]">
            {t('accountLevel.questsCompleted', { count: progress.completed })}
          </h2>
          <p className="mt-1 text-[13px] text-white/60">
            {nextLevel === null
              ? t('accountLevel.maxReached')
              : t('accountLevel.remainingToNext', {
                  remaining: progress.remaining,
                  nextLevel,
                })}
          </p>

          <div
            role="progressbar"
            aria-label={t('accountLevel.progressAria', { level: nextLevel ?? progress.level })}
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={Math.round(progress.progress * 100)}
            className="mt-4 h-2 max-w-md overflow-hidden rounded-full bg-white/[0.1]"
          >
            <div
              className="h-full rounded-full transition-[width] duration-700 ease-out"
              style={{ width: `${progress.progress * 100}%`, backgroundColor: theme.accent }}
            />
          </div>
        </div>
      </div>

      <div className="relative px-6 pb-6 sm:px-8">
        <ol
          aria-label={t('accountLevel.levelBadgesAria')}
          className="flex flex-wrap items-center gap-2"
        >
          {LEVELS.map((level) => {
            const reached = level <= progress.level;
            const badgeName = t(`accountLevel.names.${level}`, {
              defaultValue: LEVEL_THEMES[level].name,
            });
            return (
              <li
                key={level}
                title={t('accountLevel.badgeTooltip', {
                  level,
                  name: badgeName,
                  threshold: LEVEL_THRESHOLDS[level - 1],
                })}
              >
                <LevelBadge
                  level={level}
                  className={`size-9 transition-[opacity,filter] ${reached ? '' : 'opacity-30 grayscale'}`}
                />
              </li>
            );
          })}
        </ol>
      </div>
    </section>
  );
}
