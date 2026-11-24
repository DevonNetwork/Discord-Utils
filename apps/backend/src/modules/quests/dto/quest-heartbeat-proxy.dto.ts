import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsBoolean, IsOptional, IsString, MaxLength } from 'class-validator';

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
    description: 'Whether this heartbeat closes the active play session.',
  })
  @IsOptional()
  @IsBoolean()
  terminal?: boolean;
}
