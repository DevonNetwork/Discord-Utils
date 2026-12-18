import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import type {
  CustomRpcActivityType,
  CustomRpcButton,
  CustomRpcStatus,
  CustomRpcTimestampMode,
} from '@discord-utils/shared';
import { Types, type HydratedDocument } from 'mongoose';

export type CustomRpcConfigDocument = HydratedDocument<CustomRpcConfigEntity>;

@Schema({ _id: false })
export class CustomRpcButtonSubdoc {
  @Prop({ type: String, required: true, maxlength: 32 })
  label!: string;

  @Prop({ type: String, required: true, maxlength: 512 })
  url!: string;
}

@Schema({
  collection: 'custom_rpc_configs',
  timestamps: true,
  versionKey: false,
})
export class CustomRpcConfigEntity {
  @Prop({ type: Types.ObjectId, ref: 'User', required: true, index: true })
  ownerUserId!: Types.ObjectId;

  @Prop({ type: Types.ObjectId, ref: 'ConnectedAccount', required: true })
  connectedAccountId!: Types.ObjectId;

  @Prop({ type: Boolean, required: true, default: false })
  enabled!: boolean;

  @Prop({ type: String, default: null })
  applicationId!: string | null;

  @Prop({ type: Number, required: true, enum: [0, 1, 2, 3, 5], default: 0 })
  type!: CustomRpcActivityType;

  @Prop({ type: String, required: true, maxlength: 128 })
  appName!: string;

  @Prop({ type: String, default: null, maxlength: 128 })
  details!: string | null;

  @Prop({ type: String, default: null, maxlength: 128 })
  state!: string | null;

  @Prop({ type: String, default: null, maxlength: 512 })
  streamUrl!: string | null;

  @Prop({ type: String, required: true, enum: ['none', 'now', 'time', 'custom'], default: 'none' })
  timestampMode!: CustomRpcTimestampMode;

  @Prop({ type: Number, default: null })
  startTime!: number | null;

  @Prop({ type: Number, default: null })
  endTime!: number | null;

  @Prop({ type: String, default: null, maxlength: 512 })
  imageBig!: string | null;

  @Prop({ type: String, default: null, maxlength: 128 })
  imageBigTooltip!: string | null;

  @Prop({ type: String, default: null, maxlength: 512 })
  imageSmall!: string | null;

  @Prop({ type: String, default: null, maxlength: 128 })
  imageSmallTooltip!: string | null;

  @Prop({ type: [CustomRpcButtonSubdoc], default: [] })
  buttons!: CustomRpcButton[];

  @Prop({ type: Number, default: null })
  partySize!: number | null;

  @Prop({ type: Number, default: null })
  partyMax!: number | null;

  @Prop({
    type: String,
    required: true,
    enum: ['online', 'idle', 'dnd', 'invisible'],
    default: 'online',
  })
  status!: CustomRpcStatus;

  createdAt?: Date;
  updatedAt?: Date;
}

export const CustomRpcConfigSchema = SchemaFactory.createForClass(CustomRpcConfigEntity);

CustomRpcConfigSchema.index({ ownerUserId: 1, connectedAccountId: 1 }, { unique: true });
