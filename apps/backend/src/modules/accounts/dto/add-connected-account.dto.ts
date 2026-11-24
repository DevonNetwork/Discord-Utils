import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import type { DiscordAccountProfile } from '@discord-utils/shared';
import { IsNotEmpty, IsObject, IsOptional, IsString, MaxLength, MinLength } from 'class-validator';

export class AddConnectedAccountDto {
  @ApiProperty({
    description:
      'User-supplied Discord account token used strictly to query personal account data such as available Discord Quests. Encrypted at rest and only handed back to its owner in browser memory for Local Mode.',
    writeOnly: true,
  })
  @IsString()
  @IsNotEmpty()
  @MinLength(20)
  @MaxLength(512)
  token!: string;

  @ApiPropertyOptional({
    description:
      'Optional Discord user profile already verified directly from the user browser in Local Mode so the backend does not contact Discord from the server IP.',
  })
  @IsOptional()
  @IsObject()
  verifiedProfile?: DiscordAccountProfile;
}
