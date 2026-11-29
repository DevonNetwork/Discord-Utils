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
  buildDiscordBadgesSnapshot,
  createEmptyDiscordBadgesSnapshot,
  DiscordAccountProfileSchema,
  parseDiscordQuestsPayload,
  parseDiscordUserBadgesPayload,
  parseDiscordUserProfileBadgesPayload,
  SnowflakeIdSchema,
  type DiscordAccountProfile,
  type DiscordBadgesSnapshot,
  type DiscordQuest,
  type DiscordRawBadge,
  type DiscordUserProfileBadgesPayload,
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

export type DiscordLookupResult<T> =
  | { status: 'ok'; payload: T }
  | { status: 'not_found' }
  | { status: 'private' }
  | { status: 'unauthorized' }
  | { status: 'rate_limited'; retryAfter: number }
  | { status: 'error' };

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

  async fetchUserBadges(
    token: string,
    discordUserId: string,
    now: Date = new Date(),
  ): Promise<DiscordBadgesSnapshot> {
    const parsedId = SnowflakeIdSchema.safeParse(discordUserId);
    if (!parsedId.success) {
      return createEmptyDiscordBadgesSnapshot('unavailable');
    }

    const userId = parsedId.data;
    const [rawBadgesResult, profileResult] = await Promise.allSettled([
      this.fetchUserBadgesEndpoint(token, userId),
      this.fetchUserProfileBadgesEndpoint(token, userId),
    ]);

    const rawBadges = rawBadgesResult.status === 'fulfilled' ? rawBadgesResult.value : null;
    const profile = profileResult.status === 'fulfilled' ? profileResult.value : null;

    if (!rawBadges && !profile) {
      return createEmptyDiscordBadgesSnapshot('unavailable');
    }

    return buildDiscordBadgesSnapshot({
      rawBadges,
      profile,
      now,
    });
  }

  async fetchRawUserBadges(token: string, userId: string): Promise<DiscordRawBadge[] | null> {
    return this.fetchUserBadgesEndpoint(token, userId);
  }

  private async fetchUserBadgesEndpoint(
    token: string,
    userId: string,
  ): Promise<DiscordRawBadge[] | null> {
    const candidateUrls = [
      `${DISCORD_API_BASE}/users/${userId}/badges`,
      `https://canary.discord.com/api/v9/users/${userId}/badges`,
    ];

    for (let attempt = 0; attempt < candidateUrls.length; attempt += 1) {
      const url = candidateUrls[attempt];
      if (!url) {
        continue;
      }
      if (this.isDevLogging) {
        this.logger.debug(`Discord -> GET ${url}`);
      }
      const headers = await buildDiscordDesktopHeaders(token, {
        includeContentType: false,
        referrerCurrent:
          attempt === 0
            ? 'https://discord.com/channels/@me'
            : 'https://canary.discord.com/channels/@me',
      });

      let response: Response;
      try {
        response = await fetch(url, {
          method: 'GET',
          headers,
          signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
        });
      } catch (error: unknown) {
        if (this.isDevLogging) {
          const detail = error instanceof Error ? `${error.name}: ${error.message}` : String(error);
          this.logger.warn(`Discord <- GET ${url} NETWORK_ERROR: ${detail}`);
        }
        return null;
      }

      recordDiscordServerDate(response.headers.get('date'));

      if (response.status === 404 && attempt < candidateUrls.length - 1) {
        continue;
      }

      if (!response.ok) {
        await this.logUnexpectedResponse('GET', url, response, 'fetch user badges');
        return null;
      }

      try {
        const payload: unknown = await response.json();
        const parsed = parseDiscordUserBadgesPayload(payload);
        if (!parsed) {
          return null;
        }
        for (const issue of parsed.skippedIssues) {
          this.logger.warn(`Skipped unrecognized badge entry at ${issue} from Discord API`);
        }
        return parsed.badges;
      } catch {
        return null;
      }
    }

    return null;
  }

  async fetchUserProfile(token: string, userId: string): Promise<DiscordLookupResult<unknown>> {
    const url = `${DISCORD_API_BASE}/users/${userId}/profile?with_mutual_guilds=false&with_mutual_friends=false&with_mutual_friends_count=false`;
    if (this.isDevLogging) {
      this.logger.debug(`Discord -> GET ${url}`);
    }
    const headers = await buildDiscordDesktopHeaders(token, {
      includeContentType: false,
      referrerCurrent: 'https://discord.com/channels/@me',
    });

    let response: Response;
    try {
      response = await fetch(url, {
        method: 'GET',
        headers,
        signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
      });
    } catch {
      return { status: 'error' };
    }

    recordDiscordServerDate(response.headers.get('date'));

    if (response.ok) {
      try {
        return { status: 'ok', payload: (await response.json()) as unknown };
      } catch {
        return { status: 'error' };
      }
    }

    if (response.status === 403) return { status: 'private' };
    await this.logUnexpectedResponse('GET', url, response, 'lookup user profile');
    if (response.status === 404) return { status: 'not_found' };
    if (response.status === 401) return { status: 'unauthorized' };
    if (response.status === 429) {
      return {
        status: 'rate_limited',
        retryAfter: Number(response.headers.get('retry-after')) || 5,
      };
    }
    return { status: 'error' };
  }

  private async fetchUserProfileBadgesEndpoint(
    token: string,
    userId: string,
  ): Promise<DiscordUserProfileBadgesPayload | null> {
    const url = `${DISCORD_API_BASE}/users/${userId}/profile?with_mutual_guilds=false&with_mutual_friends=false&with_mutual_friends_count=false`;
    if (this.isDevLogging) {
      this.logger.debug(`Discord -> GET ${url}`);
    }
    const headers = await buildDiscordDesktopHeaders(token, {
      includeContentType: false,
      referrerCurrent: 'https://discord.com/channels/@me',
    });

    let response: Response;
    try {
      response = await fetch(url, {
        method: 'GET',
        headers,
        signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
      });
    } catch (error: unknown) {
      if (this.isDevLogging) {
        const detail = error instanceof Error ? `${error.name}: ${error.message}` : String(error);
        this.logger.warn(`Discord <- GET ${url} NETWORK_ERROR: ${detail}`);
      }
      return null;
    }

    recordDiscordServerDate(response.headers.get('date'));

    if (!response.ok) {
      await this.logUnexpectedResponse('GET', url, response, 'fetch user profile badges');
      return null;
    }

    try {
      const payload: unknown = await response.json();
      return parseDiscordUserProfileBadgesPayload(payload);
    } catch {
      return null;
    }
  }
}
