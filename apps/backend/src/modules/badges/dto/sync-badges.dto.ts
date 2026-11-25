import { ApiProperty } from '@nestjs/swagger';
import { ArrayMaxSize, IsArray, IsString, MinLength } from 'class-validator';

export class SyncBadgesDto {
  @ApiProperty({
    description: 'Completed Discord quest IDs discovered for this connected account.',
    type: [String],
    maxItems: 500,
  })
  @IsArray()
  @ArrayMaxSize(500)
  @IsString({ each: true })
  @MinLength(1, { each: true })
  questIds!: string[];
}
