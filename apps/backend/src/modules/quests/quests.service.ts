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

    // Discord's /quests/@me response also contains old, expired quests. They
    // cannot be enrolled in (the API returns 404), so do not surface them.
    const nowMs = now.getTime();
    const quests = (await this.discordAccountClient.fetchAvailableQuests(resolved.token)).filter(
      (quest) => {
        const startsAt = Date.parse(quest.config.starts_at);
        const expiresAt = Date.parse(quest.config.expires_at);
        return (
          (!Number.isFinite(startsAt) || startsAt <= nowMs) &&
          (!Number.isFinite(expiresAt) || expiresAt > nowMs)
        );
      },
    );

    return {
      source: 'discord',
      account: resolved.account,
      fetchedAt: now.toISOString(),
      quests,
    };
  }
}
