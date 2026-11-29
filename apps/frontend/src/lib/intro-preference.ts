'use client';

import { useCallback, useSyncExternalStore } from 'react';

const STORAGE_KEY = 'discord-utils.intro.enabled.v1';
const listeners = new Set<() => void>();

export function readIntroEnabled(): boolean {
  try {
    return window.localStorage.getItem(STORAGE_KEY) !== 'off';
  } catch {
    return true;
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

export function useIntroEnabled(): [boolean, (enabled: boolean) => void] {
  const enabled = useSyncExternalStore(subscribe, readIntroEnabled, () => true);
  const setEnabled = useCallback((next: boolean) => {
    try {
      window.localStorage.setItem(STORAGE_KEY, next ? 'on' : 'off');
    } catch {
      return;
    }
    listeners.forEach((listener) => listener());
  }, []);
  return [enabled, setEnabled];
}
