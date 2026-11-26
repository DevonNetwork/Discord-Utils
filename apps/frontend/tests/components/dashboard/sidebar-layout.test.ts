import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  clampSidebarWidth,
  getClientCollapsedSidebarGroupsSnapshot,
  getServerCollapsedSidebarGroupsSnapshot,
  normalizeCollapsedSidebarGroups,
  parseStoredCollapsedSidebarGroups,
  parseStoredSidebarWidth,
  resetCollapsedSidebarGroupsStoreForTests,
  SIDEBAR_COLLAPSED_GROUPS_STORAGE_KEY,
  SIDEBAR_DEFAULT_WIDTH,
  SIDEBAR_MAX_WIDTH,
  SIDEBAR_MIN_WIDTH,
  subscribeCollapsedSidebarGroups,
  toggleCollapsedSidebarGroup,
  writeStoredCollapsedSidebarGroups,
} from '@/components/dashboard/sidebar-layout';

function createMemoryStorage(): Storage {
  const store = new Map<string, string>();
  return {
    get length() {
      return store.size;
    },
    clear() {
      store.clear();
    },
    getItem(key: string) {
      return store.get(key) ?? null;
    },
    key(index: number) {
      return Array.from(store.keys())[index] ?? null;
    },
    removeItem(key: string) {
      store.delete(key);
    },
    setItem(key: string, value: string) {
      store.set(key, value);
    },
  };
}

describe('sidebar-layout helpers', () => {
  afterEach(() => {
    resetCollapsedSidebarGroupsStoreForTests();
    vi.unstubAllGlobals();
  });

  it('clamps widths into the allowed min/max range and rounds decimals', () => {
    expect(clampSidebarWidth(120)).toBe(SIDEBAR_MIN_WIDTH);
    expect(clampSidebarWidth(900)).toBe(SIDEBAR_MAX_WIDTH);
    expect(clampSidebarWidth(312.6)).toBe(313);
    expect(clampSidebarWidth(SIDEBAR_MIN_WIDTH)).toBe(SIDEBAR_MIN_WIDTH);
    expect(clampSidebarWidth(SIDEBAR_MAX_WIDTH)).toBe(SIDEBAR_MAX_WIDTH);
  });

  it('falls back to default width for non-finite numbers', () => {
    expect(clampSidebarWidth(Number.NaN)).toBe(SIDEBAR_DEFAULT_WIDTH);
    expect(clampSidebarWidth(Number.POSITIVE_INFINITY)).toBe(SIDEBAR_DEFAULT_WIDTH);
    expect(clampSidebarWidth(Number.NEGATIVE_INFINITY)).toBe(SIDEBAR_DEFAULT_WIDTH);
  });

  it('parses stored width strings safely with clamping and fallbacks', () => {
    expect(parseStoredSidebarWidth(null)).toBe(SIDEBAR_DEFAULT_WIDTH);
    expect(parseStoredSidebarWidth('')).toBe(SIDEBAR_DEFAULT_WIDTH);
    expect(parseStoredSidebarWidth('   ')).toBe(SIDEBAR_DEFAULT_WIDTH);
    expect(parseStoredSidebarWidth('not-a-number')).toBe(SIDEBAR_DEFAULT_WIDTH);
    expect(parseStoredSidebarWidth('100')).toBe(SIDEBAR_MIN_WIDTH);
    expect(parseStoredSidebarWidth('520')).toBe(SIDEBAR_MAX_WIDTH);
    expect(parseStoredSidebarWidth('348')).toBe(348);
  });

  it('normalizes and deduplicates collapsed sidebar group IDs', () => {
    expect(normalizeCollapsedSidebarGroups([])).toEqual([]);
    expect(normalizeCollapsedSidebarGroups(['', '   '])).toEqual([]);
    expect(normalizeCollapsedSidebarGroups(['utilities', 'developer', ' utilities ', ''])).toEqual([
      'developer',
      'utilities',
    ]);
  });

  it('parses stored collapsed sidebar groups safely with fallbacks', () => {
    expect(parseStoredCollapsedSidebarGroups(null)).toEqual([]);
    expect(parseStoredCollapsedSidebarGroups('')).toEqual([]);
    expect(parseStoredCollapsedSidebarGroups('   ')).toEqual([]);
    expect(parseStoredCollapsedSidebarGroups('not-json')).toEqual([]);
    expect(parseStoredCollapsedSidebarGroups('{"utilities":true}')).toEqual([]);
    expect(parseStoredCollapsedSidebarGroups('["utilities", 42, null, "developer", " "]')).toEqual([
      'developer',
      'utilities',
    ]);
  });

  it('toggles individual sidebar groups on and off cleanly', () => {
    const collapsedUtilities = toggleCollapsedSidebarGroup([], 'utilities');
    expect(collapsedUtilities).toEqual(['utilities']);

    const collapsedBoth = toggleCollapsedSidebarGroup(collapsedUtilities, 'developer');
    expect(collapsedBoth).toEqual(['developer', 'utilities']);

    const collapsedAll = toggleCollapsedSidebarGroup(collapsedBoth, 'workspace');
    expect(collapsedAll).toEqual(['developer', 'utilities', 'workspace']);

    const expandedUtilities = toggleCollapsedSidebarGroup(collapsedAll, 'utilities');
    expect(expandedUtilities).toEqual(['developer', 'workspace']);

    expect(toggleCollapsedSidebarGroup(expandedUtilities, '   ')).toEqual([
      'developer',
      'workspace',
    ]);
  });

  it('persists collapsed groups in localStorage with stable client snapshots', () => {
    const storage = createMemoryStorage();
    const listeners = new Map<string, Set<(event: StorageEvent) => void>>();

    vi.stubGlobal('window', {
      localStorage: storage,
      addEventListener(type: string, fn: (event: StorageEvent) => void) {
        const set = listeners.get(type) ?? new Set();
        set.add(fn);
        listeners.set(type, set);
      },
      removeEventListener(type: string, fn: (event: StorageEvent) => void) {
        listeners.get(type)?.delete(fn);
      },
    });

    expect(getServerCollapsedSidebarGroupsSnapshot()).toEqual([]);
    expect(getClientCollapsedSidebarGroupsSnapshot()).toEqual([]);

    const onChange = vi.fn();
    const unsubscribe = subscribeCollapsedSidebarGroups(onChange);

    writeStoredCollapsedSidebarGroups(['utilities', 'developer']);
    expect(onChange).toHaveBeenCalledTimes(1);
    expect(storage.getItem(SIDEBAR_COLLAPSED_GROUPS_STORAGE_KEY)).toBe(
      JSON.stringify(['developer', 'utilities']),
    );

    const firstSnapshot = getClientCollapsedSidebarGroupsSnapshot();
    const secondSnapshot = getClientCollapsedSidebarGroupsSnapshot();
    expect(firstSnapshot).toEqual(['developer', 'utilities']);
    expect(firstSnapshot).toBe(secondSnapshot);

    storage.setItem(SIDEBAR_COLLAPSED_GROUPS_STORAGE_KEY, JSON.stringify(['workspace']));
    for (const handler of listeners.get('storage') ?? []) {
      handler({ key: SIDEBAR_COLLAPSED_GROUPS_STORAGE_KEY } as StorageEvent);
    }

    expect(onChange).toHaveBeenCalledTimes(2);
    expect(getClientCollapsedSidebarGroupsSnapshot()).toEqual(['workspace']);

    unsubscribe();
  });

  it('keeps collapsed groups working in memory when localStorage write fails', () => {
    vi.stubGlobal('window', {
      localStorage: {
        getItem: () => null,
        setItem: () => {
          throw new Error('QuotaExceededError');
        },
      },
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    });

    writeStoredCollapsedSidebarGroups(['utilities']);
    expect(getClientCollapsedSidebarGroupsSnapshot()).toEqual(['utilities']);
  });
});
