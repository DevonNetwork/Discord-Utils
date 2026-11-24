import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsNotEmpty, IsNumber, IsOptional, IsString, MaxLength, Min } from 'class-validator';

export class CompleteAchievementProxyDto {
  @ApiProperty({
    description: 'Discord application snowflake ID for the activity quest.',
  })
  @IsString()
  @IsNotEmpty()
  applicationId!: string;

  @ApiProperty({
    description:
      'Short-lived application OAuth authorization code obtained directly in Local Mode.',
    writeOnly: true,
  })
  @IsString()
  @IsNotEmpty()
  authCode!: string;

  @ApiProperty({
    description: 'Target achievement progress value to report to the activity proxy.',
  })
  @IsNumber()
  @Min(0)
  progress!: number;

  @ApiPropertyOptional({
    description: 'Optional stateless Discord activity proxy ticket.',
    writeOnly: true,
  })
  @IsOptional()
  @IsString()
  @MaxLength(2048)
  proxyTicket?: string;
}
