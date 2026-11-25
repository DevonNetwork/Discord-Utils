import { DiscordQuestRewardType, type DiscordQuest } from '@discord-utils/shared';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  clearCachedLiveQuests,
  DEFAULT_QUEST_PREFERENCES,
  getClientQuestPreferencesSnapshot,
  getClientQuestsCacheSnapshot,
  getFreshCachedQuestsFromStore,
  isCachedQuestsEntryFresh,
  parseQuestPreferences,
  parseQuestsCacheStore,
  patchCachedQuestUserStatus,
  QUESTS_CACHE_STORAGE_KEY,
  QUESTS_CACHE_TTL_MS,
  QUESTS_PREFERENCES_STORAGE_KEY,
  readCachedLiveQuests,
  writeCachedLiveQuests,
  writeQuestPreferences,
} from '@/lib/quests-storage';

const SAMPLE_ACCOUNT = {
  id: 'acc-1',
  discordId: '175928847299117063',
  username: 'devon',
  globalName: 'Devon',
  displayName: 'Devon',
  avatar: null,
  avatarUrl: 'https://cdn.discordapp.com/embed/avatars/0.png',
};

const SAMPLE_QUEST: DiscordQuest = {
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
        WATCH_VIDEO: { type: 'WATCH_VIDEO', target: 30 },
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
  user_status: null,
  targeted_content: [],
  ad_context: null,
  preview: false,
};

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

describe('quests-storage', () => {
  beforeEach(() => {
    const storage = createMemoryStorage();
    vi.stubGlobal('window', {
      localStorage: storage,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    });
    clearCachedLiveQuests();
    writeQuestPreferences(DEFAULT_QUEST_PREFERENCES);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('caches quests for 1 hour and expires them once the TTL elapses', () => {
    const t0 = 1_700_000_000_000;

    writeCachedLiveQuests(
      'acc-1',
      {
        account: SAMPLE_ACCOUNT,
        fetchedAt: '2026-11-24T08:00:00.000Z',
        quests: [SAMPLE_QUEST],
      },
      t0,
    );

    const fresh = readCachedLiveQuests('acc-1', t0 + QUESTS_CACHE_TTL_MS - 1);
    expect(fresh).not.toBeNull();
    expect(fresh?.quests).toHaveLength(1);
    expect(fresh?.account.username).toBe('devon');

    const expired = readCachedLiveQuests('acc-1', t0 + QUESTS_CACHE_TTL_MS);
    expect(expired).toBeNull();
  });

  it('preserves cachedAt when patching a quest status and prunes expired snapshots without storage changes', () => {
    vi.useFakeTimers();
    try {
      const t0 = Date.parse('2026-11-24T08:00:00.000Z');
      vi.setSystemTime(t0);

      writeCachedLiveQuests(
        'acc-1',
        {
          account: SAMPLE_ACCOUNT,
          fetchedAt: '2026-11-24T08:00:00.000Z',
          quests: [SAMPLE_QUEST],
        },
        t0,
      );

      const tMid = t0 + 30 * 60 * 1000;
      vi.setSystemTime(tMid);
      patchCachedQuestUserStatus(
        'acc-1',
        SAMPLE_QUEST.id,
        { enrolled_at: '2026-11-24T08:30:00.000Z' },
        tMid,
      );

      const afterPatch = getClientQuestsCacheSnapshot()['acc-1'];
      expect(afterPatch?.cachedAt).toBe(t0);
      expect(afterPatch?.quests[0]?.user_status?.enrolled_at).toBe('2026-11-24T08:30:00.000Z');

      // Once 1 hour passes from t0 (not tMid), getClientQuestsCacheSnapshot prunes it even though localStorage raw text is unchanged.
      vi.setSystemTime(t0 + QUESTS_CACHE_TTL_MS + 1);
      expect(getClientQuestsCacheSnapshot()['acc-1']).toBeUndefined();
    } finally {
      vi.useRealTimers();
    }
  });

  it('prunes expired accounts when writing a fresh account entry and ignores corrupt JSON', () => {
    const t0 = 1_700_000_000_000;
    writeCachedLiveQuests(
      'acc-old',
      {
        account: { ...SAMPLE_ACCOUNT, id: 'acc-old' },
        fetchedAt: '2026-11-24T06:00:00.000Z',
        quests: [SAMPLE_QUEST],
      },
      t0,
    );

    const tLater = t0 + QUESTS_CACHE_TTL_MS + 5_000;
    writeCachedLiveQuests(
      'acc-new',
      {
        account: { ...SAMPLE_ACCOUNT, id: 'acc-new' },
        fetchedAt: '2026-11-24T08:00:00.000Z',
        quests: [SAMPLE_QUEST],
      },
      tLater,
    );

    const raw = window.localStorage.getItem(QUESTS_CACHE_STORAGE_KEY);
    const store = parseQuestsCacheStore(raw);
    expect(store['acc-old']).toBeUndefined();
    expect(getFreshCachedQuestsFromStore(store, 'acc-new', tLater + 1000)?.quests).toHaveLength(1);
    expect(parseQuestsCacheStore('{invalid-json')).toEqual({});
    expect(isCachedQuestsEntryFresh({ cachedAt: tLater + 10_000 }, tLater)).toBe(false);
  });

  it('clears cached quests for a single account without affecting others', () => {
    const t0 = 1_700_000_000_000;
    writeCachedLiveQuests(
      'acc-1',
      { account: SAMPLE_ACCOUNT, fetchedAt: '2026-11-24T08:00:00.000Z', quests: [SAMPLE_QUEST] },
      t0,
    );
    writeCachedLiveQuests(
      'acc-2',
      {
        account: { ...SAMPLE_ACCOUNT, id: 'acc-2', username: 'alt' },
        fetchedAt: '2026-11-24T08:00:00.000Z',
        quests: [SAMPLE_QUEST],
      },
      t0,
    );

    clearCachedLiveQuests('acc-1');
    expect(readCachedLiveQuests('acc-1', t0 + 1000)).toBeNull();
    expect(readCachedLiveQuests('acc-2', t0 + 1000)?.account.username).toBe('alt');
  });

  it('persists, deduplicates, and validates quest filter and sort preferences', () => {
    expect(DEFAULT_QUEST_PREFERENCES).toEqual({
      sortBy: 'newest',
      rewardFilters: [],
      taskFilters: [],
      hideActivityQuests: true,
    });

    writeQuestPreferences({
      sortBy: 'ending_soon',
      rewardFilters: ['orbs', 'orbs', 'decoration'],
      taskFilters: ['watch_video'],
      hideActivityQuests: false,
    });

    const snapshot = getClientQuestPreferencesSnapshot();
    expect(snapshot).toEqual({
      sortBy: 'ending_soon',
      rewardFilters: ['orbs', 'decoration'],
      taskFilters: ['watch_video'],
      hideActivityQuests: false,
    });

    const storedRaw = window.localStorage.getItem(QUESTS_PREFERENCES_STORAGE_KEY);
    expect(parseQuestPreferences(storedRaw)).toEqual(snapshot);

    expect(parseQuestPreferences('{broken')).toEqual(DEFAULT_QUEST_PREFERENCES);
    expect(
      parseQuestPreferences(
        JSON.stringify({
          sortBy: 'invalid_sort',
          rewardFilters: ['not_a_reward'],
          taskFilters: ['play', 'play'],
        }),
      ),
    ).toEqual({
      sortBy: 'newest',
      rewardFilters: [],
      taskFilters: ['play'],
      hideActivityQuests: true,
    });
  });
});
