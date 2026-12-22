import { ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsBoolean,
  IsInt,
  IsOptional,
  IsString,
  IsUUID,
  Max,
  MaxLength,
  Min,
} from 'class-validator';

export class QuestHeartbeatProxyDto {
  @ApiPropertyOptional({
    description: 'Optional connected account ID to send the quest heartbeat for.',
  })
  @IsOptional()
  @IsString()
  @MaxLength(64)
  accountId?: string;

  @ApiPropertyOptional({
    description: 'Discord application snowflake ID for the play quest.',
  })
  @IsOptional()
  @IsString()
  applicationId?: string;

  @ApiPropertyOptional({
    description: 'Optional quest application name used as a fallback executable slug.',
  })
  @IsOptional()
  @IsString()
  @MaxLength(200)
  applicationName?: string;

  @ApiPropertyOptional({
    description:
      'Optional executable path resolved locally by the user browser to avoid an extra backend Discord API call.',
  })
  @IsOptional()
  @IsString()
  @MaxLength(260)
  executablePath?: string;

  @ApiPropertyOptional({
    description: 'Optional browser locale forwarded to keep X-Discord-Locale consistent.',
  })
  @IsOptional()
  @IsString()
  @MaxLength(35)
  locale?: string;

  @ApiPropertyOptional({
    description: 'Optional browser IANA timezone forwarded to keep X-Discord-Timezone consistent.',
  })
  @IsOptional()
  @IsString()
  @MaxLength(64)
  timezone?: string;

  @ApiPropertyOptional({
    description:
      'Optional browser session UUID forwarded so client_launch_id and client_heartbeat_session_id match Local Mode.',
  })
  @IsOptional()
  @IsUUID()
  clientSessionId?: string;

  @ApiPropertyOptional({
    description:
      'Optional Discord client build number forwarded from Local Mode so X-Super-Properties matches browser-direct requests.',
  })
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(10_000_000)
  clientBuildNumber?: number;

  @ApiPropertyOptional({
    description: 'Browser family forwarded from Local Mode to match browser-direct requests.',
  })
  @IsOptional()
  @IsString()
  @MaxLength(32)
  browser?: string;

  @ApiPropertyOptional({
    description: 'Browser version forwarded from Local Mode to match browser-direct requests.',
  })
  @IsOptional()
  @IsString()
  @MaxLength(64)
  browserVersion?: string;

  @ApiPropertyOptional({
    description: 'Browser User-Agent forwarded from Local Mode to match browser-direct requests.',
  })
  @IsOptional()
  @IsString()
  @MaxLength(512)
  browserUserAgent?: string;

  @ApiPropertyOptional({
    description: 'Browser operating system forwarded from Local Mode.',
  })
  @IsOptional()
  @IsString()
  @MaxLength(32)
  os?: string;

  @ApiPropertyOptional({
    description: 'Browser operating system version forwarded from Local Mode.',
  })
  @IsOptional()
  @IsString()
  @MaxLength(32)
  osVersion?: string;

  @ApiPropertyOptional({
    description: 'Whether this heartbeat closes the active play session.',
  })
  @IsOptional()
  @IsBoolean()
  terminal?: boolean;
}
