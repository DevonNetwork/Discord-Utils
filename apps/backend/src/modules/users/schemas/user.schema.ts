import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import type { AppLanguage } from '@discord-utils/shared';
import type { HydratedDocument } from 'mongoose';

@Schema({
  collection: 'users',
  timestamps: true,
})
export class User {
  @Prop({ type: String, required: true, unique: true })
  discordId: string;

  @Prop({ type: String, required: true })
  username: string;

  @Prop({ type: String, default: null })
  globalName: string | null;

  @Prop({ type: String, required: true })
  displayName: string;

  @Prop({ type: String, default: null })
  discriminator: string | null;

  @Prop({ type: String, default: null })
  avatar: string | null;

  @Prop({ type: String, required: true })
  avatarUrl: string;

  @Prop({ type: String, default: null })
  banner: string | null;

  @Prop({ type: Number, default: null })
  accentColor: number | null;

  @Prop({ type: String, default: null })
  email: string | null;

  @Prop({ type: Boolean, default: null })
  verified: boolean | null;

  @Prop({ type: String, default: null })
  locale: string | null;

  @Prop({ type: String, default: null })
  preferredLanguage: AppLanguage | null;

  @Prop({ type: Number, default: null })
  flags: number | null;

  @Prop({ type: Number, default: null })
  publicFlags: number | null;

  @Prop({ type: Number, default: null })
  premiumType: number | null;

  @Prop({ type: Date, required: true })
  firstLoginAt: Date;

  @Prop({ type: Date, required: true })
  lastLoginAt: Date;

  @Prop({ type: Date, required: true })
  lastActiveAt: Date;

  @Prop({ type: Date, default: null })
  profileSyncedAt: Date | null;

  createdAt?: Date;
  updatedAt?: Date;
}

export type UserDocument = HydratedDocument<User>;
export const UserSchema = SchemaFactory.createForClass(User);
