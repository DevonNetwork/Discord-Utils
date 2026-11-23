import { Injectable, NotFoundException } from '@nestjs/common';
import type { DiscordQuest, QuestCompletionResponse } from '@discord-utils/shared';
import type { Types } from 'mongoose';
import { AccountsService } from '../accounts/accounts.service';
import { DiscordAccountClient } from '../accounts/discord-account.client';
import { QuestCompletionClient } from './quest-completion.client';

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
// Matching the working Discord-Quests-Bot: heartbeats every 30s, with an 8
// minute no-progress stall timeout and a bounded number of consecutive errors.
const HEARTBEAT_INTERVAL_MS = 30_000;
const HEARTBEAT_STALL_TIMEOUT_MS = 8 * 60_000;
const MAX_CONSECUTIVE_HEARTBEAT_ERRORS = 5;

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

  const tasks = Object.values(config.tasks);
  // Questify skips multi-task "and" quests because completing one task cannot satisfy them.
  if (config.join_operator === 'and' && tasks.length > 1) {
    return null;
  }

  for (const task of tasks) {
    const kind = getCompletionKind(task.type);
    if (kind) {
      return {
        type: task.type,
        kind,
        target: task.target,
        applicationId: task.applications?.[0]?.id ?? quest.config.application.id ?? null,
        applicationName: quest.config.application.name,
      };
    }
  }

  return null;
}

function getQuestAvailability(quest: DiscordQuest, now: number): 'active' | 'upcoming' | 'expired' {
  const startsAt = Date.parse(quest.config.starts_at);
  const expiresAt = Date.parse(quest.config.expires_at);
  if (Number.isFinite(expiresAt) && expiresAt <= now) {
    return 'expired';
  }
  if (Number.isFinite(startsAt) && startsAt > now) {
    return 'upcoming';
  }
  return 'active';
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
  constructor(
    private readonly accountsService: AccountsService,
    private readonly discordAccountClient: DiscordAccountClient,
    private readonly completionClient: QuestCompletionClient,
  ) {}

  protected async wait(ms: number): Promise<void> {
    if (ms <= 0) {
      return;
    }
    await new Promise((resolve) => setTimeout(resolve, ms));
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

    const availability = getQuestAvailability(quest, Date.now());
    if (availability === 'expired') {
      return responseFor(
        questId,
        'failed',
        task.type,
        'This quest has expired and can no longer be completed. Refresh the quest list.',
      );
    }
    if (availability === 'upcoming') {
      return responseFor(questId, 'failed', task.type, 'This quest has not started yet.');
    }

    if (quest.user_status?.completed_at) {
      return responseFor(
        questId,
        'already_completed',
        task.type,
        'This quest is already completed.',
      );
    }

    if (!quest.user_status?.enrolled_at) {
      await this.completionClient.enrollQuest(resolved.token, questId);
    }

    const completed = await this.runTask(resolved.token, questId, task);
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

  private async runTask(token: string, questId: string, task: CompletionTask): Promise<boolean> {
    switch (task.kind) {
      case 'watch':
        return this.runWatchTask(token, questId, task);
      case 'play':
        return this.runPlayTask(token, questId, task);
      case 'achievement':
        return this.runAchievementTask(token, questId, task);
    }
  }

  /**
   * Reports increasing playback timestamps to the quest's video-progress
   * endpoint, using the same 6-8s randomized report steps as Questify.
   */
  private async runWatchTask(
    token: string,
    questId: string,
    task: CompletionTask,
  ): Promise<boolean> {
    let reported = 0;
    while (reported < task.target) {
      const step =
        VIDEO_STEP_MIN_SECONDS + Math.random() * (VIDEO_STEP_MAX_SECONDS - VIDEO_STEP_MIN_SECONDS);
      const timestamp = Math.min(task.target, reported + step);
      await this.completionClient.reportVideoProgress(token, questId, timestamp);
      reported = timestamp;
      if (reported < task.target) {
        await this.wait(VIDEO_STEP_DELAY_MS);
      }
    }
    return true;
  }

  /**
   * Sends play heartbeats until Discord's reported progress reaches the target,
   * then sends the terminal heartbeat that closes the play session.
   */
  private async runPlayTask(
    token: string,
    questId: string,
    task: CompletionTask,
  ): Promise<boolean> {
    let progress = 0;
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
