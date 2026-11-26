'use client';

import { useEffect, useMemo, useState } from 'react';
import Image from 'next/image';
import {
  BOOST_BADGE_CATALOG,
  LANGUAGE_METADATA,
  LEVEL_BADGE_CATALOG,
  NITRO_BADGE_CATALOG,
  resolveLocalDiscordBadgeIcon,
  sanitizeDiscordBadgeIconUrl,
  type BadgeDefinition,
  type DiscordUserBadge,
  type UserBadgesResponse,
} from '@discord-utils/shared';
import { useT } from 'next-i18next/client';
import { useAppLanguage } from '@/components/i18n/localized-link';
import { ApiClientError, fetchUserBadges, syncAllUserBadges } from '@/lib/api-client';
import { countCompletedQuests, useCompletedQuestsStore } from '@/lib/completed-quests-store';
import { useDashboardAuth } from './dashboard-auth-context';
import { useDiscordBadges } from './use-discord-badges';

function formatShortDate(isoTimestamp: string | null | undefined, locale: string): string | null {
  if (!isoTimestamp) {
    return null;
  }
  const parsed = new Date(isoTimestamp);
  if (Number.isNaN(parsed.getTime())) {
    return null;
  }
  return new Intl.DateTimeFormat(locale, {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(parsed);
}

function BadgeImage({
  src,
  fallbackSrc,
  alt,
  size = 40,
  className,
}: {
  src: string | null | undefined;
  fallbackSrc?: string | null;
  alt: string;
  size?: number;
  className: string;
}) {
  const safePrimary = sanitizeDiscordBadgeIconUrl(src);
  const safeFallback = sanitizeDiscordBadgeIconUrl(fallbackSrc);
  const [failedSrc, setFailedSrc] = useState<string | null>(null);

  const resolvedSrc =
    safePrimary && failedSrc !== safePrimary
      ? safePrimary
      : safeFallback && failedSrc !== safeFallback
        ? safeFallback
        : null;

  if (!resolvedSrc) {
    return (
      <span
        aria-hidden="true"
        className="flex size-10 items-center justify-center rounded-md bg-white/[0.06] font-mono text-xs text-white/50"
      >
        {alt.slice(0, 2).toUpperCase()}
      </span>
    );
  }

  const isRemote = resolvedSrc.startsWith('https://');
  return (
    <Image
      src={resolvedSrc}
      alt={alt}
      width={size}
      height={size}
      unoptimized={isRemote}
      onError={() => setFailedSrc(resolvedSrc)}
      className={className}
    />
  );
}

function BadgeGrid({
  title,
  subtitle,
  metaNote,
  badges,
  unlockedIds,
  currentBadgeId,
}: {
  title: string;
  subtitle: string;
  metaNote?: string | null;
  badges: readonly BadgeDefinition[];
  unlockedIds: ReadonlySet<string>;
  currentBadgeId?: string | null;
}) {
  return (
    <section className="rounded-xl bg-[#121318] p-5 sm:p-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="space-y-1">
          <h2 className="text-lg font-medium tracking-[-0.02em] text-white">{title}</h2>
          <p className="text-sm text-[#867e8e]">{subtitle}</p>
        </div>
        {metaNote ? <p className="text-xs text-[#9c97a6]">{metaNote}</p> : null}
      </div>

      <div className="mt-6 grid grid-cols-3 gap-3 sm:grid-cols-4 md:grid-cols-6 lg:grid-cols-9">
        {badges.map((badge) => {
          const unlocked = unlockedIds.has(badge.id);
          const isCurrent = Boolean(currentBadgeId && currentBadgeId === badge.id);
          return (
            <div
              key={badge.id}
              className={`flex flex-col items-center gap-2 rounded-lg border px-2 py-3 ${
                isCurrent
                  ? 'border-white/[0.22] bg-white/[0.11]'
                  : unlocked
                    ? 'border-white/[0.08] bg-white/[0.05]'
                    : 'border-white/[0.03] bg-[#14151a] opacity-35'
              }`}
              title={badge.description}
            >
              <BadgeImage src={badge.src} alt={badge.label} className="size-10 object-contain" />
              <span
                className={`text-center text-[11px] leading-tight ${
                  isCurrent
                    ? 'font-semibold text-white'
                    : unlocked
                      ? 'font-medium text-white/85'
                      : 'text-white/55'
                }`}
              >
                {badge.label}
              </span>
            </div>
          );
        })}
      </div>
    </section>
  );
}

function DiscordBadgeCard({
  badge,
  intlLocale,
  unlockedSinceLabel,
  tiersHeading,
}: {
  badge: DiscordUserBadge;
  intlLocale: string;
  unlockedSinceLabel: (date: string) => string;
  tiersHeading: string;
}) {
  const obtainedDate = formatShortDate(badge.obtainedAt, intlLocale);
  const localFallback = resolveLocalDiscordBadgeIcon({
    id: badge.badgeId,
    name: badge.name,
    tierName: badge.currentTierName,
  });
  const primaryIcon = badge.complexIconUrl ?? badge.simpleIconUrl ?? badge.iconUrl;

  return (
    <article
      className={`flex flex-col gap-4 rounded-xl border p-4 ${
        badge.owned
          ? 'border-white/[0.08] bg-[#16171d]'
          : 'border-white/[0.04] bg-[#14151a] opacity-50'
      }`}
    >
      <div className="flex items-start gap-3.5">
        <div className="flex size-12 shrink-0 items-center justify-center rounded-lg bg-[#0f1015] p-1.5">
          <BadgeImage
            src={primaryIcon}
            fallbackSrc={localFallback}
            alt={badge.name}
            size={40}
            className="size-9 object-contain"
          />
        </div>
        <div className="min-w-0 flex-1 space-y-1">
          <h3 className="truncate text-sm font-semibold text-white">{badge.name}</h3>
          {badge.infoLabel ? (
            <p className="truncate text-xs font-medium text-[#c8c5d0]">{badge.infoLabel}</p>
          ) : null}
          {badge.description ? (
            <p className="text-xs leading-relaxed text-[#867e8e]">{badge.description}</p>
          ) : null}
          {obtainedDate ? (
            <p className="text-[11px] text-[#6e6a7a]">{unlockedSinceLabel(obtainedDate)}</p>
          ) : null}
        </div>
      </div>

      {badge.tiers.length > 0 ? (
        <div className="space-y-2 border-t border-white/[0.06] pt-3">
          <p className="text-[10px] font-medium uppercase tracking-[0.08em] text-[#757082]">
            {tiersHeading}
          </p>
          <div className="grid grid-cols-3 gap-2 sm:grid-cols-6">
            {badge.tiers.map((tier) => {
              const isCurrentTier = badge.currentTierKey === tier.key;
              const tierFallback = resolveLocalDiscordBadgeIcon({
                name: badge.name,
                tierName: tier.name,
              });
              return (
                <div
                  key={tier.key}
                  className={`flex flex-col items-center gap-1 rounded-lg border px-2 py-2 text-center ${
                    isCurrentTier
                      ? 'border-white/[0.22] bg-white/[0.11]'
                      : tier.owned
                        ? 'border-white/[0.08] bg-white/[0.05]'
                        : 'border-white/[0.03] bg-[#121318] opacity-35'
                  }`}
                  title={tier.milestoneText ? `${tier.name} · ${tier.milestoneText}` : tier.name}
                >
                  <BadgeImage
                    src={tier.iconUrl}
                    fallbackSrc={tierFallback}
                    alt={tier.name}
                    size={28}
                    className="size-7 object-contain"
                  />
                  <span
                    className={`truncate text-[10px] ${
                      isCurrentTier
                        ? 'font-semibold text-white'
                        : tier.owned
                          ? 'font-medium text-white/85'
                          : 'text-white/60'
                    }`}
                  >
                    {tier.name}
                  </span>
                  {tier.milestoneText ? (
                    <span className="truncate text-[9px] text-[#867e8e]">{tier.milestoneText}</span>
                  ) : null}
                </div>
              );
            })}
          </div>
        </div>
      ) : null}
    </article>
  );
}

type BadgeLoadState =
  | { accountId: string; status: 'loading' }
  | { accountId: string; status: 'ready'; badges: UserBadgesResponse }
  | { accountId: string; status: 'error'; message: string };

export function BadgeWorkspace() {
  const { t } = useT(['dashboard', 'common']);
  const language = useAppLanguage();
  const intlLocale = LANGUAGE_METADATA[language].intlLocale;
  const { activeConnectedAccount } = useDashboardAuth();
  const accountId = activeConnectedAccount?.id ?? null;
  const targetDiscordId = activeConnectedAccount?.discordId ?? null;
  const completedStore = useCompletedQuestsStore();
  const localQuestIds = useMemo(
    () => (accountId ? (completedStore[accountId] ?? []) : []),
    [accountId, completedStore],
  );
  const [loadState, setLoadState] = useState<BadgeLoadState | null>(null);
  const fallbackLoadError = t('badges.loadError');
  const discordFallbackError = t('badges.discordLoadError');

  const {
    snapshot: discordSnapshot,
    isLoading: isLoadingDiscord,
    error: discordError,
    refresh: refreshDiscordBadges,
  } = useDiscordBadges({
    accountId,
    targetDiscordId,
    target: 'account',
    fallbackErrorMessage: discordFallbackError,
  });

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
            : await fetchUserBadges({
                accountId: targetAccountId,
                includeDiscord: false,
                signal: controller.signal,
              });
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

  const unlockedIds = useMemo(() => {
    const ids = new Set(badges?.unlocked.map((row) => row.badgeId) ?? []);
    if (discordSnapshot?.status === 'loaded') {
      for (const badgeId of discordSnapshot.nitro.unlockedBadgeIds) {
        ids.add(badgeId);
      }
      for (const badgeId of discordSnapshot.boost.unlockedBadgeIds) {
        ids.add(badgeId);
      }
    }
    return ids;
  }, [badges, discordSnapshot]);

  const levelBadges =
    badges?.catalog.filter((badge) => badge.category === 'level') ?? LEVEL_BADGE_CATALOG;
  const nitroBadges =
    badges?.catalog.filter((badge) => badge.category === 'nitro') ?? NITRO_BADGE_CATALOG;
  const boostBadges =
    badges?.catalog.filter((badge) => badge.category === 'boost') ?? BOOST_BADGE_CATALOG;

  const currentLevelBadgeId = badges ? `level-${badges.level.level}` : null;
  const currentNitroBadgeId =
    discordSnapshot?.status === 'loaded' ? discordSnapshot.nitro.currentBadgeId : null;
  const currentBoostBadgeId =
    discordSnapshot?.status === 'loaded' ? discordSnapshot.boost.currentBadgeId : null;

  const nitroSinceFormatted = formatShortDate(discordSnapshot?.nitro.since, intlLocale);
  const boostSinceFormatted = formatShortDate(discordSnapshot?.boost.since, intlLocale);

  const discordBadgesList = useMemo(() => {
    if (!discordSnapshot || discordSnapshot.status !== 'loaded') {
      return [];
    }
    return [...discordSnapshot.badges].sort((a, b) => Number(b.owned) - Number(a.owned));
  }, [discordSnapshot]);

  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div className="space-y-1.5">
          <h1 className="text-2xl font-medium tracking-[-0.03em] text-white sm:text-3xl">
            {t('badges.heading')}
          </h1>
          <p className="max-w-2xl text-sm text-[#867e8e]">{t('badges.subtitle')}</p>
        </div>

        {accountId ? (
          <button
            type="button"
            onClick={refreshDiscordBadges}
            disabled={isLoadingDiscord}
            className="inline-flex cursor-pointer items-center gap-2 rounded-lg border border-[#3b3440] bg-[#14121a] px-3.5 py-2 text-xs font-medium text-white transition-colors hover:bg-white hover:text-[#16171d] active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-50"
          >
            {isLoadingDiscord ? t('badges.refreshing') : t('badges.refresh')}
          </button>
        ) : null}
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
              <p className="text-sm text-[#d4d1dc]">
                {t('badges.newlyUnlocked', { list: badges.newlyUnlocked.join(', ') })}
              </p>
            ) : null}
          </div>
          <div
            className="mt-4 h-2 overflow-hidden rounded bg-white/[0.07]"
            role="progressbar"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={Math.round(badges.level.progress * 100)}
            aria-label={t('badges.progressAria')}
          >
            <div
              className="h-full rounded bg-[#e4e0ed] transition-[width] duration-300"
              style={{ width: `${Math.round(badges.level.progress * 100)}%` }}
            />
          </div>
        </section>
      ) : null}

      <BadgeGrid
        title={t('badges.sections.questLevelsTitle')}
        subtitle={t('badges.sections.questLevelsSubtitle')}
        badges={levelBadges}
        unlockedIds={unlockedIds}
        currentBadgeId={currentLevelBadgeId}
      />

      {accountId ? (
        <section className="rounded-xl bg-[#121318] p-5 sm:p-6">
          <div className="space-y-1">
            <h2 className="text-lg font-medium tracking-[-0.02em] text-white">
              {t('badges.sections.discordBadgesTitle')}
            </h2>
            <p className="text-sm text-[#867e8e]">{t('badges.sections.discordBadgesSubtitle')}</p>
          </div>

          {discordError ? (
            <div
              className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-lg border border-red-500/25 bg-red-500/10 px-4 py-3 text-sm text-red-200"
              role="alert"
            >
              <span>{discordError}</span>
              <button
                type="button"
                onClick={refreshDiscordBadges}
                className="cursor-pointer rounded-md bg-white/10 px-2.5 py-1 text-xs font-medium text-white transition-colors hover:bg-white/20"
              >
                {t('badges.retry')}
              </button>
            </div>
          ) : null}

          {isLoadingDiscord && !discordSnapshot ? (
            <div className="mt-5 grid gap-3 sm:grid-cols-2">
              {[0, 1].map((slot) => (
                <div
                  key={slot}
                  aria-hidden="true"
                  className="h-24 animate-pulse rounded-xl bg-white/[0.04]"
                />
              ))}
            </div>
          ) : null}

          {!isLoadingDiscord && discordSnapshot?.status === 'unavailable' && !discordError ? (
            <p className="mt-4 rounded-lg bg-[#16171d] px-4 py-3 text-sm text-[#867e8e]">
              {t('badges.discordUnavailable')}
            </p>
          ) : null}

          {discordSnapshot?.status === 'loaded' ? (
            discordBadgesList.length > 0 ? (
              <div className="mt-5 grid gap-4 lg:grid-cols-2">
                {discordBadgesList.map((badge) => (
                  <DiscordBadgeCard
                    key={badge.id}
                    badge={badge}
                    intlLocale={intlLocale}
                    unlockedSinceLabel={(date) => t('badges.unlockedSince', { date })}
                    tiersHeading={t('badges.tiersHeading')}
                  />
                ))}
              </div>
            ) : (
              <p className="mt-4 rounded-lg bg-[#16171d] px-4 py-3 text-sm text-[#867e8e]">
                {t('badges.discordEmpty')}
              </p>
            )
          ) : null}
        </section>
      ) : null}

      <BadgeGrid
        title={t('badges.sections.nitroTitle')}
        subtitle={
          discordSnapshot?.status === 'loaded'
            ? discordSnapshot.nitro.active
              ? t('badges.sections.nitroActiveSubtitle')
              : t('badges.sections.nitroInactiveSubtitle')
            : t('badges.sections.nitroSubtitle')
        }
        metaNote={
          nitroSinceFormatted ? t('badges.subscribedSince', { date: nitroSinceFormatted }) : null
        }
        badges={nitroBadges}
        unlockedIds={unlockedIds}
        currentBadgeId={currentNitroBadgeId}
      />

      <BadgeGrid
        title={t('badges.sections.boostTitle')}
        subtitle={
          discordSnapshot?.status === 'loaded'
            ? discordSnapshot.boost.active
              ? t('badges.sections.boostActiveSubtitle')
              : t('badges.sections.boostInactiveSubtitle')
            : t('badges.sections.boostSubtitle')
        }
        metaNote={
          boostSinceFormatted ? t('badges.boostingSince', { date: boostSinceFormatted }) : null
        }
        badges={boostBadges}
        unlockedIds={unlockedIds}
        currentBadgeId={currentBoostBadgeId}
      />
    </div>
  );
}
