'use client';

import Image from 'next/image';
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
  return (
    <span className={`relative block shrink-0 ${className}`}>
      <Image
        src={accountLevelBadgeSrc(level)}
        alt={`Level ${level} badge`}
        fill
        sizes="96px"
        className="object-contain"
      />
    </span>
  );
}

export function AccountLevelCard() {
  const { completed } = useAccountCompletedQuests();
  const progress = getAccountLevelProgress(completed);
  const theme = LEVEL_THEMES[progress.level];
  const fire = getFireStrength(progress);
  const nextLevel = progress.nextThreshold === null ? null : progress.level + 1;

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
        className="pointer-events-none absolute inset-0 bg-gradient-to-r from-[#08090c] via-[#08090c]/70 to-transparent"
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
            Level {progress.level} · {theme.name}
          </p>
          <h2 id="account-level-heading" className="mt-1 text-2xl font-semibold tracking-[-0.02em]">
            {progress.completed} {progress.completed === 1 ? 'Quest' : 'Quests'} completed
          </h2>
          <p className="mt-1 text-[13px] text-white/60">
            {nextLevel === null
              ? 'Max level reached. Your fire burns at full strength.'
              : `${progress.remaining} more to reach Level ${nextLevel}. Every completed Quest makes the fire stronger.`}
          </p>

          <div
            role="progressbar"
            aria-label={`Progress to level ${nextLevel ?? progress.level}`}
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
        <ol aria-label="Level badges" className="flex flex-wrap items-center gap-2">
          {LEVELS.map((level) => {
            const reached = level <= progress.level;
            return (
              <li
                key={level}
                title={`Level ${level} · ${LEVEL_THEMES[level].name} · ${LEVEL_THRESHOLDS[level - 1]} Quests`}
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
