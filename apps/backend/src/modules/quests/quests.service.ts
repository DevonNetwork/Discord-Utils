import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import {
  filterActiveDiscordQuests,
  type LiveQuestsResponse,
  type SeenQuestsResponse,
} from '@discord-utils/shared';
import { Model, Types } from 'mongoose';
import { AccountsService } from '../accounts/accounts.service';
import { DiscordAccountClient } from '../accounts/discord-account.client';
import { getDiscordServerNowMs } from '../accounts/discord-desktop-headers';
import { SeenQuests, type SeenQuestsDocument } from './schemas/seen-quests.schema';

@Injectable()
export class QuestsService {
  constructor(
    private readonly accountsService: AccountsService,
    private readonly discordAccountClient: DiscordAccountClient,
    @InjectModel(SeenQuests.name)
    private readonly seenQuestsModel: Model<SeenQuestsDocument>,
  ) {}

  async fetchQuestsForOwner(
    ownerUserId: Types.ObjectId,
    accountId?: string,
    now?: Date,
  ): Promise<LiveQuestsResponse> {
    const effectiveNow = now ?? new Date();
    const resolved = await this.accountsService.resolveDecryptedAccount(
      ownerUserId,
      accountId,
      effectiveNow,
    );

    if (!resolved) {
      return {
        source: 'static',
        account: null,
        fetchedAt: effectiveNow.toISOString(),
        quests: [],
      };
    }

    const rawQuests = await this.discordAccountClient.fetchAvailableQuests(resolved.token);
    const referenceNowMs = now ? now.getTime() : getDiscordServerNowMs();
    const quests = filterActiveDiscordQuests(rawQuests, referenceNowMs);

    return {
      source: 'discord',
      account: resolved.account,
      fetchedAt: effectiveNow.toISOString(),
      quests,
    };
  }

  /**
   * Returns the quest IDs the owner has already seen for one connected account.
   * Reads MongoDB only, so this never calls Discord.
   */
  async getSeenQuests(
    ownerUserId: Types.ObjectId,
    accountId?: string,
  ): Promise<SeenQuestsResponse> {
    const account = await this.accountsService.resolveAccountSummary(ownerUserId, accountId);
    if (!account) {
      return { accountId: null, questIds: [], hasHistory: false };
    }

    const document = await this.seenQuestsModel
      .findOne({
        ownerUserId,
        connectedAccountId: new Types.ObjectId(account.id),
      })
      .exec();

    return {
      accountId: account.id,
      questIds: document?.questIds ?? [],
      hasHistory: Boolean(document),
    };
  }

  /**
   * Stores the quest IDs the owner has now seen for one connected account. The
   * caller sends the list it just fetched, so the stored set stays pruned to
   * quests that still exist.
   */
  async markQuestsSeen(
    ownerUserId: Types.ObjectId,
    questIds: readonly string[],
    accountId?: string,
  ): Promise<SeenQuestsResponse> {
    const account = await this.accountsService.resolveAccountSummary(ownerUserId, accountId);
    if (!account) {
      return { accountId: null, questIds: [], hasHistory: false };
    }

    const uniqueQuestIds = [...new Set(questIds)];

    await this.seenQuestsModel
      .updateOne(
        { ownerUserId, connectedAccountId: new Types.ObjectId(account.id) },
        { $set: { questIds: uniqueQuestIds } },
        { upsert: true },
      )
      .exec();

    return {
      accountId: account.id,
      questIds: uniqueQuestIds,
      hasHistory: true,
    };
  }
}
