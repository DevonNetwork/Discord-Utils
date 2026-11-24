import { useSyncExternalStore } from 'react';
import {
  normalizeDiscordQuest,
  type QuestCompletionResponse,
  type QuestExecutionMode,
} from '@discord-utils/shared';
import { ApiClientError, completeQuest, fetchLiveQuests } from '@/lib/api-client';
import { DiscordLocalError, fetchQuestsLocally } from '@/lib/discord-local-client';
import { completeQuestLocally } from '@/lib/local-quest-runner';
import { clearCachedLocalToken, resolveLocalAccountToken } from '@/lib/local-token-store';
import { patchCachedQuestUserStatus, writeCachedLiveQuests } from '@/lib/quests-storage';

export interface QuestCompletionNotification {
  readonly id: number;
  readonly accountId: string;
  readonly questId: string;
  readonly message: string;
  readonly isError: boolean;
}

export interface QuestCompletionStoreSnapshot {
  readonly completingKeys: ReadonlySet<string>;
  readonly completedKeys: ReadonlySet<string>;
  readonly lastNotification: QuestCompletionNotification | null;
}

const EMPTY_SET: ReadonlySet<string> = new Set();

const EMPTY_SNAPSHOT: QuestCompletionStoreSnapshot = {
  completingKeys: EMPTY_SET,
  completedKeys: EMPTY_SET,
  lastNotification: null,
};

let completingKeys = new Set<string>();
let completedKeys = new Set<string>();
let lastNotification: QuestCompletionNotification | null = null;
let notificationSeq = 0;
let currentSnapshot: QuestCompletionStoreSnapshot = EMPTY_SNAPSHOT;

const activeControllers = new Map<string, AbortController>();
const listeners = new Set<() => void>();

export function buildQuestAccountKey(accountId: string, questId: string): string {
  return `${accountId}:${questId}`;
}

function emitSnapshot(): void {
  currentSnapshot = {
    completingKeys: new Set(completingKeys),
    completedKeys: new Set(completedKeys),
    lastNotification,
  };
  for (const listener of listeners) {
    listener();
  }
}

export function getServerQuestCompletionSnapshot(): QuestCompletionStoreSnapshot {
  return EMPTY_SNAPSHOT;
}

export function getClientQuestCompletionSnapshot(): QuestCompletionStoreSnapshot {
  return currentSnapshot;
}

export function subscribeQuestCompletion(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function useQuestCompletionStore(): QuestCompletionStoreSnapshot {
  return useSyncExternalStore(
    subscribeQuestCompletion,
    getClientQuestCompletionSnapshot,
    getServerQuestCompletionSnapshot,
  );
}

export function hasCompletingQuestsForAccount(
  snapshot: QuestCompletionStoreSnapshot,
  accountId: string,
): boolean {
  const prefix = `${accountId}:`;
  for (const key of snapshot.completingKeys) {
    if (key.startsWith(prefix)) {
      return true;
    }
  }
  return false;
}

export function reconcileCompletedQuests(
  accountId: string,
  quests: readonly { id: string; isCompleted: boolean; isClaimed: boolean }[],
): void {
  if (completedKeys.size === 0) {
    return;
  }

  let changed = false;
  const next = new Set(completedKeys);
  for (const quest of quests) {
    if (quest.isCompleted || quest.isClaimed) {
      const key = buildQuestAccountKey(accountId, quest.id);
      if (next.delete(key)) {
        changed = true;
      }
    }
  }

  if (changed) {
    completedKeys = next;
    emitSnapshot();
  }
}

export function cancelQuestCompletionsForAccount(accountId: string): void {
  const prefix = `${accountId}:`;
  let changed = false;
  const nextCompleting = new Set(completingKeys);

  for (const [key, controller] of activeControllers.entries()) {
    if (key.startsWith(prefix)) {
      controller.abort();
      activeControllers.delete(key);
      if (nextCompleting.delete(key)) {
        changed = true;
      }
    }
  }

  if (changed) {
    completingKeys = nextCompleting;
    emitSnapshot();
  }
}

export function cancelAllActiveQuestCompletions(): void {
  for (const controller of activeControllers.values()) {
    controller.abort();
  }
  activeControllers.clear();

  if (completingKeys.size > 0) {
    completingKeys = new Set();
    emitSnapshot();
  }
}

async function refreshAccountQuestsCache(
  accountId: string,
  mode: QuestExecutionMode,
): Promise<void> {
  try {
    if (mode === 'local') {
      const resolved = await resolveLocalAccountToken(accountId);
      const quests = await fetchQuestsLocally(resolved.token);
      writeCachedLiveQuests(accountId, {
        account: resolved.account,
        fetchedAt: new Date().toISOString(),
        quests,
      });
      const normalized = quests.map((quest, index) => normalizeDiscordQuest(quest, index));
      reconcileCompletedQuests(accountId, normalized);
      return;
    }

    const response = await fetchLiveQuests(accountId);
    if (response.source === 'discord' && response.account) {
      writeCachedLiveQuests(accountId, {
        account: response.account,
        fetchedAt: response.fetchedAt,
        quests: response.quests,
      });
      const normalized = response.quests.map((quest, index) => normalizeDiscordQuest(quest, index));
      reconcileCompletedQuests(accountId, normalized);
    }
  } catch (caught: unknown) {
    if (mode === 'local' && caught instanceof DiscordLocalError && caught.isAuthError) {
      clearCachedLocalToken(accountId);
    }
    // Best-effort cache refresh; manual refresh or next mount can retry.
  }
}

async function runQuestCompletionForMode(
  accountId: string,
  questId: string,
  mode: QuestExecutionMode,
  signal: AbortSignal,
): Promise<QuestCompletionResponse> {
  if (mode === 'server') {
    return completeQuest(questId, accountId, signal);
  }

  const resolved = await resolveLocalAccountToken(accountId, signal);
  try {
    return await completeQuestLocally(resolved.token, questId, {
      accountId,
      signal,
      onStatusUpdate: (userStatus) => {
        patchCachedQuestUserStatus(accountId, questId, userStatus);
      },
    });
  } catch (caught: unknown) {
    if (caught instanceof DiscordLocalError && caught.isAuthError) {
      clearCachedLocalToken(accountId);
    }
    throw caught;
  }
}

export function startQuestCompletion(
  accountId: string,
  questId: string,
  mode: QuestExecutionMode = 'local',
): boolean {
  const key = buildQuestAccountKey(accountId, questId);
  if (completingKeys.has(key)) {
    return false;
  }

  const controller = new AbortController();
  activeControllers.set(key, controller);
  completingKeys = new Set(completingKeys).add(key);
  emitSnapshot();

  void runQuestCompletionForMode(accountId, questId, mode, controller.signal)
    .then((result) => {
      if (controller.signal.aborted) {
        return;
      }
      if (result.status === 'completed' || result.status === 'already_completed') {
        completedKeys = new Set(completedKeys).add(key);
      }
      lastNotification = {
        id: ++notificationSeq,
        accountId,
        questId,
        message: result.message,
        isError: false,
      };
      emitSnapshot();
      void refreshAccountQuestsCache(accountId, mode);
    })
    .catch((caught: unknown) => {
      if (controller.signal.aborted) {
        return;
      }
      if (caught instanceof DOMException && caught.name === 'AbortError') {
        return;
      }
      const message =
        caught instanceof DiscordLocalError || caught instanceof ApiClientError
          ? caught.message
          : 'Could not complete the quest. Try again.';
      lastNotification = {
        id: ++notificationSeq,
        accountId,
        questId,
        message,
        isError: true,
      };
      emitSnapshot();
      void refreshAccountQuestsCache(accountId, mode);
    })
    .finally(() => {
      if (activeControllers.get(key) === controller) {
        activeControllers.delete(key);
      }
      if (completingKeys.has(key)) {
        const next = new Set(completingKeys);
        next.delete(key);
        completingKeys = next;
        emitSnapshot();
      }
    });

  return true;
}

export function resetQuestCompletionStoreForTests(): void {
  for (const controller of activeControllers.values()) {
    controller.abort();
  }
  activeControllers.clear();
  completingKeys = new Set<string>();
  completedKeys = new Set<string>();
  lastNotification = null;
  notificationSeq = 0;
  currentSnapshot = EMPTY_SNAPSHOT;
  listeners.clear();
}
