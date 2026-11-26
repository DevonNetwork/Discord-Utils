import type { DiscordBadgesSnapshot } from '@discord-utils/shared';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('@/lib/api-client', () => ({
  fetchUserBadges: vi.fn(),
}));

vi.mock('@/lib/discord-local-client', () => ({
  DiscordLocalError: class DiscordLocalError extends Error {
    readonly status: number;
    constructor(message: string, status: number) {
      super(message);
      this.status = status;
    }
    get isAuthError(): boolean {
      return this.status === 401;
    }
  },
  fetchUserBadgesLocally: vi.fn(),
}));

vi.mock('@/lib/local-token-store', () => ({
  clearCachedLocalToken: vi.fn(),
  resolveLocalAccountToken: vi.fn(),
}));

import { fetchUserBadges } from '@/lib/api-client';
import {
  clearAllCachedDiscordBadges,
  clearCachedDiscordBadgesForAccount,
  getCachedDiscordBadges,
  loadDiscordBadges,
} from '@/lib/discord-badges-store';
import { fetchUserBadgesLocally } from '@/lib/discord-local-client';
import { resolveLocalAccountToken } from '@/lib/local-token-store';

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
  beforeEach(() => {
    clearAllCachedDiscordBadges();
    vi.clearAllMocks();
  });

  afterEach(() => {
    clearAllCachedDiscordBadges();
  });

  it('loads badges via Local Mode, caches in memory, and deduplicates concurrent requests', async () => {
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
    expect(getCachedDiscordBadges('acc-1', '651322441989226499')).toEqual(SAMPLE_SNAPSHOT);

    clearCachedDiscordBadgesForAccount('acc-1');
    expect(getCachedDiscordBadges('acc-1', '651322441989226499')).toBeNull();
  });

  it('loads badges via backend API in Server Mode', async () => {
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
  });
});
