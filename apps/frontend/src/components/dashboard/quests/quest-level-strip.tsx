'use client';

import Link from 'next/link';
import { getAccountLevelProgress, getFireStrength, LEVEL_THEMES } from '@/lib/account-level';
import { ShaderAnimeFire } from '@/components/ui/shader-anime-fire';
import { LevelBadge } from '../account-level-card';
import { useAccountCompletedQuests } from '../use-account-level';

/** Compact version of the account level card, shown above the Quest grid. */
export function QuestLevelStrip() {
  const { accountId, completed } = useAccountCompletedQuests();
  const progress = getAccountLevelProgress(completed);
  const theme = LEVEL_THEMES[progress.level];
  const fire = getFireStrength(progress);
  const nextLevel = progress.nextThreshold === null ? null : progress.level + 1;

  return (
    <section
      aria-label="Your Quest level"
      className="relative isolate overflow-hidden rounded-[11px] bg-[#08090c]"
    >
      <ShaderAnimeFire
        colors={theme.fireColors}
        intensity={fire.intensity}
        height={fire.height}
        speed={fire.speed}
        interactive={false}
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-gradient-to-r from-[#08090c] via-[#08090c]/75 to-transparent"
      />

      <div className="relative flex flex-wrap items-center gap-4 px-4 py-3">
        <LevelBadge
          level={progress.level}
          className={`size-11 drop-shadow-[0_4px_12px_rgba(0,0,0,0.6)] ${progress.level >= 5 ? 'du-badge-pop' : ''}`}
        />
        <div className="min-w-0 flex-1">
          <p className="flex flex-wrap items-baseline gap-x-2 text-[13px]">
            <span className="font-semibold" style={{ color: theme.accent }}>
              Level {progress.level} · {theme.name}
            </span>
            <span className="text-white/60">
              {progress.completed} {progress.completed === 1 ? 'Quest' : 'Quests'} completed
              {nextLevel === null
                ? ' · Max level'
                : ` · ${progress.remaining} more to Level ${nextLevel}`}
            </span>
          </p>
          <div
            role="progressbar"
            aria-label={`Progress to level ${nextLevel ?? progress.level}`}
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={Math.round(progress.progress * 100)}
            className="mt-2 h-1.5 max-w-sm overflow-hidden rounded-full bg-white/[0.1]"
          >
            <div
              className="h-full rounded-full transition-[width] duration-700 ease-out"
              style={{ width: `${progress.progress * 100}%`, backgroundColor: theme.accent }}
            />
          </div>
        </div>
        {accountId === null ? (
          <span className="text-xs text-white/45">Connect an account to start leveling up.</span>
        ) : null}
        <Link href="/dashboard" className="du-btn du-btn-neutral h-8 px-3 text-xs">
          View level
        </Link>
      </div>
    </section>
  );
}
