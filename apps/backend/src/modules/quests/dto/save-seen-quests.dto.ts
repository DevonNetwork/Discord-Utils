import { ApiProperty } from '@nestjs/swagger';
import { MAX_SEEN_QUEST_IDS } from '@discord-utils/shared';
import { ArrayMaxSize, IsArray, IsString, Matches } from 'class-validator';

export class SaveSeenQuestsDto {
  @ApiProperty({
    description: 'Quest Snowflake IDs the owner has now seen for this connected account.',
    type: [String],
    maxItems: MAX_SEEN_QUEST_IDS,
  })
  @IsArray()
  @ArrayMaxSize(MAX_SEEN_QUEST_IDS)
  @IsString({ each: true })
  @Matches(/^\s*\d{17,20}\s*$/, {
    each: true,
    message: 'Each quest ID must be a valid Discord Snowflake ID.',
  })
  questIds!: string[];
}
