'use client';

import { useEffect, useMemo, useState } from 'react';
import Image from 'next/image';
import {
  BOOST_BADGE_CATALOG,
  LEVEL_BADGE_CATALOG,
  NITRO_BADGE_CATALOG,
  type BadgeDefinition,
  type UserBadgesResponse,
} from '@discord-utils/shared';
import { useT } from 'next-i18next/client';
import { ApiClientError, fetchUserBadges, syncAllUserBadges } from '@/lib/api-client';
import { countCompletedQuests, useCompletedQuestsStore } from '@/lib/completed-quests-store';
import { useDashboardAuth } from './dashboard-auth-context';

function BadgeImage({ src, alt, className }: { src: string; alt: string; className: string }) {
  const safeSrc = src.startsWith('/') ? src : null;
  if (!safeSrc) return null;

  return <Image src={safeSrc} alt={alt} width={40} height={40} className={className} />;
}

function NewPill({ label }: { label: string }) {
  return (
    <span className="inline-flex items-center rounded-md bg-[#5865f2] px-2 py-0.5 text-[10px] font-semibold uppercase tracking-[0.04em] text-white">
      {label}
    </span>
  );
}

function BadgeGrid({
  title,
  subtitle,
  newLabel,
  badges,
  unlockedIds,
}: {
  title: string;
  subtitle: string;
  newLabel: string;
  badges: readonly BadgeDefinition[];
  unlockedIds: ReadonlySet<string>;
}) {
  return (
    <section className="rounded-xl bg-[#121318] p-5 sm:p-6">
      <div className="space-y-1">
        <div className="flex items-center gap-2">
          <h2 className="text-lg font-medium tracking-[-0.02em] text-white">{title}</h2>
          <NewPill label={newLabel} />
        </div>
        <p className="text-sm text-[#867e8e]">{subtitle}</p>
      </div>

      <div className="mt-6 grid grid-cols-3 gap-3 sm:grid-cols-4 md:grid-cols-6 lg:grid-cols-8">
        {badges.map((badge) => {
          const unlocked = unlockedIds.has(badge.id);
          return (
            <div
              key={badge.id}
              className={`flex flex-col items-center gap-2 rounded-lg px-2 py-3 ${
                unlocked ? 'bg-[#5865f2]/15' : 'bg-[#14151a] opacity-45'
              }`}
              title={badge.description}
            >
              <BadgeImage src={badge.src} alt={badge.label} className="size-10 object-contain" />
              <span className="text-center text-[10px] leading-tight text-white/70">
                {badge.label}
              </span>
            </div>
          );
        })}
      </div>
    </section>
  );
}

type BadgeLoadState =
  | { accountId: string; status: 'loading' }
  | { accountId: string; status: 'ready'; badges: UserBadgesResponse }
  | { accountId: string; status: 'error'; message: string };

export function BadgeWorkspace() {
  const { t } = useT(['dashboard', 'common']);
  const { activeConnectedAccount } = useDashboardAuth();
  const accountId = activeConnectedAccount?.id ?? null;
  const completedStore = useCompletedQuestsStore();
  const localQuestIds = useMemo(
    () => (accountId ? (completedStore[accountId] ?? []) : []),
    [accountId, completedStore],
  );
  const [loadState, setLoadState] = useState<BadgeLoadState | null>(null);
  const fallbackLoadError = t('badges.loadError');

  useEffect(() => {
    if (!accountId) {
      return;
    }

    const controller = new AbortController();
    const targetAccountId = accountId;
    const questIds = [...localQuestIds];
    const localCount = countCompletedQuests(completedStore, targetAccountId);

    void (async () => {
      setLoadState({ accountId: targetAccountId, status: 'loading' });
      try {
        const response =
          localCount > 0
            ? await syncAllUserBadges(questIds, targetAccountId, controller.signal)
            : await fetchUserBadges(targetAccountId, controller.signal);
        if (!controller.signal.aborted) {
          setLoadState({ accountId: targetAccountId, status: 'ready', badges: response });
        }
      } catch (err: unknown) {
        if (controller.signal.aborted) return;
        const message = err instanceof ApiClientError ? err.message : fallbackLoadError;
        setLoadState({ accountId: targetAccountId, status: 'error', message });
      }
    })();

    return () => controller.abort();
  }, [accountId, completedStore, fallbackLoadError, localQuestIds]);

  const resolved = accountId && loadState?.accountId === accountId ? loadState : null;
  const badges = resolved?.status === 'ready' ? resolved.badges : null;
  const error = resolved?.status === 'error' ? resolved.message : null;
  const isLoading = Boolean(accountId) && (!resolved || resolved.status === 'loading');

  const unlockedIds = useMemo(
    () => new Set(badges?.unlocked.map((row) => row.badgeId) ?? []),
    [badges],
  );

  const levelBadges =
    badges?.catalog.filter((badge) => badge.category === 'level') ?? LEVEL_BADGE_CATALOG;
  const nitroBadges =
    badges?.catalog.filter((badge) => badge.category === 'nitro') ?? NITRO_BADGE_CATALOG;
  const boostBadges =
    badges?.catalog.filter((badge) => badge.category === 'boost') ?? BOOST_BADGE_CATALOG;
  const newLabel = t('actions.new', { ns: 'common' });

  return (
    <div className="space-y-6">
      <header className="space-y-1.5">
        <div className="flex items-center gap-2.5">
          <h1 className="text-2xl font-medium tracking-[-0.03em] text-white sm:text-3xl">
            {t('badges.heading')}
          </h1>
          <NewPill label={newLabel} />
        </div>
        <p className="max-w-2xl text-sm text-[#867e8e]">{t('badges.subtitle')}</p>
      </header>

      {!accountId ? (
        <p className="rounded-xl bg-[#121318] px-4 py-3 text-sm text-[#867e8e]">
          {t('badges.connectPrompt')}
        </p>
      ) : null}

      {isLoading ? (
        <p className="rounded-xl bg-[#121318] px-4 py-3 text-sm text-[#867e8e]">
          {t('badges.loading')}
        </p>
      ) : null}

      {error ? (
        <p className="rounded-xl bg-[#121318] px-4 py-3 text-sm text-red-300" role="alert">
          {error}
        </p>
      ) : null}

      {badges ? (
        <section className="rounded-xl bg-[#121318] p-5 sm:p-6">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div className="space-y-1">
              <p className="text-xs uppercase tracking-[0.08em] text-[#867e8e]">
                {t('badges.questLevelEyebrow')}
              </p>
              <p className="text-2xl font-medium tracking-[-0.02em] text-white">
                {t('badges.levelTitle', { level: badges.level.level })}
              </p>
              <p className="text-sm text-[#867e8e]">
                {t('badges.completedCount', { count: badges.completedQuests })}
                {badges.level.nextThreshold === null
                  ? t('badges.maxLevelSuffix')
                  : t('badges.remainingSuffix', { remaining: badges.level.remaining })}
              </p>
            </div>
            {badges.newlyUnlocked.length > 0 ? (
              <p className="text-sm text-[#22ff73]">
                {t('badges.newlyUnlocked', { list: badges.newlyUnlocked.join(', ') })}
              </p>
            ) : null}
          </div>
          <div
            className="mt-4 h-2 overflow-hidden rounded bg-[#18191f]"
            role="progressbar"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={Math.round(badges.level.progress * 100)}
            aria-label={t('badges.progressAria')}
          >
            <div
              className="h-full rounded bg-[#5865f2] transition-[width] duration-300"
              style={{ width: `${Math.round(badges.level.progress * 100)}%` }}
            />
          </div>
        </section>
      ) : null}

      <BadgeGrid
        title={t('badges.sections.questLevelsTitle')}
        subtitle={t('badges.sections.questLevelsSubtitle')}
        newLabel={newLabel}
        badges={levelBadges}
        unlockedIds={unlockedIds}
      />

      <BadgeGrid
        title={t('badges.sections.nitroTitle')}
        subtitle={t('badges.sections.nitroSubtitle')}
        newLabel={newLabel}
        badges={nitroBadges}
        unlockedIds={unlockedIds}
      />

      <BadgeGrid
        title={t('badges.sections.boostTitle')}
        subtitle={t('badges.sections.boostSubtitle')}
        newLabel={newLabel}
        badges={boostBadges}
        unlockedIds={unlockedIds}
      />
    </div>
  );
}
