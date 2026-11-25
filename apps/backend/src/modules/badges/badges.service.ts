import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import {
  BADGE_CATALOG,
  getAccountLevelProgress,
  LEVEL_BADGE_CATALOG,
  resolveLevelBadgeIds,
  type ConnectedAccountSummary,
  type UserBadgesResponse,
} from '@discord-utils/shared';
import { Model, Types } from 'mongoose';
import { AccountsService } from '../accounts/accounts.service';
import {
  AccountQuestCompletion,
  type AccountQuestCompletionDocument,
} from './schemas/account-quest-completion.schema';
import { UserBadgeUnlock, type UserBadgeUnlockDocument } from './schemas/user-badge-unlock.schema';

@Injectable()
export class BadgesService {
  constructor(
    private readonly accountsService: AccountsService,
    @InjectModel(AccountQuestCompletion.name)
    private readonly completionModel: Model<AccountQuestCompletionDocument>,
    @InjectModel(UserBadgeUnlock.name)
    private readonly unlockModel: Model<UserBadgeUnlockDocument>,
  ) {}

  async getBadgesForOwner(
    ownerUserId: Types.ObjectId,
    accountId?: string,
  ): Promise<UserBadgesResponse> {
    const account = await this.resolveAccountSummary(ownerUserId, accountId);
    if (!account) {
      return this.emptyResponse(null);
    }

    const completedQuests = await this.completionModel.countDocuments({
      ownerUserId,
      connectedAccountId: new Types.ObjectId(account.id),
    });
    await this.ensureLevelUnlocks(ownerUserId, account.id, completedQuests, 'sync');
    const unlocked = await this.listUnlocks(ownerUserId, account.id);

    return {
      account,
      completedQuests,
      level: getAccountLevelProgress(completedQuests),
      catalog: [...BADGE_CATALOG],
      unlocked,
      newlyUnlocked: [],
    };
  }

  async syncQuestCompletionsForOwner(
    ownerUserId: Types.ObjectId,
    questIds: readonly string[],
    accountId?: string,
  ): Promise<UserBadgesResponse> {
    const account = await this.resolveAccountSummary(ownerUserId, accountId);
    if (!account) {
      throw new NotFoundException('Connect a Discord account token before syncing badges.');
    }

    const newlyUnlocked = await this.recordQuestCompletions(
      ownerUserId,
      account.id,
      questIds,
      'sync',
    );
    const completedQuests = await this.completionModel.countDocuments({
      ownerUserId,
      connectedAccountId: new Types.ObjectId(account.id),
    });
    const unlocked = await this.listUnlocks(ownerUserId, account.id);

    return {
      account,
      completedQuests,
      level: getAccountLevelProgress(completedQuests),
      catalog: [...BADGE_CATALOG],
      unlocked,
      newlyUnlocked,
    };
  }

  /**
   * Called after a quest completes on Discord so progress and level badges persist in MongoDB.
   */
  async recordQuestCompletionForOwner(
    ownerUserId: Types.ObjectId,
    questId: string,
    accountId: string,
  ): Promise<string[]> {
    return this.recordQuestCompletions(ownerUserId, accountId, [questId], 'quest_milestone');
  }

  private async recordQuestCompletions(
    ownerUserId: Types.ObjectId,
    connectedAccountId: string,
    questIds: readonly string[],
    source: 'quest_milestone' | 'sync',
  ): Promise<string[]> {
    const uniqueQuestIds = [...new Set(questIds.map((id) => id.trim()).filter(Boolean))];
    if (uniqueQuestIds.length === 0) {
      return [];
    }

    const accountObjectId = new Types.ObjectId(connectedAccountId);
    const now = new Date();
    await this.completionModel.bulkWrite(
      uniqueQuestIds.map((questId) => ({
        updateOne: {
          filter: { connectedAccountId: accountObjectId, questId },
          update: {
            $setOnInsert: {
              ownerUserId,
              connectedAccountId: accountObjectId,
              questId,
              completedAt: now,
            },
          },
          upsert: true,
        },
      })),
      { ordered: false },
    );

    const completedQuests = await this.completionModel.countDocuments({
      ownerUserId,
      connectedAccountId: accountObjectId,
    });
    return this.ensureLevelUnlocks(ownerUserId, connectedAccountId, completedQuests, source);
  }

  private async ensureLevelUnlocks(
    ownerUserId: Types.ObjectId,
    connectedAccountId: string,
    completedQuests: number,
    source: 'quest_milestone' | 'sync',
  ): Promise<string[]> {
    const badgeIds = resolveLevelBadgeIds(completedQuests);
    if (badgeIds.length === 0) {
      return [];
    }

    const accountObjectId = new Types.ObjectId(connectedAccountId);
    const existing = await this.unlockModel
      .find({
        connectedAccountId: accountObjectId,
        badgeId: { $in: badgeIds },
      })
      .select({ badgeId: 1 })
      .lean()
      .exec();
    const existingIds = new Set(existing.map((row) => row.badgeId));
    const missing = badgeIds.filter((badgeId) => !existingIds.has(badgeId));
    if (missing.length === 0) {
      return [];
    }

    const now = new Date();
    const catalogById = new Map(LEVEL_BADGE_CATALOG.map((badge) => [badge.id, badge]));
    await this.unlockModel.insertMany(
      missing.map((badgeId) => ({
        ownerUserId,
        connectedAccountId: accountObjectId,
        badgeId,
        category: catalogById.get(badgeId)?.category ?? 'level',
        source,
        unlockedAt: now,
      })),
      { ordered: false },
    );
    return missing;
  }

  private async listUnlocks(ownerUserId: Types.ObjectId, connectedAccountId: string) {
    const rows = await this.unlockModel
      .find({
        ownerUserId,
        connectedAccountId: new Types.ObjectId(connectedAccountId),
      })
      .sort({ unlockedAt: 1 })
      .lean()
      .exec();

    return rows.map((row) => ({
      badgeId: row.badgeId,
      unlockedAt: row.unlockedAt.toISOString(),
      source: row.source,
    }));
  }

  private async resolveAccountSummary(
    ownerUserId: Types.ObjectId,
    accountId?: string,
  ): Promise<ConnectedAccountSummary | null> {
    const resolved = await this.accountsService.resolveDecryptedAccount(ownerUserId, accountId);
    if (!resolved) {
      return null;
    }

    return {
      id: resolved.account.id,
      discordId: resolved.account.discordId,
      username: resolved.account.username,
      globalName: resolved.account.globalName,
      displayName: resolved.account.displayName,
      avatar: resolved.account.avatar,
      avatarUrl: resolved.account.avatarUrl,
    };
  }

  private emptyResponse(account: ConnectedAccountSummary | null): UserBadgesResponse {
    return {
      account,
      completedQuests: 0,
      level: getAccountLevelProgress(0),
      catalog: [...BADGE_CATALOG],
      unlocked: [],
      newlyUnlocked: [],
    };
  }
}
