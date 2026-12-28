import { Injectable, Logger } from '@nestjs/common';
import type { QuestNotificationPayload } from '@discord-utils/shared';
import sharp from 'sharp';

export type DiscordWebhookDeliveryResult = 'sent' | 'gone' | 'rate_limited' | 'failed';

export interface DiscordWebhookFile {
  name: string;
  buffer: Buffer;
}

const WEBHOOK_TIMEOUT_MS = 10_000;
const MAX_RATE_LIMIT_RETRIES = 1;
const THUMBNAIL_SIZE = 512;
const THUMBNAIL_FETCH_TIMEOUT_MS = 8_000;

@Injectable()
export class DiscordWebhookClient {
  private readonly logger = new Logger(DiscordWebhookClient.name);

  async send(
    webhookUrl: string,
    payload: QuestNotificationPayload,
  ): Promise<DiscordWebhookDeliveryResult> {
    const prepared = await this.fitThumbnails(payload);
    const request = this.buildRequest(prepared);

    for (let attempt = 0; attempt <= MAX_RATE_LIMIT_RETRIES; attempt += 1) {
      let response: Response;
      try {
        response = await fetch(this.withComponents(webhookUrl), {
          method: 'POST',
          headers: request.headers,
          body: request.body,
          signal: AbortSignal.timeout(WEBHOOK_TIMEOUT_MS),
        });
      } catch (error: unknown) {
        const detail = error instanceof Error ? `${error.name}: ${error.message}` : String(error);
        this.logger.warn(`Discord webhook request failed: ${detail}`);
        return 'failed';
      }

      if (response.status === 204 || response.status === 200) {
        return 'sent';
      }

      if (response.status === 404 || response.status === 401 || response.status === 403) {
        return 'gone';
      }

      if (response.status === 429) {
        if (attempt === MAX_RATE_LIMIT_RETRIES) {
          return 'rate_limited';
        }

        await this.sleep(this.parseRetryAfter(response.headers.get('retry-after')));
        continue;
      }

      this.logger.warn(`Discord webhook returned status ${response.status}`);
      return 'failed';
    }

    return 'rate_limited';
  }

  // A Section accessory is drawn square and crops anything wider, so every
  // thumbnail is fitted into a square canvas before sending.
  private async fitThumbnails(payload: QuestNotificationPayload): Promise<{
    payload: QuestNotificationPayload;
    files: DiscordWebhookFile[];
  }> {
    if (payload.components.length === 0) {
      return { payload, files: [] };
    }

    const next = JSON.parse(JSON.stringify(payload)) as QuestNotificationPayload;
    const files: DiscordWebhookFile[] = [];

    for (const container of next.components) {
      for (const component of container.components) {
        if (component.type !== 9 || !component.accessory) {
          continue;
        }

        const url = component.accessory.media.url;
        if (!/^https?:\/\//i.test(url)) {
          continue;
        }

        const name = `thumbnail-${files.length + 1}.png`;
        const padded = await this.squareContain(url);
        if (!padded) {
          continue;
        }

        files.push({ name, buffer: padded });
        component.accessory.media.url = `attachment://${name}`;
      }
    }

    return { payload: next, files };
  }

  private async squareContain(url: string): Promise<Buffer | null> {
    try {
      const response = await fetch(url, {
        signal: AbortSignal.timeout(THUMBNAIL_FETCH_TIMEOUT_MS),
      });
      if (!response.ok) {
        return null;
      }

      const buffer = Buffer.from(await response.arrayBuffer());
      return await sharp(buffer)
        .resize(THUMBNAIL_SIZE, THUMBNAIL_SIZE, {
          fit: 'contain',
          background: { r: 0, g: 0, b: 0, alpha: 0 },
        })
        .png()
        .toBuffer();
    } catch (error: unknown) {
      const detail = error instanceof Error ? `${error.name}: ${error.message}` : String(error);
      this.logger.warn(`Could not fit a quest thumbnail into a square: ${detail}`);
      return null;
    }
  }

  private buildRequest(prepared: {
    payload: QuestNotificationPayload;
    files: DiscordWebhookFile[];
  }): { body: string | FormData; headers?: Record<string, string> } {
    if (prepared.files.length === 0) {
      return {
        body: JSON.stringify(prepared.payload),
        headers: { 'Content-Type': 'application/json' },
      };
    }

    const form = new FormData();
    form.append(
      'payload_json',
      JSON.stringify({
        ...prepared.payload,
        attachments: prepared.files.map((file, index) => ({ id: index, filename: file.name })),
      }),
    );
    prepared.files.forEach((file, index) => {
      form.append(
        `files[${index}]`,
        new Blob([new Uint8Array(file.buffer)], { type: 'image/png' }),
        file.name,
      );
    });

    return { body: form };
  }

  /**
   * Webhooks only honour a components payload when `with_components=true` is on
   * the execute URL, and `wait=true` asks Discord to confirm the send.
   */
  private withComponents(webhookUrl: string): string {
    const separator = webhookUrl.includes('?') ? '&' : '?';
    return `${webhookUrl}${separator}with_components=true&wait=true`;
  }

  private parseRetryAfter(rawValue: string | null): number {
    const parsed = rawValue === null ? Number.NaN : Number.parseFloat(rawValue);
    if (!Number.isFinite(parsed) || parsed < 0) {
      return 1;
    }

    return Math.min(parsed, 30);
  }

  private async sleep(seconds: number): Promise<void> {
    await new Promise((resolve) => setTimeout(resolve, seconds * 1000));
  }
}
