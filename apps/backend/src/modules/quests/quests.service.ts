import { Injectable } from '@nestjs/common';
import type { LiveQuestsResponse } from '@discord-utils/shared';
import type { Types } from 'mongoose';
import { AccountsService } from '../accounts/accounts.service';
import { DiscordAccountClient } from '../accounts/discord-account.client';

@Injectable()
export class QuestsService {
  constructor(
    private readonly accountsService: AccountsService,
    private readonly discordAccountClient: DiscordAccountClient,
  ) {}

  async fetchQuestsForOwner(
    ownerUserId: Types.ObjectId,
    accountId?: string,
    now: Date = new Date(),
  ): Promise<LiveQuestsResponse> {
    const resolved = await this.accountsService.resolveDecryptedAccount(
      ownerUserId,
      accountId,
      now,
    );

    if (!resolved) {
      return {
        source: 'static',
        account: null,
        fetchedAt: now.toISOString(),
        quests: [],
      };
    }

    const quests = await this.discordAccountClient.fetchAvailableQuests(resolved.token);

    return {
      source: 'discord',
      account: resolved.account,
      fetchedAt: now.toISOString(),
      quests,
    };
  }
}
