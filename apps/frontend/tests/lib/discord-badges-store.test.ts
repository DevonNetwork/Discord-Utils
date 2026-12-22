import type { DiscordBadgesSnapshot } from '@discord-utils/shared';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('@/lib/api-client', () => ({
  fetchUserBadges: vi.fn(),
}));

vi.mock('@/lib/discord-local-client', () => ({
  DiscordLocalError: class DiscordLocalError extends Error {
    readonly status: number;
    readonly tokenInvalid?: boolean;
    constructor(message: string, status: number, _code?: number, tokenInvalid?: boolean) {
      super(message);
      this.status = status;
      this.tokenInvalid = tokenInvalid;
    }
    get isAuthError(): boolean {
      return this.status === 401 && this.tokenInvalid !== false;
    }
  },
  fetchUserBadgesLocally: vi.fn(),
  classifyLocalAuthError: vi.fn(async (_token: string, caught: unknown) => caught),
}));

vi.mock('@/lib/local-token-store', () => ({
  clearCachedLocalToken: vi.fn(),
  resolveLocalAccountToken: vi.fn(),
}));

import { fetchUserBadges } from '@/lib/api-client';
import {
  clearAllCachedDiscordBadges,
  clearCachedDiscordBadgesForAccount,
  DISCORD_BADGES_CACHE_STORAGE_KEY,
  DISCORD_BADGES_CACHE_TTL_MS,
  getCachedDiscordBadges,
  isCachedDiscordBadgesEntryFresh,
  loadDiscordBadges,
  parseDiscordBadgesCacheStore,
  writeCachedDiscordBadges,
} from '@/lib/discord-badges-store';
import {
  classifyLocalAuthError,
  DiscordLocalError,
  fetchUserBadgesLocally,
} from '@/lib/discord-local-client';
import { clearCachedLocalToken, resolveLocalAccountToken } from '@/lib/local-token-store';

function createMemoryStorage(): Storage {
  const data = new Map<string, string>();
  return {
    get length() {
      return data.size;
    },
    clear() {
      data.clear();
    },
    getItem(key: string) {
      return data.get(key) ?? null;
    },
    key(index: number) {
      return [...data.keys()][index] ?? null;
    },
    removeItem(key: string) {
      data.delete(key);
    },
    setItem(key: string, value: string) {
      data.set(key, value);
    },
  };
}

const SAMPLE_SNAPSHOT: DiscordBadgesSnapshot = {
  status: 'loaded',
  fetchedAt: '2026-11-27T00:00:00.000Z',
  badges: [],
  nitro: {
    active: true,
    months: 12,
    currentBadgeId: 'nitro-12',
    unlockedBadgeIds: ['nitro', 'nitro-1', 'nitro-3', 'nitro-6', 'nitro-12'],
    since: '2025-01-01T00:00:00.000Z',
  },
  boost: {
    active: false,
    months: null,
    currentBadgeId: null,
    unlockedBadgeIds: [],
    since: null,
  },
};

describe('discord-badges-store', () => {
  let storage: Storage;

  beforeEach(() => {
    storage = createMemoryStorage();
    vi.stubGlobal('window', {
      localStorage: storage,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    });
    clearAllCachedDiscordBadges();
    vi.clearAllMocks();
    vi.mocked(classifyLocalAuthError).mockImplementation(async (_token, caught) => caught);
  });

  afterEach(() => {
    clearAllCachedDiscordBadges();
    vi.unstubAllGlobals();
  });

  it('loads badges via Local Mode, persists to localStorage, and avoids redundant Discord calls until forceRefresh', async () => {
    vi.mocked(resolveLocalAccountToken).mockResolvedValue({
      account: {
        id: 'acc-1',
        discordId: '651322441989226499',
        username: 'devon',
        globalName: 'Devon',
        displayName: 'Devon',
        avatar: null,
        avatarUrl: 'https://cdn.discordapp.com/embed/avatars/0.png',
      },
      token: 'mem-only-token',
    });
    vi.mocked(fetchUserBadgesLocally).mockResolvedValue(SAMPLE_SNAPSHOT);

    const [first, second] = await Promise.all([
      loadDiscordBadges({
        accountId: 'acc-1',
        targetDiscordId: '651322441989226499',
        mode: 'local',
      }),
      loadDiscordBadges({
        accountId: 'acc-1',
        targetDiscordId: '651322441989226499',
        mode: 'local',
      }),
    ]);

    expect(first).toEqual(SAMPLE_SNAPSHOT);
    expect(second).toEqual(SAMPLE_SNAPSHOT);
    expect(fetchUserBadgesLocally).toHaveBeenCalledTimes(1);
    expect(storage.getItem(DISCORD_BADGES_CACHE_STORAGE_KEY)).toBeTruthy();
    // Tokens must never be persisted to localStorage.
    expect(storage.getItem(DISCORD_BADGES_CACHE_STORAGE_KEY)).not.toContain('mem-only-token');

    // Subsequent visit reuses cache without calling Discord or token endpoint again.
    const cachedVisit = await loadDiscordBadges({
      accountId: 'acc-1',
      targetDiscordId: '651322441989226499',
      mode: 'local',
    });
    expect(cachedVisit).toEqual(SAMPLE_SNAPSHOT);
    expect(fetchUserBadgesLocally).toHaveBeenCalledTimes(1);

    // Explicit forceRefresh bypasses cache and updates stored entry.
    await loadDiscordBadges({
      accountId: 'acc-1',
      targetDiscordId: '651322441989226499',
      mode: 'local',
      forceRefresh: true,
    });
    expect(fetchUserBadgesLocally).toHaveBeenCalledTimes(2);

    clearCachedDiscordBadgesForAccount('acc-1');
    expect(getCachedDiscordBadges('acc-1', '651322441989226499')).toBeNull();
    expect(storage.getItem(DISCORD_BADGES_CACHE_STORAGE_KEY)).toBeNull();
  });

  it('expires cached entries after TTL or when the next scheduled badge unlock timestamp arrives', () => {
    const baseMs = Date.parse('2026-12-31T23:30:00.000Z');
    // Nitro started 2025-01-01T00:00:00Z -> nitro-24 (2 years) unlocks 2027-01-01T00:00:00Z (30 min after baseMs)
    const entry = {
      cachedAt: baseMs,
      snapshot: SAMPLE_SNAPSHOT,
    };

    expect(isCachedDiscordBadgesEntryFresh(entry, baseMs + 15 * 60 * 1000)).toBe(true);
    // Once 2027-01-01T00:00:00Z passes, cache expires early so the newly unlocked badge can load.
    expect(isCachedDiscordBadgesEntryFresh(entry, Date.parse('2027-01-01T00:00:00.000Z'))).toBe(
      false,
    );

    const noCountdownEntry = {
      cachedAt: baseMs,
      snapshot: {
        ...SAMPLE_SNAPSHOT,
        nitro: {
          active: false,
          months: null,
          currentBadgeId: null,
          unlockedBadgeIds: [],
          since: null,
        },
      },
    };
    expect(
      isCachedDiscordBadgesEntryFresh(noCountdownEntry, baseMs + DISCORD_BADGES_CACHE_TTL_MS - 1),
    ).toBe(true);
    expect(
      isCachedDiscordBadgesEntryFresh(noCountdownEntry, baseMs + DISCORD_BADGES_CACHE_TTL_MS),
    ).toBe(false);
  });

  it('safely ignores corrupted localStorage payloads and supports Server Mode caching', async () => {
    expect(parseDiscordBadgesCacheStore('not-valid-json')).toEqual({});
    expect(parseDiscordBadgesCacheStore(JSON.stringify({ bad: { cachedAt: -1 } }))).toEqual({});

    writeCachedDiscordBadges('acc-existing', '123456789012345678', SAMPLE_SNAPSHOT);
    expect(getCachedDiscordBadges('acc-existing', '123456789012345678')).toEqual(SAMPLE_SNAPSHOT);

    vi.mocked(fetchUserBadges).mockResolvedValue({
      account: null,
      completedQuests: 0,
      level: {
        level: 1,
        completed: 0,
        currentThreshold: 0,
        nextThreshold: 3,
        progress: 0,
        remaining: 3,
      },
      catalog: [],
      unlocked: [],
      newlyUnlocked: [],
      discord: SAMPLE_SNAPSHOT,
    });

    const result = await loadDiscordBadges({
      accountId: 'acc-2',
      targetDiscordId: '651322441989226499',
      mode: 'server',
      target: 'self',
    });

    expect(fetchUserBadges).toHaveBeenCalledWith({
      accountId: 'acc-2',
      includeDiscord: true,
      target: 'self',
    });
    expect(result).toEqual(SAMPLE_SNAPSHOT);

    // Second call hits persistent cache without calling backend again.
    await loadDiscordBadges({
      accountId: 'acc-2',
      targetDiscordId: '651322441989226499',
      mode: 'server',
      target: 'self',
    });
    expect(fetchUserBadges).toHaveBeenCalledTimes(1);
  });

  it('keeps the local token on a transient 401 and clears it only when classification confirms rejection', async () => {
    vi.mocked(resolveLocalAccountToken).mockResolvedValue({
      account: {
        id: 'acc-1',
        discordId: '651322441989226499',
        username: 'devon',
        globalName: 'Devon',
        displayName: 'Devon',
        avatar: null,
        avatarUrl: 'https://cdn.discordapp.com/embed/avatars/0.png',
      },
      token: 'mem-only-token',
    });
    vi.mocked(fetchUserBadgesLocally).mockRejectedValueOnce(
      new DiscordLocalError('401: Unauthorized', 401),
    );
    vi.mocked(classifyLocalAuthError).mockResolvedValueOnce(
      new DiscordLocalError(
        'Discord temporarily rejected this request, but your token is still valid.',
        401,
        0,
        false,
      ),
    );

    await expect(
      loadDiscordBadges({
        accountId: 'acc-1',
        targetDiscordId: '651322441989226499',
        mode: 'local',
      }),
    ).rejects.toThrow('token is still valid');
    expect(clearCachedLocalToken).not.toHaveBeenCalled();

    vi.mocked(fetchUserBadgesLocally).mockRejectedValueOnce(
      new DiscordLocalError('401: Unauthorized', 401),
    );
    vi.mocked(classifyLocalAuthError).mockResolvedValueOnce(
      new DiscordLocalError('The saved token is no longer valid.', 401, 0, true),
    );

    await expect(
      loadDiscordBadges({
        accountId: 'acc-1',
        targetDiscordId: '651322441989226499',
        mode: 'local',
      }),
    ).rejects.toThrow('no longer valid');
    expect(clearCachedLocalToken).toHaveBeenCalledWith('acc-1');
  });
});
