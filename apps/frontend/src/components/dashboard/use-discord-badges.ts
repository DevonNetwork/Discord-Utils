'use client';

import { useCallback, useEffect, useMemo, useState, useSyncExternalStore } from 'react';
import type { DiscordBadgesSnapshot } from '@discord-utils/shared';
import { ApiClientError } from '@/lib/api-client';
import {
  getCachedDiscordBadges,
  getClientDiscordBadgesCacheSnapshot,
  getFreshCachedDiscordBadgesFromStore,
  getServerDiscordBadgesCacheSnapshot,
  loadDiscordBadges,
  subscribeDiscordBadgesCache,
} from '@/lib/discord-badges-store';
import { DiscordLocalError } from '@/lib/discord-local-client';
import { useExecutionMode } from '@/lib/execution-mode-storage';

export interface UseDiscordBadgesOptions {
  accountId: string | null;
  targetDiscordId: string | null;
  target?: 'account' | 'self';
  fallbackErrorMessage?: string;
}

type DiscordBadgesRequestState =
  | { key: string; status: 'loading' }
  | { key: string; status: 'ready'; snapshot: DiscordBadgesSnapshot }
  | { key: string; status: 'error'; message: string };

export interface UseDiscordBadgesResult {
  snapshot: DiscordBadgesSnapshot | null;
  isLoading: boolean;
  error: string | null;
  refresh: () => void;
}

export function useDiscordBadges({
  accountId,
  targetDiscordId,
  target = 'account',
  fallbackErrorMessage = 'Could not load Discord badges.',
}: UseDiscordBadgesOptions): UseDiscordBadgesResult {
  const mode = useExecutionMode();
  const [refreshRequest, setRefreshRequest] = useState<{ key: string; nonce: number } | null>(null);
  const [requestState, setRequestState] = useState<DiscordBadgesRequestState | null>(null);

  const cacheStore = useSyncExternalStore(
    subscribeDiscordBadgesCache,
    getClientDiscordBadgesCacheSnapshot,
    getServerDiscordBadgesCacheSnapshot,
  );

  const cachedSnapshot = useMemo(
    () =>
      accountId && targetDiscordId
        ? getFreshCachedDiscordBadgesFromStore(cacheStore, accountId, targetDiscordId)
        : null,
    [accountId, cacheStore, targetDiscordId],
  );

  const activeKey = accountId && targetDiscordId ? `${accountId}:${targetDiscordId}` : null;
  const activeRefreshNonce =
    activeKey && refreshRequest?.key === activeKey ? refreshRequest.nonce : 0;

  useEffect(() => {
    if (!accountId || !targetDiscordId || !activeKey) {
      return;
    }

    const forceRefresh = activeRefreshNonce > 0;
    if (!forceRefresh && getCachedDiscordBadges(accountId, targetDiscordId)) {
      return;
    }

    const controller = new AbortController();
    void (async () => {
      setRequestState({ key: activeKey, status: 'loading' });
      try {
        const snapshot = await loadDiscordBadges({
          accountId,
          targetDiscordId,
          mode,
          target,
          forceRefresh,
          signal: controller.signal,
        });
        if (!controller.signal.aborted) {
          setRequestState({ key: activeKey, status: 'ready', snapshot });
        }
      } catch (err: unknown) {
        if (controller.signal.aborted) {
          return;
        }
        const message =
          err instanceof DiscordLocalError || err instanceof ApiClientError
            ? err.message
            : fallbackErrorMessage;
        setRequestState({ key: activeKey, status: 'error', message });
      }
    })();

    return () => controller.abort();
  }, [
    accountId,
    activeKey,
    activeRefreshNonce,
    fallbackErrorMessage,
    mode,
    target,
    targetDiscordId,
  ]);

  const refresh = useCallback(() => {
    if (!activeKey) {
      return;
    }
    setRefreshRequest((current) => ({
      key: activeKey,
      nonce: current?.key === activeKey ? current.nonce + 1 : 1,
    }));
  }, [activeKey]);

  if (!activeKey) {
    return {
      snapshot: null,
      isLoading: false,
      error: null,
      refresh,
    };
  }

  const matched = requestState?.key === activeKey ? requestState : null;
  const isLoading = matched?.status === 'loading' || (!cachedSnapshot && !matched);
  const snapshot = cachedSnapshot ?? (matched?.status === 'ready' ? matched.snapshot : null);
  const error = matched?.status === 'error' ? matched.message : null;

  return {
    snapshot,
    isLoading,
    error,
    refresh,
  };
}
