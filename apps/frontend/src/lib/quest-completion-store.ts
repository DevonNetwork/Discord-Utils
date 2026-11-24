import { useSyncExternalStore } from 'react';
import { normalizeDiscordQuest } from '@discord-utils/shared';
import { ApiClientError, completeQuest, fetchLiveQuests } from '@/lib/api-client';
import { writeCachedLiveQuests } from '@/lib/quests-storage';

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

async function refreshAccountQuestsCache(accountId: string): Promise<void> {
  try {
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
  } catch {
    // Best-effort cache refresh; manual refresh or next mount can retry.
  }
}

export function startQuestCompletion(accountId: string, questId: string): boolean {
  const key = buildQuestAccountKey(accountId, questId);
  if (completingKeys.has(key)) {
    return false;
  }

  completingKeys = new Set(completingKeys).add(key);
  emitSnapshot();

  void completeQuest(questId, accountId)
    .then((result) => {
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
      void refreshAccountQuestsCache(accountId);
    })
    .catch((caught: unknown) => {
      lastNotification = {
        id: ++notificationSeq,
        accountId,
        questId,
        message:
          caught instanceof ApiClientError
            ? caught.message
            : 'Could not complete the quest. Try again.',
        isError: true,
      };
      emitSnapshot();
      void refreshAccountQuestsCache(accountId);
    })
    .finally(() => {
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
  completingKeys = new Set<string>();
  completedKeys = new Set<string>();
  lastNotification = null;
  notificationSeq = 0;
  currentSnapshot = EMPTY_SNAPSHOT;
  listeners.clear();
}
