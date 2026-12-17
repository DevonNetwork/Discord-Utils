import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Types, type HydratedDocument } from 'mongoose';

export type LookupBotTokenDocument = HydratedDocument<LookupBotToken>;

@Schema({
  collection: 'lookup_bot_tokens',
  timestamps: true,
  versionKey: false,
})
export class LookupBotToken {
  @Prop({ type: Types.ObjectId, ref: 'User', required: true, unique: true })
  ownerUserId!: Types.ObjectId;

  @Prop({ type: String, required: true })
  botId!: string;

  @Prop({ type: String, required: true })
  username!: string;

  @Prop({ type: String, required: true })
  avatarUrl!: string;

  /**
   * AES-256-GCM encrypted bot token (never logged or returned).
   */
  @Prop({ type: String, required: true })
  encryptedToken!: string;

  @Prop({ type: Date, required: true })
  savedAt!: Date;
}

export const LookupBotTokenSchema = SchemaFactory.createForClass(LookupBotToken);
