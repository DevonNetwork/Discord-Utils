import { Inject, Injectable, Logger, Optional } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import WebSocket, { type RawData } from 'ws';
import { z } from 'zod';
import { SnowflakeIdSchema } from '@discord-utils/shared';
import { isDevLogMode, readResponseTextSafe } from '../../common/logging/log-utils';
import type { AppEnv } from '../../config/env.validation';
import {
  buildDiscordDesktopHeaders,
  DISCORD_API_BASE,
  getDiscordDesktopUserAgent,
} from '../accounts/discord-desktop-headers';

export const DISCORD_GATEWAY_URL = 'wss://gateway.discord.gg/?v=9&encoding=json';
export const WS_READY_STATE_OPEN = 1;

const HANDSHAKE_TIMEOUT_MS = 10_000;
const EXTERNAL_ASSETS_TIMEOUT_MS = 10_000;

const ExternalAssetItemSchema = z.object({
  url: z.string().min(1),
  external_asset_path: z.string().min(1),
});
const ExternalAssetsResponseSchema = z.array(ExternalAssetItemSchema);

export interface RpcGatewaySocket {
  readonly readyState: number;
  on(event: 'open', listener: () => void): this;
  on(event: 'message', listener: (data: RawData) => void): this;
  on(event: 'error', listener: (error: Error) => void): this;
  on(event: 'close', listener: (code: number, reason: Buffer) => void): this;
  send(data: string): void;
  close(code?: number, data?: string): void;
  terminate(): void;
  removeAllListeners?(): this;
}

/**
 * Low-level Discord Gateway WebSocket and external-asset HTTP client for Custom RPC.
 * Never logs user tokens or Authorization headers.
 */
@Injectable()
export class CustomRpcGatewayClient {
  private readonly logger = new Logger(CustomRpcGatewayClient.name);
  private readonly isDevLogging: boolean;

  constructor(@Optional() @Inject(ConfigService) config?: ConfigService<AppEnv, true>) {
    this.isDevLogging = isDevLogMode(config);
  }

  openGatewaySocket(): RpcGatewaySocket {
    return new WebSocket(DISCORD_GATEWAY_URL, {
      headers: {
        Origin: 'https://discord.com',
        'User-Agent': getDiscordDesktopUserAgent(),
      },
      handshakeTimeout: HANDSHAKE_TIMEOUT_MS,
    });
  }

  /**
   * Resolves external `http(s)://` image URLs to Discord's `mp:external/...` asset
   * paths via `POST /applications/{applicationId}/external-assets`.
   * Returns a map of original URL -> `mp:...` key. Fails gracefully with `{}`.
   */
  async resolveExternalAssets(
    token: string,
    applicationId: string,
    urls: string[],
  ): Promise<Record<string, string>> {
    const parsedAppId = SnowflakeIdSchema.safeParse(applicationId);
    if (!parsedAppId.success) {
      return {};
    }

    const httpUrls = Array.from(new Set(urls.filter((url) => /^https?:\/\//i.test(url))));
    if (httpUrls.length === 0) {
      return {};
    }

    const endpoint = `${DISCORD_API_BASE}/applications/${parsedAppId.data}/external-assets`;
    try {
      const headers = await buildDiscordDesktopHeaders(token, {
        referrerCurrent: 'https://discord.com/channels/@me',
      });
      const response = await fetch(endpoint, {
        method: 'POST',
        headers,
        body: JSON.stringify({ urls: httpUrls }),
        signal: AbortSignal.timeout(EXTERNAL_ASSETS_TIMEOUT_MS),
      });

      if (!response.ok) {
        if (this.isDevLogging) {
          const body = await readResponseTextSafe(response);
          this.logger.warn(
            `Discord <- POST ${endpoint} ${response.status} (external-assets) body=${body}`,
          );
        }
        return {};
      }

      const json: unknown = await response.json();
      const parsed = ExternalAssetsResponseSchema.safeParse(json);
      if (!parsed.success) {
        return {};
      }

      const resolved: Record<string, string> = {};
      for (const item of parsed.data) {
        const assetPath = item.external_asset_path.startsWith('mp:')
          ? item.external_asset_path
          : `mp:${item.external_asset_path}`;
        resolved[item.url] = assetPath;
      }
      return resolved;
    } catch (error: unknown) {
      if (this.isDevLogging) {
        const detail = error instanceof Error ? `${error.name}: ${error.message}` : String(error);
        this.logger.warn(`Discord <- POST ${endpoint} ERROR: ${detail}`);
      }
      return {};
    }
  }
}
