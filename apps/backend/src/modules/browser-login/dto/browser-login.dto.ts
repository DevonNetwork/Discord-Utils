import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsIn,
  IsInt,
  IsNumber,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
  MinLength,
} from 'class-validator';
import {
  BROWSER_LOGIN_ALLOWED_KEYS,
  BROWSER_LOGIN_VIEWPORT_HEIGHT,
  BROWSER_LOGIN_VIEWPORT_WIDTH,
} from '@discord-utils/shared';

export class StartBrowserLoginDto {
  @ApiProperty({
    description: 'Discord account email address or phone number. Never stored or logged.',
    example: 'user@example.com',
  })
  @IsString()
  @MinLength(1)
  @MaxLength(320)
  email!: string;

  @ApiProperty({
    description: 'Discord account password. Never stored or logged.',
    example: '••••••••••••',
  })
  @IsString()
  @MinLength(1)
  @MaxLength(512)
  password!: string;
}

export class BrowserLoginInputDto {
  @ApiProperty({
    enum: ['click', 'move', 'down', 'up', 'drag', 'wheel', 'type', 'key'],
    description: 'Interactive input event dispatched to the ephemeral Discord login viewport.',
  })
  @IsIn(['click', 'move', 'down', 'up', 'drag', 'wheel', 'type', 'key'])
  type!: 'click' | 'move' | 'down' | 'up' | 'drag' | 'wheel' | 'type' | 'key';

  @ApiPropertyOptional({ minimum: 0, maximum: BROWSER_LOGIN_VIEWPORT_WIDTH })
  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(BROWSER_LOGIN_VIEWPORT_WIDTH)
  x?: number;

  @ApiPropertyOptional({ minimum: 0, maximum: BROWSER_LOGIN_VIEWPORT_HEIGHT })
  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(BROWSER_LOGIN_VIEWPORT_HEIGHT)
  y?: number;

  @ApiPropertyOptional({ minimum: 0, maximum: BROWSER_LOGIN_VIEWPORT_WIDTH })
  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(BROWSER_LOGIN_VIEWPORT_WIDTH)
  fromX?: number;

  @ApiPropertyOptional({ minimum: 0, maximum: BROWSER_LOGIN_VIEWPORT_HEIGHT })
  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(BROWSER_LOGIN_VIEWPORT_HEIGHT)
  fromY?: number;

  @ApiPropertyOptional({ minimum: 0, maximum: BROWSER_LOGIN_VIEWPORT_WIDTH })
  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(BROWSER_LOGIN_VIEWPORT_WIDTH)
  toX?: number;

  @ApiPropertyOptional({ minimum: 0, maximum: BROWSER_LOGIN_VIEWPORT_HEIGHT })
  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(BROWSER_LOGIN_VIEWPORT_HEIGHT)
  toY?: number;

  @ApiPropertyOptional({ enum: ['left', 'right', 'middle'] })
  @IsOptional()
  @IsIn(['left', 'right', 'middle'])
  button?: 'left' | 'right' | 'middle';

  @ApiPropertyOptional({ minimum: 1, maximum: 3 })
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(3)
  clickCount?: number;

  @ApiPropertyOptional({ minimum: -2000, maximum: 2000 })
  @IsOptional()
  @IsNumber()
  @Min(-2000)
  @Max(2000)
  deltaX?: number;

  @ApiPropertyOptional({ minimum: -2000, maximum: 2000 })
  @IsOptional()
  @IsNumber()
  @Min(-2000)
  @Max(2000)
  deltaY?: number;

  @ApiPropertyOptional({ maxLength: 256 })
  @IsOptional()
  @IsString()
  @MinLength(1)
  @MaxLength(256)
  text?: string;

  @ApiPropertyOptional({ enum: BROWSER_LOGIN_ALLOWED_KEYS })
  @IsOptional()
  @IsIn(BROWSER_LOGIN_ALLOWED_KEYS)
  key?: (typeof BROWSER_LOGIN_ALLOWED_KEYS)[number];
}
