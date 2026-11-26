'use client';

import { useT } from 'next-i18next/client';
import { LocalizedLink } from '@/components/i18n/localized-link';
import { getAccountLevelProgress, getFireStrength, LEVEL_THEMES } from '@/lib/account-level';
import { ShaderAnimeFire } from '@/components/ui/shader-anime-fire';
import { LevelBadge } from '../account-level-card';
import { useAccountCompletedQuests } from '../use-account-level';

/** Compact version of the account level card, shown above the Quest grid. */
export function QuestLevelStrip() {
  const { t } = useT(['quests', 'dashboard']);
  const { accountId, completed } = useAccountCompletedQuests();
  const progress = getAccountLevelProgress(completed);
  const theme = LEVEL_THEMES[progress.level];
  const fire = getFireStrength(progress);
  const nextLevel = progress.nextThreshold === null ? null : progress.level + 1;
  const levelName = t(`accountLevel.names.${progress.level}`, {
    ns: 'dashboard',
    defaultValue: theme.name,
  });

  return (
    <section
      aria-label={t('levelStrip.ariaLabel')}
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
        className="pointer-events-none absolute inset-0 bg-gradient-to-r from-[#08090c] via-[#08090c]/75 to-transparent rtl:bg-gradient-to-l"
      />

      <div className="relative flex flex-wrap items-center gap-4 px-4 py-3">
        <LevelBadge
          level={progress.level}
          className={`size-11 drop-shadow-[0_4px_12px_rgba(0,0,0,0.6)] ${progress.level >= 5 ? 'du-badge-pop' : ''}`}
        />
        <div className="min-w-0 flex-1">
          <p className="flex flex-wrap items-baseline gap-x-2 text-[13px]">
            <span className="font-semibold" style={{ color: theme.accent }}>
              {t('accountLevel.levelLabel', {
                ns: 'dashboard',
                level: progress.level,
                name: levelName,
              })}
            </span>
            <span className="text-white/60">
              {t('accountLevel.questsCompleted', { ns: 'dashboard', count: progress.completed })}
              {nextLevel === null
                ? t('levelStrip.maxLevelSuffix')
                : t('levelStrip.remainingSuffix', { remaining: progress.remaining, nextLevel })}
            </span>
          </p>
          <div
            role="progressbar"
            aria-label={t('accountLevel.progressAria', {
              ns: 'dashboard',
              level: nextLevel ?? progress.level,
            })}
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
          <span className="text-xs text-white/45">{t('levelStrip.connectHint')}</span>
        ) : null}
        <LocalizedLink href="/dashboard" className="du-btn du-btn-neutral h-8 px-3 text-xs">
          {t('levelStrip.viewLevel')}
        </LocalizedLink>
      </div>
    </section>
  );
}
