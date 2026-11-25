'use client';

import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import {
  countActiveQuestFilters,
  filterAndSortQuests,
  formatQuestDuration,
  normalizeDiscordQuest,
  QUEST_COMPLETE_ALL_DELAY_MS,
  type ConnectedAccountSummary,
  type NormalizedQuest,
  type QuestExecutionMode,
  type QuestFilterCriteria,
  type QuestRewardCategory,
  type QuestSortOption,
  type QuestTaskCategory,
} from '@discord-utils/shared';
import { AddAccountGlyph, CloseCrossGlyph } from '@/components/icons/nav-icons';
import { ApiClientError } from '@/lib/api-client';
import { DiscordLocalError, getLocalDiscordServerNowMs } from '@/lib/discord-local-client';
import { useExecutionMode, writeExecutionMode } from '@/lib/execution-mode-storage';
import { fetchQuestsForMode } from '@/lib/local-quest-runner';
import { clearAllCachedLocalTokens } from '@/lib/local-token-store';
import {
  buildQuestAccountKey,
  cancelAllActiveQuestCompletions,
  cancelCompleteAllForAccount,
  getAccountQuestQueue,
  getQuestQueuePosition,
  getSimulatedQuestProgress,
  hasCompletingQuestsForAccount,
  reconcileCompletedQuests,
  startCompleteAllQuests,
  startQuestCompletion,
  syncSimulatedProgressFromQuests,
  useQuestCompletionStore,
} from '@/lib/quest-completion-store';
import type { SimulatedQuestProgressEntry } from '@/lib/quest-simulated-progress';
import {
  getClientQuestPreferencesSnapshot,
  getClientQuestsCacheSnapshot,
  getFreshCachedQuestsFromStore,
  getServerQuestPreferencesSnapshot,
  getServerQuestsCacheSnapshot,
  QUESTS_CACHE_TTL_MS,
  readCachedLiveQuests,
  subscribeQuestPreferences,
  subscribeQuestsCache,
  writeCachedLiveQuests,
  writeQuestPreferences,
} from '@/lib/quests-storage';
import { useDashboardAuth } from '../dashboard-auth-context';
import { UserAvatar } from '../user-avatar';
import { QuestCard, type QuestProgressState } from './quest-card';
import { QuestDetailModal } from './quest-detail-modal';
import { QuestToolbar } from './quest-toolbar';
import { STATIC_NORMALIZED_QUESTS } from './static-quests';

interface ActiveToast {
  message: string;
  undoHiddenQuestId?: string;
}

interface ForceRefreshRequest {
  accountId: string;
  nonce: number;
}

interface QuestsFetchError {
  accountId: string;
  message: string;
  isAuthError: boolean;
}

type LiveQuestsLoadState =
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
    }
  | { status: 'loading'; account: ConnectedAccountSummary };

export function QuestsWorkspace() {
  const { activeConnectedAccount, connectedAccounts, isLoadingAccounts, openAddAccountModal } =
    useDashboardAuth();

  const preferences = useSyncExternalStore(
    subscribeQuestPreferences,
    getClientQuestPreferencesSnapshot,
    getServerQuestPreferencesSnapshot,
  );
  const questsCache = useSyncExternalStore(
    subscribeQuestsCache,
    getClientQuestsCacheSnapshot,
    getServerQuestsCacheSnapshot,
  );

  const completionState = useQuestCompletionStore();
  const executionMode = useExecutionMode();
  const lastSeenNotificationIdRef = useRef<number>(completionState.lastNotification?.id ?? 0);
  const [hiddenIds, setHiddenIds] = useState<Set<string>>(() => new Set());
  const [selectedQuestId, setSelectedQuestId] = useState<string | null>(null);
  const [toast, setToast] = useState<ActiveToast | null>(null);
  const [forceRefresh, setForceRefresh] = useState<ForceRefreshRequest | null>(null);
  const [fetchError, setFetchError] = useState<QuestsFetchError | null>(null);
  const [previewStaticAccountId, setPreviewStaticAccountId] = useState<string | null>(null);
  const [expiryTickMs, setExpiryTickMs] = useState<number>(() => Date.now());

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

  const cachedEntry = useMemo(() => {
    if (!activeAccountSummary) {
      return null;
    }
    const rawEntry = questsCache[activeAccountSummary.id];
    if (!rawEntry) {
      return null;
    }
    const checkNowMs = Math.max(expiryTickMs, rawEntry.cachedAt);
    return getFreshCachedQuestsFromStore(questsCache, activeAccountSummary.id, checkNowMs);
  }, [activeAccountSummary, expiryTickMs, questsCache]);

  const hasFreshCache = cachedEntry !== null;

  const normalizedCachedQuests = useMemo<readonly NormalizedQuest[] | null>(() => {
    if (!cachedEntry) {
      return null;
    }
    return cachedEntry.quests.map((quest, index) => normalizeDiscordQuest(quest, index));
  }, [cachedEntry]);

  const previewStaticFallback = Boolean(
    activeAccountSummary && previewStaticAccountId === activeAccountSummary.id,
  );

  const isForceRefreshingActive = Boolean(
    activeAccountSummary && forceRefresh && forceRefresh.accountId === activeAccountSummary.id,
  );

  useEffect(() => {
    if (isLoadingAccounts || !activeAccountSummary) {
      return;
    }

    const accountId = activeAccountSummary.id;
    const isForced = forceRefresh !== null && forceRefresh.accountId === accountId;
    const forceNonce = isForced ? forceRefresh.nonce : null;

    if (!isForced && readCachedLiveQuests(accountId)) {
      return;
    }

    const controller = new AbortController();

    void fetchQuestsForMode(activeAccountSummary, executionMode, controller.signal)
      .then((response) => {
        if (response.source === 'discord' && response.account) {
          writeCachedLiveQuests(accountId, {
            account: response.account,
            fetchedAt: response.fetchedAt,
            quests: response.quests,
          });
          setFetchError((current) => (current?.accountId === accountId ? null : current));

          const normalized = response.quests.map((quest, index) =>
            normalizeDiscordQuest(quest, index),
          );
          reconcileCompletedQuests(accountId, normalized);
          syncSimulatedProgressFromQuests(accountId, normalized);
        }
      })
      .catch((caught: unknown) => {
        if (caught instanceof DOMException && caught.name === 'AbortError') {
          return;
        }
        const message =
          caught instanceof DiscordLocalError || caught instanceof ApiClientError
            ? caught.message
            : executionMode === 'local'
              ? 'Could not reach Discord directly from your browser. Try again or switch to Server Mode.'
              : 'Could not reach the backend to fetch quests from Discord. Try again.';
        const isAuthError =
          (caught instanceof ApiClientError && caught.status === 401) ||
          (caught instanceof DiscordLocalError && caught.isAuthError);

        if (isForced && readCachedLiveQuests(accountId)) {
          setToast({ message });
        } else {
          setFetchError({
            accountId,
            message,
            isAuthError,
          });
        }
      })
      .finally(() => {
        if (!controller.signal.aborted && forceNonce !== null) {
          setForceRefresh((current) =>
            current && current.accountId === accountId && current.nonce === forceNonce
              ? null
              : current,
          );
        }
      });

    return () => {
      controller.abort();
    };
  }, [activeAccountSummary, executionMode, forceRefresh, hasFreshCache, isLoadingAccounts]);

  const hasActiveCompletionForAccount = Boolean(
    activeAccountSummary && hasCompletingQuestsForAccount(completionState, activeAccountSummary.id),
  );

  const activeQueue = useMemo(
    () =>
      activeAccountSummary && !previewStaticFallback
        ? getAccountQuestQueue(completionState, activeAccountSummary.id)
        : null,
    [activeAccountSummary, completionState, previewStaticFallback],
  );

  const isCompleteAllActive = activeQueue !== null;
  const cooldownEndsAtMs = activeQueue?.cooldownEndsAtMs ?? null;
  const [cooldownNowMs, setCooldownNowMs] = useState<number>(() => Date.now());

  useEffect(() => {
    if (cooldownEndsAtMs === null) {
      return;
    }

    const intervalId = window.setInterval(() => {
      setCooldownNowMs(Date.now());
    }, 500);

    return () => {
      window.clearInterval(intervalId);
    };
  }, [cooldownEndsAtMs]);

  const cooldownRemainingSeconds =
    cooldownEndsAtMs !== null
      ? Math.ceil(
          Math.min(QUEST_COMPLETE_ALL_DELAY_MS, Math.max(0, cooldownEndsAtMs - cooldownNowMs)) /
            1000,
        )
      : null;

  useEffect(() => {
    const notification = completionState.lastNotification;
    if (!notification || notification.id <= lastSeenNotificationIdRef.current) {
      return;
    }
    lastSeenNotificationIdRef.current = notification.id;
    setToast({ message: notification.message });
  }, [completionState.lastNotification]);

  const loadState = useMemo<LiveQuestsLoadState>(() => {
    if (isLoadingAccounts || !activeAccountSummary) {
      return { status: 'static' };
    }

    if (cachedEntry && normalizedCachedQuests) {
      return {
        status: 'live',
        account: cachedEntry.account,
        quests: normalizedCachedQuests,
        fetchedAt: cachedEntry.fetchedAt,
      };
    }

    if (fetchError && fetchError.accountId === activeAccountSummary.id) {
      return {
        status: 'error',
        account: activeAccountSummary,
        message: fetchError.message,
        isAuthError: fetchError.isAuthError,
      };
    }

    return { status: 'loading', account: activeAccountSummary };
  }, [isLoadingAccounts, activeAccountSummary, cachedEntry, normalizedCachedQuests, fetchError]);

  const sourceQuests = useMemo<readonly NormalizedQuest[]>(() => {
    if (loadState.status === 'live' && !previewStaticFallback) {
      return loadState.quests;
    }
    if (loadState.status === 'error' && !previewStaticFallback) {
      return [];
    }
    return STATIC_NORMALIZED_QUESTS;
  }, [loadState, previewStaticFallback]);

  const selectedQuest = useMemo<NormalizedQuest | null>(() => {
    if (!selectedQuestId) {
      return null;
    }
    return sourceQuests.find((quest) => quest.id === selectedQuestId) ?? null;
  }, [selectedQuestId, sourceQuests]);

  const isLiveQuestsView = loadState.status === 'live' && !previewStaticFallback;

  useEffect(() => {
    if (!isLiveQuestsView || !cachedEntry) {
      return;
    }

    const nowMs = executionMode === 'local' ? getLocalDiscordServerNowMs() : Date.now();
    let nextBoundaryMs = cachedEntry.cachedAt + QUESTS_CACHE_TTL_MS;

    for (const quest of loadState.quests) {
      if (quest.isCompleted || quest.isClaimed || quest.isPreview) {
        continue;
      }
      const expiresAtMs = Date.parse(quest.expiresAt);
      if (Number.isFinite(expiresAtMs) && expiresAtMs > nowMs && expiresAtMs < nextBoundaryMs) {
        nextBoundaryMs = expiresAtMs;
      }
    }

    const MAX_TIMER_MS = 24 * 60 * 60 * 1000;
    const delayMs = Math.min(MAX_TIMER_MS, Math.max(1_000, nextBoundaryMs - nowMs + 500));
    const timerId = window.setTimeout(() => {
      setExpiryTickMs(executionMode === 'local' ? getLocalDiscordServerNowMs() : Date.now());
    }, delayMs);

    return () => {
      window.clearTimeout(timerId);
    };
  }, [cachedEntry, executionMode, isLiveQuestsView, loadState]);

  const filterCriteria = useMemo<QuestFilterCriteria>(() => {
    const liveNowMs =
      isLiveQuestsView && cachedEntry ? Math.max(expiryTickMs, cachedEntry.cachedAt) : undefined;

    return {
      rewardCategories: preferences.rewardFilters,
      taskCategories: preferences.taskFilters,
      hideActivityQuests: preferences.hideActivityQuests,
      hideExpiredUncompleted: isLiveQuestsView,
      nowMs: liveNowMs,
      hiddenIds,
    };
  }, [
    cachedEntry,
    expiryTickMs,
    hiddenIds,
    isLiveQuestsView,
    preferences.hideActivityQuests,
    preferences.rewardFilters,
    preferences.taskFilters,
  ]);

  const visibleQuests = useMemo(
    () => filterAndSortQuests(sourceQuests, filterCriteria, preferences.sortBy),
    [sourceQuests, filterCriteria, preferences.sortBy],
  );

  const activeFilterCount = countActiveQuestFilters(filterCriteria);

  const resolveQuestProgress = useCallback(
    (quest: NormalizedQuest): QuestProgressState => {
      if (quest.isClaimed) {
        return 'claimed';
      }
      const accountKey =
        loadState.status === 'live' && !previewStaticFallback
          ? buildQuestAccountKey(loadState.account.id, quest.id)
          : null;
      if (quest.isCompleted || (accountKey && completionState.completedKeys.has(accountKey))) {
        return 'completed';
      }
      if (quest.isEnrolled || quest.progressSeconds > 0) {
        return 'in_progress';
      }
      return 'available';
    },
    [completionState.completedKeys, loadState, previewStaticFallback],
  );

  const { activeQuests, completedQuests } = useMemo(() => {
    const active: NormalizedQuest[] = [];
    const completed: NormalizedQuest[] = [];

    for (const quest of visibleQuests) {
      const progressState = resolveQuestProgress(quest);
      if (progressState === 'completed' || progressState === 'claimed') {
        completed.push(quest);
      } else {
        active.push(quest);
      }
    }

    return { activeQuests: active, completedQuests: completed };
  }, [resolveQuestProgress, visibleQuests]);

  const isQuestCompleting = useCallback(
    (questId: string): boolean => {
      if (loadState.status !== 'live' || previewStaticFallback) {
        return false;
      }
      return completionState.completingKeys.has(
        buildQuestAccountKey(loadState.account.id, questId),
      );
    },
    [completionState.completingKeys, loadState, previewStaticFallback],
  );

  const getQueuePositionForQuest = useCallback(
    (questId: string): number | null => {
      if (loadState.status !== 'live' || previewStaticFallback) {
        return null;
      }
      return getQuestQueuePosition(completionState, loadState.account.id, questId);
    },
    [completionState, loadState, previewStaticFallback],
  );

  const getSimulatedProgressForQuest = useCallback(
    (questId: string): SimulatedQuestProgressEntry | null => {
      if (loadState.status !== 'live' || previewStaticFallback) {
        return null;
      }
      return getSimulatedQuestProgress(completionState, loadState.account.id, questId);
    },
    [completionState, loadState, previewStaticFallback],
  );

  const questNameById = useMemo(() => {
    const map = new Map<string, string>();
    for (const quest of sourceQuests) {
      map.set(quest.id, quest.questName);
    }
    return map;
  }, [sourceQuests]);

  const showToast = useCallback((nextToast: ActiveToast) => {
    setToast(nextToast);
  }, []);

  const handleForceRefresh = useCallback(() => {
    if (!activeAccountSummary) {
      return;
    }
    setFetchError(null);
    setPreviewStaticAccountId(null);
    setForceRefresh((current) => ({
      accountId: activeAccountSummary.id,
      nonce: (current?.nonce ?? 0) + 1,
    }));
  }, [activeAccountSummary]);

  const handleExecutionModeChange = useCallback(
    (nextMode: QuestExecutionMode) => {
      if (nextMode === executionMode) {
        return;
      }

      cancelAllActiveQuestCompletions();
      writeExecutionMode(nextMode);
      if (nextMode === 'server') {
        clearAllCachedLocalTokens();
      }

      setFetchError(null);
      setPreviewStaticAccountId(null);
      if (activeAccountSummary) {
        setForceRefresh((current) => ({
          accountId: activeAccountSummary.id,
          nonce: (current?.nonce ?? 0) + 1,
        }));
      }

      showToast({
        message:
          nextMode === 'local'
            ? 'Local Mode enabled. Quest requests now run directly from your browser.'
            : 'Server Mode enabled. In-memory browser tokens cleared.',
      });
    },
    [activeAccountSummary, executionMode, showToast],
  );

  const handleSortChange = useCallback(
    (nextSort: QuestSortOption) => {
      writeQuestPreferences({
        ...preferences,
        sortBy: nextSort,
      });
    },
    [preferences],
  );

  const toggleRewardFilter = useCallback(
    (reward: QuestRewardCategory) => {
      const nextRewards = preferences.rewardFilters.includes(reward)
        ? preferences.rewardFilters.filter((item) => item !== reward)
        : [...preferences.rewardFilters, reward];
      writeQuestPreferences({
        ...preferences,
        rewardFilters: nextRewards,
      });
    },
    [preferences],
  );

  const toggleTaskFilter = useCallback(
    (task: QuestTaskCategory) => {
      const nextTasks = preferences.taskFilters.includes(task)
        ? preferences.taskFilters.filter((item) => item !== task)
        : [...preferences.taskFilters, task];
      writeQuestPreferences({
        ...preferences,
        taskFilters: nextTasks,
      });
    },
    [preferences],
  );

  const toggleHideActivityQuests = useCallback(() => {
    writeQuestPreferences({
      ...preferences,
      hideActivityQuests: !preferences.hideActivityQuests,
    });
  }, [preferences]);

  const resetFilters = useCallback(() => {
    writeQuestPreferences({
      ...preferences,
      rewardFilters: [],
      taskFilters: [],
      hideActivityQuests: false,
    });
  }, [preferences]);

  const restoreHiddenQuests = useCallback(() => {
    setHiddenIds(new Set());
    setToast(null);
  }, []);

  const handleCompleteQuest = useCallback(
    (quest: NormalizedQuest) => {
      if (loadState.status !== 'live' || previewStaticFallback || isCompleteAllActive) {
        return;
      }

      const started = startQuestCompletion(loadState.account.id, quest.id, executionMode, {
        initialProgressSeconds: quest.progressSeconds,
        targetSeconds: quest.taskTargetSeconds,
      });
      if (started) {
        showToast({
          message:
            executionMode === 'local'
              ? `Completing ${quest.questName} locally in your browser...`
              : `Completing ${quest.questName}...`,
        });
      }
    },
    [executionMode, isCompleteAllActive, loadState, previewStaticFallback, showToast],
  );

  const handleToggleCompleteAll = useCallback(() => {
    if (loadState.status !== 'live' || previewStaticFallback) {
      showToast({ message: 'Connect a Discord account token to complete live quests.' });
      openAddAccountModal();
      return;
    }

    if (activeQueue) {
      cancelCompleteAllForAccount(loadState.account.id, true);
      return;
    }

    if (hasActiveCompletionForAccount) {
      showToast({
        message: 'Wait for the current quest completion to finish before starting Complete All.',
      });
      return;
    }

    const questIds = activeQuests.map((quest) => quest.id);
    if (questIds.length === 0) {
      showToast({ message: 'No available quests to complete.' });
      return;
    }

    const started = startCompleteAllQuests(loadState.account.id, questIds, executionMode);
    if (started) {
      showToast({
        message: `Complete All started for ${questIds.length} ${questIds.length === 1 ? 'quest' : 'quests'} (one by one, 30s cooldown between quests).`,
      });
    }
  }, [
    activeQueue,
    activeQuests,
    executionMode,
    hasActiveCompletionForAccount,
    loadState,
    openAddAccountModal,
    previewStaticFallback,
    showToast,
  ]);

  const handlePrimaryAction = useCallback(
    (quest: NormalizedQuest) => {
      if (loadState.status !== 'live' || previewStaticFallback) {
        showToast({ message: 'Connect a Discord account token to complete live quests.' });
        openAddAccountModal();
        return;
      }

      handleCompleteQuest(quest);
    },
    [handleCompleteQuest, loadState.status, openAddAccountModal, previewStaticFallback, showToast],
  );

  const handleOpenPreview = useCallback((quest: NormalizedQuest) => {
    setSelectedQuestId(quest.id);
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

  const currentQueuedQuestName = activeQueue?.currentQuestId
    ? (questNameById.get(activeQueue.currentQuestId) ?? 'Current quest')
    : null;
  const currentQueuedSimulatedProgress = activeQueue?.currentQuestId
    ? getSimulatedProgressForQuest(activeQueue.currentQuestId)
    : null;
  const nextQueuedQuestId = activeQueue?.pendingQuestIds[0] ?? null;
  const nextQueuedQuestName = nextQueuedQuestId
    ? (questNameById.get(nextQueuedQuestId) ?? 'Next quest')
    : null;
  const activeStepNumber = activeQueue
    ? Math.min(activeQueue.totalCount, activeQueue.completedCount + activeQueue.failedCount + 1)
    : 0;

  return (
    <div className="w-full space-y-5">
      <QuestToolbar
        sortBy={preferences.sortBy}
        onSortChange={handleSortChange}
        filters={filterCriteria}
        onToggleRewardFilter={toggleRewardFilter}
        onToggleTaskFilter={toggleTaskFilter}
        onToggleHideActivityQuests={toggleHideActivityQuests}
        onResetFilters={resetFilters}
        hiddenCount={hiddenIds.size}
        onRestoreHidden={restoreHiddenQuests}
        canRefresh={Boolean(activeAccountSummary)}
        isRefreshing={isForceRefreshingActive || loadState.status === 'loading'}
        onRefresh={handleForceRefresh}
        showBackToLive={previewStaticFallback}
        onBackToLive={() => setPreviewStaticAccountId(null)}
        executionMode={executionMode}
        onExecutionModeChange={handleExecutionModeChange}
        canCompleteAll={loadState.status === 'live' && !previewStaticFallback}
        isCompleteAllActive={isCompleteAllActive}
        completeAllTotalCount={activeQueue ? activeQueue.totalCount : activeQuests.length}
        completeAllCompletedCount={activeQueue ? activeQueue.completedCount : 0}
        completeAllCooldownSeconds={cooldownRemainingSeconds}
        isSingleCompletionActive={hasActiveCompletionForAccount && !isCompleteAllActive}
        onToggleCompleteAll={handleToggleCompleteAll}
      />

      {activeQueue ? (
        <div
          role="status"
          aria-live="polite"
          className="flex flex-wrap items-center justify-between gap-3 rounded-[11px] border border-[#5865f2]/30 bg-[#141624] px-4 py-3"
        >
          <div className="flex min-w-0 items-center gap-3">
            <span
              aria-hidden="true"
              className={`h-2.5 w-2.5 shrink-0 rounded-full ${
                cooldownRemainingSeconds !== null ? 'bg-[#f0b232]' : 'animate-pulse bg-[#5865f2]'
              }`}
            />
            <div className="min-w-0">
              <p className="text-[13px] font-medium text-[#f2f3f5]">
                {cooldownRemainingSeconds !== null ? (
                  <>
                    Safety cooldown: waiting{' '}
                    <span className="font-mono text-white tabular-nums">
                      {cooldownRemainingSeconds}s
                    </span>{' '}
                    before starting <span className="text-[#c5cbff]">{nextQueuedQuestName}</span>
                  </>
                ) : (
                  <>
                    Completing <span className="text-[#c5cbff]">{currentQueuedQuestName}</span>{' '}
                    <span className="font-mono text-[12px] text-[#949ba4] tabular-nums">
                      ({activeStepNumber}/{activeQueue.totalCount})
                    </span>
                    {currentQueuedSimulatedProgress ? (
                      <span className="font-mono text-[12px] text-[#949ba4] tabular-nums">
                        {' '}
                        · {formatQuestDuration(
                          currentQueuedSimulatedProgress.displayedSeconds,
                        )} / {formatQuestDuration(currentQueuedSimulatedProgress.targetSeconds)} (
                        {currentQueuedSimulatedProgress.displayedPercent}%)
                      </span>
                    ) : null}
                  </>
                )}
              </p>
              <p className="mt-0.5 text-[12px] text-[#949ba4]">
                Running one quest at a time with a 30s cooldown between quests ·{' '}
                <span className="tabular-nums">{activeQueue.completedCount} completed</span>
                {activeQueue.failedCount > 0 ? (
                  <span className="tabular-nums">, {activeQueue.failedCount} failed</span>
                ) : null}
                {activeQueue.pendingQuestIds.length > 0 ? (
                  <span className="tabular-nums">
                    , {activeQueue.pendingQuestIds.length} queued
                  </span>
                ) : null}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={handleToggleCompleteAll}
            className="h-8 shrink-0 cursor-pointer rounded-[8px] border border-rose-500/40 bg-rose-500/15 px-3 text-[12.5px] font-medium text-rose-100 transition-colors hover:border-rose-400/60 hover:bg-rose-500/25 active:scale-[0.98]"
          >
            Stop queue
          </button>
        </div>
      ) : null}

      {!isLoadingAccounts && loadState.status === 'static' ? (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-[11px] border border-white/[0.08] bg-[#111216] px-4 py-3">
          <div className="flex min-w-0 items-center gap-3">
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#5865f2]/18 text-[#949cf7]">
              <AddAccountGlyph className="h-4 w-4" />
            </span>
            <p className="text-[13px] text-[#b5bac1]">
              {connectedAccounts.length > 0 ? (
                <>
                  Showing static preview quests because no token account is currently active. Select
                  a connected token account from{' '}
                  <span className="font-medium text-white">Switch account</span> in the sidebar or{' '}
                  <span className="font-medium text-white">Add account</span> to load live quests.
                </>
              ) : (
                <>
                  Showing static preview quests. Connect a Discord account token via{' '}
                  <span className="font-medium text-white">Add account</span> to load live quests
                  from Discord.
                </>
              )}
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

      {loadState.status === 'loading' ? (
        <QuestsLoadingSkeletonGrid account={loadState.account} executionMode={executionMode} />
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
            {!loadState.isAuthError && executionMode === 'local' ? (
              <button
                type="button"
                onClick={() => handleExecutionModeChange('server')}
                className="h-9 cursor-pointer rounded-[8px] bg-[#5865f2] px-4 text-[13px] font-medium text-white transition-colors hover:bg-[#4752c4]"
              >
                Switch to Server Mode
              </button>
            ) : null}
            <button
              type="button"
              onClick={handleForceRefresh}
              className="h-9 cursor-pointer rounded-[8px] border border-white/[0.08] bg-[#24262d] px-4 text-[13px] font-medium text-[#f2f3f5] transition-colors hover:bg-[#2f323b]"
            >
              Try again
            </button>
            <button
              type="button"
              onClick={() => setPreviewStaticAccountId(activeAccountSummary?.id ?? null)}
              className="h-9 cursor-pointer rounded-[8px] px-3 text-[13px] font-medium text-[#949ba4] transition-colors hover:text-white"
            >
              View sample quests
            </button>
          </div>
        </section>
      ) : visibleQuests.length > 0 ? (
        <div className="space-y-6">
          {activeQuests.length > 0 ? (
            <section
              aria-label="Available quests grid"
              className="grid grid-cols-1 gap-5 md:grid-cols-2 xl:grid-cols-3"
            >
              {activeQuests.map((quest) => (
                <QuestCard
                  key={quest.id}
                  quest={quest}
                  progressState={resolveQuestProgress(quest)}
                  isCompleting={isQuestCompleting(quest.id)}
                  simulatedProgress={getSimulatedProgressForQuest(quest.id)}
                  queuePosition={getQueuePositionForQuest(quest.id)}
                  isBatchActive={isCompleteAllActive}
                  onPrimaryAction={handlePrimaryAction}
                  onSecondaryAction={handleOpenPreview}
                  onOpenPreview={handleOpenPreview}
                  onCopyQuestId={handleCopyQuestId}
                  onHideQuest={handleHideQuest}
                />
              ))}
            </section>
          ) : null}

          {completedQuests.length > 0 ? (
            <section aria-labelledby="completed-quests-heading" className="space-y-4">
              <div
                className={`flex items-center gap-2.5 ${
                  activeQuests.length > 0 ? 'border-t border-white/[0.07] pt-5' : ''
                }`}
              >
                <h2
                  id="completed-quests-heading"
                  className="text-[18px] font-semibold tracking-[-0.02em] text-[#f2f3f5] sm:text-[20px]"
                >
                  Completed Quests
                </h2>
                <span className="rounded-full bg-white/[0.07] px-2 py-0.5 text-[12px] font-medium text-[#b5bac1] tabular-nums">
                  {completedQuests.length}
                </span>
              </div>

              <div
                aria-label="Completed quests grid"
                className="grid grid-cols-1 gap-5 md:grid-cols-2 xl:grid-cols-3"
              >
                {completedQuests.map((quest) => (
                  <QuestCard
                    key={quest.id}
                    quest={quest}
                    progressState={resolveQuestProgress(quest)}
                    isCompleting={isQuestCompleting(quest.id)}
                    onPrimaryAction={handlePrimaryAction}
                    onSecondaryAction={handleOpenPreview}
                    onOpenPreview={handleOpenPreview}
                    onCopyQuestId={handleCopyQuestId}
                    onHideQuest={handleHideQuest}
                  />
                ))}
              </div>
            </section>
          ) : null}
        </div>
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
              onClick={handleForceRefresh}
              className="h-9 cursor-pointer rounded-[8px] bg-[#5865f2] px-4 text-[13px] font-medium text-white transition-colors hover:bg-[#4752c4]"
            >
              Refresh quests
            </button>
            <button
              type="button"
              onClick={() => setPreviewStaticAccountId(activeAccountSummary?.id ?? null)}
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
        quest={selectedQuest}
        progressState={selectedQuest ? resolveQuestProgress(selectedQuest) : 'available'}
        isCompleting={selectedQuest ? isQuestCompleting(selectedQuest.id) : false}
        simulatedProgress={selectedQuest ? getSimulatedProgressForQuest(selectedQuest.id) : null}
        queuePosition={selectedQuest ? getQueuePositionForQuest(selectedQuest.id) : null}
        isBatchActive={isCompleteAllActive}
        liveAccountUsername={liveAccountUsername}
        executionMode={executionMode}
        onClose={() => setSelectedQuestId(null)}
        onCompleteQuest={handleCompleteQuest}
        onConnectAccount={openAddAccountModal}
        onCopyQuestId={handleCopyQuestId}
      />
    </div>
  );
}

function QuestsLoadingSkeletonGrid({
  account,
  executionMode,
}: {
  account: ConnectedAccountSummary;
  executionMode: QuestExecutionMode;
}) {
  return (
    <div
      aria-busy="true"
      aria-label={`Loading quests for ${account.username}`}
      className="space-y-4"
    >
      <div className="flex items-center gap-2.5 rounded-[11px] border border-white/[0.08] bg-[#111216] px-4 py-2.5 text-[13px] text-[#949ba4]">
        <UserAvatar user={account} size={24} />
        <span>
          {executionMode === 'local'
            ? `Fetching available quests directly from Discord in your browser for @${account.username}...`
            : `Fetching available quests from Discord for @${account.username}...`}
        </span>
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
