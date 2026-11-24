import {
  Injectable,
  Logger,
  ServiceUnavailableException,
  UnauthorizedException,
} from '@nestjs/common';
import { DiscordQuestSchema, SnowflakeIdSchema, type DiscordQuest } from '@discord-utils/shared';
import { z } from 'zod';
import {
  buildDiscordDesktopHeaders,
  DISCORD_API_BASE,
  recordDiscordServerDate,
} from './discord-desktop-headers';

const DISCORD_USER_ME_URL = `${DISCORD_API_BASE}/users/@me`;
const DISCORD_QUESTS_ME_URL = `${DISCORD_API_BASE}/quests/@me`;
const REQUEST_TIMEOUT_MS = 10_000;

const DiscordAccountProfileSchema = z.object({
  id: SnowflakeIdSchema,
  username: z.string().min(1),
  global_name: z.string().nullable().optional(),
  discriminator: z.string().nullable().optional(),
  avatar: z.string().nullable().optional(),
  banner: z.string().nullable().optional(),
  accent_color: z.number().int().nullable().optional(),
});

const RawQuestsEnvelopeSchema = z.object({
  quests: z.array(z.unknown()),
});

export type DiscordAccountProfile = z.infer<typeof DiscordAccountProfileSchema>;

/**
 * HTTP client for querying personal Discord account endpoints using a
 * user-supplied account token. Never logs tokens or Authorization headers.
 */
@Injectable()
export class DiscordAccountClient {
  private readonly logger = new Logger(DiscordAccountClient.name);

  async verifyTokenAndFetchProfile(token: string): Promise<DiscordAccountProfile> {
    let response: Response;
    try {
      response = await fetch(DISCORD_USER_ME_URL, {
        method: 'GET',
        headers: {
          Authorization: token,
          Accept: 'application/json',
        },
        signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
      });
    } catch {
      throw new ServiceUnavailableException(
        'Could not reach Discord to verify that account token. Please try again.',
      );
    }

    if (response.status === 401 || response.status === 403) {
      throw new UnauthorizedException(
        'Discord rejected that account token. Double-check that it is valid and has not expired.',
      );
    }

    if (response.status === 429) {
      throw new ServiceUnavailableException(
        'Discord rate-limited token verification. Wait a few seconds and try again.',
      );
    }

    if (!response.ok) {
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
    const headers = await buildDiscordDesktopHeaders(token, { includeContentType: false });
    let response: Response;
    try {
      response = await fetch(DISCORD_QUESTS_ME_URL, {
        method: 'GET',
        headers,
        signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
      });
    } catch {
      throw new ServiceUnavailableException(
        'Could not reach Discord to fetch available quests. Please try again.',
      );
    }

    recordDiscordServerDate(response.headers.get('date'));

    if (response.status === 401 || response.status === 403) {
      throw new UnauthorizedException(
        'The saved token for this account is no longer valid. Re-add the account with a fresh token.',
      );
    }

    if (response.status === 429) {
      throw new ServiceUnavailableException(
        'Discord rate-limited the quests request. Wait a few seconds and try again.',
      );
    }

    if (!response.ok) {
      throw new ServiceUnavailableException(
        `Discord returned status ${response.status} while fetching quests.`,
      );
    }

    const payload: unknown = await response.json();
    const envelope = RawQuestsEnvelopeSchema.safeParse(payload);
    if (!envelope.success) {
      throw new ServiceUnavailableException('Received an unexpected quests payload from Discord.');
    }

    const parsedQuests: DiscordQuest[] = [];
    for (const [index, entry] of envelope.data.quests.entries()) {
      const parsed = DiscordQuestSchema.safeParse(entry);
      if (parsed.success) {
        parsedQuests.push(parsed.data);
      } else {
        const issueSummary = parsed.error.issues
          .slice(0, 5)
          .map((issue) => `${issue.path.join('.') || '<root>'}:${issue.code}`)
          .join(', ');
        this.logger.warn(
          `Skipped unrecognized quest entry at index ${index} from Discord API (${issueSummary})`,
        );
      }
    }

    return parsedQuests;
  }
}
