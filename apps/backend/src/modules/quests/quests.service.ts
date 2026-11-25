import { Injectable } from '@nestjs/common';
import { filterActiveDiscordQuests, type LiveQuestsResponse } from '@discord-utils/shared';
import type { Types } from 'mongoose';
import { AccountsService } from '../accounts/accounts.service';
import { DiscordAccountClient } from '../accounts/discord-account.client';
import { getDiscordServerNowMs } from '../accounts/discord-desktop-headers';

@Injectable()
export class QuestsService {
  constructor(
    private readonly accountsService: AccountsService,
    private readonly discordAccountClient: DiscordAccountClient,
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
}
