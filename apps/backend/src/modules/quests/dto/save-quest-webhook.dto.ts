import { ApiPropertyOptional } from '@nestjs/swagger';
import { DISCORD_WEBHOOK_URL_PATTERN } from '@discord-utils/shared';
import { IsOptional, IsString, Matches, MaxLength } from 'class-validator';

export class SaveQuestWebhookDto {
  @ApiPropertyOptional({
    description:
      'Discord webhook URL for quest notifications, for example https://discord.com/api/webhooks/<id>/<token>.',
    maxLength: 300,
  })
  @IsOptional()
  @IsString()
  @MaxLength(300)
  @Matches(DISCORD_WEBHOOK_URL_PATTERN, { message: 'Enter a valid Discord webhook URL.' })
  webhookUrl?: string;

  @ApiPropertyOptional({
    description:
      'Mention to include with each notification: none, everyone, here, user or role. Validated by SaveQuestWebhookRequestSchema.',
    example: { type: 'none', id: null },
  })
  @IsOptional()
  mention?: { type?: string; id?: string | null };
}
