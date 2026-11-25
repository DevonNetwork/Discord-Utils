import { ApiProperty } from '@nestjs/swagger';
import { MAX_SYNC_BADGE_QUEST_IDS } from '@discord-utils/shared';
import { ArrayMaxSize, IsArray, IsString, Matches } from 'class-validator';

export class SyncBadgesDto {
  @ApiProperty({
    description: 'Completed Discord quest Snowflake IDs discovered for this connected account.',
    type: [String],
    maxItems: MAX_SYNC_BADGE_QUEST_IDS,
  })
  @IsArray()
  @ArrayMaxSize(MAX_SYNC_BADGE_QUEST_IDS)
  @IsString({ each: true })
  @Matches(/^\s*\d{17,20}\s*$/, {
    each: true,
    message: 'Each quest ID must be a valid Discord Snowflake ID.',
  })
  questIds!: string[];
}
