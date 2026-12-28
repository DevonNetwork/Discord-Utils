import { Injectable, Logger } from '@nestjs/common';
import { averageColorFromPixels, darkenColorForDiscord } from '@discord-utils/shared';
import sharp from 'sharp';

const BANNER_FETCH_TIMEOUT_MS = 8_000;
const SAMPLE_EDGE = 8;

@Injectable()
export class QuestBannerColorService {
  private readonly logger = new Logger(QuestBannerColorService.name);

  async extractAccentColor(bannerUrl: string | null | undefined): Promise<number | null> {
    if (!bannerUrl) {
      return null;
    }

    try {
      const response = await fetch(bannerUrl, {
        signal: AbortSignal.timeout(BANNER_FETCH_TIMEOUT_MS),
      });
      if (!response.ok) {
        return null;
      }

      const buffer = Buffer.from(await response.arrayBuffer());
      const { data, info } = await sharp(buffer)
        .resize(SAMPLE_EDGE, SAMPLE_EDGE, { fit: 'inside' })
        .flatten({ background: '#000000' })
        .raw()
        .toBuffer({ resolveWithObject: true });

      const average = averageColorFromPixels(data, info.channels);
      return average === null ? null : darkenColorForDiscord(average);
    } catch (error: unknown) {
      const detail = error instanceof Error ? `${error.name}: ${error.message}` : String(error);
      this.logger.warn(`Could not read the quest banner colour: ${detail}`);
      return null;
    }
  }
}
