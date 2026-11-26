import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { buildDiscordAvatarUrl, type AppLanguage } from '@discord-utils/shared';
import type { Model, Types } from 'mongoose';
import { User, type UserDocument } from './schemas/user.schema';

export interface UpsertDiscordUserInput {
  discordId: string;
  username: string;
  globalName: string | null;
  discriminator: string | null;
  avatar: string | null;
  banner: string | null;
  accentColor: number | null;
  email: string | null;
  verified: boolean | null;
  locale: string | null;
  flags: number | null;
  publicFlags: number | null;
  premiumType: number | null;
}

@Injectable()
export class UsersService {
  constructor(
    @InjectModel(User.name)
    private readonly userModel: Model<UserDocument>,
  ) {}

  async upsertFromDiscord(
    input: UpsertDiscordUserInput,
    now: Date = new Date(),
  ): Promise<UserDocument> {
    const profileFields = this.buildDiscordProfileFields(input);

    return this.userModel
      .findOneAndUpdate(
        { discordId: input.discordId },
        {
          $set: {
            ...profileFields,
            lastLoginAt: now,
            lastActiveAt: now,
            profileSyncedAt: now,
          },
          $setOnInsert: {
            discordId: input.discordId,
            firstLoginAt: now,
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

  async syncFromDiscord(
    input: UpsertDiscordUserInput,
    now: Date = new Date(),
  ): Promise<UserDocument | null> {
    const profileFields = this.buildDiscordProfileFields(input);

    return this.userModel
      .findOneAndUpdate(
        { discordId: input.discordId },
        {
          $set: {
            ...profileFields,
            lastActiveAt: now,
            profileSyncedAt: now,
          },
        },
        {
          returnDocument: 'after',
        },
      )
      .exec();
  }

  async findById(userId: string | Types.ObjectId): Promise<UserDocument | null> {
    return this.userModel.findById(userId).exec();
  }

  async findByDiscordId(discordId: string): Promise<UserDocument | null> {
    return this.userModel.findOne({ discordId }).exec();
  }

  async touchLastActive(userId: string | Types.ObjectId, now: Date = new Date()): Promise<void> {
    await this.userModel.updateOne({ _id: userId }, { $set: { lastActiveAt: now } }).exec();
  }

  async updatePreferredLanguage(
    userId: string | Types.ObjectId,
    preferredLanguage: AppLanguage,
    now: Date = new Date(),
  ): Promise<UserDocument | null> {
    return this.userModel
      .findByIdAndUpdate(
        userId,
        {
          $set: {
            preferredLanguage,
            lastActiveAt: now,
          },
        },
        {
          returnDocument: 'after',
        },
      )
      .exec();
  }

  private buildDiscordProfileFields(input: UpsertDiscordUserInput) {
    const trimmedGlobalName = input.globalName?.trim() || null;
    const displayName = trimmedGlobalName ?? input.username;
    const avatarUrl = buildDiscordAvatarUrl(input.discordId, input.avatar, input.discriminator);

    return {
      username: input.username,
      globalName: trimmedGlobalName,
      displayName,
      discriminator: input.discriminator,
      avatar: input.avatar,
      avatarUrl,
      banner: input.banner,
      accentColor: input.accentColor,
      email: input.email,
      verified: input.verified,
      locale: input.locale,
      flags: input.flags,
      publicFlags: input.publicFlags,
      premiumType: input.premiumType,
    };
  }
}
