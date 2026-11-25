import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Types, type HydratedDocument } from 'mongoose';

export type AccountQuestCompletionDocument = HydratedDocument<AccountQuestCompletion>;

@Schema({
  collection: 'account_quest_completions',
  timestamps: true,
  versionKey: false,
})
export class AccountQuestCompletion {
  @Prop({ type: Types.ObjectId, ref: 'User', required: true, index: true })
  ownerUserId!: Types.ObjectId;

  @Prop({ type: Types.ObjectId, ref: 'ConnectedAccount', required: true, index: true })
  connectedAccountId!: Types.ObjectId;

  @Prop({ type: String, required: true })
  questId!: string;

  @Prop({ type: Date, required: true })
  completedAt!: Date;
}

export const AccountQuestCompletionSchema = SchemaFactory.createForClass(AccountQuestCompletion);

AccountQuestCompletionSchema.index({ connectedAccountId: 1, questId: 1 }, { unique: true });
AccountQuestCompletionSchema.index({ ownerUserId: 1, connectedAccountId: 1 });
