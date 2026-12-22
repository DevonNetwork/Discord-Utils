import {
  BOOST_BADGE_CATALOG,
  DiscordBadgesSnapshotSchema,
  NITRO_BADGE_CATALOG,
  resolveNextTenureBadgeUnlock,
  type DiscordBadgesSnapshot,
  type QuestExecutionMode,
} from '@discord-utils/shared';
import { fetchUserBadges } from '@/lib/api-client';
import {
  classifyLocalAuthError,
  DiscordLocalError,
  fetchUserBadgesLocally,
} from '@/lib/discord-local-client';
import { clearCachedLocalToken, resolveLocalAccountToken } from '@/lib/local-token-store';

export const DISCORD_BADGES_CACHE_STORAGE_KEY = 'discord-utils.discord-badges-cache.v1';
export const DISCORD_BADGES_CACHE_TTL_MS = 6 * 60 * 60 * 1000;

export interface CachedDiscordBadgesEntry {
  readonly cachedAt: number;
  readonly snapshot: DiscordBadgesSnapshot;
}

export type CachedDiscordBadgesStore = Readonly<Record<string, CachedDiscordBadgesEntry>>;

const EMPTY_BADGES_CACHE: CachedDiscordBadgesStore = {};

const cacheListeners = new Set<() => void>();
const inFlightRequests = new Map<string, Promise<DiscordBadgesSnapshot>>();

let cachedRaw: string | null | undefined;
let cachedSnapshot: CachedDiscordBadgesStore = EMPTY_BADGES_CACHE;
let cachedPrunedAtMs: number | undefined;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

export function buildDiscordBadgesCacheKey(accountId: string, targetDiscordId: string): string {
  return `${accountId}:${targetDiscordId}`;
}

function resolveEarliestNextUnlockMs(
  snapshot: DiscordBadgesSnapshot,
  cachedAt: number,
): number | null {
  if (snapshot.status !== 'loaded') {
    return null;
  }

  let earliest: number | null = null;
  const candidates = [
    resolveNextTenureBadgeUnlock(NITRO_BADGE_CATALOG, snapshot.nitro, cachedAt),
    resolveNextTenureBadgeUnlock(BOOST_BADGE_CATALOG, snapshot.boost, cachedAt),
  ];

  for (const candidate of candidates) {
    if (!candidate) {
      continue;
    }
    const unlockMs = Date.parse(candidate.unlockAt);
    if (Number.isFinite(unlockMs) && unlockMs > cachedAt) {
      earliest = earliest === null ? unlockMs : Math.min(earliest, unlockMs);
    }
  }

  return earliest;
}

export function isCachedDiscordBadgesEntryFresh(
  entry: CachedDiscordBadgesEntry,
  nowMs: number = Date.now(),
): boolean {
  const ageMs = nowMs - entry.cachedAt;
  if (!Number.isFinite(ageMs) || ageMs < 0 || ageMs >= DISCORD_BADGES_CACHE_TTL_MS) {
    return false;
  }

  const nextUnlockMs = resolveEarliestNextUnlockMs(entry.snapshot, entry.cachedAt);
  if (nextUnlockMs !== null && nowMs >= nextUnlockMs) {
    return false;
  }

  return true;
}

function parseCachedEntry(value: unknown): CachedDiscordBadgesEntry | null {
  if (!isRecord(value)) {
    return null;
  }
  const cachedAt = value.cachedAt;
  if (typeof cachedAt !== 'number' || !Number.isFinite(cachedAt) || cachedAt < 0) {
    return null;
  }
  const parsedSnapshot = DiscordBadgesSnapshotSchema.safeParse(value.snapshot);
  if (!parsedSnapshot.success || parsedSnapshot.data.status !== 'loaded') {
    return null;
  }
  return {
    cachedAt,
    snapshot: parsedSnapshot.data,
  };
}

export function parseDiscordBadgesCacheStore(
  raw: string | null,
  pruneExpiredAtMs?: number,
): CachedDiscordBadgesStore {
  if (!raw || raw.trim().length === 0) {
    return EMPTY_BADGES_CACHE;
  }

  try {
    const parsedJson: unknown = JSON.parse(raw);
    if (!isRecord(parsedJson)) {
      return EMPTY_BADGES_CACHE;
    }

    const store: Record<string, CachedDiscordBadgesEntry> = {};
    let count = 0;
    for (const [key, value] of Object.entries(parsedJson)) {
      if (key.trim().length === 0) {
        continue;
      }
      const entry = parseCachedEntry(value);
      if (
        entry &&
        (pruneExpiredAtMs === undefined || isCachedDiscordBadgesEntryFresh(entry, pruneExpiredAtMs))
      ) {
        store[key] = entry;
        count += 1;
      }
    }

    return count === 0 ? EMPTY_BADGES_CACHE : store;
  } catch {
    return EMPTY_BADGES_CACHE;
  }
}

function pruneExpiredEntries(
  store: CachedDiscordBadgesStore,
  nowMs: number,
): CachedDiscordBadgesStore {
  const nextStore: Record<string, CachedDiscordBadgesEntry> = {};
  let kept = 0;

  for (const [key, entry] of Object.entries(store)) {
    if (isCachedDiscordBadgesEntryFresh(entry, nowMs)) {
      nextStore[key] = entry;
      kept += 1;
    }
  }

  return kept === 0 ? EMPTY_BADGES_CACHE : nextStore;
}

function notifyListeners(): void {
  for (const listener of cacheListeners) {
    listener();
  }
}

export function getServerDiscordBadgesCacheSnapshot(): CachedDiscordBadgesStore {
  return EMPTY_BADGES_CACHE;
}

export function getClientDiscordBadgesCacheSnapshot(
  nowMs: number = Date.now(),
): CachedDiscordBadgesStore {
  if (typeof window === 'undefined') {
    return cachedSnapshot;
  }

  try {
    const raw = window.localStorage.getItem(DISCORD_BADGES_CACHE_STORAGE_KEY);
    if (raw === cachedRaw) {
      if (cachedPrunedAtMs !== undefined && nowMs < cachedPrunedAtMs) {
        cachedSnapshot = parseDiscordBadgesCacheStore(raw, nowMs);
        cachedPrunedAtMs = nowMs;
        return cachedSnapshot;
      }
      const hasExpired = Object.values(cachedSnapshot).some(
        (entry) => !isCachedDiscordBadgesEntryFresh(entry, nowMs),
      );
      if (!hasExpired) {
        return cachedSnapshot;
      }
      cachedSnapshot = pruneExpiredEntries(cachedSnapshot, nowMs);
      cachedPrunedAtMs = nowMs;
      return cachedSnapshot;
    }
    cachedRaw = raw;
    cachedSnapshot = parseDiscordBadgesCacheStore(raw, nowMs);
    cachedPrunedAtMs = nowMs;
    return cachedSnapshot;
  } catch {
    return cachedSnapshot;
  }
}

export function getFreshCachedDiscordBadgesFromStore(
  store: CachedDiscordBadgesStore,
  accountId: string,
  targetDiscordId: string,
  nowMs: number = Date.now(),
): DiscordBadgesSnapshot | null {
  const key = buildDiscordBadgesCacheKey(accountId, targetDiscordId);
  const entry = store[key];
  if (!entry) {
    return null;
  }
  return isCachedDiscordBadgesEntryFresh(entry, nowMs) ? entry.snapshot : null;
}

export function getCachedDiscordBadges(
  accountId: string,
  targetDiscordId: string,
  nowMs: number = Date.now(),
): DiscordBadgesSnapshot | null {
  return getFreshCachedDiscordBadgesFromStore(
    getClientDiscordBadgesCacheSnapshot(nowMs),
    accountId,
    targetDiscordId,
    nowMs,
  );
}

export function writeCachedDiscordBadges(
  accountId: string,
  targetDiscordId: string,
  snapshot: DiscordBadgesSnapshot,
  nowMs: number = Date.now(),
): void {
  if (snapshot.status !== 'loaded') {
    return;
  }

  const key = buildDiscordBadgesCacheKey(accountId, targetDiscordId);
  const existing = getClientDiscordBadgesCacheSnapshot(nowMs);
  const nextStore: Record<string, CachedDiscordBadgesEntry> = {};

  for (const [existingKey, entry] of Object.entries(existing)) {
    if (existingKey !== key && isCachedDiscordBadgesEntryFresh(entry, nowMs)) {
      nextStore[existingKey] = entry;
    }
  }

  nextStore[key] = {
    cachedAt: nowMs,
    snapshot,
  };

  const serialized = JSON.stringify(nextStore);
  cachedRaw = serialized;
  cachedSnapshot = nextStore;
  cachedPrunedAtMs = nowMs;

  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(DISCORD_BADGES_CACHE_STORAGE_KEY, serialized);
    } catch {
      // Storage may be unavailable or full in restricted browser contexts.
    }
  }

  notifyListeners();
}

export function clearCachedDiscordBadgesForAccount(accountId: string): void {
  const prefix = `${accountId}:`;
  for (const key of inFlightRequests.keys()) {
    if (key.startsWith(prefix)) {
      inFlightRequests.delete(key);
    }
  }

  const raw =
    typeof window !== 'undefined'
      ? (() => {
          try {
            return window.localStorage.getItem(DISCORD_BADGES_CACHE_STORAGE_KEY);
          } catch {
            return null;
          }
        })()
      : null;

  const existing = raw !== null ? parseDiscordBadgesCacheStore(raw) : cachedSnapshot;
  let removed = false;
  const nextStore: Record<string, CachedDiscordBadgesEntry> = {};

  for (const [key, entry] of Object.entries(existing)) {
    if (key.startsWith(prefix)) {
      removed = true;
    } else {
      nextStore[key] = entry;
    }
  }

  if (!removed) {
    return;
  }

  const isEmpty = Object.keys(nextStore).length === 0;
  cachedSnapshot = isEmpty ? EMPTY_BADGES_CACHE : nextStore;
  cachedRaw = isEmpty ? null : JSON.stringify(nextStore);
  cachedPrunedAtMs = undefined;

  if (typeof window !== 'undefined') {
    try {
      if (isEmpty) {
        window.localStorage.removeItem(DISCORD_BADGES_CACHE_STORAGE_KEY);
      } else {
        window.localStorage.setItem(DISCORD_BADGES_CACHE_STORAGE_KEY, cachedRaw ?? '{}');
      }
    } catch {
      // Ignore storage errors.
    }
  }

  notifyListeners();
}

export function clearAllCachedDiscordBadges(): void {
  inFlightRequests.clear();
  cachedRaw = null;
  cachedSnapshot = EMPTY_BADGES_CACHE;
  cachedPrunedAtMs = undefined;

  if (typeof window !== 'undefined') {
    try {
      window.localStorage.removeItem(DISCORD_BADGES_CACHE_STORAGE_KEY);
    } catch {
      // Ignore storage errors.
    }
  }

  notifyListeners();
}

export function clearCachedDiscordBadges(accountId?: string): void {
  if (!accountId) {
    clearAllCachedDiscordBadges();
    return;
  }
  clearCachedDiscordBadgesForAccount(accountId);
}

export function subscribeDiscordBadgesCache(listener: () => void): () => void {
  cacheListeners.add(listener);

  if (typeof window === 'undefined') {
    return () => {
      cacheListeners.delete(listener);
    };
  }

  const handleStorage = (event: StorageEvent) => {
    if (event.key === null || event.key === DISCORD_BADGES_CACHE_STORAGE_KEY) {
      cachedRaw = undefined;
      listener();
    }
  };

  window.addEventListener('storage', handleStorage);
  return () => {
    cacheListeners.delete(listener);
    window.removeEventListener('storage', handleStorage);
  };
}

export interface LoadDiscordBadgesOptions {
  accountId: string;
  targetDiscordId: string;
  mode: QuestExecutionMode;
  target?: 'account' | 'self';
  forceRefresh?: boolean;
  signal?: AbortSignal;
}

/**
 * Loads live Discord badges for `targetDiscordId` using `accountId`, returning
 * the cached snapshot whenever fresh and only contacting Discord on cache miss
 * or explicit `forceRefresh`. Tokens are never persisted to browser storage.
 */
export async function loadDiscordBadges(
  options: LoadDiscordBadgesOptions,
): Promise<DiscordBadgesSnapshot> {
  const {
    accountId,
    targetDiscordId,
    mode,
    target = 'account',
    forceRefresh = false,
    signal,
  } = options;
  const key = buildDiscordBadgesCacheKey(accountId, targetDiscordId);

  if (!forceRefresh) {
    const cached = getCachedDiscordBadges(accountId, targetDiscordId);
    if (cached) {
      return cached;
    }
  }

  if (signal?.aborted) {
    throw new DOMException('The operation was aborted.', 'AbortError');
  }

  let pending = forceRefresh ? undefined : inFlightRequests.get(key);
  if (!pending) {
    pending = (async () => {
      let snapshot: DiscordBadgesSnapshot;
      if (mode === 'local') {
        const { token } = await resolveLocalAccountToken(accountId);
        try {
          snapshot = await fetchUserBadgesLocally(token, targetDiscordId);
        } catch (caught: unknown) {
          const classified = await classifyLocalAuthError(token, caught, signal);
          if (classified instanceof DiscordLocalError && classified.isAuthError) {
            clearCachedLocalToken(accountId);
          }
          throw classified;
        }
      } else {
        const response = await fetchUserBadges({
          accountId,
          includeDiscord: true,
          target,
        });
        snapshot = response.discord ?? {
          status: 'unavailable',
          fetchedAt: null,
          badges: [],
          nitro: {
            active: false,
            months: null,
            currentBadgeId: null,
            unlockedBadgeIds: [],
            since: null,
          },
          boost: {
            active: false,
            months: null,
            currentBadgeId: null,
            unlockedBadgeIds: [],
            since: null,
          },
        };
      }

      if (snapshot.status === 'loaded') {
        writeCachedDiscordBadges(accountId, targetDiscordId, snapshot);
      }
      return snapshot;
    })().finally(() => {
      if (inFlightRequests.get(key) === pending) {
        inFlightRequests.delete(key);
      }
    });

    inFlightRequests.set(key, pending);
  }

  if (!signal) {
    return pending;
  }

  return new Promise<DiscordBadgesSnapshot>((resolve, reject) => {
    const onAbort = () => {
      reject(new DOMException('The operation was aborted.', 'AbortError'));
    };
    if (signal.aborted) {
      onAbort();
      return;
    }
    signal.addEventListener('abort', onAbort, { once: true });
    pending.then(
      (result) => {
        signal.removeEventListener('abort', onAbort);
        resolve(result);
      },
      (error: unknown) => {
        signal.removeEventListener('abort', onAbort);
        reject(error);
      },
    );
  });
}
