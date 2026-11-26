import { ApiProperty } from '@nestjs/swagger';
import { SUPPORTED_LANGUAGES, type AppLanguage } from '@discord-utils/shared';
import { IsIn } from 'class-validator';

export class UpdateLanguagePreferenceDto {
  @ApiProperty({
    enum: SUPPORTED_LANGUAGES,
    description: 'Preferred interface language for the signed-in user',
    example: 'ar',
  })
  @IsIn(SUPPORTED_LANGUAGES)
  language!: AppLanguage;
}
