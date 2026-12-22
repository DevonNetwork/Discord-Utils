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
  buildQuestCompletionResponse,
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
  type DiscordQuestUserStatus,
  type QuestCompletionResponse,
  type QuestCompletionTask,
  type QuestEnrollOptions,
  type QuestHeartbeatProxyRequest,
} from '@discord-utils/shared';
import type { Types } from 'mongoose';
import { isDevLogMode } from '../../common/logging/log-utils';
import type { AppEnv } from '../../config/env.validation';
import { AccountsService } from '../accounts/accounts.service';
import { DiscordAccountClient } from '../accounts/discord-account.client';
import { getDiscordServerNowMs } from '../accounts/discord-desktop-headers';
import { BadgesService } from '../badges/badges.service';
import { QuestCompletionClient, QuestExpiredException } from './quest-completion.client';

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
    @Optional() private readonly badgesService?: BadgesService,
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
      await this.persistQuestBadgeProgress(ownerUserId, questId, resolved.account.id);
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

    if (isDiscordQuestExpired(quest, this.getServerNowMs())) {
      return buildQuestCompletionResponse(
        questId,
        'failed',
        task.type,
        'This quest has expired on Discord and can no longer be completed.',
      );
    }

    if (this.isDevLogging) {
      this.logger.debug(
        `Starting quest=${questId} task=${task.type} (${task.kind}) target=${task.target} enrolled=${Boolean(quest.user_status?.enrolled_at)}`,
      );
    }

    let currentStatus = quest.user_status;
    if (!currentStatus?.enrolled_at) {
      const enrollOptions: QuestEnrollOptions = {
        trafficMetadataSealed: quest.traffic_metadata_sealed ?? null,
      };
      try {
        currentStatus =
          (await this.completionClient.enrollQuest(resolved.token, questId, enrollOptions)) ??
          currentStatus;
      } catch (error: unknown) {
        const fallbackOptions =
          error instanceof NotFoundException && !(error instanceof QuestExpiredException)
            ? resolveFallbackQuestEnrollOptions(quest, task)
            : null;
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
        await this.persistQuestBadgeProgress(ownerUserId, questId, resolved.account.id);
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
      : this.getServerNowMs();
    const completed = await this.runTask(
      resolved.token,
      questId,
      task,
      initialProgress,
      enrolledAtMs,
    );
    if (!completed) {
      return buildQuestCompletionResponse(
        questId,
        'failed',
        task.type,
        'Discord did not confirm this quest was completed. Refresh and try again.',
      );
    }

    await this.persistQuestBadgeProgress(ownerUserId, questId, resolved.account.id);
    return buildQuestCompletionResponse(
      questId,
      'completed',
      task.type,
      `Completed the ${task.type.toLowerCase().replace(/_/g, ' ')} quest.`,
    );
  }

  private async persistQuestBadgeProgress(
    ownerUserId: Types.ObjectId,
    questId: string,
    accountId: string,
  ): Promise<void> {
    if (!this.badgesService) {
      return;
    }

    try {
      await this.badgesService.recordQuestCompletionForOwner(ownerUserId, questId, accountId);
    } catch (error: unknown) {
      this.logger.warn(
        `Failed to persist badge progress for quest=${questId} account=${accountId}: ${
          error instanceof Error ? error.message : 'unknown error'
        }`,
      );
    }
  }

  completeAchievementViaProxy(
    questId: string,
    payload: CompleteAchievementProxyRequest,
  ): Promise<boolean> {
    return this.completionClient.completeAchievementQuest({
      applicationId: payload.applicationId,
      authCode: payload.authCode,
      progress: payload.progress,
      questId,
      proxyTicket: payload.proxyTicket,
    });
  }

  /**
   * Relays a single play-quest heartbeat with authentic Discord desktop Electron
   * headers on behalf of Local Mode, because browsers cannot override the
   * forbidden `User-Agent` header that Discord requires on `/quests/:id/heartbeat`.
   */
  async sendHeartbeatForOwner(
    ownerUserId: Types.ObjectId,
    questId: string,
    payload: QuestHeartbeatProxyRequest,
  ): Promise<DiscordQuestUserStatus | null> {
    const resolved = await this.accountsService.resolveDecryptedAccount(
      ownerUserId,
      payload.accountId,
    );
    if (!resolved) {
      throw new NotFoundException('Connect a Discord account token before completing quests.');
    }

    return this.completionClient.sendHeartbeat(resolved.token, questId, {
      applicationId: payload.applicationId,
      applicationName: payload.applicationName,
      executablePath: payload.executablePath,
      locale: payload.locale,
      timezone: payload.timezone,
      clientSessionId: payload.clientSessionId,
      clientBuildNumber: payload.clientBuildNumber,
      browser: payload.browser,
      browserVersion: payload.browserVersion,
      browserUserAgent: payload.browserUserAgent,
      os: payload.os,
      osVersion: payload.osVersion,
      terminal: payload.terminal ?? false,
    });
  }

  private async runTask(
    token: string,
    questId: string,
    task: QuestCompletionTask,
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
    task: QuestCompletionTask,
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
    task: QuestCompletionTask,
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
    task: QuestCompletionTask,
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
