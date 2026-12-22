import { Inject, Injectable, Logger, Optional } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { RemoteAuthErrorCode } from '@discord-utils/shared';
import WebSocket, { type RawData } from 'ws';
import { z } from 'zod';
import {
  extractDiscordDebugHeaders,
  formatLogPayload,
  isDevLogMode,
} from '../../common/logging/log-utils';
import type { AppEnv } from '../../config/env.validation';
import {
  buildDiscordRemoteAuthHeaders,
  DISCORD_API_BASE,
  getDiscordDesktopUserAgent,
} from '../accounts/discord-desktop-headers';

export const DISCORD_REMOTE_AUTH_GATEWAY_URL = 'wss://remote-auth-gateway.discord.gg/?v=2';
export const DISCORD_REMOTE_AUTH_BASE_URL = 'https://discord.com/ra/';
export const DISCORD_REMOTE_AUTH_LOGIN_URL = `${DISCORD_API_BASE}/users/@me/remote-auth/login`;
export const WS_READY_STATE_OPEN = 1;

const HANDSHAKE_TIMEOUT_MS = 8_000;
const TICKET_EXCHANGE_TIMEOUT_MS = 10_000;

const RemoteAuthLoginResponseSchema = z.object({
  encrypted_token: z.string().min(1),
});

const RemoteAuthCaptchaErrorSchema = z.object({
  captcha_key: z.array(z.string()).optional(),
  captcha_sitekey: z.string().optional(),
  captcha_service: z.string().optional(),
});

export interface RemoteAuthSocket {
  readonly readyState: number;
  on(event: 'open', listener: () => void): this;
  on(event: 'message', listener: (data: RawData) => void): this;
  on(event: 'error', listener: (error: Error) => void): this;
  on(event: 'close', listener: (code: number, reason: Buffer) => void): this;
  send(data: string): void;
  close(code?: number, data?: string): void;
  terminate(): void;
}

export class RemoteAuthProtocolError extends Error {
  readonly errorCode: RemoteAuthErrorCode;

  constructor(errorCode: RemoteAuthErrorCode, message: string) {
    super(message);
    this.name = 'RemoteAuthProtocolError';
    this.errorCode = errorCode;
  }
}

/**
 * Lightweight network client for Discord's Remote Auth v2 WebSocket gateway
 * and ticket-to-encrypted-token REST exchange. Never logs tickets or tokens.
 */
@Injectable()
export class DiscordRemoteAuthClient {
  private readonly logger = new Logger(DiscordRemoteAuthClient.name);
  private readonly isDevLogging: boolean;

  constructor(@Optional() @Inject(ConfigService) config?: ConfigService<AppEnv, true>) {
    this.isDevLogging = isDevLogMode(config);
  }

  openGatewaySocket(): RemoteAuthSocket {
    return new WebSocket(DISCORD_REMOTE_AUTH_GATEWAY_URL, {
      headers: {
        Origin: 'https://discord.com',
        'User-Agent': getDiscordDesktopUserAgent(),
      },
      handshakeTimeout: HANDSHAKE_TIMEOUT_MS,
    });
  }

  async exchangeTicketForEncryptedToken(ticket: string): Promise<string> {
    if (this.isDevLogging) {
      this.logger.debug(`Discord -> POST ${DISCORD_REMOTE_AUTH_LOGIN_URL}`);
    }

    const headers = await buildDiscordRemoteAuthHeaders();
    let response: Response;
    try {
      response = await fetch(DISCORD_REMOTE_AUTH_LOGIN_URL, {
        method: 'POST',
        headers,
        body: JSON.stringify({ ticket }),
        signal: AbortSignal.timeout(TICKET_EXCHANGE_TIMEOUT_MS),
      });
    } catch (error: unknown) {
      if (this.isDevLogging) {
        const detail = error instanceof Error ? `${error.name}: ${error.message}` : String(error);
        this.logger.warn(
          `Discord <- POST ${DISCORD_REMOTE_AUTH_LOGIN_URL} NETWORK_ERROR: ${detail}`,
        );
      }
      throw new RemoteAuthProtocolError(
        'ticket_exchange_failed',
        'Could not reach Discord to finish QR login. Generate a new QR code and try again.',
      );
    }

    if (response.status === 429) {
      this.logFailureMetadata(response, 'RATE_LIMITED');
      throw new RemoteAuthProtocolError(
        'rate_limited',
        'Discord rate-limited QR login right now. Wait a few seconds and try again.',
      );
    }

    if (response.status === 400 || response.status === 403) {
      let json: unknown = null;
      try {
        json = await response.json();
      } catch {
        // Non-JSON response body
      }
      const captcha = RemoteAuthCaptchaErrorSchema.safeParse(json);
      if (
        captcha.success &&
        (captcha.data.captcha_key !== undefined ||
          captcha.data.captcha_sitekey !== undefined ||
          captcha.data.captcha_service !== undefined)
      ) {
        this.logFailureMetadata(response, 'CAPTCHA_REQUIRED');
        throw new RemoteAuthProtocolError(
          'captcha_required',
          'Discord requested a verification challenge for this server IP. Switch to the Paste Token tab to connect your account.',
        );
      }

      this.logFailureMetadata(response, 'REJECTED');
      throw new RemoteAuthProtocolError(
        'ticket_exchange_failed',
        'Discord rejected the QR login ticket. Generate a new QR code and try again.',
      );
    }

    if (!response.ok) {
      this.logFailureMetadata(response, 'UNEXPECTED_STATUS');
      throw new RemoteAuthProtocolError(
        'ticket_exchange_failed',
        `Discord returned status ${response.status} while completing QR login. Try again.`,
      );
    }

    let payload: unknown;
    try {
      payload = await response.json();
    } catch {
      throw new RemoteAuthProtocolError(
        'ticket_exchange_failed',
        'Received an unreadable response from Discord while completing QR login.',
      );
    }

    const parsed = RemoteAuthLoginResponseSchema.safeParse(payload);
    if (!parsed.success) {
      throw new RemoteAuthProtocolError(
        'ticket_exchange_failed',
        'Discord did not return an encrypted login token. Generate a new QR code and try again.',
      );
    }

    return parsed.data.encrypted_token;
  }

  private logFailureMetadata(response: Response, label: string): void {
    if (this.isDevLogging) {
      const debugHeaders = extractDiscordDebugHeaders(response.headers);
      this.logger.warn(
        `Discord <- POST ${DISCORD_REMOTE_AUTH_LOGIN_URL} ${response.status} (${label}) headers=${formatLogPayload(debugHeaders)}`,
      );
    } else if (response.status === 429) {
      const retryAfter = response.headers.get('retry-after');
      this.logger.warn(
        `Discord <- POST ${DISCORD_REMOTE_AUTH_LOGIN_URL} 429 RATE_LIMITED${retryAfter ? ` retry-after=${retryAfter}` : ''}`,
      );
    }
  }
}
