import {
  buildQuestCompletionResponse,
  filterActiveDiscordQuests,
  HEARTBEAT_INTERVAL_MS,
  HEARTBEAT_STALL_TIMEOUT_MS,
  isDiscordQuestExpired,
  MAX_CONSECUTIVE_HEARTBEAT_ERRORS,
  MAX_CONSECUTIVE_VIDEO_BAD_REQUESTS,
  resolveExistingQuestProgress,
  resolveFallbackQuestEnrollOptions,
  resolveQuestCompletionTask,
  VIDEO_BAD_REQUEST_BACKOFF_MS,
  VIDEO_MAX_FUTURE_SECONDS,
  VIDEO_STEP_DELAY_MS,
  VIDEO_STEP_MAX_SECONDS,
  VIDEO_STEP_MIN_SECONDS,
  type CompleteAchievementProxyRequest,
  type ConnectedAccountSummary,
  type DiscordQuest,
  type DiscordQuestUserStatus,
  type LiveQuestsResponse,
  type QuestCompletionResponse,
  type QuestCompletionTask,
  type QuestEnrollOptions,
  type QuestExecutionMode,
  type QuestHeartbeatProxyRequest,
  type QuestHeartbeatProxyResponse,
} from '@discord-utils/shared';
import {
  ApiClientError,
  completeAchievementProxy,
  fetchLiveQuests,
  sendQuestHeartbeatProxy,
} from '@/lib/api-client';
import {
  classifyLocalAuthError,
  DiscordLocalError,
  enrollQuestLocally,
  fetchQuestsLocally,
  getLocalBrowserClientContext,
  getLocalDiscordServerNowMs,
  reportVideoProgressLocally,
  requestApplicationAuthCodeLocally,
  requestProxyTicketLocally,
  resolveExecutablePathLocally,
  sendHeartbeatLocally,
  type LocalBrowserClientContext,
} from '@/lib/discord-local-client';
import { clearCachedLocalToken, resolveLocalAccountToken } from '@/lib/local-token-store';

export interface LocalQuestRunnerDeps {
  fetchQuests: (token: string, signal?: AbortSignal) => Promise<DiscordQuest[]>;
  enrollQuest: (
    token: string,
    questId: string,
    options?: QuestEnrollOptions,
    signal?: AbortSignal,
  ) => Promise<DiscordQuestUserStatus | null>;
  reportVideoProgress: (
    token: string,
    questId: string,
    timestamp: number,
    signal?: AbortSignal,
  ) => Promise<DiscordQuestUserStatus | null>;
  sendHeartbeat: (
    token: string,
    questId: string,
    options?: { applicationId?: string; applicationName?: string; terminal?: boolean },
    signal?: AbortSignal,
  ) => Promise<DiscordQuestUserStatus | null>;
  sendHeartbeatProxy: (
    questId: string,
    payload: QuestHeartbeatProxyRequest,
    signal?: AbortSignal,
  ) => Promise<QuestHeartbeatProxyResponse>;
  resolveExecutablePath: (
    token: string,
    applicationId: string,
    applicationName?: string,
    signal?: AbortSignal,
  ) => Promise<string>;
  getClientContext: (token?: string) => LocalBrowserClientContext;
  requestApplicationAuthCode: (
    token: string,
    applicationId: string,
    signal?: AbortSignal,
  ) => Promise<string | null>;
  requestProxyTicket: (
    token: string,
    applicationId: string,
    signal?: AbortSignal,
  ) => Promise<string | undefined>;
  completeAchievementProxy: (
    questId: string,
    payload: CompleteAchievementProxyRequest,
    signal?: AbortSignal,
  ) => Promise<{ completed: boolean }>;
  getServerNowMs: () => number;
  getLocalNowMs: () => number;
  wait: (ms: number, signal?: AbortSignal) => Promise<void>;
  random: () => number;
}

export interface CompleteQuestLocallyOptions {
  accountId?: string;
  signal?: AbortSignal;
  onStatusUpdate?: (userStatus: DiscordQuestUserStatus) => void;
  deps?: Partial<LocalQuestRunnerDeps>;
}

function defaultWait(ms: number, signal?: AbortSignal): Promise<void> {
  if (ms <= 0) {
    return Promise.resolve();
  }
  if (signal?.aborted) {
    return Promise.reject(new DOMException('The operation was aborted.', 'AbortError'));
  }

  return new Promise<void>((resolve, reject) => {
    const onAbort = () => {
      clearTimeout(timer);
      reject(new DOMException('The operation was aborted.', 'AbortError'));
    };

    const timer = setTimeout(() => {
      signal?.removeEventListener('abort', onAbort);
      resolve();
    }, ms);

    signal?.addEventListener('abort', onAbort, { once: true });
  });
}

const DEFAULT_DEPS: LocalQuestRunnerDeps = {
  fetchQuests: fetchQuestsLocally,
  enrollQuest: enrollQuestLocally,
  reportVideoProgress: reportVideoProgressLocally,
  sendHeartbeat: sendHeartbeatLocally,
  sendHeartbeatProxy: sendQuestHeartbeatProxy,
  resolveExecutablePath: resolveExecutablePathLocally,
  getClientContext: getLocalBrowserClientContext,
  requestApplicationAuthCode: requestApplicationAuthCodeLocally,
  requestProxyTicket: requestProxyTicketLocally,
  completeAchievementProxy,
  getServerNowMs: getLocalDiscordServerNowMs,
  getLocalNowMs: () => Date.now(),
  wait: defaultWait,
  random: () => Math.random(),
};

/**
 * Fetches live quests either directly from Discord in the browser (Local Mode)
 * or via the backend API (Server Mode).
 */
export async function fetchQuestsForMode(
  account: ConnectedAccountSummary,
  mode: QuestExecutionMode,
  signal?: AbortSignal,
): Promise<LiveQuestsResponse> {
  if (mode === 'server') {
    return fetchLiveQuests(account.id, signal);
  }

  const resolved = await resolveLocalAccountToken(account.id, signal);
  try {
    const rawQuests = await fetchQuestsLocally(resolved.token, signal);
    const quests = filterActiveDiscordQuests(rawQuests, getLocalDiscordServerNowMs());
    return {
      source: 'discord',
      account: resolved.account,
      fetchedAt: new Date().toISOString(),
      quests,
    };
  } catch (caught: unknown) {
    const classified = await classifyLocalAuthError(resolved.token, caught, signal);
    if (classified instanceof DiscordLocalError && classified.isAuthError) {
      clearCachedLocalToken(account.id);
    }
    throw classified;
  }
}

/**
 * Completes a Discord quest directly from the user's browser using the user's
 * own IP and an in-memory Discord account token.
 */
export async function completeQuestLocally(
  token: string,
  questId: string,
  options: CompleteQuestLocallyOptions = {},
): Promise<QuestCompletionResponse> {
  const deps: LocalQuestRunnerDeps = { ...DEFAULT_DEPS, ...options.deps };
  const { accountId, signal, onStatusUpdate } = options;

  const quests = await deps.fetchQuests(token, signal);
  const quest = quests.find((candidate) => candidate.id === questId);
  if (!quest) {
    throw new DiscordLocalError('That quest is no longer available for this account.', 404);
  }

  const task = resolveQuestCompletionTask(quest);
  if (!task) {
    return buildQuestCompletionResponse(
      questId,
      'unsupported',
      'unknown',
      'Discord did not provide a supported completion task for this quest.',
    );
  }

  if (quest.user_status?.completed_at) {
    return buildQuestCompletionResponse(
      questId,
      'already_completed',
      task.type,
      'This quest is already completed.',
    );
  }

  if (quest.preview) {
    return buildQuestCompletionResponse(
      questId,
      'failed',
      task.type,
      'This quest is still in preview and cannot be enrolled in yet.',
    );
  }

  if (isDiscordQuestExpired(quest, deps.getServerNowMs())) {
    return buildQuestCompletionResponse(
      questId,
      'failed',
      task.type,
      'This quest has expired on Discord and can no longer be completed.',
    );
  }

  let currentStatus = quest.user_status;
  if (!currentStatus?.enrolled_at) {
    const enrollOptions: QuestEnrollOptions = {
      trafficMetadataSealed: quest.traffic_metadata_sealed ?? null,
    };
    try {
      const enrolled = await deps.enrollQuest(token, questId, enrollOptions, signal);
      if (enrolled) {
        currentStatus = enrolled;
        onStatusUpdate?.(enrolled);
      }
    } catch (caught: unknown) {
      const fallbackOptions =
        caught instanceof DiscordLocalError && caught.isNotFound && !caught.isQuestExpired
          ? resolveFallbackQuestEnrollOptions(quest, task)
          : null;
      if (!fallbackOptions) {
        throw caught;
      }
      const enrolled = await deps.enrollQuest(token, questId, fallbackOptions, signal);
      if (enrolled) {
        currentStatus = enrolled;
        onStatusUpdate?.(enrolled);
      }
    }

    if (currentStatus?.completed_at) {
      return buildQuestCompletionResponse(
        questId,
        'already_completed',
        task.type,
        'This quest is already completed.',
      );
    }
  }

  const initialProgress = resolveExistingQuestProgress(currentStatus, task.type);
  const parsedEnrolledAtMs = currentStatus?.enrolled_at
    ? Date.parse(currentStatus.enrolled_at)
    : Number.NaN;
  const enrolledAtMs = Number.isFinite(parsedEnrolledAtMs)
    ? parsedEnrolledAtMs
    : deps.getServerNowMs();

  const completed = await runLocalTask(
    token,
    questId,
    task,
    initialProgress,
    enrolledAtMs,
    deps,
    accountId,
    signal,
    onStatusUpdate,
  );

  if (!completed) {
    return buildQuestCompletionResponse(
      questId,
      'failed',
      task.type,
      'Discord did not confirm this quest was completed. Refresh and try again.',
    );
  }

  return buildQuestCompletionResponse(
    questId,
    'completed',
    task.type,
    `Completed the ${task.type.toLowerCase().replace(/_/g, ' ')} quest.`,
  );
}

async function runLocalTask(
  token: string,
  questId: string,
  task: QuestCompletionTask,
  initialProgress: number,
  enrolledAtMs: number,
  deps: LocalQuestRunnerDeps,
  accountId?: string,
  signal?: AbortSignal,
  onStatusUpdate?: (userStatus: DiscordQuestUserStatus) => void,
): Promise<boolean> {
  switch (task.kind) {
    case 'watch':
      return runLocalWatchTask(
        token,
        questId,
        task,
        initialProgress,
        enrolledAtMs,
        deps,
        signal,
        onStatusUpdate,
      );
    case 'play':
      return runLocalPlayTask(
        token,
        questId,
        task,
        initialProgress,
        deps,
        accountId,
        signal,
        onStatusUpdate,
      );
    case 'achievement':
      return runLocalAchievementTask(token, questId, task, deps, signal);
  }
}

async function runLocalWatchTask(
  token: string,
  questId: string,
  task: QuestCompletionTask,
  initialProgress: number,
  enrolledAtMs: number,
  deps: LocalQuestRunnerDeps,
  signal?: AbortSignal,
  onStatusUpdate?: (userStatus: DiscordQuestUserStatus) => void,
): Promise<boolean> {
  let reported = Math.min(task.target, Math.max(0, initialProgress));
  if (reported >= task.target) {
    const status = await reportPacedVideoProgressLocally(
      token,
      questId,
      task.target,
      enrolledAtMs,
      deps,
      signal,
    );
    if (status) {
      onStatusUpdate?.(status);
    }
    return true;
  }

  while (reported < task.target) {
    const step =
      VIDEO_STEP_MIN_SECONDS + deps.random() * (VIDEO_STEP_MAX_SECONDS - VIDEO_STEP_MIN_SECONDS);
    const rawTimestamp = Math.min(task.target, reported + step);
    const timestamp = Math.min(task.target, Math.round(rawTimestamp * 100) / 100);
    const status = await reportPacedVideoProgressLocally(
      token,
      questId,
      timestamp,
      enrolledAtMs,
      deps,
      signal,
    );
    reported = timestamp;
    if (status) {
      onStatusUpdate?.(status);
    }
    if (status?.completed_at) {
      return true;
    }
    if (reported < task.target) {
      await deps.wait(VIDEO_STEP_DELAY_MS, signal);
    }
  }

  return true;
}

async function reportPacedVideoProgressLocally(
  token: string,
  questId: string,
  timestamp: number,
  enrolledAtMs: number,
  deps: LocalQuestRunnerDeps,
  signal?: AbortSignal,
): Promise<DiscordQuestUserStatus | null> {
  let attempts = 0;

  for (;;) {
    const elapsedSeconds = Math.max(0, (deps.getServerNowMs() - enrolledAtMs) / 1000);
    const maxAllowed = elapsedSeconds + VIDEO_MAX_FUTURE_SECONDS;
    if (timestamp > maxAllowed) {
      await deps.wait(Math.ceil((timestamp - maxAllowed) * 1000), signal);
    }

    try {
      return await deps.reportVideoProgress(token, questId, timestamp, signal);
    } catch (caught: unknown) {
      if (!(caught instanceof DiscordLocalError) || !caught.isBadRequest) {
        throw caught;
      }
      attempts++;
      if (attempts > MAX_CONSECUTIVE_VIDEO_BAD_REQUESTS) {
        const refreshedQuests = await deps.fetchQuests(token, signal);
        const refreshed = refreshedQuests.find((candidate) => candidate.id === questId);
        if (refreshed?.user_status?.completed_at) {
          return refreshed.user_status;
        }
        throw caught;
      }
      await deps.wait(VIDEO_BAD_REQUEST_BACKOFF_MS, signal);
    }
  }
}

async function runLocalPlayTask(
  token: string,
  questId: string,
  task: QuestCompletionTask,
  initialProgress: number,
  deps: LocalQuestRunnerDeps,
  accountId?: string,
  signal?: AbortSignal,
  onStatusUpdate?: (userStatus: DiscordQuestUserStatus) => void,
): Promise<boolean> {
  let progress = Math.max(0, initialProgress);
  let completed = false;
  let consecutiveErrors = 0;
  let lastAdvanceAt = deps.getLocalNowMs();

  // Discord rejects browser-direct /quests/:id/heartbeat requests with 401
  // because browsers cannot override the forbidden `User-Agent` header to
  // include `Electron`. Resolve the executable path locally on the user's IP
  // and forward the browser's locale, timezone, and session ID so the relayed
  // heartbeat stays aligned without making extra backend Discord calls.
  const clientContext = accountId ? deps.getClientContext(token) : null;
  const resolvedExecutablePath =
    accountId && task.applicationId
      ? await deps.resolveExecutablePath(
          token,
          task.applicationId,
          task.applicationName ?? undefined,
          signal,
        )
      : undefined;

  const heartbeat = async (terminal: boolean): Promise<DiscordQuestUserStatus | null> => {
    if (accountId) {
      const response = await deps.sendHeartbeatProxy(
        questId,
        {
          accountId,
          applicationId: task.applicationId ?? undefined,
          applicationName: task.applicationName ?? undefined,
          executablePath: resolvedExecutablePath,
          locale: clientContext?.locale,
          timezone: clientContext?.timezone,
          clientSessionId: clientContext?.clientSessionId,
          ...(clientContext?.clientBuildNumber !== undefined
            ? { clientBuildNumber: clientContext.clientBuildNumber }
            : {}),
          ...(clientContext?.browser ? { browser: clientContext.browser } : {}),
          ...(clientContext?.browserVersion
            ? { browserVersion: clientContext.browserVersion }
            : {}),
          ...(clientContext?.userAgent ? { browserUserAgent: clientContext.userAgent } : {}),
          ...(clientContext?.os !== undefined ? { os: clientContext.os } : {}),
          ...(clientContext?.osVersion !== undefined ? { osVersion: clientContext.osVersion } : {}),
          terminal,
        },
        signal,
      );
      return response.userStatus;
    }

    return deps.sendHeartbeat(
      token,
      questId,
      {
        applicationId: task.applicationId ?? undefined,
        applicationName: task.applicationName ?? undefined,
        terminal,
      },
      signal,
    );
  };

  while (progress < task.target) {
    try {
      const userStatus = await heartbeat(false);
      if (userStatus) {
        onStatusUpdate?.(userStatus);
      }

      const reported =
        userStatus?.progress?.[task.type]?.value ?? userStatus?.stream_progress_seconds;

      if (typeof reported === 'number' && Number.isFinite(reported) && reported > progress) {
        progress = reported;
        lastAdvanceAt = deps.getLocalNowMs();
      }
      consecutiveErrors = 0;

      if (userStatus?.completed_at || progress >= task.target) {
        completed = true;
        break;
      }
      if (deps.getLocalNowMs() - lastAdvanceAt > HEARTBEAT_STALL_TIMEOUT_MS) {
        break;
      }
    } catch (caught: unknown) {
      if (caught instanceof DOMException && caught.name === 'AbortError') {
        throw caught;
      }
      if (
        (caught instanceof DiscordLocalError && (caught.isAuthError || caught.isForbidden)) ||
        (caught instanceof ApiClientError && (caught.status === 401 || caught.status === 403))
      ) {
        throw caught;
      }
      consecutiveErrors++;
      if (consecutiveErrors >= MAX_CONSECUTIVE_HEARTBEAT_ERRORS) {
        break;
      }
    }

    await deps.wait(HEARTBEAT_INTERVAL_MS, signal);
  }

  if (!signal?.aborted) {
    try {
      const finalStatus = await heartbeat(true);
      if (finalStatus) {
        onStatusUpdate?.(finalStatus);
      }
    } catch {
      // Best-effort terminal heartbeat.
    }
  }

  return completed;
}

async function runLocalAchievementTask(
  token: string,
  questId: string,
  task: QuestCompletionTask,
  deps: LocalQuestRunnerDeps,
  signal?: AbortSignal,
): Promise<boolean> {
  if (!task.applicationId) {
    return false;
  }

  const authCode = await deps.requestApplicationAuthCode(token, task.applicationId, signal);
  if (!authCode) {
    return false;
  }

  const proxyTicket = await deps.requestProxyTicket(token, task.applicationId, signal);
  const result = await deps.completeAchievementProxy(
    questId,
    {
      applicationId: task.applicationId,
      authCode,
      progress: task.target,
      proxyTicket,
    },
    signal,
  );

  return result.completed;
}
