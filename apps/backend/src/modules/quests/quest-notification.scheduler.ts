import { Injectable, Logger, type OnModuleDestroy, type OnModuleInit } from '@nestjs/common';
import { QuestNotificationService } from './quest-notification.service';
import { QuestsService } from './quests.service';

export const QUEST_NOTIFICATION_INTERVAL_MS = 5 * 60 * 1000;
export const QUEST_NOTIFICATION_MAX_BACKOFF_FACTOR = 4;

// Base interval plus up to 50% jitter, multiplied by the backoff factor.
export function computeNextDelayMs(
  consecutiveFailures: number,
  random: number = Math.random(),
): number {
  const backoffFactor = Math.min(
    2 ** Math.max(0, consecutiveFailures - 1),
    QUEST_NOTIFICATION_MAX_BACKOFF_FACTOR,
  );
  const base = QUEST_NOTIFICATION_INTERVAL_MS * backoffFactor;

  return Math.round(base + Math.max(0, Math.min(1, random)) * base * 0.5);
}

@Injectable()
export class QuestNotificationScheduler implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(QuestNotificationScheduler.name);
  private timer: NodeJS.Timeout | null = null;
  private consecutiveFailures = 0;
  private isTicking = false;

  constructor(
    private readonly notifications: QuestNotificationService,
    private readonly questsService: QuestsService,
  ) {}

  onModuleInit(): void {
    this.scheduleNext();
  }

  onModuleDestroy(): void {
    if (this.timer) {
      clearTimeout(this.timer);
      this.timer = null;
    }
  }

  scheduleNext(delayMs: number = computeNextDelayMs(this.consecutiveFailures)): void {
    if (this.timer) {
      clearTimeout(this.timer);
    }

    this.timer = setTimeout(() => {
      void this.tick();
    }, delayMs);
  }

  async tick(): Promise<void> {
    if (this.isTicking) {
      this.scheduleNext();
      return;
    }

    this.isTicking = true;

    try {
      const targets = await this.notifications.listEnabledTargets();

      for (const target of targets) {
        try {
          const response = await this.questsService.fetchQuestsForOwner(
            target.ownerUserId,
            target.connectedAccountId.toString(),
          );

          if (response.source !== 'discord') {
            continue;
          }

          const sentCount = await this.notifications.notifyNewQuests(target, response.quests);
          if (sentCount > 0) {
            this.logger.log(`Sent ${sentCount} quest notification(s) for one connected account.`);
          }
        } catch (error: unknown) {
          const detail = error instanceof Error ? error.message : String(error);
          this.logger.warn(`Quest notification poll failed for one account: ${detail}`);
          this.consecutiveFailures += 1;
        }
      }
    } catch (error: unknown) {
      const detail = error instanceof Error ? error.message : String(error);
      this.logger.warn(`Quest notification tick failed: ${detail}`);
      this.consecutiveFailures += 1;
    } finally {
      this.isTicking = false;
      this.scheduleNext();
    }
  }
}
