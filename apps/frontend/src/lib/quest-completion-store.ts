import { useSyncExternalStore } from 'react';
import {
  filterActiveDiscordQuests,
  isDiscordQuestCompleted,
  isDiscordQuestExpired,
  MAX_CONSECUTIVE_QUEUE_FAILURES,
  normalizeDiscordQuest,
  QUEST_COMPLETE_ALL_DELAY_MS,
  type DiscordQuest,
  type DiscordQuestUserStatus,
  type NormalizedQuest,
  type QuestCompletionResponse,
  type QuestExecutionMode,
} from '@discord-utils/shared';
import { ApiClientError, completeQuest, fetchLiveQuests } from '@/lib/api-client';
import {
  getRecordedCompletedQuestIds,
  isQuestRecordedCompleted,
  recordCompletedQuests,
} from '@/lib/completed-quests-store';
import {
  classifyLocalAuthError,
  DiscordLocalError,
  fetchQuestsLocally,
  getLocalDiscordServerNowMs,
} from '@/lib/discord-local-client';
import { completeQuestLocally } from '@/lib/local-quest-runner';
import { clearCachedLocalToken, resolveLocalAccountToken } from '@/lib/local-token-store';
import {
  advanceSimulatedQuestProgress,
  createSimulatedQuestProgress,
  reconcileSimulatedQuestProgress,
  SIMULATED_PROGRESS_TICK_MS,
  type SimulatedQuestProgressEntry,
} from '@/lib/quest-simulated-progress';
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
  readonly simulatedProgressByKey: ReadonlyMap<string, SimulatedQuestProgressEntry>;
  readonly lastNotification: QuestCompletionNotification | null;
}

export interface StartQuestCompletionOptions {
  readonly initialProgressSeconds?: number;
  readonly targetSeconds?: number;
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
const EMPTY_SIMULATED_PROGRESS_MAP: ReadonlyMap<string, SimulatedQuestProgressEntry> = new Map();

const EMPTY_SNAPSHOT: QuestCompletionStoreSnapshot = {
  completingKeys: EMPTY_SET,
  completedKeys: EMPTY_SET,
  queuesByAccount: EMPTY_QUEUES_MAP,
  simulatedProgressByKey: EMPTY_SIMULATED_PROGRESS_MAP,
  lastNotification: null,
};

let completingKeys = new Set<string>();
let completedKeys = new Set<string>();
let lastNotification: QuestCompletionNotification | null = null;
let notificationSeq = 0;
let currentSnapshot: QuestCompletionStoreSnapshot = EMPTY_SNAPSHOT;
let simulatedProgressTimer: ReturnType<typeof setInterval> | null = null;

const activeControllers = new Map<string, AbortController>();
const activeQueues = new Map<string, ActiveAccountQueueRuntime>();
const simulatedProgressByKey = new Map<string, SimulatedQuestProgressEntry>();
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

function buildSimulatedProgressSnapshotMap(): ReadonlyMap<string, SimulatedQuestProgressEntry> {
  if (simulatedProgressByKey.size === 0) {
    return EMPTY_SIMULATED_PROGRESS_MAP;
  }

  return new Map(simulatedProgressByKey);
}

function emitSnapshot(): void {
  currentSnapshot = {
    completingKeys: new Set(completingKeys),
    completedKeys: new Set(completedKeys),
    queuesByAccount: buildQueuesSnapshotMap(),
    simulatedProgressByKey: buildSimulatedProgressSnapshotMap(),
    lastNotification,
  };
  for (const listener of listeners) {
    listener();
  }
}

function stopSimulatedProgressTimerIfIdle(): void {
  if (simulatedProgressByKey.size === 0 && simulatedProgressTimer !== null) {
    clearInterval(simulatedProgressTimer);
    simulatedProgressTimer = null;
  }
}

function ensureSimulatedProgressTimer(): void {
  if (simulatedProgressByKey.size === 0) {
    stopSimulatedProgressTimerIfIdle();
    return;
  }

  if (simulatedProgressTimer !== null) {
    return;
  }

  simulatedProgressTimer = setInterval(() => {
    if (simulatedProgressByKey.size === 0) {
      stopSimulatedProgressTimerIfIdle();
      return;
    }

    const nowMs = Date.now();
    let changed = false;

    for (const [key, entry] of simulatedProgressByKey.entries()) {
      const next = advanceSimulatedQuestProgress(entry, nowMs);
      if (next !== entry) {
        simulatedProgressByKey.set(key, next);
        changed = true;
      }
    }

    if (changed) {
      emitSnapshot();
    }
  }, SIMULATED_PROGRESS_TICK_MS);
}

function resolveCachedQuestProgressMetadata(
  accountId: string,
  questId: string,
): { realSeconds: number; targetSeconds: number } | null {
  const cached = readCachedLiveQuests(accountId);
  const quest = cached?.quests.find((entry) => entry.id === questId);
  if (!quest) {
    return null;
  }

  try {
    const normalized = normalizeDiscordQuest(quest);
    return {
      realSeconds: normalized.progressSeconds,
      targetSeconds: normalized.taskTargetSeconds,
    };
  } catch {
    return null;
  }
}

function extractFallbackProgressFromUserStatus(userStatus: DiscordQuestUserStatus): number {
  let best = 0;

  if (userStatus.progress) {
    for (const entry of Object.values(userStatus.progress)) {
      const value = entry.value ?? 0;
      if (Number.isFinite(value) && value > best) {
        best = value;
      }
    }
  }

  if (
    best === 0 &&
    typeof userStatus.stream_progress_seconds === 'number' &&
    Number.isFinite(userStatus.stream_progress_seconds) &&
    userStatus.stream_progress_seconds > 0
  ) {
    best = userStatus.stream_progress_seconds;
  }

  return best;
}

function startSimulatedProgressForQuest(
  accountId: string,
  questId: string,
  options?: StartQuestCompletionOptions,
): void {
  const cachedMeta = resolveCachedQuestProgressMetadata(accountId, questId);
  const targetSeconds = options?.targetSeconds ?? cachedMeta?.targetSeconds ?? 0;
  if (!Number.isFinite(targetSeconds) || targetSeconds <= 0) {
    return;
  }

  const realSeconds = options?.initialProgressSeconds ?? cachedMeta?.realSeconds ?? 0;
  const key = buildQuestAccountKey(accountId, questId);
  simulatedProgressByKey.set(
    key,
    createSimulatedQuestProgress({
      realSeconds,
      targetSeconds,
      nowMs: Date.now(),
    }),
  );
  ensureSimulatedProgressTimer();
}

function stopSimulatedProgressForKey(key: string): boolean {
  const removed = simulatedProgressByKey.delete(key);
  stopSimulatedProgressTimerIfIdle();
  return removed;
}

function clearSimulatedProgressForAccount(accountId: string): boolean {
  const prefix = `${accountId}:`;
  let removed = false;
  for (const key of Array.from(simulatedProgressByKey.keys())) {
    if (key.startsWith(prefix) && simulatedProgressByKey.delete(key)) {
      removed = true;
    }
  }
  stopSimulatedProgressTimerIfIdle();
  return removed;
}

function clearAllSimulatedProgress(): boolean {
  if (simulatedProgressByKey.size === 0) {
    stopSimulatedProgressTimerIfIdle();
    return false;
  }
  simulatedProgressByKey.clear();
  stopSimulatedProgressTimerIfIdle();
  return true;
}

function reconcileSimulatedProgressFromUserStatus(
  accountId: string,
  questId: string,
  userStatus: DiscordQuestUserStatus,
): void {
  const key = buildQuestAccountKey(accountId, questId);
  if (!completingKeys.has(key)) {
    return;
  }

  const existing = simulatedProgressByKey.get(key);
  const cachedMeta = resolveCachedQuestProgressMetadata(accountId, questId);

  const targetSeconds = cachedMeta?.targetSeconds ?? existing?.targetSeconds ?? 0;
  if (targetSeconds <= 0) {
    return;
  }

  const realSeconds = cachedMeta
    ? cachedMeta.realSeconds
    : userStatus.completed_at || userStatus.claimed_at
      ? targetSeconds
      : extractFallbackProgressFromUserStatus(userStatus);

  const nowMs = Date.now();
  if (existing) {
    const next = reconcileSimulatedQuestProgress(existing, realSeconds, nowMs, targetSeconds);
    if (next !== existing) {
      simulatedProgressByKey.set(key, next);
      emitSnapshot();
    }
    return;
  }

  simulatedProgressByKey.set(
    key,
    createSimulatedQuestProgress({
      realSeconds,
      targetSeconds,
      nowMs,
    }),
  );
  ensureSimulatedProgressTimer();
  emitSnapshot();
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
  if (
    completedKeys.has(buildQuestAccountKey(accountId, questId)) ||
    isQuestRecordedCompleted(accountId, questId)
  ) {
    return true;
  }
  const cached = readCachedLiveQuests(accountId);
  const quest = cached?.quests.find((entry) => entry.id === questId);
  return Boolean(quest && isDiscordQuestCompleted(quest));
}

/**
 * Persists a backend-confirmed completion immediately so the UI stays
 * consistent across reloads even when Discord's `/quests/@me` response lags
 * behind the completion response.
 */
function recordConfirmedQuestCompletion(accountId: string, questId: string): void {
  recordCompletedQuests(accountId, [questId]);
  patchCachedQuestUserStatus(accountId, questId, {
    completed_at: new Date().toISOString(),
  });
}

function preserveRecordedCompletions(
  accountId: string,
  quests: readonly DiscordQuest[],
): DiscordQuest[] {
  const completedIds = new Set(getRecordedCompletedQuestIds(accountId));
  const keyPrefix = `${accountId}:`;
  for (const key of completedKeys) {
    if (key.startsWith(keyPrefix)) {
      completedIds.add(key.slice(keyPrefix.length));
    }
  }
  if (completedIds.size === 0) {
    return [...quests];
  }

  const completedAt = new Date().toISOString();
  return quests.map((quest) => {
    if (
      !completedIds.has(quest.id) ||
      quest.user_status?.completed_at ||
      quest.user_status?.claimed_at
    ) {
      return quest;
    }
    return {
      ...quest,
      user_status: {
        ...quest.user_status,
        completed_at: completedAt,
      },
    };
  });
}

function isQuestExpiredInCache(
  accountId: string,
  questId: string,
  mode: QuestExecutionMode,
): boolean {
  const cached = readCachedLiveQuests(accountId);
  const quest = cached?.quests.find((entry) => entry.id === questId);
  if (!quest || isDiscordQuestCompleted(quest)) {
    return false;
  }
  const nowMs = mode === 'local' ? getLocalDiscordServerNowMs() : Date.now();
  return isDiscordQuestExpired(quest, nowMs);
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

export function getSimulatedQuestProgress(
  snapshot: QuestCompletionStoreSnapshot,
  accountId: string,
  questId: string,
): SimulatedQuestProgressEntry | null {
  return snapshot.simulatedProgressByKey.get(buildQuestAccountKey(accountId, questId)) ?? null;
}

/**
 * Reconciles active local-only simulated progress timers against freshly fetched
 * Discord quest progress (for example after a manual refresh or completion sync).
 */
export function syncSimulatedProgressFromQuests(
  accountId: string,
  quests: readonly Pick<
    NormalizedQuest,
    'id' | 'progressSeconds' | 'taskTargetSeconds' | 'isCompleted' | 'isClaimed'
  >[],
): void {
  if (completingKeys.size === 0 && simulatedProgressByKey.size === 0) {
    return;
  }

  const nowMs = Date.now();
  let changed = false;

  for (const quest of quests) {
    const key = buildQuestAccountKey(accountId, quest.id);
    if (!completingKeys.has(key)) {
      continue;
    }

    if (quest.isCompleted || quest.isClaimed) {
      if (simulatedProgressByKey.delete(key)) {
        changed = true;
      }
      continue;
    }

    const existing = simulatedProgressByKey.get(key);
    if (existing) {
      const next = reconcileSimulatedQuestProgress(
        existing,
        quest.progressSeconds,
        nowMs,
        quest.taskTargetSeconds,
      );
      if (next !== existing) {
        simulatedProgressByKey.set(key, next);
        changed = true;
      }
    } else if (quest.taskTargetSeconds > 0) {
      simulatedProgressByKey.set(
        key,
        createSimulatedQuestProgress({
          realSeconds: quest.progressSeconds,
          targetSeconds: quest.taskTargetSeconds,
          nowMs,
        }),
      );
      changed = true;
    }
  }

  if (changed) {
    ensureSimulatedProgressTimer();
    emitSnapshot();
  }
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
  clearSimulatedProgressForAccount(accountId);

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

  if (clearSimulatedProgressForAccount(accountId)) {
    changed = true;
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

  if (clearAllSimulatedProgress()) {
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
  let localToken: string | null = null;
  try {
    if (mode === 'local') {
      const resolved = await resolveLocalAccountToken(accountId);
      localToken = resolved.token;
      const rawQuests = await fetchQuestsLocally(resolved.token);
      const quests = filterActiveDiscordQuests(
        preserveRecordedCompletions(accountId, rawQuests),
        getLocalDiscordServerNowMs(),
      );
      writeCachedLiveQuests(accountId, {
        account: resolved.account,
        fetchedAt: new Date().toISOString(),
        quests,
      });
      const normalized = quests.map((quest, index) => normalizeDiscordQuest(quest, index));
      reconcileCompletedQuests(accountId, normalized);
      syncSimulatedProgressFromQuests(accountId, normalized);
      return;
    }

    const response = await fetchLiveQuests(accountId);
    if (response.source === 'discord' && response.account) {
      const quests = filterActiveDiscordQuests(
        preserveRecordedCompletions(accountId, response.quests),
      );
      writeCachedLiveQuests(accountId, {
        account: response.account,
        fetchedAt: response.fetchedAt,
        quests,
      });
      const normalized = quests.map((quest, index) => normalizeDiscordQuest(quest, index));
      reconcileCompletedQuests(accountId, normalized);
      syncSimulatedProgressFromQuests(accountId, normalized);
    }
  } catch (caught: unknown) {
    if (mode === 'local' && localToken) {
      const classified = await classifyLocalAuthError(localToken, caught);
      if (classified instanceof DiscordLocalError && classified.isAuthError) {
        clearCachedLocalToken(accountId);
      }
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
        reconcileSimulatedProgressFromUserStatus(accountId, questId, userStatus);
      },
    });
  } catch (caught: unknown) {
    const classified = await classifyLocalAuthError(resolved.token, caught, signal);
    if (classified instanceof DiscordLocalError && classified.isAuthError) {
      clearCachedLocalToken(accountId);
    }
    throw classified;
  }
}

export function startQuestCompletion(
  accountId: string,
  questId: string,
  mode: QuestExecutionMode = 'local',
  options?: StartQuestCompletionOptions,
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
  startSimulatedProgressForQuest(accountId, questId, options);
  emitSnapshot();

  void runQuestCompletionForMode(accountId, questId, mode, controller.signal)
    .then((result) => {
      if (controller.signal.aborted) {
        return;
      }
      if (result.status === 'completed' || result.status === 'already_completed') {
        completedKeys = new Set(completedKeys).add(key);
        recordConfirmedQuestCompletion(accountId, questId);
      }
      stopSimulatedProgressForKey(key);
      pushNotification(accountId, questId, result.message, false);
      emitSnapshot();
      void refreshAccountQuestsCache(accountId, mode);
    })
    .catch((caught: unknown) => {
      if (controller.signal.aborted || isAbortError(caught)) {
        return;
      }
      stopSimulatedProgressForKey(key);
      const message =
        caught instanceof DiscordLocalError || caught instanceof ApiClientError
          ? caught.message
          : 'Could not complete the quest. Try again.';
      pushNotification(accountId, questId, message, true);
      emitSnapshot();
      if (!(caught instanceof DiscordLocalError && caught.isTokenRejected)) {
        void refreshAccountQuestsCache(accountId, mode);
      }
    })
    .finally(() => {
      if (activeControllers.get(key) === controller) {
        activeControllers.delete(key);
      }
      const removedSimulated = stopSimulatedProgressForKey(key);
      if (completingKeys.has(key)) {
        const next = new Set(completingKeys);
        next.delete(key);
        completingKeys = next;
        emitSnapshot();
      } else if (removedSimulated) {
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

      if (isQuestExpiredInCache(accountId, questId, mode)) {
        runtime.failedCount += 1;
        pushNotification(
          accountId,
          questId,
          'Skipped a queued quest because it expired on Discord.',
          false,
        );
        emitSnapshot();
        continue;
      }

      const key = buildQuestAccountKey(accountId, questId);
      const questController = new AbortController();
      const abortQuest = () => questController.abort();
      controller.signal.addEventListener('abort', abortQuest, { once: true });

      activeControllers.set(key, questController);
      completingKeys = new Set(completingKeys).add(key);
      startSimulatedProgressForQuest(accountId, questId);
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
          recordConfirmedQuestCompletion(accountId, questId);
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
        stopSimulatedProgressForKey(key);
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
        stopSimulatedProgressForKey(key);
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
          if (!(caught instanceof DiscordLocalError && caught.isTokenRejected)) {
            void refreshAccountQuestsCache(accountId, mode);
          }
          break;
        }

        pushNotification(accountId, questId, errorMessage, true);
        emitSnapshot();
        if (!(caught instanceof DiscordLocalError && caught.isTokenRejected)) {
          await refreshAccountQuestsCache(accountId, mode);
        }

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
        stopSimulatedProgressForKey(key);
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
  clearAllSimulatedProgress();
  completingKeys = new Set<string>();
  completedKeys = new Set<string>();
  lastNotification = null;
  notificationSeq = 0;
  currentSnapshot = EMPTY_SNAPSHOT;
  listeners.clear();
}
