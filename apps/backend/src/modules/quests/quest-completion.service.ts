import {
  BadRequestException,
  Inject,
  Injectable,
  Logger,
  NotFoundException,
  Optional,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  resolveQuestTaskType,
  type DiscordQuest,
  type DiscordQuestUserStatus,
  type QuestCompletionResponse,
} from '@discord-utils/shared';
import type { Types } from 'mongoose';
import { isDevLogMode } from '../../common/logging/log-utils';
import type { AppEnv } from '../../config/env.validation';
import { AccountsService } from '../accounts/accounts.service';
import { DiscordAccountClient } from '../accounts/discord-account.client';
import { getDiscordServerNowMs } from '../accounts/discord-desktop-headers';
import { QuestCompletionClient, type EnrollQuestOptions } from './quest-completion.client';

type CompletionKind = 'watch' | 'play' | 'achievement';

interface CompletionTask {
  type: string;
  kind: CompletionKind;
  target: number;
  applicationId: string | null;
  applicationName: string | null;
}

const VIDEO_STEP_MIN_SECONDS = 6;
const VIDEO_STEP_MAX_SECONDS = 8;
const VIDEO_STEP_DELAY_MS = 250;
// Discord rejects video-progress timestamps that exceed elapsed time since
// enrollment by more than ~10 seconds. Keep a 1s safety buffer below that cap.
const VIDEO_MAX_FUTURE_SECONDS = 9;
const VIDEO_BAD_REQUEST_BACKOFF_MS = 2_000;
const MAX_CONSECUTIVE_VIDEO_BAD_REQUESTS = 10;
// Matching the working Discord-Quests-Bot: heartbeats every 30s, with an 8
// minute no-progress stall timeout and a bounded number of consecutive errors.
const HEARTBEAT_INTERVAL_MS = 30_000;
const HEARTBEAT_STALL_TIMEOUT_MS = 8 * 60_000;
const MAX_CONSECUTIVE_HEARTBEAT_ERRORS = 5;
const QUEST_HOME_DESKTOP_LOCATION = 11;
const QUEST_HOME_MOBILE_LOCATION = 24;

const TASK_PRIORITY: Record<string, number> = {
  WATCH_VIDEO: 1,
  WATCH_VIDEO_ON_MOBILE: 2,
  PLAY_ON_DESKTOP: 3,
  PLAY_ACTIVITY: 4,
  PLAY_ON_XBOX: 5,
  PLAY_ON_PLAYSTATION: 6,
  ACHIEVEMENT_IN_ACTIVITY: 7,
};

function getCompletionKind(type: string): CompletionKind | null {
  if (type === 'WATCH_VIDEO' || type === 'WATCH_VIDEO_ON_MOBILE') {
    return 'watch';
  }
  if (
    type === 'PLAY_ON_DESKTOP' ||
    type === 'PLAY_ON_XBOX' ||
    type === 'PLAY_ON_PLAYSTATION' ||
    type === 'PLAY_ACTIVITY'
  ) {
    return 'play';
  }
  if (type === 'ACHIEVEMENT_IN_ACTIVITY') {
    return 'achievement';
  }
  return null;
}

function resolveCompletionTask(quest: DiscordQuest): CompletionTask | null {
  const config = quest.config.task_config_v2 ?? quest.config.task_config;
  if (!config) {
    return null;
  }

  const entries = Object.entries(config.tasks);
  // Questify skips multi-task "and" quests because completing one task cannot satisfy them.
  if (config.join_operator === 'and' && entries.length > 1) {
    return null;
  }

  const candidates: Array<{ priority: number; task: CompletionTask }> = [];
  for (const [key, task] of entries) {
    const resolvedType = resolveQuestTaskType(key, task);
    const kind = getCompletionKind(resolvedType);
    if (kind) {
      candidates.push({
        priority: TASK_PRIORITY[resolvedType] ?? 99,
        task: {
          type: resolvedType,
          kind,
          target: task.target,
          applicationId: task.applications?.[0]?.id ?? quest.config.application?.id ?? null,
          applicationName: quest.config.application?.name ?? null,
        },
      });
    }
  }

  candidates.sort((left, right) => left.priority - right.priority);
  return candidates[0]?.task ?? null;
}

function resolveExistingProgress(
  userStatus: DiscordQuestUserStatus | null | undefined,
  taskType: string,
): number {
  const taskValue = userStatus?.progress?.[taskType]?.value;
  if (typeof taskValue === 'number' && Number.isFinite(taskValue) && taskValue > 0) {
    return taskValue;
  }
  const streamSeconds = userStatus?.stream_progress_seconds;
  if (typeof streamSeconds === 'number' && Number.isFinite(streamSeconds) && streamSeconds > 0) {
    return streamSeconds;
  }
  return 0;
}

function resolveFallbackEnrollOptions(
  quest: DiscordQuest,
  task: CompletionTask,
): EnrollQuestOptions | null {
  const numericSurface = (quest.targeted_content ?? []).find(
    (entry): entry is number => typeof entry === 'number' && Number.isInteger(entry) && entry > 0,
  );
  const trafficMetadataSealed = quest.traffic_metadata_sealed ?? null;

  if (numericSurface !== undefined) {
    return {
      location: numericSurface,
      isTargeted: true,
      trafficMetadataSealed,
    };
  }
  if (task.type === 'WATCH_VIDEO_ON_MOBILE') {
    return {
      location: QUEST_HOME_MOBILE_LOCATION,
      isTargeted: false,
      trafficMetadataSealed,
    };
  }
  if (trafficMetadataSealed) {
    return {
      location: QUEST_HOME_DESKTOP_LOCATION,
      isTargeted: true,
      trafficMetadataSealed,
    };
  }
  return null;
}

function responseFor(
  questId: string,
  status: QuestCompletionResponse['status'],
  taskType: string,
  message: string,
): QuestCompletionResponse {
  return { questId, status, taskType, message };
}

/**
 * Completes a quest with the same flow as the Equicord Questify plugin: ensure
 * enrollment, then drive the task's own progress channel (video timestamps,
 * play heartbeats, or the activity-app achievement proxy) up to its target.
 */
@Injectable()
export class QuestCompletionService {
  private readonly logger = new Logger(QuestCompletionService.name);
  private readonly isDevLogging: boolean;

  constructor(
    private readonly accountsService: AccountsService,
    private readonly discordAccountClient: DiscordAccountClient,
    private readonly completionClient: QuestCompletionClient,
    @Optional() @Inject(ConfigService) config?: ConfigService<AppEnv, true>,
  ) {
    this.isDevLogging = isDevLogMode(config);
  }

  protected async wait(ms: number): Promise<void> {
    if (ms <= 0) {
      return;
    }
    await new Promise((resolve) => setTimeout(resolve, ms));
  }

  protected getServerNowMs(): number {
    return getDiscordServerNowMs();
  }

  async completeQuestForOwner(
    ownerUserId: Types.ObjectId,
    questId: string,
    accountId?: string,
  ): Promise<QuestCompletionResponse> {
    const resolved = await this.accountsService.resolveDecryptedAccount(ownerUserId, accountId);
    if (!resolved) {
      throw new NotFoundException('Connect a Discord account token before completing quests.');
    }

    const quests = await this.discordAccountClient.fetchAvailableQuests(resolved.token);
    const quest = quests.find((candidate) => candidate.id === questId);
    if (!quest) {
      throw new NotFoundException('That quest is no longer available for this account.');
    }

    const task = resolveCompletionTask(quest);
    if (!task) {
      return responseFor(
        questId,
        'unsupported',
        'unknown',
        'Discord did not provide a supported completion task for this quest.',
      );
    }

    if (quest.preview) {
      return responseFor(
        questId,
        'failed',
        task.type,
        'This quest is still in preview and cannot be enrolled in yet.',
      );
    }

    if (quest.user_status?.completed_at) {
      return responseFor(
        questId,
        'already_completed',
        task.type,
        'This quest is already completed.',
      );
    }

    if (this.isDevLogging) {
      this.logger.debug(
        `Starting quest=${questId} task=${task.type} (${task.kind}) target=${task.target} enrolled=${Boolean(quest.user_status?.enrolled_at)}`,
      );
    }

    let currentStatus = quest.user_status;
    if (!currentStatus?.enrolled_at) {
      const enrollOptions: EnrollQuestOptions = {
        trafficMetadataSealed: quest.traffic_metadata_sealed ?? null,
      };
      try {
        currentStatus =
          (await this.completionClient.enrollQuest(resolved.token, questId, enrollOptions)) ??
          currentStatus;
      } catch (error: unknown) {
        const fallbackOptions =
          error instanceof NotFoundException ? resolveFallbackEnrollOptions(quest, task) : null;
        if (!fallbackOptions) {
          throw error;
        }
        if (this.isDevLogging) {
          this.logger.debug(
            `Retrying enrollment for quest=${questId} with fallback location=${fallbackOptions.location} isTargeted=${Boolean(fallbackOptions.isTargeted)}`,
          );
        }
        currentStatus =
          (await this.completionClient.enrollQuest(resolved.token, questId, fallbackOptions)) ??
          currentStatus;
      }

      if (currentStatus?.completed_at) {
        return responseFor(
          questId,
          'already_completed',
          task.type,
          'This quest is already completed.',
        );
      }
    }

    const initialProgress = resolveExistingProgress(currentStatus, task.type);
    const parsedEnrolledAtMs = currentStatus?.enrolled_at
      ? Date.parse(currentStatus.enrolled_at)
      : Number.NaN;
    const enrolledAtMs = Number.isFinite(parsedEnrolledAtMs)
      ? parsedEnrolledAtMs
      : this.getServerNowMs();
    const completed = await this.runTask(
      resolved.token,
      questId,
      task,
      initialProgress,
      enrolledAtMs,
    );
    if (!completed) {
      return responseFor(
        questId,
        'failed',
        task.type,
        'Discord did not confirm this quest was completed. Refresh and try again.',
      );
    }

    return responseFor(
      questId,
      'completed',
      task.type,
      `Completed the ${task.type.toLowerCase().replace(/_/g, ' ')} quest.`,
    );
  }

  private async runTask(
    token: string,
    questId: string,
    task: CompletionTask,
    initialProgress: number,
    enrolledAtMs: number,
  ): Promise<boolean> {
    switch (task.kind) {
      case 'watch':
        return this.runWatchTask(token, questId, task, initialProgress, enrolledAtMs);
      case 'play':
        return this.runPlayTask(token, questId, task, initialProgress);
      case 'achievement':
        return this.runAchievementTask(token, questId, task);
    }
  }

  /**
   * Reports increasing playback timestamps to the quest's video-progress
   * endpoint in 6-8s steps while pacing against `enrolled_at` so timestamps
   * stay within Discord's allowed real-time lookahead window.
   */
  private async runWatchTask(
    token: string,
    questId: string,
    task: CompletionTask,
    initialProgress: number,
    enrolledAtMs: number,
  ): Promise<boolean> {
    let reported = Math.min(task.target, Math.max(0, initialProgress));
    if (reported >= task.target) {
      await this.reportPacedVideoProgress(token, questId, task.target, enrolledAtMs);
      return true;
    }

    while (reported < task.target) {
      const step =
        VIDEO_STEP_MIN_SECONDS + Math.random() * (VIDEO_STEP_MAX_SECONDS - VIDEO_STEP_MIN_SECONDS);
      const rawTimestamp = Math.min(task.target, reported + step);
      const timestamp = Math.min(task.target, Math.round(rawTimestamp * 100) / 100);
      const status = await this.reportPacedVideoProgress(token, questId, timestamp, enrolledAtMs);
      reported = timestamp;
      if (status?.completed_at) {
        return true;
      }
      if (reported < task.target) {
        await this.wait(VIDEO_STEP_DELAY_MS);
      }
    }
    return true;
  }

  private async reportPacedVideoProgress(
    token: string,
    questId: string,
    timestamp: number,
    enrolledAtMs: number,
  ): Promise<DiscordQuestUserStatus | null> {
    let attempts = 0;

    for (;;) {
      const elapsedSeconds = Math.max(0, (this.getServerNowMs() - enrolledAtMs) / 1000);
      const maxAllowed = elapsedSeconds + VIDEO_MAX_FUTURE_SECONDS;
      if (timestamp > maxAllowed) {
        await this.wait(Math.ceil((timestamp - maxAllowed) * 1000));
      }

      try {
        return await this.completionClient.reportVideoProgress(token, questId, timestamp);
      } catch (error: unknown) {
        if (!(error instanceof BadRequestException)) {
          throw error;
        }
        attempts++;
        if (attempts > MAX_CONSECUTIVE_VIDEO_BAD_REQUESTS) {
          const refreshedQuests = await this.discordAccountClient.fetchAvailableQuests(token);
          const refreshed = refreshedQuests.find((candidate) => candidate.id === questId);
          if (refreshed?.user_status?.completed_at) {
            return refreshed.user_status;
          }
          throw error;
        }
        await this.wait(VIDEO_BAD_REQUEST_BACKOFF_MS);
      }
    }
  }

  /**
   * Sends play heartbeats until Discord's reported progress reaches the target,
   * then sends the terminal heartbeat that closes the play session.
   */
  private async runPlayTask(
    token: string,
    questId: string,
    task: CompletionTask,
    initialProgress: number,
  ): Promise<boolean> {
    let progress = Math.max(0, initialProgress);
    let completed = false;
    let consecutiveErrors = 0;
    let lastAdvanceAt = Date.now();

    const heartbeat = (terminal: boolean) =>
      this.completionClient.sendHeartbeat(token, questId, {
        applicationId: task.applicationId ?? undefined,
        applicationName: task.applicationName ?? undefined,
        terminal,
      });

    while (progress < task.target) {
      try {
        const userStatus = await heartbeat(false);
        const reported =
          userStatus?.progress?.[task.type]?.value ?? userStatus?.stream_progress_seconds;

        if (typeof reported === 'number' && Number.isFinite(reported) && reported > progress) {
          progress = reported;
          lastAdvanceAt = Date.now();
        }
        consecutiveErrors = 0;

        if (userStatus?.completed_at || progress >= task.target) {
          completed = true;
          break;
        }
        if (Date.now() - lastAdvanceAt > HEARTBEAT_STALL_TIMEOUT_MS) {
          break;
        }
      } catch {
        consecutiveErrors++;
        if (consecutiveErrors >= MAX_CONSECUTIVE_HEARTBEAT_ERRORS) {
          break;
        }
      }

      await this.wait(HEARTBEAT_INTERVAL_MS);
    }

    // Discord expects a terminal heartbeat so it stops waiting for the session.
    try {
      await heartbeat(true);
    } catch {
      // The quest is already at its target; the terminal beat is best-effort.
    }
    return completed;
  }

  /**
   * Uses Discord's OAuth code for the activity application and posts the
   * achievement progress to the app's own proxy, matching Questify's native
   * `complete` implementation.
   */
  private async runAchievementTask(
    token: string,
    questId: string,
    task: CompletionTask,
  ): Promise<boolean> {
    if (!task.applicationId) {
      return false;
    }

    const authCode = await this.completionClient.requestApplicationAuthCode(
      token,
      task.applicationId,
    );
    if (!authCode) {
      return false;
    }

    const proxyTicket = await this.completionClient.requestProxyTicket(token, task.applicationId);

    return this.completionClient.completeAchievementQuest({
      applicationId: task.applicationId,
      authCode,
      progress: task.target,
      questId,
      proxyTicket,
    });
  }
}
