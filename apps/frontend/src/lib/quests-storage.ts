import {
  ConnectedAccountSummarySchema,
  DiscordQuestSchema,
  QuestRewardCategorySchema,
  QuestSortOptionSchema,
  QuestTaskCategorySchema,
  type ConnectedAccountSummary,
  type DiscordQuest,
  type DiscordQuestUserStatus,
  type QuestRewardCategory,
  type QuestSortOption,
  type QuestTaskCategory,
} from '@discord-utils/shared';

export const QUESTS_CACHE_STORAGE_KEY = 'discord-utils.quests-cache.v1';
export const QUESTS_CACHE_TTL_MS = 60 * 60 * 1000;
export const QUESTS_PREFERENCES_STORAGE_KEY = 'discord-utils.quests-preferences.v1';

export interface CachedQuestsEntry {
  readonly cachedAt: number;
  readonly account: ConnectedAccountSummary;
  readonly fetchedAt: string;
  readonly quests: readonly DiscordQuest[];
}

export type CachedQuestsStore = Readonly<Record<string, CachedQuestsEntry>>;

export interface PersistedQuestPreferences {
  readonly sortBy: QuestSortOption;
  readonly rewardFilters: readonly QuestRewardCategory[];
  readonly taskFilters: readonly QuestTaskCategory[];
  readonly hideActivityQuests: boolean;
}

export const DEFAULT_QUEST_PREFERENCES: PersistedQuestPreferences = {
  sortBy: 'newest',
  rewardFilters: [],
  taskFilters: [],
  hideActivityQuests: true,
};

const EMPTY_QUESTS_CACHE: CachedQuestsStore = {};

const questsCacheListeners = new Set<() => void>();
const preferencesListeners = new Set<() => void>();

let cachedQuestsRaw: string | null | undefined;
let cachedQuestsSnapshot: CachedQuestsStore = EMPTY_QUESTS_CACHE;
let cachedQuestsPrunedAtMs: number | undefined;

let cachedPrefsRaw: string | null | undefined;
let cachedPrefsSnapshot: PersistedQuestPreferences = DEFAULT_QUEST_PREFERENCES;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function dedupeArray<T>(items: readonly T[]): T[] {
  return Array.from(new Set(items));
}

function parseCachedQuestsEntry(value: unknown): CachedQuestsEntry | null {
  if (!isRecord(value)) {
    return null;
  }

  const cachedAt = value.cachedAt;
  const fetchedAt = value.fetchedAt;
  if (
    typeof cachedAt !== 'number' ||
    !Number.isFinite(cachedAt) ||
    cachedAt < 0 ||
    typeof fetchedAt !== 'string' ||
    !Array.isArray(value.quests)
  ) {
    return null;
  }

  const parsedAccount = ConnectedAccountSummarySchema.safeParse(value.account);
  if (!parsedAccount.success) {
    return null;
  }

  const parsedQuests: DiscordQuest[] = [];
  for (const item of value.quests) {
    const parsedQuest = DiscordQuestSchema.safeParse(item);
    if (!parsedQuest.success) {
      return null;
    }
    parsedQuests.push(parsedQuest.data);
  }

  return {
    cachedAt,
    account: parsedAccount.data,
    fetchedAt,
    quests: parsedQuests,
  };
}

export function isCachedQuestsEntryFresh(
  entry: Pick<CachedQuestsEntry, 'cachedAt'>,
  nowMs: number = Date.now(),
): boolean {
  const ageMs = nowMs - entry.cachedAt;
  return Number.isFinite(ageMs) && ageMs >= 0 && ageMs < QUESTS_CACHE_TTL_MS;
}

export function parseQuestsCacheStore(
  raw: string | null,
  pruneExpiredAtMs?: number,
): CachedQuestsStore {
  if (!raw || raw.trim().length === 0) {
    return EMPTY_QUESTS_CACHE;
  }

  try {
    const parsedJson: unknown = JSON.parse(raw);
    if (!isRecord(parsedJson)) {
      return EMPTY_QUESTS_CACHE;
    }

    const store: Record<string, CachedQuestsEntry> = {};
    for (const [accountId, value] of Object.entries(parsedJson)) {
      if (accountId.trim().length === 0) {
        continue;
      }
      const entry = parseCachedQuestsEntry(value);
      if (entry) {
        if (pruneExpiredAtMs === undefined || isCachedQuestsEntryFresh(entry, pruneExpiredAtMs)) {
          store[accountId] = entry;
        }
      }
    }
    return store;
  } catch {
    return EMPTY_QUESTS_CACHE;
  }
}

export function getFreshCachedQuestsFromStore(
  store: CachedQuestsStore,
  accountId: string,
  nowMs: number = Date.now(),
): CachedQuestsEntry | null {
  const entry = store[accountId];
  if (!entry) {
    return null;
  }
  return isCachedQuestsEntryFresh(entry, nowMs) ? entry : null;
}

export function getServerQuestsCacheSnapshot(): CachedQuestsStore {
  return EMPTY_QUESTS_CACHE;
}

function pruneExpiredCachedEntries(store: CachedQuestsStore, nowMs: number): CachedQuestsStore {
  const nextStore: Record<string, CachedQuestsEntry> = {};
  let kept = 0;

  for (const [accountId, entry] of Object.entries(store)) {
    if (isCachedQuestsEntryFresh(entry, nowMs)) {
      nextStore[accountId] = entry;
      kept += 1;
    }
  }

  return kept === 0 ? EMPTY_QUESTS_CACHE : nextStore;
}

export function getClientQuestsCacheSnapshot(nowMs: number = Date.now()): CachedQuestsStore {
  if (typeof window === 'undefined') {
    return EMPTY_QUESTS_CACHE;
  }

  try {
    const raw = window.localStorage.getItem(QUESTS_CACHE_STORAGE_KEY);
    if (raw === cachedQuestsRaw) {
      if (cachedQuestsPrunedAtMs !== undefined && nowMs < cachedQuestsPrunedAtMs) {
        cachedQuestsSnapshot = parseQuestsCacheStore(raw, nowMs);
        cachedQuestsPrunedAtMs = nowMs;
        return cachedQuestsSnapshot;
      }
      const hasExpired = Object.values(cachedQuestsSnapshot).some(
        (entry) => !isCachedQuestsEntryFresh(entry, nowMs),
      );
      if (!hasExpired) {
        return cachedQuestsSnapshot;
      }
      cachedQuestsSnapshot = pruneExpiredCachedEntries(cachedQuestsSnapshot, nowMs);
      cachedQuestsPrunedAtMs = nowMs;
      return cachedQuestsSnapshot;
    }
    cachedQuestsRaw = raw;
    cachedQuestsSnapshot = parseQuestsCacheStore(raw, nowMs);
    cachedQuestsPrunedAtMs = nowMs;
    return cachedQuestsSnapshot;
  } catch {
    return EMPTY_QUESTS_CACHE;
  }
}

export function readCachedLiveQuests(
  accountId: string,
  nowMs: number = Date.now(),
): CachedQuestsEntry | null {
  return getFreshCachedQuestsFromStore(getClientQuestsCacheSnapshot(nowMs), accountId, nowMs);
}

export function writeCachedLiveQuests(
  accountId: string,
  payload: {
    account: ConnectedAccountSummary;
    fetchedAt: string;
    quests: readonly DiscordQuest[];
    cachedAt?: number;
  },
  nowMs: number = Date.now(),
): void {
  const existing = getClientQuestsCacheSnapshot(nowMs);
  const nextStore: Record<string, CachedQuestsEntry> = {};

  for (const [key, entry] of Object.entries(existing)) {
    if (key !== accountId && isCachedQuestsEntryFresh(entry, nowMs)) {
      nextStore[key] = entry;
    }
  }

  nextStore[accountId] = {
    cachedAt: payload.cachedAt ?? nowMs,
    account: payload.account,
    fetchedAt: payload.fetchedAt,
    quests: [...payload.quests],
  };

  const serialized = JSON.stringify(nextStore);
  cachedQuestsRaw = serialized;
  cachedQuestsSnapshot = nextStore;
  cachedQuestsPrunedAtMs = nowMs;

  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(QUESTS_CACHE_STORAGE_KEY, serialized);
    } catch {
      // Storage may be unavailable or full in restricted contexts.
    }
  }

  for (const listener of questsCacheListeners) {
    listener();
  }
}

export function patchCachedQuestUserStatus(
  accountId: string,
  questId: string,
  userStatus: DiscordQuestUserStatus,
  nowMs: number = Date.now(),
): void {
  const existing = getFreshCachedQuestsFromStore(
    getClientQuestsCacheSnapshot(nowMs),
    accountId,
    nowMs,
  );
  if (!existing) {
    return;
  }

  let matched = false;
  const updatedQuests = existing.quests.map((quest) => {
    if (quest.id !== questId) {
      return quest;
    }
    matched = true;
    return {
      ...quest,
      user_status: {
        ...quest.user_status,
        ...userStatus,
        progress: userStatus.progress ?? quest.user_status?.progress ?? null,
      },
    };
  });

  if (!matched) {
    return;
  }

  writeCachedLiveQuests(
    accountId,
    {
      account: existing.account,
      fetchedAt: existing.fetchedAt,
      cachedAt: existing.cachedAt,
      quests: updatedQuests,
    },
    nowMs,
  );
}

export function clearCachedLiveQuests(accountId?: string): void {
  if (!accountId) {
    cachedQuestsRaw = null;
    cachedQuestsSnapshot = EMPTY_QUESTS_CACHE;
    cachedQuestsPrunedAtMs = undefined;
    if (typeof window !== 'undefined') {
      try {
        window.localStorage.removeItem(QUESTS_CACHE_STORAGE_KEY);
      } catch {
        // Ignore storage errors.
      }
    }
  } else {
    const raw =
      typeof window !== 'undefined'
        ? (() => {
            try {
              return window.localStorage.getItem(QUESTS_CACHE_STORAGE_KEY);
            } catch {
              return null;
            }
          })()
        : null;
    const existing = raw !== null ? parseQuestsCacheStore(raw) : cachedQuestsSnapshot;
    if (!(accountId in existing)) {
      return;
    }
    const nextStore: Record<string, CachedQuestsEntry> = {};
    for (const [key, entry] of Object.entries(existing)) {
      if (key !== accountId) {
        nextStore[key] = entry;
      }
    }
    const serialized = JSON.stringify(nextStore);
    cachedQuestsRaw = serialized;
    cachedQuestsSnapshot = nextStore;
    cachedQuestsPrunedAtMs = undefined;
    if (typeof window !== 'undefined') {
      try {
        window.localStorage.setItem(QUESTS_CACHE_STORAGE_KEY, serialized);
      } catch {
        // Ignore storage errors.
      }
    }
  }

  for (const listener of questsCacheListeners) {
    listener();
  }
}

export function subscribeQuestsCache(listener: () => void): () => void {
  questsCacheListeners.add(listener);

  if (typeof window === 'undefined') {
    return () => {
      questsCacheListeners.delete(listener);
    };
  }

  const handleStorage = (event: StorageEvent) => {
    if (event.key === null || event.key === QUESTS_CACHE_STORAGE_KEY) {
      cachedQuestsRaw = undefined;
      listener();
    }
  };

  window.addEventListener('storage', handleStorage);
  return () => {
    questsCacheListeners.delete(listener);
    window.removeEventListener('storage', handleStorage);
  };
}

export function parseQuestPreferences(raw: string | null): PersistedQuestPreferences {
  if (!raw || raw.trim().length === 0) {
    return DEFAULT_QUEST_PREFERENCES;
  }

  try {
    const parsedJson: unknown = JSON.parse(raw);
    if (!isRecord(parsedJson)) {
      return DEFAULT_QUEST_PREFERENCES;
    }

    const parsedSort = QuestSortOptionSchema.safeParse(parsedJson.sortBy);
    const sortBy = parsedSort.success ? parsedSort.data : DEFAULT_QUEST_PREFERENCES.sortBy;

    const rewardFilters: QuestRewardCategory[] = [];
    if (Array.isArray(parsedJson.rewardFilters)) {
      for (const item of parsedJson.rewardFilters) {
        const parsedReward = QuestRewardCategorySchema.safeParse(item);
        if (parsedReward.success) {
          rewardFilters.push(parsedReward.data);
        }
      }
    }

    const taskFilters: QuestTaskCategory[] = [];
    if (Array.isArray(parsedJson.taskFilters)) {
      for (const item of parsedJson.taskFilters) {
        const parsedTask = QuestTaskCategorySchema.safeParse(item);
        if (parsedTask.success) {
          taskFilters.push(parsedTask.data);
        }
      }
    }

    const hideActivityQuests =
      typeof parsedJson.hideActivityQuests === 'boolean'
        ? parsedJson.hideActivityQuests
        : DEFAULT_QUEST_PREFERENCES.hideActivityQuests;

    return {
      sortBy,
      rewardFilters: dedupeArray(rewardFilters),
      taskFilters: dedupeArray(taskFilters),
      hideActivityQuests,
    };
  } catch {
    return DEFAULT_QUEST_PREFERENCES;
  }
}

export function getServerQuestPreferencesSnapshot(): PersistedQuestPreferences {
  return DEFAULT_QUEST_PREFERENCES;
}

export function getClientQuestPreferencesSnapshot(): PersistedQuestPreferences {
  if (typeof window === 'undefined') {
    return DEFAULT_QUEST_PREFERENCES;
  }

  try {
    const raw = window.localStorage.getItem(QUESTS_PREFERENCES_STORAGE_KEY);
    if (raw === cachedPrefsRaw) {
      return cachedPrefsSnapshot;
    }
    cachedPrefsRaw = raw;
    cachedPrefsSnapshot = parseQuestPreferences(raw);
    return cachedPrefsSnapshot;
  } catch {
    return DEFAULT_QUEST_PREFERENCES;
  }
}

export function writeQuestPreferences(next: PersistedQuestPreferences): PersistedQuestPreferences {
  const normalized: PersistedQuestPreferences = {
    sortBy: next.sortBy,
    rewardFilters: dedupeArray(next.rewardFilters),
    taskFilters: dedupeArray(next.taskFilters),
    hideActivityQuests: next.hideActivityQuests,
  };

  const serialized = JSON.stringify(normalized);
  cachedPrefsRaw = serialized;
  cachedPrefsSnapshot = normalized;

  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(QUESTS_PREFERENCES_STORAGE_KEY, serialized);
    } catch {
      // Storage may be unavailable in restricted contexts.
    }
  }

  for (const listener of preferencesListeners) {
    listener();
  }

  return normalized;
}

export function subscribeQuestPreferences(listener: () => void): () => void {
  preferencesListeners.add(listener);

  if (typeof window === 'undefined') {
    return () => {
      preferencesListeners.delete(listener);
    };
  }

  const handleStorage = (event: StorageEvent) => {
    if (event.key === null || event.key === QUESTS_PREFERENCES_STORAGE_KEY) {
      cachedPrefsRaw = undefined;
      listener();
    }
  };

  window.addEventListener('storage', handleStorage);
  return () => {
    preferencesListeners.delete(listener);
    window.removeEventListener('storage', handleStorage);
  };
}
