import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  countCompletedQuests,
  getRecordedCompletedQuestIds,
  isQuestRecordedCompleted,
  mergeCompletedQuests,
  parseCompletedQuestsStore,
  recordCompletedQuests,
  removeCompletedQuestsForAccount,
} from '@/lib/completed-quests-store';

describe('completed-quests-store', () => {
  it('parses valid data and drops anything malformed', () => {
    expect(parseCompletedQuestsStore(null)).toEqual({});
    expect(parseCompletedQuestsStore('not json')).toEqual({});
    expect(parseCompletedQuestsStore('[1,2]')).toEqual({});
    expect(parseCompletedQuestsStore('{"a":["1","1",2,"3"],"b":"x"}')).toEqual({ a: ['1', '3'] });
  });

  it('merges new quest IDs per account without duplicates', () => {
    const first = mergeCompletedQuests({}, 'acc', ['q1', 'q2', 'q2']);
    expect(first).toEqual({ acc: ['q1', 'q2'] });
    const second = mergeCompletedQuests(first, 'acc', ['q2', 'q3']);
    expect(second).toEqual({ acc: ['q1', 'q2', 'q3'] });
    expect(countCompletedQuests(second, 'acc')).toBe(3);
    expect(countCompletedQuests(second, 'other')).toBe(0);
  });

  it('returns the same object when nothing changes', () => {
    const store = { acc: ['q1'] };
    expect(mergeCompletedQuests(store, 'acc', ['q1'])).toBe(store);
    expect(mergeCompletedQuests(store, 'acc', [])).toBe(store);
  });

  it('keeps accounts separate', () => {
    const store = mergeCompletedQuests({ a: ['q1'] }, 'b', ['q1']);
    expect(store).toEqual({ a: ['q1'], b: ['q1'] });
  });

  it('removes a disconnected account without mutating others', () => {
    const store = { a: ['q1'], b: ['q2'] };
    expect(removeCompletedQuestsForAccount(store, 'missing')).toBe(store);
    expect(removeCompletedQuestsForAccount(store, 'a')).toEqual({ b: ['q2'] });
  });

  describe('persisted completion lookups', () => {
    afterEach(() => {
      vi.unstubAllGlobals();
    });

    it('records quest ids per account and exposes membership checks', () => {
      const map = new Map<string, string>();
      vi.stubGlobal('window', {
        localStorage: {
          getItem: (key: string) => map.get(key) ?? null,
          setItem: (key: string, value: string) => map.set(key, value),
          removeItem: (key: string) => map.delete(key),
        },
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
      });

      recordCompletedQuests('acc-a', ['q1']);
      recordCompletedQuests('acc-a', ['q1', 'q2']);
      recordCompletedQuests('acc-b', ['q3']);

      expect(getRecordedCompletedQuestIds('acc-a')).toEqual(['q1', 'q2']);
      expect(isQuestRecordedCompleted('acc-a', 'q2')).toBe(true);
      expect(isQuestRecordedCompleted('acc-a', 'q3')).toBe(false);
      expect(getRecordedCompletedQuestIds('missing')).toEqual([]);
    });
  });
});
