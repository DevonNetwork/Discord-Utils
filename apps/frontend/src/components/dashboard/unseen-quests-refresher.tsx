'use client';

import { useEffect } from 'react';
import { useExecutionMode } from '@/lib/execution-mode-storage';
import { getUnseenQuestsDelayMs, refreshUnseenQuests } from '@/lib/unseen-quests-store';
import { useDashboardAuth } from './dashboard-auth-context';

/**
 * Keeps the unseen-quest count current while the dashboard is open. It reuses
 * the Quests page fetch path, runs only while the tab is visible, spaces its
 * checks out with jitter, and stops completely when the dashboard unmounts.
 */
export function UnseenQuestsRefresher() {
  const { activeConnectedAccount } = useDashboardAuth();
  const executionMode = useExecutionMode();

  useEffect(() => {
    if (!activeConnectedAccount) {
      return;
    }

    const controller = new AbortController();
    let timer: number | null = null;

    const refresh = () => {
      if (document.visibilityState !== 'visible') {
        return;
      }

      void refreshUnseenQuests(activeConnectedAccount, executionMode, controller.signal).catch(
        () => undefined,
      );
    };

    const scheduleNext = () => {
      timer = window.setTimeout(() => {
        refresh();
        scheduleNext();
      }, getUnseenQuestsDelayMs());
    };

    const start = () => {
      if (timer !== null) {
        return;
      }

      refresh();
      scheduleNext();
    };

    const stop = () => {
      if (timer === null) {
        return;
      }

      window.clearTimeout(timer);
      timer = null;
    };

    const handleVisibilityChange = () => {
      if (document.visibilityState === 'visible') {
        start();
        return;
      }

      stop();
    };

    start();
    document.addEventListener('visibilitychange', handleVisibilityChange);

    return () => {
      stop();
      controller.abort();
      document.removeEventListener('visibilitychange', handleVisibilityChange);
    };
  }, [activeConnectedAccount, executionMode]);

  return null;
}
