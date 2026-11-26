'use client';

import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import {
  countCompletedQuests,
  recordCompletedQuests,
  useCompletedQuestsStore,
} from '@/lib/completed-quests-store';
import { fetchUserBadges, syncAllUserBadges } from '@/lib/api-client';
import {
  getClientQuestsCacheSnapshot,
  getFreshCachedQuestsFromStore,
  getServerQuestsCacheSnapshot,
  subscribeQuestsCache,
} from '@/lib/quests-storage';
import { useDashboardAuth } from './dashboard-auth-context';

const EMPTY_QUEST_IDS: readonly string[] = [];

/**
 * Tracks the active account's completed Quests: records every completed Quest
 * seen in the live cache, syncs IDs to the badges backend, and returns the
 * lifetime count used for its level.
 */
export function useAccountCompletedQuests(): { accountId: string | null; completed: number } {
  const { activeConnectedAccount } = useDashboardAuth();
  const accountId = activeConnectedAccount?.id ?? null;
  const questsCache = useSyncExternalStore(
    subscribeQuestsCache,
    getClientQuestsCacheSnapshot,
    getServerQuestsCacheSnapshot,
  );
  const completedStore = useCompletedQuestsStore();
  const [backendCompleted, setBackendCompleted] = useState<{
    accountId: string;
    count: number;
  } | null>(null);
  const lastSyncedKey = useRef<string | null>(null);

  const cachedEntry = useMemo(
    () => (accountId ? getFreshCachedQuestsFromStore(questsCache, accountId) : null),
    [accountId, questsCache],
  );

  const localCompleted = accountId ? countCompletedQuests(completedStore, accountId) : 0;
  const localQuestIds = accountId
    ? (completedStore[accountId] ?? EMPTY_QUEST_IDS)
    : EMPTY_QUEST_IDS;

  useEffect(() => {
    if (!accountId || !cachedEntry) return;
    const completedIds = cachedEntry.quests
      .filter((quest) => quest.user_status?.completed_at || quest.user_status?.claimed_at)
      .map((quest) => quest.id);
    recordCompletedQuests(accountId, completedIds);
  }, [accountId, cachedEntry]);

  useEffect(() => {
    if (!accountId) {
      return;
    }

    const syncKey =
      localQuestIds.length > 0
        ? `${accountId}:sync:${localQuestIds.join(',')}`
        : `${accountId}:get`;
    if (lastSyncedKey.current === syncKey) return;

    const controller = new AbortController();
    const targetAccountId = accountId;
    const questIds = [...localQuestIds];
    void (async () => {
      try {
        const response =
          questIds.length > 0
            ? await syncAllUserBadges(questIds, targetAccountId, controller.signal)
            : await fetchUserBadges({
                accountId: targetAccountId,
                includeDiscord: false,
                signal: controller.signal,
              });
        if (!controller.signal.aborted) {
          lastSyncedKey.current = syncKey;
          setBackendCompleted({ accountId: targetAccountId, count: response.completedQuests });
        }
      } catch {
        // Keep using the local count when the badges API is unavailable.
      }
    })();

    return () => controller.abort();
  }, [accountId, localQuestIds]);

  const completed =
    backendCompleted && backendCompleted.accountId === accountId
      ? Math.max(backendCompleted.count, localCompleted)
      : localCompleted;

  return {
    accountId,
    completed,
  };
}
