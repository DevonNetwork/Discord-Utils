import { useSyncExternalStore } from 'react';
import {
  findUnseenQuestIds,
  type ConnectedAccountSummary,
  type DiscordQuest,
  type QuestExecutionMode,
} from '@discord-utils/shared';
import { fetchSeenQuests, saveSeenQuests } from './api-client';
import { fetchQuestsForMode } from './local-quest-runner';

export const UNSEEN_QUESTS_REFRESH_MS = 5 * 60 * 1000;
export const UNSEEN_QUESTS_MAX_BACKOFF_FACTOR = 4;

const listeners = new Set<() => void>();
let unseenQuestCount = 0;
let refreshInFlight = false;
let consecutiveFailures = 0;

export function getServerUnseenQuestCountSnapshot(): number {
  return 0;
}

export function getClientUnseenQuestCountSnapshot(): number {
  return unseenQuestCount;
}

export function subscribeUnseenQuestCount(listener: () => void): () => void {
  listeners.add(listener);

  return () => {
    listeners.delete(listener);
  };
}

export function setUnseenQuestCount(nextCount: number): void {
  const normalized = Number.isFinite(nextCount) && nextCount > 0 ? Math.floor(nextCount) : 0;
  if (normalized === unseenQuestCount) {
    return;
  }

  unseenQuestCount = normalized;
  for (const listener of listeners) {
    listener();
  }
}

export function useUnseenQuestCount(): number {
  return useSyncExternalStore(
    subscribeUnseenQuestCount,
    getClientUnseenQuestCountSnapshot,
    getServerUnseenQuestCountSnapshot,
  );
}

/**
 * Compares a freshly fetched quest list with the stored seen IDs, updates the
 * badge count, then stores the current list as seen. The comparison uses the
 * state on arrival, so the count does not collapse the moment the visit is
 * recorded, and a first sync records the list without reporting every live
 * quest as new.
 */
export async function recordSeenQuests(
  accountId: string,
  quests: readonly DiscordQuest[],
  signal?: AbortSignal,
): Promise<number> {
  const stored = await fetchSeenQuests(accountId, signal);
  const unseenQuestIds = findUnseenQuestIds(quests, stored.questIds, {
    hasHistory: stored.hasHistory,
  });
  setUnseenQuestCount(unseenQuestIds.length);

  try {
    await saveSeenQuests(
      quests.map((quest) => quest.id),
      accountId,
      signal,
    );
  } catch {
    // A failed save only means the next refresh counts the same quests as new again.
  }

  return unseenQuestIds.length;
}

/** Extra wait after consecutive failures, capped so the refresh never stops. */
export function getUnseenQuestsBackoffMs(consecutiveFailureCount: number): number {
  const factor = Math.min(
    2 ** Math.max(0, consecutiveFailureCount - 1),
    UNSEEN_QUESTS_MAX_BACKOFF_FACTOR,
  );
  return UNSEEN_QUESTS_REFRESH_MS * factor;
}

/**
 * Fetches quests through the same path the Quests page uses, in the same mode
 * and with the same headers, then refreshes the unseen count. Overlapping
 * refreshes are dropped, and failures back off instead of retrying immediately.
 */
export async function refreshUnseenQuests(
  account: ConnectedAccountSummary,
  mode: QuestExecutionMode,
  signal?: AbortSignal,
): Promise<void> {
  if (refreshInFlight) {
    return;
  }

  refreshInFlight = true;

  try {
    const response = await fetchQuestsForMode(account, mode, signal);
    await recordSeenQuests(account.id, response.quests, signal);
    consecutiveFailures = 0;
  } catch (error) {
    consecutiveFailures += 1;
    throw error;
  } finally {
    refreshInFlight = false;
  }
}

export function getUnseenQuestsDelayMs(): number {
  const base =
    consecutiveFailures > 0
      ? getUnseenQuestsBackoffMs(consecutiveFailures)
      : UNSEEN_QUESTS_REFRESH_MS;

  return base + Math.random() * base * 0.5;
}

export function resetUnseenQuestsFailures(): void {
  consecutiveFailures = 0;
}
