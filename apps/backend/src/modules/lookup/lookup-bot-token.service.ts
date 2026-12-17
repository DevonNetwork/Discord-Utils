import {
  BadGatewayException,
  BadRequestException,
  ConflictException,
  HttpException,
  HttpStatus,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import {
  DiscordLookupUserPayloadSchema,
  toLookupUser,
  type LookupUser,
  type SavedBotResponse,
} from '@discord-utils/shared';
import type { Model, Types } from 'mongoose';
import { TokenCryptoService } from '../oauth/token-crypto.service';
import { DiscordBotClient } from './discord-bot.client';
import { LookupBotToken, type LookupBotTokenDocument } from './schemas/lookup-bot-token.schema';

@Injectable()
export class LookupBotTokenService {
  constructor(
    @InjectModel(LookupBotToken.name)
    private readonly botTokenModel: Model<LookupBotTokenDocument>,
    private readonly tokenCrypto: TokenCryptoService,
    private readonly botClient: DiscordBotClient,
  ) {}

  async getSavedBot(ownerUserId: Types.ObjectId): Promise<SavedBotResponse> {
    const doc = await this.botTokenModel.findOne({ ownerUserId }).exec();
    if (!doc) return { bot: null };
    return {
      bot: {
        id: doc.botId,
        username: doc.username,
        avatarUrl: doc.avatarUrl,
        savedAt: doc.savedAt.toISOString(),
      },
    };
  }

  async save(
    ownerUserId: Types.ObjectId,
    botToken: string,
    now: Date = new Date(),
  ): Promise<SavedBotResponse> {
    const bot = await this.verify(botToken);
    await this.botTokenModel
      .updateOne(
        { ownerUserId },
        {
          $set: {
            botId: bot.id,
            username: bot.username,
            avatarUrl: bot.avatarUrl,
            encryptedToken: this.tokenCrypto.encrypt(botToken),
            savedAt: now,
          },
        },
        { upsert: true },
      )
      .exec();
    return {
      bot: {
        id: bot.id,
        username: bot.username,
        avatarUrl: bot.avatarUrl,
        savedAt: now.toISOString(),
      },
    };
  }

  async remove(ownerUserId: Types.ObjectId): Promise<SavedBotResponse> {
    await this.botTokenModel.deleteOne({ ownerUserId }).exec();
    return { bot: null };
  }

  async resolveToken(ownerUserId: Types.ObjectId): Promise<string> {
    const doc = await this.botTokenModel.findOne({ ownerUserId }).exec();
    if (!doc) throw new NotFoundException('Save a bot token to use Basic lookup.');
    try {
      return this.tokenCrypto.decrypt(doc.encryptedToken);
    } catch {
      throw new ConflictException('Your saved bot token can no longer be read. Save it again.');
    }
  }

  private async verify(botToken: string): Promise<LookupUser> {
    const result = await this.botClient.fetchUserWithToken('@me', botToken);
    if (result.status === 'unauthorized') {
      throw new BadRequestException(
        'Discord rejected this bot token. Copy a fresh one from the Bot tab in the Developer Portal. Account tokens do not work here.',
      );
    }
    if (result.status === 'rate_limited') {
      throw new HttpException(
        `Discord is rate limiting this bot. Try again in ${Math.ceil(result.retryAfter)} seconds.`,
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }
    if (result.status !== 'ok') {
      throw new BadGatewayException("Couldn't reach Discord. Try again.");
    }
    const parsed = DiscordLookupUserPayloadSchema.safeParse(result.payload);
    if (!parsed.success) throw new BadGatewayException('Discord returned an unexpected bot.');
    if (!parsed.data.bot) throw new BadRequestException('That token does not belong to a bot.');
    return toLookupUser(parsed.data);
  }
}
