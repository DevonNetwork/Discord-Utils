import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import type { Model, Types } from 'mongoose';
import { OAuth, type OAuthDocument } from './schemas/oauth.schema';
import { TokenCryptoService } from './token-crypto.service';

export interface UpsertDiscordOAuthInput {
  userId: Types.ObjectId;
  discordId: string;
  accessToken: string;
  refreshToken: string | null;
  tokenType: string;
  scopes: string[];
  expiresAt: Date;
}

export interface DecryptedDiscordOAuthTokens {
  accessToken: string;
  refreshToken: string | null;
  tokenType: string;
  scopes: string[];
  expiresAt: Date;
}

@Injectable()
export class OAuthService {
  constructor(
    @InjectModel(OAuth.name)
    private readonly oauthModel: Model<OAuthDocument>,
    private readonly tokenCrypto: TokenCryptoService,
  ) {}

  async upsertDiscordTokens(
    input: UpsertDiscordOAuthInput,
    now: Date = new Date(),
  ): Promise<OAuthDocument> {
    const encryptedAccessToken = this.tokenCrypto.encrypt(input.accessToken);
    const encryptedRefreshToken = input.refreshToken
      ? this.tokenCrypto.encrypt(input.refreshToken)
      : null;

    return this.oauthModel
      .findOneAndUpdate(
        { provider: 'discord', discordId: input.discordId },
        {
          $set: {
            userId: input.userId,
            accessToken: encryptedAccessToken,
            refreshToken: encryptedRefreshToken,
            tokenType: input.tokenType,
            scopes: input.scopes,
            expiresAt: input.expiresAt,
            lastRefreshedAt: now,
          },
          $setOnInsert: {
            provider: 'discord',
            discordId: input.discordId,
          },
        },
        {
          upsert: true,
          returnDocument: 'after',
          setDefaultsOnInsert: true,
        },
      )
      .exec();
  }

  async findByDiscordId(discordId: string): Promise<OAuthDocument | null> {
    return this.oauthModel.findOne({ provider: 'discord', discordId }).exec();
  }

  async findDecryptedDiscordTokens(discordId: string): Promise<DecryptedDiscordOAuthTokens | null> {
    const record = await this.findByDiscordId(discordId);
    if (!record) {
      return null;
    }

    return {
      accessToken: this.tokenCrypto.decrypt(record.accessToken),
      refreshToken: record.refreshToken ? this.tokenCrypto.decrypt(record.refreshToken) : null,
      tokenType: record.tokenType,
      scopes: record.scopes,
      expiresAt: record.expiresAt,
    };
  }
}
