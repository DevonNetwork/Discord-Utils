import { useSyncExternalStore } from 'react';

/**
 * Remembers which Quest IDs each connected account has completed, so the
 * account level keeps growing after Discord drops old Quests from its list.
 * Stores Quest IDs only, never tokens.
 */
export const COMPLETED_QUESTS_STORAGE_KEY = 'discord-utils.completed-quests.v1';

export type CompletedQuestsStore = Readonly<Record<string, readonly string[]>>;

const EMPTY_STORE: CompletedQuestsStore = {};
const listeners = new Set<() => void>();

let cachedRaw: string | null | undefined;
let cachedStore: CompletedQuestsStore = EMPTY_STORE;

export function parseCompletedQuestsStore(raw: string | null): CompletedQuestsStore {
  if (!raw) return EMPTY_STORE;
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return EMPTY_STORE;

    const store: Record<string, string[]> = {};
    for (const [accountId, ids] of Object.entries(parsed)) {
      if (Array.isArray(ids)) {
        store[accountId] = [...new Set(ids.filter((id): id is string => typeof id === 'string'))];
      }
    }
    return store;
  } catch {
    return EMPTY_STORE;
  }
}

/** Returns the same store object when nothing new was added. */
export function mergeCompletedQuests(
  store: CompletedQuestsStore,
  accountId: string,
  questIds: readonly string[],
): CompletedQuestsStore {
  const existing = store[accountId] ?? [];
  const known = new Set(existing);
  const additions = questIds.filter((id) => id && !known.has(id));
  if (additions.length === 0) return store;
  return { ...store, [accountId]: [...existing, ...new Set(additions)] };
}

export function countCompletedQuests(store: CompletedQuestsStore, accountId: string): number {
  return store[accountId]?.length ?? 0;
}

export function getRecordedCompletedQuestIds(accountId: string): readonly string[] {
  return getClientSnapshot()[accountId] ?? [];
}

export function isQuestRecordedCompleted(accountId: string, questId: string): boolean {
  return getRecordedCompletedQuestIds(accountId).includes(questId);
}

function getClientSnapshot(): CompletedQuestsStore {
  try {
    const raw = window.localStorage.getItem(COMPLETED_QUESTS_STORAGE_KEY);
    if (raw !== cachedRaw) {
      cachedRaw = raw;
      cachedStore = parseCompletedQuestsStore(raw);
    }
    return cachedStore;
  } catch {
    return EMPTY_STORE;
  }
}

function getServerSnapshot(): CompletedQuestsStore {
  return EMPTY_STORE;
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  const onStorage = (event: StorageEvent) => {
    if (event.key === COMPLETED_QUESTS_STORAGE_KEY) listener();
  };
  window.addEventListener('storage', onStorage);
  return () => {
    listeners.delete(listener);
    window.removeEventListener('storage', onStorage);
  };
}

export function recordCompletedQuests(accountId: string, questIds: readonly string[]): void {
  const current = getClientSnapshot();
  const next = mergeCompletedQuests(current, accountId, questIds);
  if (next === current) return;
  try {
    window.localStorage.setItem(COMPLETED_QUESTS_STORAGE_KEY, JSON.stringify(next));
  } catch {
    return;
  }
  listeners.forEach((listener) => listener());
}

export function removeCompletedQuestsForAccount(
  store: CompletedQuestsStore,
  accountId: string,
): CompletedQuestsStore {
  if (!(accountId in store)) return store;
  const next: Record<string, readonly string[]> = {};
  for (const [key, value] of Object.entries(store)) {
    if (key !== accountId) {
      next[key] = value;
    }
  }
  return next;
}

export function clearCompletedQuestsForAccount(accountId: string): void {
  const current = getClientSnapshot();
  const next = removeCompletedQuestsForAccount(current, accountId);
  if (next === current) return;
  try {
    if (Object.keys(next).length === 0) {
      window.localStorage.removeItem(COMPLETED_QUESTS_STORAGE_KEY);
    } else {
      window.localStorage.setItem(COMPLETED_QUESTS_STORAGE_KEY, JSON.stringify(next));
    }
  } catch {
    return;
  }
  listeners.forEach((listener) => listener());
}

export function useCompletedQuestsStore(): CompletedQuestsStore {
  return useSyncExternalStore(subscribe, getClientSnapshot, getServerSnapshot);
}
