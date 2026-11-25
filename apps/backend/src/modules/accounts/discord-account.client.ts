import {
  Inject,
  Injectable,
  Logger,
  Optional,
  ServiceUnavailableException,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  DiscordAccountProfileSchema,
  parseDiscordQuestsPayload,
  type DiscordAccountProfile,
  type DiscordQuest,
} from '@discord-utils/shared';
import {
  extractDiscordDebugHeaders,
  formatLogPayload,
  isDevLogMode,
  readResponseTextSafe,
} from '../../common/logging/log-utils';
import type { AppEnv } from '../../config/env.validation';
import {
  buildDiscordDesktopHeaders,
  DISCORD_API_BASE,
  recordDiscordServerDate,
} from './discord-desktop-headers';

const DISCORD_USER_ME_URL = `${DISCORD_API_BASE}/users/@me`;
const DISCORD_QUESTS_ME_URL = `${DISCORD_API_BASE}/quests/@me`;
const REQUEST_TIMEOUT_MS = 10_000;

export type { DiscordAccountProfile };

/**
 * HTTP client for querying personal Discord account endpoints using a
 * user-supplied account token. Never logs tokens or Authorization headers.
 */
@Injectable()
export class DiscordAccountClient {
  private readonly logger = new Logger(DiscordAccountClient.name);
  private readonly isDevLogging: boolean;

  constructor(@Optional() @Inject(ConfigService) config?: ConfigService<AppEnv, true>) {
    this.isDevLogging = isDevLogMode(config);
  }

  private async logUnexpectedResponse(
    method: string,
    url: string,
    response: Response,
    label: string,
  ): Promise<void> {
    if (this.isDevLogging) {
      const rawBody = await readResponseTextSafe(response);
      const debugHeaders = extractDiscordDebugHeaders(response.headers);
      this.logger.warn(
        `Discord <- ${method} ${url} ${response.status} (${label}) headers=${formatLogPayload(debugHeaders)} body=${rawBody}`,
      );
    } else if (response.status === 429) {
      const retryAfter = response.headers.get('retry-after');
      this.logger.warn(
        `Discord <- ${method} ${url} 429 RATE_LIMITED (${label})${retryAfter ? ` retry-after=${retryAfter}` : ''}`,
      );
    }
  }

  async verifyTokenAndFetchProfile(token: string): Promise<DiscordAccountProfile> {
    if (this.isDevLogging) {
      this.logger.debug(`Discord -> GET ${DISCORD_USER_ME_URL}`);
    }
    const headers = await buildDiscordDesktopHeaders(token, {
      includeContentType: false,
      referrerCurrent: 'https://discord.com/channels/@me',
    });
    let response: Response;
    try {
      response = await fetch(DISCORD_USER_ME_URL, {
        method: 'GET',
        headers,
        signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
      });
    } catch (error: unknown) {
      if (this.isDevLogging) {
        const detail = error instanceof Error ? `${error.name}: ${error.message}` : String(error);
        this.logger.warn(`Discord <- GET ${DISCORD_USER_ME_URL} NETWORK_ERROR: ${detail}`);
      }
      throw new ServiceUnavailableException(
        'Could not reach Discord to verify that account token. Please try again.',
      );
    }

    recordDiscordServerDate(response.headers.get('date'));

    if (response.status === 401 || response.status === 403) {
      await this.logUnexpectedResponse('GET', DISCORD_USER_ME_URL, response, 'verify token');
      throw new UnauthorizedException(
        'Discord rejected that account token. Double-check that it is valid and has not expired.',
      );
    }

    if (response.status === 429) {
      await this.logUnexpectedResponse('GET', DISCORD_USER_ME_URL, response, 'verify token');
      throw new ServiceUnavailableException(
        'Discord rate-limited token verification. Wait a few seconds and try again.',
      );
    }

    if (!response.ok) {
      await this.logUnexpectedResponse('GET', DISCORD_USER_ME_URL, response, 'verify token');
      throw new ServiceUnavailableException(
        `Discord returned status ${response.status} while verifying the account token.`,
      );
    }

    const payload: unknown = await response.json();
    const parsed = DiscordAccountProfileSchema.safeParse(payload);
    if (!parsed.success) {
      throw new ServiceUnavailableException(
        'Received an unexpected profile response from Discord.',
      );
    }

    return parsed.data;
  }

  async fetchAvailableQuests(token: string): Promise<DiscordQuest[]> {
    if (this.isDevLogging) {
      this.logger.debug(`Discord -> GET ${DISCORD_QUESTS_ME_URL}`);
    }
    const headers = await buildDiscordDesktopHeaders(token, { includeContentType: false });
    let response: Response;
    try {
      response = await fetch(DISCORD_QUESTS_ME_URL, {
        method: 'GET',
        headers,
        signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
      });
    } catch (error: unknown) {
      if (this.isDevLogging) {
        const detail = error instanceof Error ? `${error.name}: ${error.message}` : String(error);
        this.logger.warn(`Discord <- GET ${DISCORD_QUESTS_ME_URL} NETWORK_ERROR: ${detail}`);
      }
      throw new ServiceUnavailableException(
        'Could not reach Discord to fetch available quests. Please try again.',
      );
    }

    recordDiscordServerDate(response.headers.get('date'));

    if (response.status === 401 || response.status === 403) {
      await this.logUnexpectedResponse('GET', DISCORD_QUESTS_ME_URL, response, 'fetch quests');
      throw new UnauthorizedException(
        'The saved token for this account is no longer valid. Re-add the account with a fresh token.',
      );
    }

    if (response.status === 429) {
      await this.logUnexpectedResponse('GET', DISCORD_QUESTS_ME_URL, response, 'fetch quests');
      throw new ServiceUnavailableException(
        'Discord rate-limited the quests request. Wait a few seconds and try again.',
      );
    }

    if (!response.ok) {
      await this.logUnexpectedResponse('GET', DISCORD_QUESTS_ME_URL, response, 'fetch quests');
      throw new ServiceUnavailableException(
        `Discord returned status ${response.status} while fetching quests.`,
      );
    }

    const payload: unknown = await response.json();
    const parsedPayload = parseDiscordQuestsPayload(payload);
    if (!parsedPayload) {
      throw new ServiceUnavailableException('Received an unexpected quests payload from Discord.');
    }

    for (const issue of parsedPayload.skippedIssues) {
      this.logger.warn(`Skipped unrecognized quest entry at ${issue} from Discord API`);
    }

    return parsedPayload.quests;
  }
}
