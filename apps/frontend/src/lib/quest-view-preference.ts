'use client';

import { useCallback, useSyncExternalStore } from 'react';

export type QuestView = 'grid' | 'list';

const STORAGE_KEY = 'discord-utils.quests.view.v1';
const listeners = new Set<() => void>();

function read(): QuestView {
  try {
    return window.localStorage.getItem(STORAGE_KEY) === 'list' ? 'list' : 'grid';
  } catch {
    return 'grid';
  }
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  window.addEventListener('storage', listener);
  return () => {
    listeners.delete(listener);
    window.removeEventListener('storage', listener);
  };
}

export function useQuestView(): [QuestView, (next: QuestView) => void] {
  const view = useSyncExternalStore(subscribe, read, () => 'grid' as const);
  const setView = useCallback((next: QuestView) => {
    try {
      window.localStorage.setItem(STORAGE_KEY, next);
    } catch {
      return;
    }
    listeners.forEach((listener) => listener());
  }, []);
  return [view, setView];
}
