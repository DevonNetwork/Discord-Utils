import type { DiscordBadgesSnapshot, QuestExecutionMode } from '@discord-utils/shared';
import { fetchUserBadges } from '@/lib/api-client';
import { fetchUserBadgesLocally } from '@/lib/discord-local-client';
import { clearCachedLocalToken, resolveLocalAccountToken } from '@/lib/local-token-store';
import { DiscordLocalError } from '@/lib/discord-local-client';

const DISCORD_BADGES_CACHE_TTL_MS = 5 * 60 * 1000;

interface CachedDiscordBadgesEntry {
  cachedAt: number;
  snapshot: DiscordBadgesSnapshot;
}

const memoryCache = new Map<string, CachedDiscordBadgesEntry>();
const inFlightRequests = new Map<string, Promise<DiscordBadgesSnapshot>>();

function buildCacheKey(accountId: string, targetDiscordId: string): string {
  return `${accountId}:${targetDiscordId}`;
}

export function getCachedDiscordBadges(
  accountId: string,
  targetDiscordId: string,
  nowMs: number = Date.now(),
): DiscordBadgesSnapshot | null {
  const key = buildCacheKey(accountId, targetDiscordId);
  const entry = memoryCache.get(key);
  if (!entry) {
    return null;
  }
  const ageMs = nowMs - entry.cachedAt;
  if (!Number.isFinite(ageMs) || ageMs < 0 || ageMs >= DISCORD_BADGES_CACHE_TTL_MS) {
    memoryCache.delete(key);
    return null;
  }
  return entry.snapshot;
}

export function clearCachedDiscordBadgesForAccount(accountId: string): void {
  const prefix = `${accountId}:`;
  for (const key of memoryCache.keys()) {
    if (key.startsWith(prefix)) {
      memoryCache.delete(key);
    }
  }
  for (const key of inFlightRequests.keys()) {
    if (key.startsWith(prefix)) {
      inFlightRequests.delete(key);
    }
  }
}

export function clearAllCachedDiscordBadges(): void {
  memoryCache.clear();
  inFlightRequests.clear();
}

export function clearCachedDiscordBadges(accountId?: string): void {
  if (!accountId) {
    clearAllCachedDiscordBadges();
    return;
  }
  clearCachedDiscordBadgesForAccount(accountId);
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
 * Loads live Discord badges for `targetDiscordId` using `accountId`, honoring
 * the user's Local Mode / Server Mode setting and deduplicating in-flight requests.
 * Never persists tokens or live Discord payloads to browser storage.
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
  const key = buildCacheKey(accountId, targetDiscordId);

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
          if (caught instanceof DiscordLocalError && caught.isAuthError) {
            clearCachedLocalToken(accountId);
          }
          throw caught;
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
        memoryCache.set(key, { cachedAt: Date.now(), snapshot });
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
