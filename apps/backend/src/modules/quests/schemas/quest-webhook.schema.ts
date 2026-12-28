import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Types, type HydratedDocument } from 'mongoose';

export type QuestWebhookDocument = HydratedDocument<QuestWebhook>;

@Schema({
  collection: 'quest_webhooks',
  timestamps: true,
  versionKey: false,
})
export class QuestWebhook {
  @Prop({ type: Types.ObjectId, ref: 'User', required: true, index: true })
  ownerUserId!: Types.ObjectId;

  @Prop({ type: Types.ObjectId, ref: 'ConnectedAccount', required: true, index: true })
  connectedAccountId!: Types.ObjectId;

  /** AES-256-GCM payload from TokenCryptoService. Never returned to a client. */
  @Prop({ type: String, required: true })
  encryptedWebhookUrl!: string;

  @Prop({ type: Boolean, required: true, default: true })
  enabled!: boolean;

  /** Which mention the user picked for the message, if any. */
  @Prop({ type: String, required: true, default: 'none' })
  mentionType!: string;

  /** Snowflake of the mentioned user or role, when the type needs one. */
  @Prop({ type: String, default: null })
  mentionId!: string | null;

  /** Set when Discord rejects the webhook so Settings can explain why it stopped. */
  @Prop({ type: String, default: null })
  disabledReason!: string | null;
}

export const QuestWebhookSchema = SchemaFactory.createForClass(QuestWebhook);

QuestWebhookSchema.index({ ownerUserId: 1, connectedAccountId: 1 }, { unique: true });
QuestWebhookSchema.index({ enabled: 1 });
