'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  countActiveQuestFilters,
  filterAndSortQuests,
  normalizeDiscordQuest,
  type ConnectedAccountSummary,
  type NormalizedQuest,
  type QuestFilterCriteria,
  type QuestRewardCategory,
  type QuestSortOption,
  type QuestTaskCategory,
} from '@discord-utils/shared';
import { AddAccountGlyph, CloseCrossGlyph } from '@/components/icons/nav-icons';
import { ApiClientError, completeQuest, fetchLiveQuests } from '@/lib/api-client';
import { useDashboardAuth } from '../dashboard-auth-context';
import { UserAvatar } from '../user-avatar';
import { QuestCard, type LocalQuestProgressState } from './quest-card';
import { QuestDetailModal } from './quest-detail-modal';
import { QuestToolbar } from './quest-toolbar';
import {
  QUEST_REWARD_FILTER_OPTIONS,
  QUEST_TASK_FILTER_OPTIONS,
  STATIC_NORMALIZED_QUESTS,
} from './static-quests';

interface ActiveToast {
  message: string;
  undoHiddenQuestId?: string;
}

type FetchedQuestsOutcome =
  | {
      status: 'live';
      account: ConnectedAccountSummary;
      quests: readonly NormalizedQuest[];
      fetchedAt: string;
    }
  | { status: 'static' }
  | {
      status: 'error';
      account: ConnectedAccountSummary;
      message: string;
      isAuthError: boolean;
    };

interface FetchedQuestsRecord {
  accountId: string;
  requestKey: number;
  outcome: FetchedQuestsOutcome;
}

type LiveQuestsLoadState =
  FetchedQuestsOutcome | { status: 'loading'; account: ConnectedAccountSummary };

export function QuestsWorkspace() {
  const { activeConnectedAccount, isLoadingAccounts, openAddAccountModal } = useDashboardAuth();

  const [sortBy, setSortBy] = useState<QuestSortOption>('suggested');
  const [rewardFilters, setRewardFilters] = useState<QuestRewardCategory[]>([]);
  const [taskFilters, setTaskFilters] = useState<QuestTaskCategory[]>([]);
  const [hiddenIds, setHiddenIds] = useState<Set<string>>(() => new Set());
  const [progressById, setProgressById] = useState<Record<string, LocalQuestProgressState>>({});
  const [completingIds, setCompletingIds] = useState<Set<string>>(() => new Set());
  const [selectedQuest, setSelectedQuest] = useState<{
    quest: NormalizedQuest;
    autoStartVideo: boolean;
  } | null>(null);
  const [toast, setToast] = useState<ActiveToast | null>(null);
  const [refreshCounter, setRefreshCounter] = useState(0);
  const [previewStaticForKey, setPreviewStaticForKey] = useState<string | null>(null);
  const [fetchedRecord, setFetchedRecord] = useState<FetchedQuestsRecord | null>(null);

  const activeAccountSummary = useMemo<ConnectedAccountSummary | null>(() => {
    if (!activeConnectedAccount) {
      return null;
    }
    return {
      id: activeConnectedAccount.id,
      discordId: activeConnectedAccount.discordId,
      username: activeConnectedAccount.username,
      globalName: activeConnectedAccount.globalName,
      displayName: activeConnectedAccount.displayName,
      avatar: activeConnectedAccount.avatar,
      avatarUrl: activeConnectedAccount.avatarUrl,
    };
  }, [activeConnectedAccount]);

  const activeFetchKey = activeAccountSummary
    ? `${activeAccountSummary.id}:${refreshCounter}`
    : null;
  const previewStaticFallback = Boolean(activeFetchKey && previewStaticForKey === activeFetchKey);

  useEffect(() => {
    if (isLoadingAccounts || !activeAccountSummary) {
      return;
    }

    const controller = new AbortController();
    const accountId = activeAccountSummary.id;
    const requestKey = refreshCounter;

    void fetchLiveQuests(accountId, controller.signal)
      .then((response) => {
        if (response.source === 'discord' && response.account) {
          const normalized = response.quests.map((quest, index) =>
            normalizeDiscordQuest(quest, index),
          );
          setFetchedRecord({
            accountId,
            requestKey,
            outcome: {
              status: 'live',
              account: response.account,
              quests: normalized,
              fetchedAt: response.fetchedAt,
            },
          });
          return;
        }
        setFetchedRecord({
          accountId,
          requestKey,
          outcome: { status: 'static' },
        });
      })
      .catch((caught: unknown) => {
        if (caught instanceof DOMException && caught.name === 'AbortError') {
          return;
        }
        const message =
          caught instanceof ApiClientError
            ? caught.message
            : 'Could not reach the backend to fetch quests from Discord. Try again.';
        const isAuthError = caught instanceof ApiClientError && caught.status === 401;
        setFetchedRecord({
          accountId,
          requestKey,
          outcome: {
            status: 'error',
            account: activeAccountSummary,
            message,
            isAuthError,
          },
        });
      });

    return () => {
      controller.abort();
    };
  }, [activeAccountSummary, isLoadingAccounts, refreshCounter]);

  const loadState = useMemo<LiveQuestsLoadState>(() => {
    if (isLoadingAccounts || !activeAccountSummary) {
      return { status: 'static' };
    }

    if (
      fetchedRecord &&
      fetchedRecord.accountId === activeAccountSummary.id &&
      fetchedRecord.requestKey === refreshCounter
    ) {
      return fetchedRecord.outcome;
    }

    return { status: 'loading', account: activeAccountSummary };
  }, [isLoadingAccounts, activeAccountSummary, fetchedRecord, refreshCounter]);

  const sourceQuests = useMemo<readonly NormalizedQuest[]>(() => {
    if (loadState.status === 'live' && !previewStaticFallback) {
      return loadState.quests;
    }
    if (loadState.status === 'error' && !previewStaticFallback) {
      return [];
    }
    return STATIC_NORMALIZED_QUESTS;
  }, [loadState, previewStaticFallback]);

  const filterCriteria = useMemo<QuestFilterCriteria>(
    () => ({
      rewardCategories: rewardFilters,
      taskCategories: taskFilters,
      hiddenIds,
    }),
    [rewardFilters, taskFilters, hiddenIds],
  );

  const visibleQuests = useMemo(
    () => filterAndSortQuests(sourceQuests, filterCriteria, sortBy),
    [sourceQuests, filterCriteria, sortBy],
  );

  const activeFilterCount = countActiveQuestFilters(filterCriteria);

  const resolveQuestProgress = useCallback(
    (quest: NormalizedQuest): LocalQuestProgressState => {
      const localOverride = progressById[quest.id];
      if (localOverride) {
        return localOverride;
      }
      if (quest.isClaimed || quest.isCompleted) {
        return 'completed';
      }
      if (quest.isEnrolled) {
        return 'accepted';
      }
      return 'available';
    },
    [progressById],
  );

  const showToast = useCallback((nextToast: ActiveToast) => {
    setToast(nextToast);
  }, []);

  const toggleRewardFilter = useCallback((reward: QuestRewardCategory) => {
    setRewardFilters((current) =>
      current.includes(reward) ? current.filter((item) => item !== reward) : [...current, reward],
    );
  }, []);

  const toggleTaskFilter = useCallback((task: QuestTaskCategory) => {
    setTaskFilters((current) =>
      current.includes(task) ? current.filter((item) => item !== task) : [...current, task],
    );
  }, []);

  const resetFilters = useCallback(() => {
    setRewardFilters([]);
    setTaskFilters([]);
  }, []);

  const restoreHiddenQuests = useCallback(() => {
    setHiddenIds(new Set());
    setToast(null);
  }, []);

  const handleAcceptPreviewQuest = useCallback(
    (quest: NormalizedQuest) => {
      setProgressById((current) => ({ ...current, [quest.id]: 'accepted' }));
      showToast({ message: `Accepted ${quest.questName}.` });
    },
    [showToast],
  );

  const handleClaimPreviewReward = useCallback(
    (quest: NormalizedQuest) => {
      setProgressById((current) => ({ ...current, [quest.id]: 'completed' }));
      showToast({ message: `Claimed ${quest.rewardName} preview reward.` });
    },
    [showToast],
  );

  const handleCompleteQuest = useCallback(
    (quest: NormalizedQuest) => {
      if (loadState.status !== 'live' || previewStaticFallback || completingIds.has(quest.id)) {
        return;
      }

      setCompletingIds((current) => new Set(current).add(quest.id));
      showToast({ message: `Completing ${quest.questName}...` });

      void completeQuest(quest.id, loadState.account.id)
        .then((result) => {
          if (result.status === 'completed' || result.status === 'already_completed') {
            setProgressById((current) => ({ ...current, [quest.id]: 'completed' }));
            setRefreshCounter((current) => current + 1);
          }
          showToast({ message: result.message });
        })
        .catch((caught: unknown) => {
          showToast({
            message:
              caught instanceof ApiClientError
                ? caught.message
                : 'Could not complete the quest. Try again.',
          });
        })
        .finally(() => {
          setCompletingIds((current) => {
            const next = new Set(current);
            next.delete(quest.id);
            return next;
          });
        });
    },
    [completingIds, loadState, previewStaticFallback, showToast],
  );

  const handlePrimaryAction = useCallback(
    (quest: NormalizedQuest) => {
      if (loadState.status !== 'live' || previewStaticFallback) {
        if (quest.taskCategory === 'watch_video') {
          setSelectedQuest({ quest, autoStartVideo: true });
          return;
        }
        if (quest.taskCategory === 'launch_activity') {
          handleAcceptPreviewQuest(quest);
          setSelectedQuest({ quest, autoStartVideo: false });
          return;
        }
        handleAcceptPreviewQuest(quest);
        return;
      }

      handleCompleteQuest(quest);
    },
    [handleAcceptPreviewQuest, handleCompleteQuest, loadState.status, previewStaticFallback],
  );

  const handleOpenPreview = useCallback((quest: NormalizedQuest) => {
    setSelectedQuest({ quest, autoStartVideo: false });
  }, []);

  const handleCopyQuestId = useCallback(
    (quest: NormalizedQuest) => {
      if (typeof navigator !== 'undefined' && navigator.clipboard) {
        void navigator.clipboard.writeText(quest.id).catch(() => {
          // Clipboard API may be unavailable in restricted contexts.
        });
      }
      showToast({ message: `Copied quest ID ${quest.id}.` });
    },
    [showToast],
  );

  const handleHideQuest = useCallback(
    (quest: NormalizedQuest) => {
      setHiddenIds((current) => {
        const next = new Set(current);
        next.add(quest.id);
        return next;
      });
      showToast({
        message: `Hidden ${quest.questName}.`,
        undoHiddenQuestId: quest.id,
      });
    },
    [showToast],
  );

  const handleUndoHide = useCallback((questId: string) => {
    setHiddenIds((current) => {
      const next = new Set(current);
      next.delete(questId);
      return next;
    });
    setToast(null);
  }, []);

  const liveAccountUsername =
    loadState.status === 'live' && !previewStaticFallback ? loadState.account.username : null;

  return (
    <div className="w-full space-y-5">
      <QuestToolbar
        sortBy={sortBy}
        onSortChange={setSortBy}
        filters={filterCriteria}
        onToggleRewardFilter={toggleRewardFilter}
        onToggleTaskFilter={toggleTaskFilter}
        onResetFilters={resetFilters}
        hiddenCount={hiddenIds.size}
        onRestoreHidden={restoreHiddenQuests}
      />

      {!isLoadingAccounts && loadState.status === 'static' ? (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-[11px] border border-white/[0.08] bg-[#111216] px-4 py-3">
          <div className="flex min-w-0 items-center gap-3">
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#5865f2]/18 text-[#949cf7]">
              <AddAccountGlyph className="h-4 w-4" />
            </span>
            <p className="text-[13px] text-[#b5bac1]">
              Showing static preview quests. Connect a Discord account token via{' '}
              <span className="font-medium text-white">Add account</span> to load live quests from
              Discord.
            </p>
          </div>

          <button
            type="button"
            onClick={openAddAccountModal}
            className="h-8 shrink-0 cursor-pointer rounded-[8px] bg-[#5865f2] px-3.5 text-[12.5px] font-medium text-white transition-colors hover:bg-[#4752c4] active:scale-[0.98]"
          >
            Add account
          </button>
        </div>
      ) : null}

      {loadState.status === 'live' ? (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-[11px] border border-white/[0.08] bg-[#111216] px-4 py-2.5">
          <div className="flex min-w-0 items-center gap-2.5">
            <UserAvatar user={loadState.account} size={24} />
            <span className="inline-flex items-center gap-1.5 text-[13px] font-medium text-white">
              <span className="h-2 w-2 rounded-full bg-[#23a55a]" aria-hidden="true" />
              <span className="truncate">
                {previewStaticFallback
                  ? 'Previewing static quests'
                  : `Live quests for @${loadState.account.username}`}
              </span>
            </span>
            <span className="rounded-md bg-white/[0.06] px-2 py-0.5 font-mono text-[11px] text-[#b5bac1] tabular-nums">
              {previewStaticFallback ? STATIC_NORMALIZED_QUESTS.length : loadState.quests.length}{' '}
              total
            </span>
          </div>

          <div className="flex items-center gap-2">
            {previewStaticFallback ? (
              <button
                type="button"
                onClick={() => setPreviewStaticForKey(null)}
                className="h-8 cursor-pointer rounded-[8px] border border-white/[0.08] bg-[#24262d] px-3 text-[12px] font-medium text-[#f2f3f5] transition-colors hover:bg-[#2f323b]"
              >
                Back to live
              </button>
            ) : null}
            <button
              type="button"
              onClick={() => setRefreshCounter((current) => current + 1)}
              className="h-8 cursor-pointer rounded-[8px] border border-white/[0.08] bg-[#24262d] px-3 text-[12px] font-medium text-[#f2f3f5] transition-colors hover:bg-[#2f323b] active:scale-[0.98]"
            >
              Refresh
            </button>
          </div>
        </div>
      ) : null}

      {activeFilterCount > 0 ? (
        <div className="flex flex-wrap items-center gap-2">
          {rewardFilters.map((reward) => {
            const label =
              QUEST_REWARD_FILTER_OPTIONS.find((item) => item.value === reward)?.label ?? reward;
            return (
              <button
                key={reward}
                type="button"
                onClick={() => toggleRewardFilter(reward)}
                className="inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-[#5865f2]/45 bg-[#5865f2]/15 px-2.5 py-1 text-xs font-medium text-[#d4d8ff] transition-colors hover:bg-[#5865f2]/25"
              >
                <span>{label}</span>
                <CloseCrossGlyph className="h-3 w-3" />
              </button>
            );
          })}

          {taskFilters.map((task) => {
            const label =
              QUEST_TASK_FILTER_OPTIONS.find((item) => item.value === task)?.label ?? task;
            return (
              <button
                key={task}
                type="button"
                onClick={() => toggleTaskFilter(task)}
                className="inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-[#5865f2]/45 bg-[#5865f2]/15 px-2.5 py-1 text-xs font-medium text-[#d4d8ff] transition-colors hover:bg-[#5865f2]/25"
              >
                <span>{label}</span>
                <CloseCrossGlyph className="h-3 w-3" />
              </button>
            );
          })}

          <button
            type="button"
            onClick={resetFilters}
            className="cursor-pointer px-1.5 text-xs font-medium text-[#949ba4] transition-colors hover:text-white"
          >
            Clear all
          </button>
        </div>
      ) : null}

      {loadState.status === 'loading' ? (
        <QuestsLoadingSkeletonGrid account={loadState.account} />
      ) : loadState.status === 'error' && !previewStaticFallback ? (
        <section
          role="alert"
          className="flex flex-col items-center justify-center rounded-[12px] border border-rose-500/25 bg-[#111216] px-6 py-14 text-center"
        >
          <p className="text-base font-semibold text-[#f2f3f5]">
            Could not load quests for @{loadState.account.username}
          </p>
          <p className="mt-1.5 max-w-md text-sm text-[#b5bac1]">{loadState.message}</p>
          <div className="mt-5 flex flex-wrap items-center justify-center gap-2.5">
            {loadState.isAuthError ? (
              <button
                type="button"
                onClick={openAddAccountModal}
                className="h-9 cursor-pointer rounded-[8px] bg-[#5865f2] px-4 text-[13px] font-medium text-white transition-colors hover:bg-[#4752c4]"
              >
                Update token
              </button>
            ) : null}
            <button
              type="button"
              onClick={() => setRefreshCounter((current) => current + 1)}
              className="h-9 cursor-pointer rounded-[8px] border border-white/[0.08] bg-[#24262d] px-4 text-[13px] font-medium text-[#f2f3f5] transition-colors hover:bg-[#2f323b]"
            >
              Try again
            </button>
            <button
              type="button"
              onClick={() => setPreviewStaticForKey(activeFetchKey)}
              className="h-9 cursor-pointer rounded-[8px] px-3 text-[13px] font-medium text-[#949ba4] transition-colors hover:text-white"
            >
              View sample quests
            </button>
          </div>
        </section>
      ) : visibleQuests.length > 0 ? (
        <section
          aria-label="Available quests grid"
          className="grid grid-cols-1 gap-5 md:grid-cols-2 xl:grid-cols-3"
        >
          {visibleQuests.map((quest) => (
            <QuestCard
              key={quest.id}
              quest={quest}
              progressState={resolveQuestProgress(quest)}
              isCompleting={completingIds.has(quest.id)}
              onPrimaryAction={handlePrimaryAction}
              onSecondaryAction={handleOpenPreview}
              onOpenPreview={handleOpenPreview}
              onCopyQuestId={handleCopyQuestId}
              onHideQuest={handleHideQuest}
            />
          ))}
        </section>
      ) : loadState.status === 'live' && loadState.quests.length === 0 && !previewStaticFallback ? (
        <section className="flex flex-col items-center justify-center rounded-[12px] border border-white/[0.08] bg-[#111216] px-6 py-16 text-center">
          <p className="text-base font-semibold text-[#f2f3f5]">
            No active quests on @{loadState.account.username} right now
          </p>
          <p className="mt-1.5 max-w-sm text-sm text-[#949ba4]">
            Discord did not return any available quests for this account at the moment. You can
            refresh, switch accounts, or preview sample quests.
          </p>
          <div className="mt-5 flex flex-wrap items-center justify-center gap-2.5">
            <button
              type="button"
              onClick={() => setRefreshCounter((current) => current + 1)}
              className="h-9 cursor-pointer rounded-[8px] bg-[#5865f2] px-4 text-[13px] font-medium text-white transition-colors hover:bg-[#4752c4]"
            >
              Refresh quests
            </button>
            <button
              type="button"
              onClick={() => setPreviewStaticForKey(activeFetchKey)}
              className="h-9 cursor-pointer rounded-[8px] border border-white/[0.08] bg-[#24262d] px-4 text-[13px] font-medium text-[#f2f3f5] transition-colors hover:bg-[#2f323b]"
            >
              Preview sample quests
            </button>
          </div>
        </section>
      ) : (
        <section className="flex flex-col items-center justify-center rounded-[12px] border border-white/[0.08] bg-[#111216] px-6 py-16 text-center">
          <p className="text-base font-semibold text-[#f2f3f5]">No quests match your filters</p>
          <p className="mt-1.5 max-w-sm text-sm text-[#949ba4]">
            Try clearing your active filters or restoring any quests you hid to view all available
            quests.
          </p>
          <div className="mt-5 flex flex-wrap items-center justify-center gap-2.5">
            {activeFilterCount > 0 ? (
              <button
                type="button"
                onClick={resetFilters}
                className="h-9 cursor-pointer rounded-[8px] bg-[#5865f2] px-4 text-[13px] font-medium text-white transition-colors hover:bg-[#4752c4]"
              >
                Reset filters
              </button>
            ) : null}
            {hiddenIds.size > 0 ? (
              <button
                type="button"
                onClick={restoreHiddenQuests}
                className="h-9 cursor-pointer rounded-[8px] border border-white/[0.08] bg-[#24262d] px-4 text-[13px] font-medium text-[#f2f3f5] transition-colors hover:bg-[#2f323b]"
              >
                Restore hidden ({hiddenIds.size})
              </button>
            ) : null}
          </div>
        </section>
      )}

      {toast ? (
        <div
          role="status"
          aria-live="polite"
          className="du-popover-in fixed right-6 bottom-6 z-40 flex items-center gap-3 rounded-[10px] border border-white/[0.1] bg-[#181920] px-4 py-2.5 text-[13px] text-[#f2f3f5] shadow-[0_16px_42px_rgba(0,0,0,0.65)]"
        >
          <span>{toast.message}</span>
          {toast.undoHiddenQuestId ? (
            <button
              type="button"
              onClick={() => {
                if (toast.undoHiddenQuestId) {
                  handleUndoHide(toast.undoHiddenQuestId);
                }
              }}
              className="cursor-pointer font-semibold text-[#949cf7] transition-colors hover:text-white"
            >
              Undo
            </button>
          ) : null}
          <button
            type="button"
            onClick={() => setToast(null)}
            aria-label="Dismiss notification"
            className="cursor-pointer text-[#949ba4] transition-colors hover:text-white"
          >
            <CloseCrossGlyph className="h-3.5 w-3.5" />
          </button>
        </div>
      ) : null}

      <QuestDetailModal
        quest={selectedQuest?.quest ?? null}
        progressState={selectedQuest ? resolveQuestProgress(selectedQuest.quest) : 'available'}
        autoStartVideo={selectedQuest?.autoStartVideo ?? false}
        isCompleting={selectedQuest ? completingIds.has(selectedQuest.quest.id) : false}
        liveAccountUsername={liveAccountUsername}
        onClose={() => setSelectedQuest(null)}
        onAcceptQuest={handlePrimaryAction}
        onCompleteQuest={handleClaimPreviewReward}
        onCopyQuestId={handleCopyQuestId}
      />
    </div>
  );
}

function QuestsLoadingSkeletonGrid({ account }: { account: ConnectedAccountSummary }) {
  return (
    <div
      aria-busy="true"
      aria-label={`Loading quests for ${account.username}`}
      className="space-y-4"
    >
      <div className="flex items-center gap-2.5 rounded-[11px] border border-white/[0.08] bg-[#111216] px-4 py-2.5 text-[13px] text-[#949ba4]">
        <UserAvatar user={account} size={24} />
        <span>Fetching available quests from Discord for @{account.username}...</span>
      </div>

      <div className="grid grid-cols-1 gap-5 md:grid-cols-2 xl:grid-cols-3">
        {Array.from({ length: 6 }).map((_, index) => (
          <div
            key={index}
            className="overflow-hidden rounded-[12px] border border-white/[0.08] bg-[#111216]"
          >
            <div className="h-[146px] animate-pulse bg-white/[0.05]" />
            <div className="flex items-start gap-3.5 px-4 pt-3.5 pb-4">
              <div className="h-[68px] w-[68px] shrink-0 animate-pulse rounded-[10px] bg-white/[0.07]" />
              <div className="flex-1 space-y-2 pt-1">
                <div className="h-3 w-2/3 animate-pulse rounded bg-white/[0.08]" />
                <div className="h-4 w-1/2 animate-pulse rounded bg-white/[0.08]" />
                <div className="h-3 w-full animate-pulse rounded bg-white/[0.05]" />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-2.5 px-4 pb-4">
              <div className="h-9 animate-pulse rounded-[8px] bg-white/[0.05]" />
              <div className="h-9 animate-pulse rounded-[8px] bg-[#5865f2]/25" />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
