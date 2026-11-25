'use client';

import { useEffect, useMemo, useState } from 'react';
import {
  BOOST_BADGE_CATALOG,
  LEVEL_BADGE_CATALOG,
  NITRO_BADGE_CATALOG,
  type BadgeDefinition,
  type UserBadgesResponse,
} from '@discord-utils/shared';
import { ApiClientError, fetchUserBadges, syncUserBadges } from '@/lib/api-client';
import { countCompletedQuests, useCompletedQuestsStore } from '@/lib/completed-quests-store';
import { useDashboardAuth } from './dashboard-auth-context';

function BadgeImage({ src, alt, className }: { src: string; alt: string; className: string }) {
  const safeSrc = src.startsWith('/') ? src : null;
  if (!safeSrc) return null;

  return (
    // Local public/ assets — avoid next/image relative-src parse errors.
    // eslint-disable-next-line @next/next/no-img-element
    <img src={safeSrc} alt={alt} className={className} />
  );
}

function NewPill() {
  return (
    <span className="inline-flex items-center rounded-md bg-[#5865f2] px-2 py-0.5 text-[10px] font-semibold uppercase tracking-[0.04em] text-white">
      New
    </span>
  );
}

function BadgeGrid({
  title,
  subtitle,
  badges,
  unlockedIds,
}: {
  title: string;
  subtitle: string;
  badges: readonly BadgeDefinition[];
  unlockedIds: ReadonlySet<string>;
}) {
  return (
    <section className="rounded-xl bg-[#121318] p-5 sm:p-6">
      <div className="space-y-1">
        <div className="flex items-center gap-2">
          <h2 className="text-lg font-medium tracking-[-0.02em] text-white">{title}</h2>
          <NewPill />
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
  const { activeConnectedAccount } = useDashboardAuth();
  const accountId = activeConnectedAccount?.id ?? null;
  const completedStore = useCompletedQuestsStore();
  const localQuestIds = useMemo(
    () => (accountId ? (completedStore[accountId] ?? []) : []),
    [accountId, completedStore],
  );
  const [loadState, setLoadState] = useState<BadgeLoadState | null>(null);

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
            ? await syncUserBadges({ questIds }, targetAccountId, controller.signal)
            : await fetchUserBadges(targetAccountId, controller.signal);
        if (!controller.signal.aborted) {
          setLoadState({ accountId: targetAccountId, status: 'ready', badges: response });
        }
      } catch (err: unknown) {
        if (controller.signal.aborted) return;
        const message =
          err instanceof ApiClientError
            ? err.message
            : 'Could not load badge progress. Try again in a moment.';
        setLoadState({ accountId: targetAccountId, status: 'error', message });
      }
    })();

    return () => controller.abort();
  }, [accountId, completedStore, localQuestIds]);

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

  return (
    <div className="space-y-6">
      <header className="space-y-1.5">
        <div className="flex items-center gap-2.5">
          <h1 className="text-2xl font-medium tracking-[-0.03em] text-white sm:text-3xl">Badges</h1>
          <NewPill />
        </div>
        <p className="max-w-2xl text-sm text-[#867e8e]">
          Level badges unlock automatically as you complete Discord Quests. Nitro and Boost
          collections stay available for reference.
        </p>
      </header>

      {!accountId ? (
        <p className="rounded-xl bg-[#121318] px-4 py-3 text-sm text-[#867e8e]">
          Connect a Discord account to track quest completions and unlock level badges.
        </p>
      ) : null}

      {isLoading ? (
        <p className="rounded-xl bg-[#121318] px-4 py-3 text-sm text-[#867e8e]">
          Loading badge progress…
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
              <p className="text-xs uppercase tracking-[0.08em] text-[#867e8e]">Quest level</p>
              <p className="text-2xl font-medium tracking-[-0.02em] text-white">
                Level {badges.level.level}
              </p>
              <p className="text-sm text-[#867e8e]">
                {badges.completedQuests} completed quest
                {badges.completedQuests === 1 ? '' : 's'}
                {badges.level.nextThreshold === null
                  ? ' · max level'
                  : ` · ${badges.level.remaining} to next level`}
              </p>
            </div>
            {badges.newlyUnlocked.length > 0 ? (
              <p className="text-sm text-[#22ff73]">
                Newly unlocked: {badges.newlyUnlocked.join(', ')}
              </p>
            ) : null}
          </div>
          <div
            className="mt-4 h-2 overflow-hidden rounded bg-[#18191f]"
            role="progressbar"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={Math.round(badges.level.progress * 100)}
            aria-label="Progress toward next quest level"
          >
            <div
              className="h-full rounded bg-[#5865f2] transition-[width] duration-300"
              style={{ width: `${Math.round(badges.level.progress * 100)}%` }}
            />
          </div>
        </section>
      ) : null}

      <BadgeGrid
        title="Quest levels"
        subtitle="Awarded when your completed-quest count hits each milestone."
        badges={levelBadges}
        unlockedIds={unlockedIds}
      />

      <BadgeGrid
        title="Nitro"
        subtitle="Discord Nitro badge set for reference."
        badges={nitroBadges}
        unlockedIds={unlockedIds}
      />

      <BadgeGrid
        title="Server Boost"
        subtitle="Server Boosting badge set for reference."
        badges={boostBadges}
        unlockedIds={unlockedIds}
      />
    </div>
  );
}
