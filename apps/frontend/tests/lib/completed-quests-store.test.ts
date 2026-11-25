import { describe, expect, it } from 'vitest';
import {
  countCompletedQuests,
  mergeCompletedQuests,
  parseCompletedQuestsStore,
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
});
