import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import {
  buildDiscordQuestAssetUrl,
  buildQuestNotificationPayload,
  findUnseenQuestIds,
  maskDiscordWebhookUrl,
  NO_QUEST_MENTION,
  QuestMentionSchema,
  type DiscordQuest,
  type QuestMention,
  type QuestNotificationPayload,
  type QuestWebhookSettings,
} from '@discord-utils/shared';
import { Model, Types } from 'mongoose';
import { AccountsService } from '../accounts/accounts.service';
import { TokenCryptoService } from '../oauth/token-crypto.service';
import { DiscordWebhookClient } from './discord-webhook.client';
import { QuestBannerColorService } from './quest-banner-color.service';
import { QuestWebhook, type QuestWebhookDocument } from './schemas/quest-webhook.schema';
import { SeenQuests, type SeenQuestsDocument } from './schemas/seen-quests.schema';

export const MAX_NOTIFICATIONS_PER_TICK = 5;
export const WEBHOOK_GONE_REASON =
  'Discord rejected this webhook. It was deleted or its token was reset.';

export interface QuestNotificationTarget {
  ownerUserId: Types.ObjectId;
  connectedAccountId: Types.ObjectId;
  webhookUrl: string;
  mention: QuestMention;
}

@Injectable()
export class QuestNotificationService {
  constructor(
    private readonly accountsService: AccountsService,
    private readonly tokenCrypto: TokenCryptoService,
    private readonly webhookClient: DiscordWebhookClient,
    private readonly bannerColor: QuestBannerColorService,
    @InjectModel(QuestWebhook.name)
    private readonly webhookModel: Model<QuestWebhookDocument>,
    @InjectModel(SeenQuests.name)
    private readonly seenQuestsModel: Model<SeenQuestsDocument>,
  ) {}

  async getSettings(
    ownerUserId: Types.ObjectId,
    accountId?: string,
  ): Promise<QuestWebhookSettings> {
    const account = await this.accountsService.resolveAccountSummary(ownerUserId, accountId);
    if (!account) {
      return {
        accountId: null,
        enabled: false,
        maskedWebhookUrl: null,
        disabledReason: null,
        mention: NO_QUEST_MENTION,
      };
    }

    const document = await this.webhookModel
      .findOne({ ownerUserId, connectedAccountId: new Types.ObjectId(account.id) })
      .exec();

    return this.toSettings(account.id, document);
  }

  async saveSettings(
    ownerUserId: Types.ObjectId,
    changes: { webhookUrl?: string; mention?: QuestMention },
    accountId?: string,
  ): Promise<QuestWebhookSettings> {
    const account = await this.accountsService.resolveAccountSummary(ownerUserId, accountId);
    if (!account) {
      return {
        accountId: null,
        enabled: false,
        maskedWebhookUrl: null,
        disabledReason: null,
        mention: NO_QUEST_MENTION,
      };
    }

    const filter = {
      ownerUserId,
      connectedAccountId: new Types.ObjectId(account.id),
    };
    const update: Record<string, unknown> = {};

    if (changes.webhookUrl) {
      update.encryptedWebhookUrl = this.tokenCrypto.encrypt(changes.webhookUrl.trim());
      update.enabled = true;
      update.disabledReason = null;
    }

    if (changes.mention) {
      update.mentionType = changes.mention.type;
      update.mentionId = changes.mention.id;
    }

    const document = await this.webhookModel
      .findOneAndUpdate(
        filter,
        { $set: update },
        {
          upsert: Boolean(changes.webhookUrl),
          new: true,
        },
      )
      .exec();

    return this.toSettings(account.id, document);
  }

  async removeSettings(
    ownerUserId: Types.ObjectId,
    accountId?: string,
  ): Promise<QuestWebhookSettings> {
    const account = await this.accountsService.resolveAccountSummary(ownerUserId, accountId);
    if (!account) {
      return {
        accountId: null,
        enabled: false,
        maskedWebhookUrl: null,
        disabledReason: null,
        mention: NO_QUEST_MENTION,
      };
    }

    await this.webhookModel
      .deleteOne({ ownerUserId, connectedAccountId: new Types.ObjectId(account.id) })
      .exec();

    return {
      accountId: account.id,
      enabled: false,
      maskedWebhookUrl: null,
      disabledReason: null,
      mention: NO_QUEST_MENTION,
    };
  }

  /** Every enabled webhook, decrypted, for the poller. */
  async listEnabledTargets(): Promise<QuestNotificationTarget[]> {
    const documents = await this.webhookModel.find({ enabled: true }).limit(500).exec();

    return documents.map((document) => ({
      ownerUserId: document.ownerUserId,
      connectedAccountId: document.connectedAccountId,
      webhookUrl: this.tokenCrypto.decrypt(document.encryptedWebhookUrl),
      mention: this.toMention(document),
    }));
  }

  async notifyNewQuests(
    target: QuestNotificationTarget,
    quests: readonly DiscordQuest[],
  ): Promise<number> {
    const stored = await this.seenQuestsModel
      .findOne({
        ownerUserId: target.ownerUserId,
        connectedAccountId: target.connectedAccountId,
      })
      .exec();

    const unseenQuestIds = findUnseenQuestIds(quests, stored?.questIds ?? [], {
      hasHistory: Boolean(stored),
    });

    if (unseenQuestIds.length === 0) {
      await this.recordSeen(target, quests);
      return 0;
    }

    const questsById = new Map(quests.map((quest) => [quest.id, quest]));
    const cachedColors = stored?.questAccentColors ?? {};
    const discoveredColors: Record<string, number> = {};
    let sentCount = 0;

    for (const questId of unseenQuestIds.slice(0, MAX_NOTIFICATIONS_PER_TICK)) {
      const quest = questsById.get(questId);
      if (!quest) {
        continue;
      }

      const accentColor = await this.resolveAccentColor(quest, cachedColors, discoveredColors);
      const result = await this.webhookClient.send(
        target.webhookUrl,
        this.buildPayload(quest, target.mention, accentColor),
      );

      if (result === 'gone') {
        await this.disableForAccount(
          target.ownerUserId,
          target.connectedAccountId,
          WEBHOOK_GONE_REASON,
        );
        return sentCount;
      }

      if (result !== 'sent') {
        return sentCount;
      }

      sentCount += 1;
    }

    await this.recordSeen(target, quests, discoveredColors);
    return sentCount;
  }

  // Extracted once from the quest's own banner and cached on the seen record.
  private async resolveAccentColor(
    quest: DiscordQuest,
    cachedColors: Record<string, number>,
    discoveredColors: Record<string, number>,
  ): Promise<number | null> {
    const cached = cachedColors[quest.id];
    if (typeof cached === 'number' && Number.isInteger(cached)) {
      return cached;
    }

    const bannerUrl = buildDiscordQuestAssetUrl(
      quest.config.assets?.quest_bar_hero ?? quest.config.assets?.hero,
    );
    const extracted = await this.bannerColor.extractAccentColor(bannerUrl);
    if (extracted !== null) {
      discoveredColors[quest.id] = extracted;
    }

    return extracted;
  }

  async disableForAccount(
    ownerUserId: Types.ObjectId,
    connectedAccountId: Types.ObjectId,
    reason: string,
  ): Promise<void> {
    await this.webhookModel
      .updateOne(
        { ownerUserId, connectedAccountId },
        { $set: { enabled: false, disabledReason: reason } },
      )
      .exec();
  }

  buildPayload(
    quest: DiscordQuest,
    mention: QuestMention = NO_QUEST_MENTION,
    accentColor: number | null = null,
    nowMs: number = Date.now(),
  ): QuestNotificationPayload {
    return buildQuestNotificationPayload(quest, mention, nowMs, accentColor);
  }

  private async recordSeen(
    target: QuestNotificationTarget,
    quests: readonly DiscordQuest[],
    accentColors: Record<string, number> = {},
  ): Promise<void> {
    const update: Record<string, unknown> = { questIds: quests.map((quest) => quest.id) };

    if (Object.keys(accentColors).length > 0) {
      const existing = await this.seenQuestsModel
        .findOne({
          ownerUserId: target.ownerUserId,
          connectedAccountId: target.connectedAccountId,
        })
        .exec();

      update.questAccentColors = { ...(existing?.questAccentColors ?? {}), ...accentColors };
    }

    await this.seenQuestsModel
      .updateOne(
        { ownerUserId: target.ownerUserId, connectedAccountId: target.connectedAccountId },
        { $set: update },
        { upsert: true },
      )
      .exec();
  }

  private toMention(document: QuestWebhookDocument): QuestMention {
    const parsed = QuestMentionSchema.safeParse({
      type: document.mentionType,
      id: document.mentionId,
    });

    return parsed.success ? parsed.data : NO_QUEST_MENTION;
  }

  private toSettings(
    accountId: string,
    document: QuestWebhookDocument | null,
  ): QuestWebhookSettings {
    if (!document) {
      return {
        accountId,
        enabled: false,
        maskedWebhookUrl: null,
        disabledReason: null,
        mention: NO_QUEST_MENTION,
      };
    }

    return {
      accountId,
      enabled: document.enabled,
      maskedWebhookUrl: maskDiscordWebhookUrl(
        this.tokenCrypto.decrypt(document.encryptedWebhookUrl),
      ),
      disabledReason: document.disabledReason ?? null,
      mention: this.toMention(document),
    };
  }
}
