'use client';

import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { isQuestExpired, normalizeDiscordQuest, type NormalizedQuest } from '@discord-utils/shared';
import { useT } from 'next-i18next/client';
import { LocalizedLink, useAppLanguage } from '@/components/i18n/localized-link';
import { ApiClientError } from '@/lib/api-client';
import { DiscordLocalError } from '@/lib/discord-local-client';
import { useExecutionMode } from '@/lib/execution-mode-storage';
import { fetchQuestsForMode } from '@/lib/local-quest-runner';
import { getLocalizedQuestEyebrow, getLocalizedQuestRewardHeading } from '@/lib/quest-i18n';
import {
  getClientQuestsCacheSnapshot,
  getFreshCachedQuestsFromStore,
  getServerQuestsCacheSnapshot,
  subscribeQuestsCache,
  writeCachedLiveQuests,
} from '@/lib/quests-storage';
import { useDashboardAuth } from './dashboard-auth-context';
import { QuestBannerMedia, QuestLogotype, QuestRewardArtwork } from './quests/quest-artwork';
import { DiscordOrbInlineGlyph, VerifiedPartnerBadge } from './quests/quest-glyphs';
import { STATIC_NORMALIZED_QUESTS } from './quests/static-quests';

const LATEST_COUNT = 3;

function newestFirst(quests: readonly NormalizedQuest[]): NormalizedQuest[] {
  return [...quests]
    .sort((a, b) => Date.parse(b.startsAt) - Date.parse(a.startsAt))
    .slice(0, LATEST_COUNT);
}

function LatestQuestTile({ quest, showEndDate }: { quest: NormalizedQuest; showEndDate: boolean }) {
  const { t } = useT('quests');
  const language = useAppLanguage();
  const translateQuest = (key: string, options: Record<string, unknown>) => t(key, options);
  const localizedEyebrow = getLocalizedQuestEyebrow(quest, translateQuest);
  const localizedRewardHeading = getLocalizedQuestRewardHeading(quest, language, translateQuest);

  return (
    <LocalizedLink
      href="/dashboard/quests"
      className="group flex flex-col overflow-hidden rounded-xl bg-[#121318] transition-transform duration-300 ease-out outline-none hover:-translate-y-1 focus-visible:-translate-y-1"
    >
      <div className="relative h-[120px] shrink-0 overflow-hidden bg-[#181920]">
        <div className="absolute inset-0 transition-transform duration-700 ease-out group-hover:scale-[1.04]">
          <QuestBannerMedia quest={quest} />
        </div>
        <div
          aria-hidden="true"
          className="absolute inset-0 bg-gradient-to-b from-black/20 via-transparent to-[#121318]"
        />
        <div className="absolute inset-x-3 bottom-2 flex flex-col gap-1.5">
          <QuestLogotype quest={quest} />
          <div className="flex items-center justify-between gap-2 text-[12px]">
            <span className="flex min-w-0 items-center gap-1.5">
              <span className="text-[#949ba4]">{t('card.promotedBy')}</span>
              <VerifiedPartnerBadge className="size-[13px] shrink-0" />
              <span className="truncate font-medium text-[#f2f3f5]">{quest.sponsor}</span>
            </span>
            {showEndDate ? (
              <span className="shrink-0 text-[#949ba4] tabular-nums">
                {t('card.ends', { date: quest.endsLabel })}
              </span>
            ) : null}
          </div>
        </div>
      </div>

      <div className="flex items-center gap-3 px-3.5 py-3.5">
        <QuestRewardArtwork quest={quest} />
        <div className="min-w-0">
          <p className="truncate text-[11px] font-bold tracking-[0.025em] text-[#949cf7] uppercase">
            {localizedEyebrow}
          </p>
          {quest.rewardCategory === 'orbs' ? (
            <p className="mt-0.5 flex items-center gap-1.5 text-[14px] font-semibold text-[#f2f3f5]">
              {t('card.claim')}
              <DiscordOrbInlineGlyph className="size-[14px] shrink-0" />
              <span dir="ltr" className="truncate">
                {quest.rewardName}
              </span>
            </p>
          ) : (
            <p className="mt-0.5 line-clamp-1 text-[14px] font-semibold text-[#f2f3f5]">
              {localizedRewardHeading}
            </p>
          )}
        </div>
      </div>
    </LocalizedLink>
  );
}

export function OverviewLatestQuests() {
  const { t } = useT('dashboard');
  const { activeConnectedAccount, isLoadingAccounts } = useDashboardAuth();
  const cache = useSyncExternalStore(
    subscribeQuestsCache,
    getClientQuestsCacheSnapshot,
    getServerQuestsCacheSnapshot,
  );

  const liveEntry = activeConnectedAccount
    ? getFreshCachedQuestsFromStore(cache, activeConnectedAccount.id)
    : null;
  const isSample = !isLoadingAccounts && !activeConnectedAccount;
  const executionMode = useExecutionMode();
  const [requestState, setRequestState] = useState<
    | { accountId: string; status: 'loading' }
    | { accountId: string; status: 'error'; message: string | null }
    | null
  >(null);
  const controllerRef = useRef<AbortController | null>(null);
  const accountId = activeConnectedAccount?.id ?? null;

  const request = requestState?.accountId === accountId ? requestState : null;

  useEffect(() => () => controllerRef.current?.abort(), [accountId]);

  // Discord is only contacted when the user asks, never on page load.
  function loadLatestQuests() {
    if (!activeConnectedAccount) return;
    controllerRef.current?.abort();
    const controller = new AbortController();
    controllerRef.current = controller;
    const targetId = activeConnectedAccount.id;
    setRequestState({ accountId: targetId, status: 'loading' });
    fetchQuestsForMode(activeConnectedAccount, executionMode, controller.signal)
      .then((response) => {
        if (controller.signal.aborted) return;
        if (response.source !== 'discord' || !response.account) {
          setRequestState({ accountId: targetId, status: 'error', message: null });
          return;
        }
        writeCachedLiveQuests(targetId, {
          account: response.account,
          fetchedAt: response.fetchedAt,
          quests: response.quests,
        });
        setRequestState(null);
      })
      .catch((caught: unknown) => {
        if (controller.signal.aborted) return;
        const isKnown = caught instanceof DiscordLocalError || caught instanceof ApiClientError;
        setRequestState({
          accountId: targetId,
          status: 'error',
          message: isKnown ? caught.message : null,
        });
      });
  }

  const needsQuestsPage = !isLoadingAccounts && activeConnectedAccount !== null && !liveEntry;
  const isLoading = isLoadingAccounts || request?.status === 'loading';
  const quests = useMemo(() => {
    if (isSample) return newestFirst(STATIC_NORMALIZED_QUESTS);
    if (!liveEntry) return [];
    return newestFirst(
      liveEntry.quests
        .map((quest, index) => normalizeDiscordQuest(quest, index))
        .filter((quest) => !isQuestExpired(quest.expiresAt)),
    );
  }, [isSample, liveEntry]);

  return (
    <section aria-labelledby="latest-quests-heading" className="space-y-4">
      <div className="flex items-end justify-between gap-4">
        <div>
          <h2 id="latest-quests-heading" className="text-lg font-semibold tracking-[-0.02em]">
            {t('overview.latestQuests')}
          </h2>
          <p className="mt-0.5 text-[13px] text-[#949ba4]">
            {isSample ? t('overview.latestSampleSubtitle') : t('overview.latestLiveSubtitle')}
          </p>
        </div>
        <LocalizedLink href="/dashboard/quests" className="du-btn du-btn-neutral shrink-0">
          {t('overview.viewAll')}
        </LocalizedLink>
      </div>

      {isLoading ? (
        <div aria-busy="true" className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {Array.from({ length: LATEST_COUNT }, (_, index) => (
            <div
              key={index}
              className="h-[190px] animate-pulse rounded-xl bg-[#121318] motion-reduce:animate-none"
            />
          ))}
        </div>
      ) : needsQuestsPage ? (
        <div className="flex flex-col items-center gap-3 rounded-xl bg-[#121318] px-4 py-8 text-center">
          <p
            dir="auto"
            role={request?.status === 'error' ? 'alert' : undefined}
            className="max-w-lg text-[13px] text-[#dbdee1]"
          >
            {request?.status === 'error'
              ? (request.message ?? t('overview.questsLoadFailed'))
              : t('overview.questsNotLoaded')}
          </p>
          <button type="button" onClick={loadLatestQuests} className="du-btn du-btn-primary">
            {request?.status === 'error' ? t('overview.retryQuests') : t('overview.showLatest')}
          </button>
        </div>
      ) : quests.length ? (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {quests.map((quest) => (
            <LatestQuestTile key={quest.id} quest={quest} showEndDate={!isSample} />
          ))}
        </div>
      ) : (
        <p className="rounded-xl bg-[#121318] px-4 py-8 text-center text-[13px] text-[#949ba4]">
          {t('overview.noActiveQuests')}
        </p>
      )}

      {!isSample && !needsQuestsPage && !isLoading ? (
        <LocalizedLink
          href="/dashboard/quests"
          className="flex items-center justify-center gap-1.5 rounded-xl bg-[#121318] px-4 py-3 text-[13px] font-medium text-[#c9cdfb] transition-colors hover:bg-[#181920] hover:text-white"
        >
          {t('overview.fullDetails')}
          <span aria-hidden="true" className="rtl:-scale-x-100">
            →
          </span>
        </LocalizedLink>
      ) : null}
    </section>
  );
}
