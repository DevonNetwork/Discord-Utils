import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Types, type HydratedDocument } from 'mongoose';

export type UserBadgeUnlockDocument = HydratedDocument<UserBadgeUnlock>;

@Schema({
  collection: 'user_badge_unlocks',
  timestamps: true,
  versionKey: false,
})
export class UserBadgeUnlock {
  @Prop({ type: Types.ObjectId, ref: 'User', required: true, index: true })
  ownerUserId!: Types.ObjectId;

  @Prop({ type: Types.ObjectId, ref: 'ConnectedAccount', required: true, index: true })
  connectedAccountId!: Types.ObjectId;

  @Prop({ type: String, required: true })
  badgeId!: string;

  @Prop({ type: String, required: true, enum: ['level', 'nitro', 'boost'] })
  category!: 'level' | 'nitro' | 'boost';

  @Prop({ type: String, required: true, enum: ['quest_milestone', 'sync'] })
  source!: 'quest_milestone' | 'sync';

  @Prop({ type: Date, required: true })
  unlockedAt!: Date;
}

export const UserBadgeUnlockSchema = SchemaFactory.createForClass(UserBadgeUnlock);

UserBadgeUnlockSchema.index({ connectedAccountId: 1, badgeId: 1 }, { unique: true });
UserBadgeUnlockSchema.index({ ownerUserId: 1, connectedAccountId: 1 });
