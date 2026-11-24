import { useSyncExternalStore } from 'react';
import { QuestExecutionModeSchema, type QuestExecutionMode } from '@discord-utils/shared';

export const EXECUTION_MODE_STORAGE_KEY = 'discord-utils.execution-mode.v1';
export const DEFAULT_EXECUTION_MODE: QuestExecutionMode = 'local';

const listeners = new Set<() => void>();

let cachedRaw: string | null | undefined;
let cachedMode: QuestExecutionMode = DEFAULT_EXECUTION_MODE;

export function parseExecutionMode(raw: string | null): QuestExecutionMode {
  if (!raw || raw.trim().length === 0) {
    return DEFAULT_EXECUTION_MODE;
  }

  const parsed = QuestExecutionModeSchema.safeParse(raw.trim());
  return parsed.success ? parsed.data : DEFAULT_EXECUTION_MODE;
}

export function getServerExecutionModeSnapshot(): QuestExecutionMode {
  return DEFAULT_EXECUTION_MODE;
}

export function getClientExecutionModeSnapshot(): QuestExecutionMode {
  if (typeof window === 'undefined') {
    return DEFAULT_EXECUTION_MODE;
  }

  try {
    const raw = window.localStorage.getItem(EXECUTION_MODE_STORAGE_KEY);
    if (raw === cachedRaw) {
      return cachedMode;
    }
    cachedRaw = raw;
    cachedMode = parseExecutionMode(raw);
    return cachedMode;
  } catch {
    return DEFAULT_EXECUTION_MODE;
  }
}

export function writeExecutionMode(nextMode: QuestExecutionMode): QuestExecutionMode {
  const normalized = parseExecutionMode(nextMode);
  cachedRaw = normalized;
  cachedMode = normalized;

  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(EXECUTION_MODE_STORAGE_KEY, normalized);
    } catch {
      // Storage may be unavailable in restricted browser contexts.
    }
  }

  for (const listener of listeners) {
    listener();
  }

  return normalized;
}

export function subscribeExecutionMode(listener: () => void): () => void {
  listeners.add(listener);

  if (typeof window === 'undefined') {
    return () => {
      listeners.delete(listener);
    };
  }

  const handleStorage = (event: StorageEvent) => {
    if (event.key === null || event.key === EXECUTION_MODE_STORAGE_KEY) {
      cachedRaw = undefined;
      listener();
    }
  };

  window.addEventListener('storage', handleStorage);
  return () => {
    listeners.delete(listener);
    window.removeEventListener('storage', handleStorage);
  };
}

export function useExecutionMode(): QuestExecutionMode {
  return useSyncExternalStore(
    subscribeExecutionMode,
    getClientExecutionModeSnapshot,
    getServerExecutionModeSnapshot,
  );
}

export function resetExecutionModeStoreForTests(): void {
  cachedRaw = undefined;
  cachedMode = DEFAULT_EXECUTION_MODE;
  listeners.clear();
}
