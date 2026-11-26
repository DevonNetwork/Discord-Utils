'use client';

import { useCallback, useEffect, useState } from 'react';
import type { DiscordBadgesSnapshot } from '@discord-utils/shared';
import { ApiClientError } from '@/lib/api-client';
import { getCachedDiscordBadges, loadDiscordBadges } from '@/lib/discord-badges-store';
import { DiscordLocalError } from '@/lib/discord-local-client';
import { useExecutionMode } from '@/lib/execution-mode-storage';

export interface UseDiscordBadgesOptions {
  accountId: string | null;
  targetDiscordId: string | null;
  target?: 'account' | 'self';
  fallbackErrorMessage?: string;
}

type DiscordBadgesState =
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
  const [reloadNonce, setReloadNonce] = useState(0);
  const [state, setState] = useState<DiscordBadgesState | null>(null);

  const activeKey = accountId && targetDiscordId ? `${accountId}:${targetDiscordId}:${mode}` : null;
  const cachedSnapshot =
    reloadNonce === 0 && accountId && targetDiscordId
      ? getCachedDiscordBadges(accountId, targetDiscordId)
      : null;

  useEffect(() => {
    if (!accountId || !targetDiscordId || !activeKey) {
      return;
    }

    const forceRefresh = reloadNonce > 0;
    if (!forceRefresh && getCachedDiscordBadges(accountId, targetDiscordId)) {
      return;
    }

    const controller = new AbortController();
    void (async () => {
      setState({ key: activeKey, status: 'loading' });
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
          setState({ key: activeKey, status: 'ready', snapshot });
        }
      } catch (err: unknown) {
        if (controller.signal.aborted) {
          return;
        }
        const message =
          err instanceof DiscordLocalError || err instanceof ApiClientError
            ? err.message
            : fallbackErrorMessage;
        setState({ key: activeKey, status: 'error', message });
      }
    })();

    return () => controller.abort();
  }, [accountId, activeKey, fallbackErrorMessage, mode, reloadNonce, target, targetDiscordId]);

  const refresh = useCallback(() => {
    setReloadNonce((current) => current + 1);
  }, []);

  if (!activeKey) {
    return {
      snapshot: null,
      isLoading: false,
      error: null,
      refresh,
    };
  }

  const matched = state?.key === activeKey ? state : null;
  if (cachedSnapshot && (!matched || matched.status !== 'loading')) {
    return {
      snapshot: matched?.status === 'ready' ? matched.snapshot : cachedSnapshot,
      isLoading: false,
      error: matched?.status === 'error' ? matched.message : null,
      refresh,
    };
  }

  return {
    snapshot: matched?.status === 'ready' ? matched.snapshot : null,
    isLoading: !matched || matched.status === 'loading',
    error: matched?.status === 'error' ? matched.message : null,
    refresh,
  };
}
