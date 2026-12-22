import {
  DiscordQuestRewardType,
  QUEST_COMPLETE_ALL_DELAY_MS,
  type DiscordQuest,
} from '@discord-utils/shared';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiClientError } from '@/lib/api-client';
import { DiscordLocalError } from '@/lib/discord-local-client';
import {
  buildQuestAccountKey,
  cancelAllActiveQuestCompletions,
  cancelCompleteAllForAccount,
  cancelQuestCompletionsForAccount,
  getAccountQuestQueue,
  getClientQuestCompletionSnapshot,
  getQuestQueuePosition,
  getServerQuestCompletionSnapshot,
  getSimulatedQuestProgress,
  hasActiveQueueForAccount,
  hasCompletingQuestsForAccount,
  reconcileCompletedQuests,
  resetQuestCompletionStoreForTests,
  startCompleteAllQuests,
  startQuestCompletion,
  subscribeQuestCompletion,
  syncSimulatedProgressFromQuests,
} from '@/lib/quest-completion-store';
import { isQuestRecordedCompleted, recordCompletedQuests } from '@/lib/completed-quests-store';
import { readCachedLiveQuests, writeCachedLiveQuests } from '@/lib/quests-storage';

const mockCompleteQuest = vi.fn();
const mockFetchLiveQuests = vi.fn();
const mockResolveLocalAccountToken = vi.fn();
const mockCompleteQuestLocally = vi.fn();
const mockFetchQuestsLocally = vi.fn();
const mockClassifyLocalAuthError = vi.fn();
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
    classifyLocalAuthError: (...args: unknown[]) => mockClassifyLocalAuthError(...args),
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

function makeSampleQuest(
  completedAt: string | null = null,
  questId = '1553154139435835392',
): DiscordQuest {
  return {
    id: questId,
    config: {
      id: questId,
      config_version: 2,
      starts_at: '2026-10-14T17:00:00+00:00',
      expires_at: '2099-01-01T00:00:00+00:00',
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
    mockClassifyLocalAuthError.mockReset();
    mockClassifyLocalAuthError.mockImplementation(
      async (_token: unknown, caught: unknown) => caught,
    );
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

  it('persists a server-mode completion across reloads even when the live refresh is stale', async () => {
    writeCachedLiveQuests('acc-1', {
      account: SAMPLE_ACCOUNT,
      fetchedAt: '2026-12-22T08:00:00.000Z',
      quests: [makeSampleQuest(null)],
    });
    mockCompleteQuest.mockResolvedValue({
      questId: '1553154139435835392',
      status: 'completed',
      taskType: 'PLAY_ON_DESKTOP',
      message: 'Quest completed.',
    });
    // Discord's immediate /quests/@me response has not flipped completed_at yet.
    mockFetchLiveQuests.mockResolvedValue({
      source: 'discord',
      account: SAMPLE_ACCOUNT,
      fetchedAt: '2026-12-22T08:01:00.000Z',
      quests: [makeSampleQuest(null)],
    });

    expect(startQuestCompletion('acc-1', '1553154139435835392', 'server')).toBe(true);

    await vi.waitFor(() => {
      expect(getClientQuestCompletionSnapshot().lastNotification?.message).toBe('Quest completed.');
    });
    await vi.waitFor(() => {
      expect(readCachedLiveQuests('acc-1')?.fetchedAt).toBe('2026-12-22T08:01:00.000Z');
    });

    const cachedAfterRefresh = readCachedLiveQuests('acc-1');
    expect(cachedAfterRefresh?.quests[0]?.user_status?.completed_at).toBeTruthy();
    expect(isQuestRecordedCompleted('acc-1', '1553154139435835392')).toBe(true);

    // Simulate a reload: in-memory completion keys are gone, persisted state remains.
    resetQuestCompletionStoreForTests();
    expect(getClientQuestCompletionSnapshot().completedKeys.size).toBe(0);
    expect(readCachedLiveQuests('acc-1')?.quests[0]?.user_status?.completed_at).toBeTruthy();
    expect(isQuestRecordedCompleted('acc-1', '1553154139435835392')).toBe(true);
  });

  it('marks already_completed server responses as persisted completions even if refresh fails', async () => {
    writeCachedLiveQuests('acc-1', {
      account: SAMPLE_ACCOUNT,
      fetchedAt: '2026-12-22T08:02:00.000Z',
      quests: [makeSampleQuest(null)],
    });
    mockCompleteQuest.mockResolvedValue({
      questId: '1553154139435835392',
      status: 'already_completed',
      taskType: 'PLAY_ON_DESKTOP',
      message: 'This quest is already completed.',
    });
    mockFetchLiveQuests.mockRejectedValue(new Error('Network offline'));

    expect(startQuestCompletion('acc-1', '1553154139435835392', 'server')).toBe(true);

    await vi.waitFor(() => {
      expect(getClientQuestCompletionSnapshot().lastNotification?.message).toBe(
        'This quest is already completed.',
      );
    });
    expect(readCachedLiveQuests('acc-1')?.quests[0]?.user_status?.completed_at).toBeTruthy();
    expect(isQuestRecordedCompleted('acc-1', '1553154139435835392')).toBe(true);
  });

  it('skips locally recorded completions in Complete All even when cached status looks stale', async () => {
    recordCompletedQuests('acc-1', ['quest-recorded']);
    writeCachedLiveQuests('acc-1', {
      account: SAMPLE_ACCOUNT,
      fetchedAt: '2026-12-22T08:03:00.000Z',
      quests: [makeSampleQuest(null, 'quest-recorded'), makeSampleQuest(null, 'quest-active')],
    });
    mockCompleteQuest.mockResolvedValue({
      questId: 'quest-active',
      status: 'completed',
      taskType: 'WATCH_VIDEO',
      message: 'Completed active quest.',
    });
    mockFetchLiveQuests.mockResolvedValue({
      source: 'discord',
      account: SAMPLE_ACCOUNT,
      fetchedAt: '2026-12-22T08:04:00.000Z',
      quests: [makeSampleQuest(null, 'quest-recorded'), makeSampleQuest(null, 'quest-active')],
    });

    expect(startCompleteAllQuests('acc-1', ['quest-recorded', 'quest-active'], 'server')).toBe(
      true,
    );

    await vi.waitFor(() => {
      expect(mockCompleteQuest).toHaveBeenCalledTimes(1);
    });
    expect(mockCompleteQuest).toHaveBeenCalledWith(
      'quest-active',
      'acc-1',
      expect.any(AbortSignal),
    );
    await vi.waitFor(() => {
      expect(getClientQuestCompletionSnapshot().lastNotification?.message).toBe(
        'Completed all 2 queued quests.',
      );
    });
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

  it('keeps the cached token and skips duplicate refresh when a 401 is classified as transient', async () => {
    mockResolveLocalAccountToken.mockResolvedValue({
      account: SAMPLE_ACCOUNT,
      token: 'local-in-memory-token',
    });
    mockFetchQuestsLocally.mockResolvedValue([makeSampleQuest(null)]);
    mockCompleteQuestLocally.mockRejectedValueOnce(
      new DiscordLocalError(
        'Discord temporarily rejected this request, but your token is still valid. Try again.',
        401,
        0,
        false,
      ),
    );

    startQuestCompletion('acc-1', '1553154139435835392', 'local');

    await vi.waitFor(() => {
      const snapshot = getClientQuestCompletionSnapshot();
      expect(snapshot.completingKeys.size).toBe(0);
      expect(snapshot.lastNotification?.message).toContain('token is still valid');
      expect(snapshot.lastNotification?.isError).toBe(true);
    });

    expect(mockClassifyLocalAuthError).toHaveBeenCalledTimes(1);
    expect(mockClearCachedLocalToken).not.toHaveBeenCalled();
    expect(mockFetchQuestsLocally).not.toHaveBeenCalled();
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

  describe('Complete All sequential queue', () => {
    afterEach(() => {
      vi.useRealTimers();
    });

    it('completes quests strictly one by one with a 30-second cooldown and tracks queue positions', async () => {
      vi.useFakeTimers();

      const q1Deferred = createDeferred<{
        questId: string;
        status: 'completed';
        taskType: string;
        message: string;
      }>();
      const q2Deferred = createDeferred<{
        questId: string;
        status: 'completed';
        taskType: string;
        message: string;
      }>();
      const q3Deferred = createDeferred<{
        questId: string;
        status: 'completed';
        taskType: string;
        message: string;
      }>();

      mockCompleteQuest
        .mockReturnValueOnce(q1Deferred.promise)
        .mockReturnValueOnce(q2Deferred.promise)
        .mockReturnValueOnce(q3Deferred.promise);

      mockFetchLiveQuests.mockResolvedValue({
        source: 'discord',
        account: SAMPLE_ACCOUNT,
        fetchedAt: '2026-11-25T10:00:00.000Z',
        quests: [
          makeSampleQuest(null, 'quest-1'),
          makeSampleQuest(null, 'quest-2'),
          makeSampleQuest(null, 'quest-3'),
        ],
      });

      const started = startCompleteAllQuests('acc-1', ['quest-1', 'quest-2', 'quest-3'], 'server');
      expect(started).toBe(true);

      // Duplicate queue start or concurrent single-quest start must be blocked.
      expect(startCompleteAllQuests('acc-1', ['quest-2'], 'server')).toBe(false);
      expect(startQuestCompletion('acc-1', 'quest-2', 'server')).toBe(false);

      // Only quest-1 is actively completing; quest-2 is Queued (1) and quest-3 is Queued (2).
      let snapshot = getClientQuestCompletionSnapshot();
      expect(mockCompleteQuest).toHaveBeenCalledTimes(1);
      expect(mockCompleteQuest).toHaveBeenCalledWith('quest-1', 'acc-1', expect.any(AbortSignal));
      expect(hasActiveQueueForAccount(snapshot, 'acc-1')).toBe(true);
      expect(snapshot.completingKeys.has(buildQuestAccountKey('acc-1', 'quest-1'))).toBe(true);
      expect(getQuestQueuePosition(snapshot, 'acc-1', 'quest-1')).toBeNull();
      expect(getQuestQueuePosition(snapshot, 'acc-1', 'quest-2')).toBe(1);
      expect(getQuestQueuePosition(snapshot, 'acc-1', 'quest-3')).toBe(2);
      expect(getAccountQuestQueue(snapshot, 'acc-1')?.cooldownEndsAtMs).toBeNull();

      // Finish quest-1 -> enters 30s safety cooldown before starting quest-2.
      q1Deferred.resolve({
        questId: 'quest-1',
        status: 'completed',
        taskType: 'WATCH_VIDEO',
        message: 'Completed quest 1.',
      });
      await vi.advanceTimersByTimeAsync(0);

      snapshot = getClientQuestCompletionSnapshot();
      expect(mockCompleteQuest).toHaveBeenCalledTimes(1);
      expect(snapshot.completingKeys.size).toBe(0);
      expect(getAccountQuestQueue(snapshot, 'acc-1')?.completedCount).toBe(1);
      expect(getAccountQuestQueue(snapshot, 'acc-1')?.cooldownEndsAtMs).not.toBeNull();
      expect(getQuestQueuePosition(snapshot, 'acc-1', 'quest-2')).toBe(1);
      expect(getQuestQueuePosition(snapshot, 'acc-1', 'quest-3')).toBe(2);

      // 29 seconds is NOT enough: quest-2 must still wait.
      await vi.advanceTimersByTimeAsync(QUEST_COMPLETE_ALL_DELAY_MS - 1_000);
      expect(mockCompleteQuest).toHaveBeenCalledTimes(1);

      // After the full 30 seconds, quest-2 starts and quest-3 moves up to Queued (1).
      await vi.advanceTimersByTimeAsync(1_000);
      expect(mockCompleteQuest).toHaveBeenCalledTimes(2);
      expect(mockCompleteQuest).toHaveBeenNthCalledWith(
        2,
        'quest-2',
        'acc-1',
        expect.any(AbortSignal),
      );
      snapshot = getClientQuestCompletionSnapshot();
      expect(snapshot.completingKeys.has(buildQuestAccountKey('acc-1', 'quest-2'))).toBe(true);
      expect(getQuestQueuePosition(snapshot, 'acc-1', 'quest-2')).toBeNull();
      expect(getQuestQueuePosition(snapshot, 'acc-1', 'quest-3')).toBe(1);

      // Finish quest-2 -> enters another 30s safety cooldown before quest-3.
      q2Deferred.resolve({
        questId: 'quest-2',
        status: 'completed',
        taskType: 'WATCH_VIDEO',
        message: 'Completed quest 2.',
      });
      await vi.advanceTimersByTimeAsync(QUEST_COMPLETE_ALL_DELAY_MS);

      expect(mockCompleteQuest).toHaveBeenCalledTimes(3);
      expect(mockCompleteQuest).toHaveBeenNthCalledWith(
        3,
        'quest-3',
        'acc-1',
        expect.any(AbortSignal),
      );

      // Finish final quest-3 -> queue ends immediately without an extra 30s delay.
      q3Deferred.resolve({
        questId: 'quest-3',
        status: 'completed',
        taskType: 'WATCH_VIDEO',
        message: 'Completed quest 3.',
      });
      await vi.advanceTimersByTimeAsync(0);

      snapshot = getClientQuestCompletionSnapshot();
      expect(hasActiveQueueForAccount(snapshot, 'acc-1')).toBe(false);
      expect(snapshot.completingKeys.size).toBe(0);
      expect(snapshot.lastNotification?.message).toBe('Completed all 3 queued quests.');
      expect(snapshot.lastNotification?.isError).toBe(false);
    });

    it('refuses to start Complete All while a single manual completion is already running', () => {
      const deferred = createDeferred<{
        questId: string;
        status: 'completed';
        taskType: string;
        message: string;
      }>();
      mockCompleteQuest.mockReturnValue(deferred.promise);

      expect(startQuestCompletion('acc-1', 'quest-1', 'server')).toBe(true);
      expect(startCompleteAllQuests('acc-1', ['quest-1', 'quest-2'], 'server')).toBe(false);
    });

    it('immediately stops the entire queue on critical safety errors like 429 rate limits or 401 auth errors', async () => {
      vi.useFakeTimers();

      mockCompleteQuest.mockRejectedValueOnce(
        new ApiClientError('Discord rate limit reached.', 429),
      );
      mockFetchLiveQuests.mockResolvedValue({
        source: 'discord',
        account: SAMPLE_ACCOUNT,
        fetchedAt: '2026-11-25T10:00:00.000Z',
        quests: [makeSampleQuest(null, 'quest-1'), makeSampleQuest(null, 'quest-2')],
      });

      startCompleteAllQuests('acc-1', ['quest-1', 'quest-2'], 'server');
      await vi.advanceTimersByTimeAsync(0);

      const snapshot = getClientQuestCompletionSnapshot();
      expect(hasActiveQueueForAccount(snapshot, 'acc-1')).toBe(false);
      expect(snapshot.completingKeys.size).toBe(0);
      expect(snapshot.lastNotification?.isError).toBe(true);
      expect(snapshot.lastNotification?.message).toContain(
        'Stopped Complete All to protect your account',
      );

      // Advancing past cooldown must never start quest-2.
      await vi.advanceTimersByTimeAsync(QUEST_COMPLETE_ALL_DELAY_MS * 2);
      expect(mockCompleteQuest).toHaveBeenCalledTimes(1);
    });

    it('stops early after 2 consecutive quest failures to prevent repeated failing requests', async () => {
      vi.useFakeTimers();

      mockCompleteQuest
        .mockResolvedValueOnce({
          questId: 'quest-1',
          status: 'unsupported',
          taskType: 'unknown',
          message: 'Unsupported task.',
        })
        .mockResolvedValueOnce({
          questId: 'quest-2',
          status: 'failed',
          taskType: 'PLAY_ON_DESKTOP',
          message: 'Quest failed.',
        });
      mockFetchLiveQuests.mockResolvedValue({
        source: 'discord',
        account: SAMPLE_ACCOUNT,
        fetchedAt: '2026-11-25T10:00:00.000Z',
        quests: [
          makeSampleQuest(null, 'quest-1'),
          makeSampleQuest(null, 'quest-2'),
          makeSampleQuest(null, 'quest-3'),
        ],
      });

      startCompleteAllQuests('acc-1', ['quest-1', 'quest-2', 'quest-3'], 'server');
      await vi.advanceTimersByTimeAsync(0);
      expect(mockCompleteQuest).toHaveBeenCalledTimes(1);

      // Advance through 30s cooldown -> runs quest-2 which also fails -> circuit breaker stops before quest-3.
      await vi.advanceTimersByTimeAsync(QUEST_COMPLETE_ALL_DELAY_MS);
      expect(mockCompleteQuest).toHaveBeenCalledTimes(2);

      const snapshot = getClientQuestCompletionSnapshot();
      expect(hasActiveQueueForAccount(snapshot, 'acc-1')).toBe(false);
      expect(snapshot.lastNotification?.isError).toBe(true);
      expect(snapshot.lastNotification?.message).toContain('2 consecutive quest failures');

      await vi.advanceTimersByTimeAsync(QUEST_COMPLETE_ALL_DELAY_MS * 2);
      expect(mockCompleteQuest).toHaveBeenCalledTimes(2);
    });

    it('aborts cleanly when cancelled during the 30-second cooldown or via account cancellation', async () => {
      vi.useFakeTimers();

      mockCompleteQuest.mockResolvedValueOnce({
        questId: 'quest-1',
        status: 'completed',
        taskType: 'WATCH_VIDEO',
        message: 'Completed quest 1.',
      });
      mockFetchLiveQuests.mockResolvedValue({
        source: 'discord',
        account: SAMPLE_ACCOUNT,
        fetchedAt: '2026-11-25T10:00:00.000Z',
        quests: [
          makeSampleQuest('2026-11-25T10:00:00.000Z', 'quest-1'),
          makeSampleQuest(null, 'quest-2'),
        ],
      });

      startCompleteAllQuests('acc-1', ['quest-1', 'quest-2'], 'server');
      await vi.advanceTimersByTimeAsync(0);

      expect(
        getAccountQuestQueue(getClientQuestCompletionSnapshot(), 'acc-1')?.cooldownEndsAtMs,
      ).not.toBeNull();

      expect(cancelCompleteAllForAccount('acc-1', true)).toBe(true);

      const snapshot = getClientQuestCompletionSnapshot();
      expect(hasActiveQueueForAccount(snapshot, 'acc-1')).toBe(false);
      expect(snapshot.lastNotification?.message).toBe('Stopped Complete All queue.');

      await vi.advanceTimersByTimeAsync(QUEST_COMPLETE_ALL_DELAY_MS * 2);
      expect(mockCompleteQuest).toHaveBeenCalledTimes(1);

      // Also verify cancelQuestCompletionsForAccount cancels an active queue.
      const deferred = createDeferred<{
        questId: string;
        status: 'completed';
        taskType: string;
        message: string;
      }>();
      mockCompleteQuest.mockReturnValueOnce(deferred.promise);
      startCompleteAllQuests('acc-1', ['quest-2', 'quest-3'], 'server');
      expect(hasActiveQueueForAccount(getClientQuestCompletionSnapshot(), 'acc-1')).toBe(true);

      cancelQuestCompletionsForAccount('acc-1');
      expect(hasActiveQueueForAccount(getClientQuestCompletionSnapshot(), 'acc-1')).toBe(false);
      expect(getClientQuestCompletionSnapshot().completingKeys.size).toBe(0);
    });

    it('skips quests already marked completed in cached live quests without extra API calls', async () => {
      vi.useFakeTimers();

      writeCachedLiveQuests('acc-1', {
        account: SAMPLE_ACCOUNT,
        fetchedAt: '2026-11-25T10:00:00.000Z',
        quests: [
          makeSampleQuest('2026-11-25T09:50:00.000Z', 'quest-already-done'),
          makeSampleQuest(null, 'quest-active'),
        ],
      });

      mockCompleteQuest.mockResolvedValueOnce({
        questId: 'quest-active',
        status: 'completed',
        taskType: 'WATCH_VIDEO',
        message: 'Completed active quest.',
      });
      mockFetchLiveQuests.mockResolvedValue({
        source: 'discord',
        account: SAMPLE_ACCOUNT,
        fetchedAt: '2026-11-25T10:01:00.000Z',
        quests: [
          makeSampleQuest('2026-11-25T09:50:00.000Z', 'quest-already-done'),
          makeSampleQuest('2026-11-25T10:01:00.000Z', 'quest-active'),
        ],
      });

      startCompleteAllQuests('acc-1', ['quest-already-done', 'quest-active'], 'server');
      await vi.advanceTimersByTimeAsync(0);

      expect(mockCompleteQuest).toHaveBeenCalledTimes(1);
      expect(mockCompleteQuest).toHaveBeenCalledWith(
        'quest-active',
        'acc-1',
        expect.any(AbortSignal),
      );
      expect(hasActiveQueueForAccount(getClientQuestCompletionSnapshot(), 'acc-1')).toBe(false);
      expect(getClientQuestCompletionSnapshot().lastNotification?.message).toBe(
        'Completed all 2 queued quests.',
      );
    });

    it('skips queued quests that expired in cache without calling Discord', async () => {
      vi.useFakeTimers();
      vi.setSystemTime(new Date('2026-11-25T10:00:00.000Z'));

      const expiredQuest = makeSampleQuest(null, 'quest-expired');
      expiredQuest.config.expires_at = '2026-11-25T09:59:00+00:00';
      const activeQuest = makeSampleQuest(null, 'quest-active');

      writeCachedLiveQuests('acc-1', {
        account: SAMPLE_ACCOUNT,
        fetchedAt: '2026-11-25T09:30:00.000Z',
        quests: [expiredQuest, activeQuest],
      });

      mockCompleteQuest.mockResolvedValueOnce({
        questId: 'quest-active',
        status: 'completed',
        taskType: 'PLAY_ON_DESKTOP',
        message: 'Completed active quest.',
      });
      mockFetchLiveQuests.mockResolvedValue({
        source: 'discord',
        account: SAMPLE_ACCOUNT,
        fetchedAt: '2026-11-25T10:01:00.000Z',
        quests: [makeSampleQuest('2026-11-25T10:01:00.000Z', 'quest-active')],
      });

      startCompleteAllQuests('acc-1', ['quest-expired', 'quest-active'], 'server');
      await vi.advanceTimersByTimeAsync(0);

      expect(mockCompleteQuest).toHaveBeenCalledTimes(1);
      expect(mockCompleteQuest).toHaveBeenCalledWith(
        'quest-active',
        'acc-1',
        expect.any(AbortSignal),
      );
      expect(hasActiveQueueForAccount(getClientQuestCompletionSnapshot(), 'acc-1')).toBe(false);
      expect(getClientQuestCompletionSnapshot().lastNotification?.message).toBe(
        'Complete All finished: 1 completed, 1 skipped or failed.',
      );
    });
  });

  describe('local-only simulated progress', () => {
    afterEach(() => {
      vi.useRealTimers();
    });

    function makeVideoQuest(questId = 'video-quest-1', targetSeconds = 30): DiscordQuest {
      const base = makeSampleQuest(null, questId);
      return {
        ...base,
        config: {
          ...base.config,
          task_config_v2: {
            tasks: {
              WATCH_VIDEO: { type: 'WATCH_VIDEO', target: targetSeconds },
            },
            join_operator: 'or',
          },
        },
      };
    }

    it('ticks every second for a 15-minute play quest without extra Discord requests and clears on completion', async () => {
      vi.useFakeTimers();
      vi.setSystemTime(new Date('2026-11-25T12:00:00.000Z'));

      writeCachedLiveQuests('acc-1', {
        account: SAMPLE_ACCOUNT,
        fetchedAt: '2026-11-25T12:00:00.000Z',
        quests: [makeSampleQuest(null, 'play-quest-1')],
      });

      const deferred = createDeferred<{
        questId: string;
        status: 'completed';
        taskType: string;
        message: string;
      }>();
      mockCompleteQuest.mockReturnValueOnce(deferred.promise);
      mockFetchLiveQuests.mockResolvedValue({
        source: 'discord',
        account: SAMPLE_ACCOUNT,
        fetchedAt: '2026-11-25T12:15:00.000Z',
        quests: [makeSampleQuest('2026-11-25T12:15:00.000Z', 'play-quest-1')],
      });

      startQuestCompletion('acc-1', 'play-quest-1', 'server');

      expect(
        getSimulatedQuestProgress(getClientQuestCompletionSnapshot(), 'acc-1', 'play-quest-1'),
      ).toMatchObject({
        displayedSeconds: 0,
        targetSeconds: 900,
        displayedPercent: 0,
      });

      await vi.advanceTimersByTimeAsync(1_000);
      expect(
        getSimulatedQuestProgress(getClientQuestCompletionSnapshot(), 'acc-1', 'play-quest-1')
          ?.displayedSeconds,
      ).toBe(1);

      await vi.advanceTimersByTimeAsync(9_000);
      expect(
        getSimulatedQuestProgress(getClientQuestCompletionSnapshot(), 'acc-1', 'play-quest-1'),
      ).toMatchObject({
        displayedSeconds: 10,
        displayedPercent: 1,
      });

      // Local-only fake progress must never pollute cached live quests in localStorage.
      const cachedDuringRun = readCachedLiveQuests('acc-1');
      expect(cachedDuringRun?.quests[0]?.user_status?.progress).toEqual({});
      expect(mockFetchLiveQuests).not.toHaveBeenCalled();

      // Reaching or passing target holds at 899s (99%) until Discord confirms completion.
      await vi.advanceTimersByTimeAsync(910_000);
      expect(
        getSimulatedQuestProgress(getClientQuestCompletionSnapshot(), 'acc-1', 'play-quest-1'),
      ).toMatchObject({
        displayedSeconds: 899,
        displayedPercent: 99,
      });

      deferred.resolve({
        questId: 'play-quest-1',
        status: 'completed',
        taskType: 'PLAY_ON_DESKTOP',
        message: 'Completed the play on desktop quest.',
      });
      await vi.advanceTimersByTimeAsync(0);

      expect(
        getSimulatedQuestProgress(getClientQuestCompletionSnapshot(), 'acc-1', 'play-quest-1'),
      ).toBeNull();
    });

    it('ticks every second for a watch video quest and reconciles equal, ahead, and behind real Discord updates', async () => {
      vi.useFakeTimers();
      vi.setSystemTime(new Date('2026-11-25T12:00:00.000Z'));

      writeCachedLiveQuests('acc-1', {
        account: SAMPLE_ACCOUNT,
        fetchedAt: '2026-11-25T12:00:00.000Z',
        quests: [makeVideoQuest('video-quest-1', 30)],
      });

      let capturedOnStatusUpdate: ((status: Record<string, unknown>) => void) | undefined;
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
      mockCompleteQuestLocally.mockImplementation(
        (_token: string, _questId: string, opts?: { onStatusUpdate?: (s: unknown) => void }) => {
          capturedOnStatusUpdate = opts?.onStatusUpdate as
            ((status: Record<string, unknown>) => void) | undefined;
          return deferred.promise;
        },
      );
      mockFetchQuestsLocally.mockResolvedValue([makeVideoQuest('video-quest-1', 30)]);

      startQuestCompletion('acc-1', 'video-quest-1', 'local');
      await vi.advanceTimersByTimeAsync(1_000);

      // Ticked to 1s locally before the first real response arrives.
      expect(
        getSimulatedQuestProgress(getClientQuestCompletionSnapshot(), 'acc-1', 'video-quest-1')
          ?.displayedSeconds,
      ).toBe(1);

      // 1) Real Discord progress is ahead (7s video lookahead) -> syncs up to 7s.
      capturedOnStatusUpdate?.({
        quest_id: 'video-quest-1',
        progress: { WATCH_VIDEO: { value: 7 } },
      });
      expect(
        getSimulatedQuestProgress(getClientQuestCompletionSnapshot(), 'acc-1', 'video-quest-1'),
      ).toMatchObject({
        realSeconds: 7,
        displayedSeconds: 7,
        displayedPercent: 23,
      });

      // Ticks every second while waiting for the next paced Discord video report: 7 -> 14s.
      await vi.advanceTimersByTimeAsync(7_000);
      expect(
        getSimulatedQuestProgress(getClientQuestCompletionSnapshot(), 'acc-1', 'video-quest-1')
          ?.displayedSeconds,
      ).toBe(14);

      // 2) Real Discord progress equals fake progress (14s === 14s) -> keeps fake progress intact.
      const beforeEqual = getSimulatedQuestProgress(
        getClientQuestCompletionSnapshot(),
        'acc-1',
        'video-quest-1',
      );
      capturedOnStatusUpdate?.({
        quest_id: 'video-quest-1',
        progress: { WATCH_VIDEO: { value: 14 } },
      });
      const afterEqual = getSimulatedQuestProgress(
        getClientQuestCompletionSnapshot(),
        'acc-1',
        'video-quest-1',
      );
      expect(afterEqual?.displayedSeconds).toBe(14);
      expect(afterEqual?.realSeconds).toBe(14);
      expect(afterEqual?.anchorAtMs).toBe(beforeEqual?.anchorAtMs);

      // Advance 8s locally -> 22s, but Discord only confirms 19s (fake is beyond real).
      await vi.advanceTimersByTimeAsync(8_000);
      expect(
        getSimulatedQuestProgress(getClientQuestCompletionSnapshot(), 'acc-1', 'video-quest-1')
          ?.displayedSeconds,
      ).toBe(22);

      // 3) Fake progress is beyond real progress -> syncs back down to 19s.
      capturedOnStatusUpdate?.({
        quest_id: 'video-quest-1',
        progress: { WATCH_VIDEO: { value: 19 } },
      });
      expect(
        getSimulatedQuestProgress(getClientQuestCompletionSnapshot(), 'acc-1', 'video-quest-1'),
      ).toMatchObject({
        realSeconds: 19,
        displayedSeconds: 19,
        displayedPercent: 63,
      });

      // Continues ticking every second from synced 19s.
      await vi.advanceTimersByTimeAsync(2_000);
      expect(
        getSimulatedQuestProgress(getClientQuestCompletionSnapshot(), 'acc-1', 'video-quest-1')
          ?.displayedSeconds,
      ).toBe(21);

      cancelAllActiveQuestCompletions();
      expect(
        getSimulatedQuestProgress(getClientQuestCompletionSnapshot(), 'acc-1', 'video-quest-1'),
      ).toBeNull();
    });

    it('reconciles simulated progress against manual live quest refresh via syncSimulatedProgressFromQuests', async () => {
      vi.useFakeTimers();
      vi.setSystemTime(new Date('2026-11-25T12:00:00.000Z'));

      const deferred = createDeferred<{
        questId: string;
        status: 'completed';
        taskType: string;
        message: string;
      }>();
      mockCompleteQuest.mockReturnValueOnce(deferred.promise);

      startQuestCompletion('acc-1', 'play-quest-2', 'server', {
        initialProgressSeconds: 0,
        targetSeconds: 900,
      });

      await vi.advanceTimersByTimeAsync(40_000);
      expect(
        getSimulatedQuestProgress(getClientQuestCompletionSnapshot(), 'acc-1', 'play-quest-2')
          ?.displayedSeconds,
      ).toBe(40);

      // Manual refresh reports Discord is at 30s (fake 40s is beyond real 30s) -> sync to 30s.
      syncSimulatedProgressFromQuests('acc-1', [
        {
          id: 'play-quest-2',
          progressSeconds: 30,
          taskTargetSeconds: 900,
          isCompleted: false,
          isClaimed: false,
        },
      ]);
      expect(
        getSimulatedQuestProgress(getClientQuestCompletionSnapshot(), 'acc-1', 'play-quest-2'),
      ).toMatchObject({
        realSeconds: 30,
        displayedSeconds: 30,
      });

      // Advance 30s -> 60s, manual refresh confirms 60s (equal) -> keeps it.
      await vi.advanceTimersByTimeAsync(30_000);
      const anchorBefore = getSimulatedQuestProgress(
        getClientQuestCompletionSnapshot(),
        'acc-1',
        'play-quest-2',
      )?.anchorAtMs;

      syncSimulatedProgressFromQuests('acc-1', [
        {
          id: 'play-quest-2',
          progressSeconds: 60,
          taskTargetSeconds: 900,
          isCompleted: false,
          isClaimed: false,
        },
      ]);
      const afterEqual = getSimulatedQuestProgress(
        getClientQuestCompletionSnapshot(),
        'acc-1',
        'play-quest-2',
      );
      expect(afterEqual?.displayedSeconds).toBe(60);
      expect(afterEqual?.realSeconds).toBe(60);
      expect(afterEqual?.anchorAtMs).toBe(anchorBefore);

      cancelQuestCompletionsForAccount('acc-1');
      expect(
        getSimulatedQuestProgress(getClientQuestCompletionSnapshot(), 'acc-1', 'play-quest-2'),
      ).toBeNull();
    });

    it('tracks simulated progress only for the active quest in Complete All and clears during cooldown', async () => {
      vi.useFakeTimers();
      vi.setSystemTime(new Date('2026-11-25T12:00:00.000Z'));

      writeCachedLiveQuests('acc-1', {
        account: SAMPLE_ACCOUNT,
        fetchedAt: '2026-11-25T12:00:00.000Z',
        quests: [makeVideoQuest('quest-a', 30), makeSampleQuest(null, 'quest-b')],
      });

      const q1Deferred = createDeferred<{
        questId: string;
        status: 'completed';
        taskType: string;
        message: string;
      }>();
      const q2Deferred = createDeferred<{
        questId: string;
        status: 'completed';
        taskType: string;
        message: string;
      }>();

      mockCompleteQuest
        .mockReturnValueOnce(q1Deferred.promise)
        .mockReturnValueOnce(q2Deferred.promise);
      mockFetchLiveQuests.mockResolvedValue({
        source: 'discord',
        account: SAMPLE_ACCOUNT,
        fetchedAt: '2026-11-25T12:00:05.000Z',
        quests: [makeVideoQuest('quest-a', 30), makeSampleQuest(null, 'quest-b')],
      });

      startCompleteAllQuests('acc-1', ['quest-a', 'quest-b'], 'server');

      await vi.advanceTimersByTimeAsync(4_000);
      expect(
        getSimulatedQuestProgress(getClientQuestCompletionSnapshot(), 'acc-1', 'quest-a')
          ?.displayedSeconds,
      ).toBe(4);
      // Queued quest-b must NOT tick until it becomes active.
      expect(
        getSimulatedQuestProgress(getClientQuestCompletionSnapshot(), 'acc-1', 'quest-b'),
      ).toBeNull();

      // Finish quest-a -> enters 30s cooldown, no simulated progress active.
      q1Deferred.resolve({
        questId: 'quest-a',
        status: 'completed',
        taskType: 'WATCH_VIDEO',
        message: 'Done.',
      });
      await vi.advanceTimersByTimeAsync(0);
      expect(
        getSimulatedQuestProgress(getClientQuestCompletionSnapshot(), 'acc-1', 'quest-a'),
      ).toBeNull();
      expect(
        getSimulatedQuestProgress(getClientQuestCompletionSnapshot(), 'acc-1', 'quest-b'),
      ).toBeNull();

      // After 30s cooldown, quest-b starts and begins ticking every second.
      await vi.advanceTimersByTimeAsync(QUEST_COMPLETE_ALL_DELAY_MS + 3_000);
      expect(
        getSimulatedQuestProgress(getClientQuestCompletionSnapshot(), 'acc-1', 'quest-b'),
      ).toMatchObject({
        displayedSeconds: 3,
        targetSeconds: 900,
      });

      cancelCompleteAllForAccount('acc-1');
      expect(
        getSimulatedQuestProgress(getClientQuestCompletionSnapshot(), 'acc-1', 'quest-b'),
      ).toBeNull();
    });
  });
});
