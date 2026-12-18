import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import type {
  CustomRpcActivityType,
  CustomRpcStatus,
  CustomRpcTimestampMode,
} from '@discord-utils/shared';
import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsIn,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
  ValidateNested,
} from 'class-validator';

export class CustomRpcButtonDto {
  @ApiProperty({ description: 'Button label (max 32 characters).', maxLength: 32 })
  @IsString()
  @IsNotEmpty()
  @MaxLength(32)
  label!: string;

  @ApiProperty({ description: 'Button target URL (http:// or https://).', maxLength: 512 })
  @IsString()
  @IsNotEmpty()
  @MaxLength(512)
  url!: string;
}

export class UpsertCustomRpcDto {
  @ApiPropertyOptional({
    description: 'Optional Discord Application Snowflake ID for assets and buttons.',
    nullable: true,
  })
  @IsOptional()
  @IsString()
  @MaxLength(32)
  applicationId?: string | null;

  @ApiPropertyOptional({
    description: 'Activity type: 0 Playing, 1 Streaming, 2 Listening, 3 Watching, 5 Competing.',
    enum: [0, 1, 2, 3, 5],
    default: 0,
  })
  @IsOptional()
  @IsInt()
  @IsIn([0, 1, 2, 3, 5])
  type?: CustomRpcActivityType;

  @ApiProperty({
    description: 'Displayed activity/game name (max 128 characters).',
    maxLength: 128,
  })
  @IsString()
  @IsNotEmpty()
  @MaxLength(128)
  appName!: string;

  @ApiPropertyOptional({
    description: 'First line of presence details.',
    nullable: true,
    maxLength: 128,
  })
  @IsOptional()
  @IsString()
  @MaxLength(128)
  details?: string | null;

  @ApiPropertyOptional({
    description: 'Second line of presence state.',
    nullable: true,
    maxLength: 128,
  })
  @IsOptional()
  @IsString()
  @MaxLength(128)
  state?: string | null;

  @ApiPropertyOptional({
    description: 'Stream URL (required when type is 1 / Streaming).',
    nullable: true,
    maxLength: 512,
  })
  @IsOptional()
  @IsString()
  @MaxLength(512)
  streamUrl?: string | null;

  @ApiPropertyOptional({
    description: 'Timestamp mode: none, now, time, or custom.',
    enum: ['none', 'now', 'time', 'custom'],
    default: 'none',
  })
  @IsOptional()
  @IsIn(['none', 'now', 'time', 'custom'])
  timestampMode?: CustomRpcTimestampMode;

  @ApiPropertyOptional({
    description: 'Custom start timestamp in Unix epoch milliseconds.',
    nullable: true,
  })
  @IsOptional()
  @IsInt()
  @Min(0)
  startTime?: number | null;

  @ApiPropertyOptional({
    description: 'Custom end timestamp in Unix epoch milliseconds.',
    nullable: true,
  })
  @IsOptional()
  @IsInt()
  @Min(0)
  endTime?: number | null;

  @ApiPropertyOptional({
    description: 'Large image URL, mp:external/... key, or Discord asset key.',
    nullable: true,
    maxLength: 512,
  })
  @IsOptional()
  @IsString()
  @MaxLength(512)
  imageBig?: string | null;

  @ApiPropertyOptional({
    description: 'Large image hover tooltip.',
    nullable: true,
    maxLength: 128,
  })
  @IsOptional()
  @IsString()
  @MaxLength(128)
  imageBigTooltip?: string | null;

  @ApiPropertyOptional({
    description: 'Small image URL, mp:external/... key, or Discord asset key.',
    nullable: true,
    maxLength: 512,
  })
  @IsOptional()
  @IsString()
  @MaxLength(512)
  imageSmall?: string | null;

  @ApiPropertyOptional({
    description: 'Small image hover tooltip.',
    nullable: true,
    maxLength: 128,
  })
  @IsOptional()
  @IsString()
  @MaxLength(128)
  imageSmallTooltip?: string | null;

  @ApiPropertyOptional({
    description: 'Up to 2 clickable Rich Presence buttons.',
    type: [CustomRpcButtonDto],
    maxItems: 2,
  })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(2)
  @ValidateNested({ each: true })
  @Type(() => CustomRpcButtonDto)
  buttons?: CustomRpcButtonDto[];

  @ApiPropertyOptional({ description: 'Current party size (>= 1).', nullable: true })
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(999_999)
  partySize?: number | null;

  @ApiPropertyOptional({ description: 'Maximum party size (>= partySize).', nullable: true })
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(999_999)
  partyMax?: number | null;

  @ApiPropertyOptional({
    description: 'Online status to display while Custom RPC is active.',
    enum: ['online', 'idle', 'dnd', 'invisible'],
    default: 'online',
  })
  @IsOptional()
  @IsIn(['online', 'idle', 'dnd', 'invisible'])
  status?: CustomRpcStatus;
}

export class StartCustomRpcDto {
  @ApiPropertyOptional({
    description: 'Optional Discord Application Snowflake ID for assets and buttons.',
    nullable: true,
  })
  @IsOptional()
  @IsString()
  @MaxLength(32)
  applicationId?: string | null;

  @ApiPropertyOptional({
    description: 'Activity type: 0 Playing, 1 Streaming, 2 Listening, 3 Watching, 5 Competing.',
    enum: [0, 1, 2, 3, 5],
  })
  @IsOptional()
  @IsInt()
  @IsIn([0, 1, 2, 3, 5])
  type?: CustomRpcActivityType;

  @ApiPropertyOptional({
    description: 'Displayed activity/game name (max 128 characters).',
    maxLength: 128,
  })
  @IsOptional()
  @IsString()
  @IsNotEmpty()
  @MaxLength(128)
  appName?: string;

  @ApiPropertyOptional({
    description: 'First line of presence details.',
    nullable: true,
    maxLength: 128,
  })
  @IsOptional()
  @IsString()
  @MaxLength(128)
  details?: string | null;

  @ApiPropertyOptional({
    description: 'Second line of presence state.',
    nullable: true,
    maxLength: 128,
  })
  @IsOptional()
  @IsString()
  @MaxLength(128)
  state?: string | null;

  @ApiPropertyOptional({
    description: 'Stream URL (required when type is 1 / Streaming).',
    nullable: true,
    maxLength: 512,
  })
  @IsOptional()
  @IsString()
  @MaxLength(512)
  streamUrl?: string | null;

  @ApiPropertyOptional({
    description: 'Timestamp mode: none, now, time, or custom.',
    enum: ['none', 'now', 'time', 'custom'],
  })
  @IsOptional()
  @IsIn(['none', 'now', 'time', 'custom'])
  timestampMode?: CustomRpcTimestampMode;

  @ApiPropertyOptional({
    description: 'Custom start timestamp in Unix epoch milliseconds.',
    nullable: true,
  })
  @IsOptional()
  @IsInt()
  @Min(0)
  startTime?: number | null;

  @ApiPropertyOptional({
    description: 'Custom end timestamp in Unix epoch milliseconds.',
    nullable: true,
  })
  @IsOptional()
  @IsInt()
  @Min(0)
  endTime?: number | null;

  @ApiPropertyOptional({
    description: 'Large image URL, mp:external/... key, or Discord asset key.',
    nullable: true,
    maxLength: 512,
  })
  @IsOptional()
  @IsString()
  @MaxLength(512)
  imageBig?: string | null;

  @ApiPropertyOptional({
    description: 'Large image hover tooltip.',
    nullable: true,
    maxLength: 128,
  })
  @IsOptional()
  @IsString()
  @MaxLength(128)
  imageBigTooltip?: string | null;

  @ApiPropertyOptional({
    description: 'Small image URL, mp:external/... key, or Discord asset key.',
    nullable: true,
    maxLength: 512,
  })
  @IsOptional()
  @IsString()
  @MaxLength(512)
  imageSmall?: string | null;

  @ApiPropertyOptional({
    description: 'Small image hover tooltip.',
    nullable: true,
    maxLength: 128,
  })
  @IsOptional()
  @IsString()
  @MaxLength(128)
  imageSmallTooltip?: string | null;

  @ApiPropertyOptional({
    description: 'Up to 2 clickable Rich Presence buttons.',
    type: [CustomRpcButtonDto],
    maxItems: 2,
  })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(2)
  @ValidateNested({ each: true })
  @Type(() => CustomRpcButtonDto)
  buttons?: CustomRpcButtonDto[];

  @ApiPropertyOptional({ description: 'Current party size (>= 1).', nullable: true })
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(999_999)
  partySize?: number | null;

  @ApiPropertyOptional({ description: 'Maximum party size (>= partySize).', nullable: true })
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(999_999)
  partyMax?: number | null;

  @ApiPropertyOptional({
    description: 'Online status to display while Custom RPC is active.',
    enum: ['online', 'idle', 'dnd', 'invisible'],
  })
  @IsOptional()
  @IsIn(['online', 'idle', 'dnd', 'invisible'])
  status?: CustomRpcStatus;
}
