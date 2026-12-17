import { ApiProperty } from '@nestjs/swagger';
import { BOT_TOKEN_PATTERN, type SaveBotTokenRequest } from '@discord-utils/shared';
import { IsString, Matches } from 'class-validator';

export class SaveBotTokenDto implements SaveBotTokenRequest {
  @ApiProperty({
    description:
      'Bot token supplied by its owner for Basic lookups. Encrypted at rest with AES-256-GCM. Never logged or returned.',
    writeOnly: true,
  })
  @IsString()
  @Matches(BOT_TOKEN_PATTERN, { message: 'Enter a valid Discord bot token.' })
  botToken!: string;
}
