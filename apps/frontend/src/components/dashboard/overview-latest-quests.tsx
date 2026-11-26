'use client';

import { useMemo, useSyncExternalStore } from 'react';
import { isQuestExpired, normalizeDiscordQuest, type NormalizedQuest } from '@discord-utils/shared';
import { useT } from 'next-i18next/client';
import { LocalizedLink, useAppLanguage } from '@/components/i18n/localized-link';
import { getLocalizedQuestEyebrow, getLocalizedQuestRewardHeading } from '@/lib/quest-i18n';
import {
  getClientQuestsCacheSnapshot,
  getFreshCachedQuestsFromStore,
  getServerQuestsCacheSnapshot,
  subscribeQuestsCache,
} from '@/lib/quests-storage';
import { useDashboardAuth } from './dashboard-auth-context';
import { QuestBannerMedia, QuestLogotype, QuestRewardArtwork } from './quests/quest-artwork';
import { DiscordOrbInlineGlyph, VerifiedPartnerBadge } from './quests/quest-glyphs';
import { STATIC_NORMALIZED_QUESTS } from './quests/static-quests';

const LATEST_COUNT = 3;

function newestFirst(quests: readonly NormalizedQuest[]): NormalizedQuest[] {
  return [...quests]
    .filter((quest) => !isQuestExpired(quest.expiresAt))
    .sort((a, b) => Date.parse(b.startsAt) - Date.parse(a.startsAt))
    .slice(0, LATEST_COUNT);
}

function LatestQuestTile({ quest }: { quest: NormalizedQuest }) {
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
            <span className="shrink-0 text-[#949ba4] tabular-nums">
              {t('card.ends', { date: quest.endsLabel })}
            </span>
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
  const { activeConnectedAccount } = useDashboardAuth();
  const cache = useSyncExternalStore(
    subscribeQuestsCache,
    getClientQuestsCacheSnapshot,
    getServerQuestsCacheSnapshot,
  );

  const { quests, isLive } = useMemo(() => {
    const entry = activeConnectedAccount
      ? getFreshCachedQuestsFromStore(cache, activeConnectedAccount.id)
      : null;
    if (entry) {
      return {
        quests: newestFirst(
          entry.quests.map((quest, index) => normalizeDiscordQuest(quest, index)),
        ),
        isLive: true,
      };
    }
    return { quests: newestFirst(STATIC_NORMALIZED_QUESTS), isLive: false };
  }, [activeConnectedAccount, cache]);

  return (
    <section aria-labelledby="latest-quests-heading" className="space-y-4">
      <div className="flex items-end justify-between gap-4">
        <div>
          <h2 id="latest-quests-heading" className="text-lg font-semibold tracking-[-0.02em]">
            {t('overview.latestQuests')}
          </h2>
          <p className="mt-0.5 text-[13px] text-[#949ba4]">
            {isLive ? t('overview.latestLiveSubtitle') : t('overview.latestSampleSubtitle')}
          </p>
        </div>
        <LocalizedLink href="/dashboard/quests" className="du-btn du-btn-neutral shrink-0">
          {t('overview.viewAll')}
        </LocalizedLink>
      </div>

      {quests.length ? (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {quests.map((quest) => (
            <LatestQuestTile key={quest.id} quest={quest} />
          ))}
        </div>
      ) : (
        <p className="rounded-xl bg-[#121318] px-4 py-8 text-center text-[13px] text-[#949ba4]">
          {t('overview.noActiveQuests')}
        </p>
      )}
    </section>
  );
}
