import { DiscordQuestRewardType, type DiscordQuest } from '@discord-utils/shared';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiClientError } from '@/lib/api-client';
import { DiscordLocalError } from '@/lib/discord-local-client';
import {
  buildQuestAccountKey,
  cancelAllActiveQuestCompletions,
  getClientQuestCompletionSnapshot,
  getServerQuestCompletionSnapshot,
  hasCompletingQuestsForAccount,
  reconcileCompletedQuests,
  resetQuestCompletionStoreForTests,
  startQuestCompletion,
  subscribeQuestCompletion,
} from '@/lib/quest-completion-store';
import { readCachedLiveQuests } from '@/lib/quests-storage';

const mockCompleteQuest = vi.fn();
const mockFetchLiveQuests = vi.fn();
const mockResolveLocalAccountToken = vi.fn();
const mockCompleteQuestLocally = vi.fn();
const mockFetchQuestsLocally = vi.fn();
const mockClearCachedLocalToken = vi.fn();

vi.mock('@/lib/api-client', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/api-client')>();
  return {
    ...actual,
    completeQuest: (...args: unknown[]) => mockCompleteQuest(...args),
    fetchLiveQuests: (...args: unknown[]) => mockFetchLiveQuests(...args),
  };
});

vi.mock('@/lib/local-token-store', () => ({
  resolveLocalAccountToken: (...args: unknown[]) => mockResolveLocalAccountToken(...args),
  clearCachedLocalToken: (...args: unknown[]) => mockClearCachedLocalToken(...args),
}));

vi.mock('@/lib/local-quest-runner', () => ({
  completeQuestLocally: (...args: unknown[]) => mockCompleteQuestLocally(...args),
}));

vi.mock('@/lib/discord-local-client', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/discord-local-client')>();
  return {
    ...actual,
    fetchQuestsLocally: (...args: unknown[]) => mockFetchQuestsLocally(...args),
  };
});

const SAMPLE_ACCOUNT = {
  id: 'acc-1',
  discordId: '175928847299117063',
  username: 'devon',
  globalName: 'Devon',
  displayName: 'Devon',
  avatar: null,
  avatarUrl: 'https://cdn.discordapp.com/embed/avatars/0.png',
};

function makeSampleQuest(completedAt: string | null = null): DiscordQuest {
  return {
    id: '1553154139435835392',
    config: {
      id: '1553154139435835392',
      config_version: 2,
      starts_at: '2026-10-14T17:00:00+00:00',
      expires_at: '2026-11-29T00:00:00+00:00',
      features: [],
      application: { id: '545364944258990091', name: 'Discord' },
      assets: {},
      colors: { primary: '#5865F2', secondary: '#111216' },
      messages: {
        quest_name: 'Test Quest',
        game_title: 'Test Game',
        game_publisher: 'Test Publisher',
      },
      task_config_v2: {
        tasks: {
          PLAY_ON_DESKTOP: { type: 'PLAY_ON_DESKTOP', target: 900 },
        },
        join_operator: 'or',
      },
      rewards_config: {
        assignment_method: 1,
        rewards: [
          {
            type: DiscordQuestRewardType.VIRTUAL_CURRENCY,
            sku_id: '1287881739531976815',
            messages: { name: '200 Orbs', name_with_article: '200 Orbs' },
            orb_quantity: 200,
          },
        ],
        platforms: [],
      },
    },
    user_status: {
      enrolled_at: '2026-11-24T08:00:00+00:00',
      completed_at: completedAt,
      claimed_at: null,
      progress: {},
    },
    targeted_content: [],
    ad_context: null,
    preview: false,
  };
}

function createMemoryStorage(): Storage {
  const map = new Map<string, string>();
  return {
    get length() {
      return map.size;
    },
    clear() {
      map.clear();
    },
    getItem(key: string) {
      return map.get(key) ?? null;
    },
    key(index: number) {
      return Array.from(map.keys())[index] ?? null;
    },
    removeItem(key: string) {
      map.delete(key);
    },
    setItem(key: string, value: string) {
      map.set(key, value);
    },
  };
}

function createDeferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (reason?: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

describe('quest-completion-store', () => {
  beforeEach(() => {
    resetQuestCompletionStoreForTests();
    mockCompleteQuest.mockReset();
    mockFetchLiveQuests.mockReset();
    mockResolveLocalAccountToken.mockReset();
    mockCompleteQuestLocally.mockReset();
    mockFetchQuestsLocally.mockReset();
    mockClearCachedLocalToken.mockReset();

    const storage = createMemoryStorage();
    vi.stubGlobal('window', {
      localStorage: storage,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    });
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('starts with an empty server and client snapshot', () => {
    const server = getServerQuestCompletionSnapshot();
    const client = getClientQuestCompletionSnapshot();

    expect(server.completingKeys.size).toBe(0);
    expect(server.completedKeys.size).toBe(0);
    expect(server.lastNotification).toBeNull();
    expect(client).toBe(server);
  });

  it('keeps completing state active across unsubscribe and resubscribe while request is in flight', async () => {
    const deferred = createDeferred<{
      questId: string;
      status: 'completed';
      taskType: string;
      message: string;
    }>();
    mockCompleteQuest.mockReturnValue(deferred.promise);
    mockFetchLiveQuests.mockResolvedValue({
      source: 'discord',
      account: SAMPLE_ACCOUNT,
      fetchedAt: '2026-11-24T09:15:00.000Z',
      quests: [makeSampleQuest('2026-11-24T09:15:00.000Z')],
    });

    const listener = vi.fn();
    const unsubscribe = subscribeQuestCompletion(listener);

    const started = startQuestCompletion('acc-1', '1553154139435835392', 'server');
    expect(started).toBe(true);
    expect(mockCompleteQuest).toHaveBeenCalledTimes(1);
    expect(mockCompleteQuest).toHaveBeenCalledWith(
      '1553154139435835392',
      'acc-1',
      expect.any(AbortSignal),
    );

    // Duplicate trigger for the same account + quest is ignored while running
    expect(startQuestCompletion('acc-1', '1553154139435835392', 'server')).toBe(false);
    expect(mockCompleteQuest).toHaveBeenCalledTimes(1);

    // Simulate navigating away from /dashboard/quests (component unmount)
    unsubscribe();

    // Simulate navigating back to /dashboard/quests (component remount)
    const snapshotOnReturn = getClientQuestCompletionSnapshot();
    const key = buildQuestAccountKey('acc-1', '1553154139435835392');
    expect(snapshotOnReturn.completingKeys.has(key)).toBe(true);
    expect(hasCompletingQuestsForAccount(snapshotOnReturn, 'acc-1')).toBe(true);
    expect(hasCompletingQuestsForAccount(snapshotOnReturn, 'acc-2')).toBe(false);

    // Finish the in-flight completion request
    deferred.resolve({
      questId: '1553154139435835392',
      status: 'completed',
      taskType: 'PLAY_ON_DESKTOP',
      message: 'Quest completed.',
    });

    await vi.waitFor(() => {
      const latest = getClientQuestCompletionSnapshot();
      expect(latest.completingKeys.has(key)).toBe(false);
      expect(latest.lastNotification?.message).toBe('Quest completed.');
      expect(latest.lastNotification?.isError).toBe(false);
    });

    await vi.waitFor(() => {
      const cached = readCachedLiveQuests('acc-1');
      expect(cached?.quests[0]?.user_status?.completed_at).toBe('2026-11-24T09:15:00.000Z');
    });

    // Reconciled away once Discord cache confirmed completion
    expect(getClientQuestCompletionSnapshot().completedKeys.has(key)).toBe(false);
  });

  it('retains completedKeys until Discord confirms completion and reconciles manually', async () => {
    mockCompleteQuest.mockResolvedValue({
      questId: '1553154139435835392',
      status: 'already_completed',
      taskType: 'WATCH_VIDEO',
      message: 'Already completed.',
    });
    mockFetchLiveQuests.mockRejectedValue(new Error('Network offline'));

    startQuestCompletion('acc-1', '1553154139435835392', 'server');
    const key = buildQuestAccountKey('acc-1', '1553154139435835392');

    await vi.waitFor(() => {
      const snapshot = getClientQuestCompletionSnapshot();
      expect(snapshot.completingKeys.size).toBe(0);
      expect(snapshot.completedKeys.has(key)).toBe(true);
    });

    reconcileCompletedQuests('acc-1', [
      { id: '1553154139435835392', isCompleted: true, isClaimed: false },
    ]);

    expect(getClientQuestCompletionSnapshot().completedKeys.has(key)).toBe(false);
  });

  it('clears completing state and records an error notification on failure', async () => {
    mockCompleteQuest.mockRejectedValue(new ApiClientError('Discord rate limit reached.', 429));
    mockFetchLiveQuests.mockResolvedValue({
      source: 'discord',
      account: SAMPLE_ACCOUNT,
      fetchedAt: '2026-11-24T09:15:00.000Z',
      quests: [makeSampleQuest(null)],
    });

    startQuestCompletion('acc-1', '1553154139435835392', 'server');
    const key = buildQuestAccountKey('acc-1', '1553154139435835392');

    await vi.waitFor(() => {
      const snapshot = getClientQuestCompletionSnapshot();
      expect(snapshot.completingKeys.has(key)).toBe(false);
      expect(snapshot.completedKeys.has(key)).toBe(false);
      expect(snapshot.lastNotification).toMatchObject({
        accountId: 'acc-1',
        questId: '1553154139435835392',
        message: 'Discord rate limit reached.',
        isError: true,
      });
    });
  });

  it('defaults to Local Mode, runs completion directly via local-quest-runner, and refreshes locally', async () => {
    mockResolveLocalAccountToken.mockResolvedValue({
      account: SAMPLE_ACCOUNT,
      token: 'local-in-memory-token',
    });
    mockCompleteQuestLocally.mockResolvedValue({
      questId: '1553154139435835392',
      status: 'completed',
      taskType: 'WATCH_VIDEO',
      message: 'Completed the watch video quest.',
    });
    mockFetchQuestsLocally.mockResolvedValue([makeSampleQuest('2026-11-24T10:00:00.000Z')]);

    const started = startQuestCompletion('acc-1', '1553154139435835392');
    expect(started).toBe(true);

    await vi.waitFor(() => {
      const snapshot = getClientQuestCompletionSnapshot();
      expect(snapshot.completingKeys.size).toBe(0);
      expect(snapshot.lastNotification?.message).toBe('Completed the watch video quest.');
    });

    expect(mockCompleteQuest).not.toHaveBeenCalled();
    expect(mockCompleteQuestLocally).toHaveBeenCalledWith(
      'local-in-memory-token',
      '1553154139435835392',
      expect.objectContaining({
        accountId: 'acc-1',
        signal: expect.any(AbortSignal),
      }),
    );

    await vi.waitFor(() => {
      const cached = readCachedLiveQuests('acc-1');
      expect(cached?.quests[0]?.user_status?.completed_at).toBe('2026-11-24T10:00:00.000Z');
    });
  });

  it('keeps cached local token on 403 Forbidden and only evicts it on 401 Unauthorized', async () => {
    mockResolveLocalAccountToken.mockResolvedValue({
      account: SAMPLE_ACCOUNT,
      token: 'local-in-memory-token',
    });
    mockFetchQuestsLocally.mockResolvedValue([makeSampleQuest(null)]);
    mockCompleteQuestLocally.mockRejectedValueOnce(
      new DiscordLocalError('Could not enroll in the quest: Missing Access (status 403).', 403),
    );

    startQuestCompletion('acc-1', '1553154139435835392', 'local');

    await vi.waitFor(() => {
      const snapshot = getClientQuestCompletionSnapshot();
      expect(snapshot.completingKeys.size).toBe(0);
      expect(snapshot.lastNotification?.message).toBe(
        'Could not enroll in the quest: Missing Access (status 403).',
      );
      expect(snapshot.lastNotification?.isError).toBe(true);
    });
    expect(mockClearCachedLocalToken).not.toHaveBeenCalled();

    mockCompleteQuestLocally.mockRejectedValueOnce(
      new DiscordLocalError(
        'The saved token for this account is no longer valid. Re-add the account with a fresh token.',
        401,
      ),
    );

    startQuestCompletion('acc-1', '1553154139435835392', 'local');

    await vi.waitFor(() => {
      expect(mockClearCachedLocalToken).toHaveBeenCalledWith('acc-1');
    });
  });

  it('aborts in-flight completions when cancelAllActiveQuestCompletions is called', () => {
    const deferred = createDeferred<{
      questId: string;
      status: 'completed';
      taskType: string;
      message: string;
    }>();
    mockResolveLocalAccountToken.mockResolvedValue({
      account: SAMPLE_ACCOUNT,
      token: 'local-in-memory-token',
    });
    mockCompleteQuestLocally.mockReturnValue(deferred.promise);

    startQuestCompletion('acc-1', '1553154139435835392', 'local');
    expect(getClientQuestCompletionSnapshot().completingKeys.size).toBe(1);

    cancelAllActiveQuestCompletions();
    expect(getClientQuestCompletionSnapshot().completingKeys.size).toBe(0);
  });
});
