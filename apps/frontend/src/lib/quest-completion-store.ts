import { useSyncExternalStore } from 'react';
import {
  MAX_CONSECUTIVE_QUEUE_FAILURES,
  normalizeDiscordQuest,
  QUEST_COMPLETE_ALL_DELAY_MS,
  type QuestCompletionResponse,
  type QuestExecutionMode,
} from '@discord-utils/shared';
import { ApiClientError, completeQuest, fetchLiveQuests } from '@/lib/api-client';
import { DiscordLocalError, fetchQuestsLocally } from '@/lib/discord-local-client';
import { completeQuestLocally } from '@/lib/local-quest-runner';
import { clearCachedLocalToken, resolveLocalAccountToken } from '@/lib/local-token-store';
import {
  patchCachedQuestUserStatus,
  readCachedLiveQuests,
  writeCachedLiveQuests,
} from '@/lib/quests-storage';

export interface QuestCompletionNotification {
  readonly id: number;
  readonly accountId: string;
  readonly questId: string;
  readonly message: string;
  readonly isError: boolean;
}

export interface AccountQuestQueueSnapshot {
  readonly accountId: string;
  readonly mode: QuestExecutionMode;
  readonly totalCount: number;
  readonly completedCount: number;
  readonly failedCount: number;
  readonly currentQuestId: string | null;
  readonly pendingQuestIds: readonly string[];
  readonly cooldownEndsAtMs: number | null;
  readonly queuePositions: ReadonlyMap<string, number>;
}

export interface QuestCompletionStoreSnapshot {
  readonly completingKeys: ReadonlySet<string>;
  readonly completedKeys: ReadonlySet<string>;
  readonly queuesByAccount: ReadonlyMap<string, AccountQuestQueueSnapshot>;
  readonly lastNotification: QuestCompletionNotification | null;
}

export interface StartCompleteAllOptions {
  readonly delayMs?: number;
}

interface ActiveAccountQueueRuntime {
  readonly accountId: string;
  readonly mode: QuestExecutionMode;
  readonly controller: AbortController;
  readonly totalCount: number;
  completedCount: number;
  failedCount: number;
  consecutiveFailures: number;
  currentQuestId: string | null;
  pendingQuestIds: string[];
  cooldownEndsAtMs: number | null;
}

const EMPTY_SET: ReadonlySet<string> = new Set();
const EMPTY_QUEUES_MAP: ReadonlyMap<string, AccountQuestQueueSnapshot> = new Map();

const EMPTY_SNAPSHOT: QuestCompletionStoreSnapshot = {
  completingKeys: EMPTY_SET,
  completedKeys: EMPTY_SET,
  queuesByAccount: EMPTY_QUEUES_MAP,
  lastNotification: null,
};

let completingKeys = new Set<string>();
let completedKeys = new Set<string>();
let lastNotification: QuestCompletionNotification | null = null;
let notificationSeq = 0;
let currentSnapshot: QuestCompletionStoreSnapshot = EMPTY_SNAPSHOT;

const activeControllers = new Map<string, AbortController>();
const activeQueues = new Map<string, ActiveAccountQueueRuntime>();
const listeners = new Set<() => void>();

export function buildQuestAccountKey(accountId: string, questId: string): string {
  return `${accountId}:${questId}`;
}

function buildQueueSnapshot(runtime: ActiveAccountQueueRuntime): AccountQuestQueueSnapshot {
  const pending = [...runtime.pendingQuestIds];
  const queuePositions = new Map<string, number>();
  for (let index = 0; index < pending.length; index++) {
    const questId = pending[index];
    if (questId) {
      queuePositions.set(questId, index + 1);
    }
  }

  return {
    accountId: runtime.accountId,
    mode: runtime.mode,
    totalCount: runtime.totalCount,
    completedCount: runtime.completedCount,
    failedCount: runtime.failedCount,
    currentQuestId: runtime.currentQuestId,
    pendingQuestIds: pending,
    cooldownEndsAtMs: runtime.cooldownEndsAtMs,
    queuePositions,
  };
}

function buildQueuesSnapshotMap(): ReadonlyMap<string, AccountQuestQueueSnapshot> {
  if (activeQueues.size === 0) {
    return EMPTY_QUEUES_MAP;
  }

  const map = new Map<string, AccountQuestQueueSnapshot>();
  for (const [accountId, runtime] of activeQueues.entries()) {
    map.set(accountId, buildQueueSnapshot(runtime));
  }
  return map;
}

function emitSnapshot(): void {
  currentSnapshot = {
    completingKeys: new Set(completingKeys),
    completedKeys: new Set(completedKeys),
    queuesByAccount: buildQueuesSnapshotMap(),
    lastNotification,
  };
  for (const listener of listeners) {
    listener();
  }
}

function pushNotification(
  accountId: string,
  questId: string,
  message: string,
  isError: boolean,
): void {
  lastNotification = {
    id: ++notificationSeq,
    accountId,
    questId,
    message,
    isError,
  };
}

function waitWithAbort(ms: number, signal: AbortSignal): Promise<void> {
  if (ms <= 0) {
    return Promise.resolve();
  }
  if (signal.aborted) {
    return Promise.reject(new DOMException('The operation was aborted.', 'AbortError'));
  }

  return new Promise<void>((resolve, reject) => {
    const onAbort = () => {
      clearTimeout(timer);
      reject(new DOMException('The operation was aborted.', 'AbortError'));
    };

    const timer = setTimeout(() => {
      signal.removeEventListener('abort', onAbort);
      resolve();
    }, ms);

    signal.addEventListener('abort', onAbort, { once: true });
  });
}

function isAbortError(caught: unknown): boolean {
  return caught instanceof DOMException && caught.name === 'AbortError';
}

function isCriticalQueueStopError(caught: unknown): boolean {
  if (caught instanceof DiscordLocalError) {
    return (
      caught.isAuthError ||
      caught.isForbidden ||
      caught.isRateLimited ||
      caught.status === 0 ||
      caught.status >= 500
    );
  }
  if (caught instanceof ApiClientError) {
    return (
      caught.status === 401 ||
      caught.status === 403 ||
      caught.status === 429 ||
      caught.status === 0 ||
      caught.status >= 500
    );
  }
  return true;
}

function isQuestAlreadyDoneInCache(accountId: string, questId: string): boolean {
  if (completedKeys.has(buildQuestAccountKey(accountId, questId))) {
    return true;
  }
  const cached = readCachedLiveQuests(accountId);
  const quest = cached?.quests.find((entry) => entry.id === questId);
  return Boolean(quest?.user_status?.completed_at || quest?.user_status?.claimed_at);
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

export function getAccountQuestQueue(
  snapshot: QuestCompletionStoreSnapshot,
  accountId: string,
): AccountQuestQueueSnapshot | null {
  return snapshot.queuesByAccount.get(accountId) ?? null;
}

export function hasActiveQueueForAccount(
  snapshot: QuestCompletionStoreSnapshot,
  accountId: string,
): boolean {
  return snapshot.queuesByAccount.has(accountId);
}

export function getQuestQueuePosition(
  snapshot: QuestCompletionStoreSnapshot,
  accountId: string,
  questId: string,
): number | null {
  const queue = snapshot.queuesByAccount.get(accountId);
  if (!queue) {
    return null;
  }
  return queue.queuePositions.get(questId) ?? null;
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

export function cancelCompleteAllForAccount(accountId: string, notify = false): boolean {
  const runtime = activeQueues.get(accountId);
  if (!runtime) {
    return false;
  }

  activeQueues.delete(accountId);
  runtime.controller.abort();

  const prefix = `${accountId}:`;
  const nextCompleting = new Set(completingKeys);
  for (const [key, controller] of activeControllers.entries()) {
    if (key.startsWith(prefix)) {
      controller.abort();
      activeControllers.delete(key);
      nextCompleting.delete(key);
    }
  }
  completingKeys = nextCompleting;

  if (notify) {
    pushNotification(
      accountId,
      runtime.currentQuestId ?? 'queue',
      'Stopped Complete All queue.',
      false,
    );
  }

  emitSnapshot();
  return true;
}

export function cancelQuestCompletionsForAccount(accountId: string): void {
  const prefix = `${accountId}:`;
  let changed = false;

  const runtime = activeQueues.get(accountId);
  if (runtime) {
    activeQueues.delete(accountId);
    runtime.controller.abort();
    changed = true;
  }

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
  let changed = false;

  if (activeQueues.size > 0) {
    for (const runtime of activeQueues.values()) {
      runtime.controller.abort();
    }
    activeQueues.clear();
    changed = true;
  }

  for (const controller of activeControllers.values()) {
    controller.abort();
  }
  activeControllers.clear();

  if (completingKeys.size > 0) {
    completingKeys = new Set();
    changed = true;
  }

  if (changed) {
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
  if (activeQueues.has(accountId)) {
    return false;
  }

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
      pushNotification(accountId, questId, result.message, false);
      emitSnapshot();
      void refreshAccountQuestsCache(accountId, mode);
    })
    .catch((caught: unknown) => {
      if (controller.signal.aborted || isAbortError(caught)) {
        return;
      }
      const message =
        caught instanceof DiscordLocalError || caught instanceof ApiClientError
          ? caught.message
          : 'Could not complete the quest. Try again.';
      pushNotification(accountId, questId, message, true);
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

async function runCompleteAllQueue(
  runtime: ActiveAccountQueueRuntime,
  delayMs: number,
): Promise<void> {
  const { accountId, mode, controller } = runtime;
  let stoppedEarlyWithReason = false;

  try {
    while (runtime.pendingQuestIds.length > 0 && !controller.signal.aborted) {
      const questId = runtime.pendingQuestIds.shift();
      if (!questId) {
        break;
      }

      if (isQuestAlreadyDoneInCache(accountId, questId)) {
        runtime.completedCount += 1;
        runtime.consecutiveFailures = 0;
        emitSnapshot();
        continue;
      }

      const key = buildQuestAccountKey(accountId, questId);
      const questController = new AbortController();
      const abortQuest = () => questController.abort();
      controller.signal.addEventListener('abort', abortQuest, { once: true });

      activeControllers.set(key, questController);
      completingKeys = new Set(completingKeys).add(key);
      runtime.currentQuestId = questId;
      runtime.cooldownEndsAtMs = null;
      emitSnapshot();

      try {
        const result = await runQuestCompletionForMode(
          accountId,
          questId,
          mode,
          questController.signal,
        );

        if (controller.signal.aborted) {
          break;
        }

        if (result.status === 'completed' || result.status === 'already_completed') {
          completedKeys = new Set(completedKeys).add(key);
          runtime.completedCount += 1;
          runtime.consecutiveFailures = 0;
        } else {
          runtime.failedCount += 1;
          runtime.consecutiveFailures += 1;
        }

        if (activeControllers.get(key) === questController) {
          activeControllers.delete(key);
        }
        if (completingKeys.has(key)) {
          const next = new Set(completingKeys);
          next.delete(key);
          completingKeys = next;
        }
        runtime.currentQuestId = null;

        pushNotification(
          accountId,
          questId,
          result.message,
          result.status !== 'completed' && result.status !== 'already_completed',
        );
        emitSnapshot();

        await refreshAccountQuestsCache(accountId, mode);

        if (controller.signal.aborted) {
          break;
        }

        if (
          runtime.consecutiveFailures >= MAX_CONSECUTIVE_QUEUE_FAILURES &&
          runtime.pendingQuestIds.length > 0
        ) {
          stoppedEarlyWithReason = true;
          pushNotification(
            accountId,
            questId,
            `Stopped Complete All after ${MAX_CONSECUTIVE_QUEUE_FAILURES} consecutive quest failures to protect your account.`,
            true,
          );
          break;
        }
      } catch (caught: unknown) {
        if (activeControllers.get(key) === questController) {
          activeControllers.delete(key);
        }
        if (completingKeys.has(key)) {
          const next = new Set(completingKeys);
          next.delete(key);
          completingKeys = next;
        }
        runtime.currentQuestId = null;

        if (controller.signal.aborted || isAbortError(caught)) {
          break;
        }

        const errorMessage =
          caught instanceof DiscordLocalError || caught instanceof ApiClientError
            ? caught.message
            : 'Could not complete the quest.';

        runtime.failedCount += 1;
        runtime.consecutiveFailures += 1;

        if (isCriticalQueueStopError(caught)) {
          stoppedEarlyWithReason = true;
          pushNotification(
            accountId,
            questId,
            `Stopped Complete All to protect your account: ${errorMessage}`,
            true,
          );
          emitSnapshot();
          void refreshAccountQuestsCache(accountId, mode);
          break;
        }

        pushNotification(accountId, questId, errorMessage, true);
        emitSnapshot();
        await refreshAccountQuestsCache(accountId, mode);

        if (controller.signal.aborted) {
          break;
        }

        if (
          runtime.consecutiveFailures >= MAX_CONSECUTIVE_QUEUE_FAILURES &&
          runtime.pendingQuestIds.length > 0
        ) {
          stoppedEarlyWithReason = true;
          pushNotification(
            accountId,
            questId,
            `Stopped Complete All after ${MAX_CONSECUTIVE_QUEUE_FAILURES} consecutive quest failures to protect your account.`,
            true,
          );
          break;
        }
      } finally {
        controller.signal.removeEventListener('abort', abortQuest);
        if (activeControllers.get(key) === questController) {
          activeControllers.delete(key);
        }
        if (completingKeys.has(key)) {
          const next = new Set(completingKeys);
          next.delete(key);
          completingKeys = next;
        }
      }

      if (runtime.pendingQuestIds.length > 0 && !controller.signal.aborted) {
        runtime.cooldownEndsAtMs = Date.now() + delayMs;
        emitSnapshot();

        try {
          await waitWithAbort(delayMs, controller.signal);
        } catch (caught: unknown) {
          if (controller.signal.aborted || isAbortError(caught)) {
            break;
          }
          throw caught;
        }

        runtime.cooldownEndsAtMs = null;
      }
    }
  } finally {
    runtime.currentQuestId = null;
    runtime.cooldownEndsAtMs = null;

    if (activeQueues.get(accountId) === runtime) {
      activeQueues.delete(accountId);

      if (!controller.signal.aborted && !stoppedEarlyWithReason) {
        const { completedCount, failedCount } = runtime;
        if (failedCount === 0) {
          pushNotification(
            accountId,
            'queue',
            `Completed all ${completedCount} queued ${completedCount === 1 ? 'quest' : 'quests'}.`,
            false,
          );
        } else if (completedCount > 0) {
          pushNotification(
            accountId,
            'queue',
            `Complete All finished: ${completedCount} completed, ${failedCount} skipped or failed.`,
            false,
          );
        } else {
          pushNotification(
            accountId,
            'queue',
            `Complete All finished without completing any quests (${failedCount} failed).`,
            true,
          );
        }
      }

      emitSnapshot();
    }
  }
}

export function startCompleteAllQuests(
  accountId: string,
  questIds: readonly string[],
  mode: QuestExecutionMode = 'local',
  options: StartCompleteAllOptions = {},
): boolean {
  if (activeQueues.has(accountId) || hasCompletingQuestsForAccount(currentSnapshot, accountId)) {
    return false;
  }

  const dedupedIds: string[] = [];
  const seen = new Set<string>();
  for (const questId of questIds) {
    const trimmed = questId.trim();
    if (!trimmed || seen.has(trimmed)) {
      continue;
    }
    if (completedKeys.has(buildQuestAccountKey(accountId, trimmed))) {
      continue;
    }
    seen.add(trimmed);
    dedupedIds.push(trimmed);
  }

  if (dedupedIds.length === 0) {
    return false;
  }

  const delayMs =
    typeof options.delayMs === 'number' && Number.isFinite(options.delayMs) && options.delayMs >= 0
      ? options.delayMs
      : QUEST_COMPLETE_ALL_DELAY_MS;

  const runtime: ActiveAccountQueueRuntime = {
    accountId,
    mode,
    controller: new AbortController(),
    totalCount: dedupedIds.length,
    completedCount: 0,
    failedCount: 0,
    consecutiveFailures: 0,
    currentQuestId: null,
    pendingQuestIds: dedupedIds,
    cooldownEndsAtMs: null,
  };

  activeQueues.set(accountId, runtime);
  emitSnapshot();

  void runCompleteAllQueue(runtime, delayMs);
  return true;
}

export function resetQuestCompletionStoreForTests(): void {
  for (const runtime of activeQueues.values()) {
    runtime.controller.abort();
  }
  activeQueues.clear();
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
