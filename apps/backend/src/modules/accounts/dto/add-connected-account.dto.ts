import { ApiProperty } from '@nestjs/swagger';
import { IsNotEmpty, IsString, MaxLength, MinLength } from 'class-validator';

export class AddConnectedAccountDto {
  @ApiProperty({
    description:
      'User-supplied Discord account token used strictly to query personal account data such as available Discord Quests. Encrypted at rest and never returned in responses.',
    writeOnly: true,
  })
  @IsString()
  @IsNotEmpty()
  @MinLength(20)
  @MaxLength(512)
  token!: string;
}
