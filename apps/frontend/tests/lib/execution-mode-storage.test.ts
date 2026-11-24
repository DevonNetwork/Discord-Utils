import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  DEFAULT_EXECUTION_MODE,
  EXECUTION_MODE_STORAGE_KEY,
  getClientExecutionModeSnapshot,
  getServerExecutionModeSnapshot,
  parseExecutionMode,
  resetExecutionModeStoreForTests,
  subscribeExecutionMode,
  writeExecutionMode,
} from '@/lib/execution-mode-storage';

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

describe('execution-mode-storage', () => {
  beforeEach(() => {
    resetExecutionModeStoreForTests();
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

  it('defaults to local mode on both server and fresh client snapshots', () => {
    expect(DEFAULT_EXECUTION_MODE).toBe('local');
    expect(getServerExecutionModeSnapshot()).toBe('local');
    expect(getClientExecutionModeSnapshot()).toBe('local');
  });

  it('parses valid execution modes and falls back to local for invalid input', () => {
    expect(parseExecutionMode('local')).toBe('local');
    expect(parseExecutionMode('server')).toBe('server');
    expect(parseExecutionMode('  server  ')).toBe('server');
    expect(parseExecutionMode('')).toBe('local');
    expect(parseExecutionMode('unknown')).toBe('local');
    expect(parseExecutionMode(null)).toBe('local');
  });

  it('persists mode changes to localStorage and notifies subscribers', () => {
    const listener = vi.fn();
    const unsubscribe = subscribeExecutionMode(listener);

    writeExecutionMode('server');

    expect(getClientExecutionModeSnapshot()).toBe('server');
    expect(window.localStorage.getItem(EXECUTION_MODE_STORAGE_KEY)).toBe('server');
    expect(listener).toHaveBeenCalledTimes(1);

    writeExecutionMode('local');
    expect(getClientExecutionModeSnapshot()).toBe('local');
    expect(listener).toHaveBeenCalledTimes(2);

    unsubscribe();
  });
});
