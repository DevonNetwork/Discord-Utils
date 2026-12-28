import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Types, type HydratedDocument } from 'mongoose';

export type SeenQuestsDocument = HydratedDocument<SeenQuests>;

@Schema({
  collection: 'seen_quests',
  timestamps: true,
  versionKey: false,
})
export class SeenQuests {
  @Prop({ type: Types.ObjectId, ref: 'User', required: true, index: true })
  ownerUserId!: Types.ObjectId;

  @Prop({ type: Types.ObjectId, ref: 'ConnectedAccount', required: true, index: true })
  connectedAccountId!: Types.ObjectId;

  @Prop({ type: [String], required: true, default: [] })
  questIds!: string[];
}

export const SeenQuestsSchema = SchemaFactory.createForClass(SeenQuests);

SeenQuestsSchema.index({ ownerUserId: 1, connectedAccountId: 1 }, { unique: true });
