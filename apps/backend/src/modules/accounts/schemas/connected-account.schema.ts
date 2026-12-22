import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Types, type HydratedDocument } from 'mongoose';

export type ConnectedAccountDocument = HydratedDocument<ConnectedAccount>;

@Schema({
  collection: 'connected_accounts',
  timestamps: true,
  versionKey: false,
})
export class ConnectedAccount {
  @Prop({ type: Types.ObjectId, ref: 'User', required: true, index: true })
  ownerUserId!: Types.ObjectId;

  @Prop({ type: String, required: true })
  discordId!: string;

  @Prop({ type: String, required: true })
  username!: string;

  @Prop({ type: String, default: null })
  globalName!: string | null;

  @Prop({ type: String, required: true })
  displayName!: string;

  @Prop({ type: String, default: null })
  avatar!: string | null;

  @Prop({ type: String, required: true })
  avatarUrl!: string;

  @Prop({ type: String, default: null })
  banner!: string | null;

  @Prop({ type: Number, default: null })
  accentColor!: number | null;

  /**
   * AES-256-GCM encrypted user-supplied Discord token (never logged or returned).
   */
  @Prop({ type: String, required: true })
  encryptedToken!: string;

  /**
   * Base64-encoded browser client context used to mint this token. When present,
   * backend Discord calls use the matching browser web fingerprint instead of a
   * desktop fingerprint so Discord does not revoke a browser-minted token.
   */
  @Prop({ type: String, default: null })
  browserContext!: string | null;

  @Prop({ type: Boolean, default: true, index: true })
  isActive!: boolean;

  @Prop({ type: Date, required: true })
  addedAt!: Date;

  @Prop({ type: Date, default: null })
  lastUsedAt!: Date | null;
}

export const ConnectedAccountSchema = SchemaFactory.createForClass(ConnectedAccount);

ConnectedAccountSchema.index({ ownerUserId: 1, discordId: 1 }, { unique: true });
ConnectedAccountSchema.index({ ownerUserId: 1, isActive: 1 });
