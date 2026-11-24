import {
  BadRequestException,
  Inject,
  Injectable,
  Logger,
  NotFoundException,
  Optional,
  ServiceUnavailableException,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  DiscordQuestUserStatusSchema,
  SnowflakeIdSchema,
  type DiscordQuestUserStatus,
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
  type DiscordRequestHeaders,
} from '../accounts/discord-desktop-headers';

const REQUEST_TIMEOUT_MS = 30_000;
// QuestTargetedContent.QUEST_HOME_DESKTOP from Discord's quest enums. The API
// expects the numeric location, not the string analytics "surface" value.
const QUEST_ENROLL_LOCATION = 11;
const AUTH_CODE_PATTERN = /^[A-Za-z0-9]+$/;
const APP_AUTH_TOKEN_PATTERN = /^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/;
const DISCORD_ERROR_UNKNOWN_QUEST = 260008;
const DISCORD_ERROR_QUEST_EXPIRED = 260017;

export interface EnrollQuestOptions {
  location?: number;
  isTargeted?: boolean;
  trafficMetadataSealed?: string | null;
}

/**
 * Low-level Discord HTTP calls used to complete quests. The endpoints, request
 * bodies and activity-app proxy flow mirror the Equicord Questify plugin:
 * enrol, report video timestamps, send play heartbeats, and for achievement
 * quests exchange an OAuth code for an activity token and post the progress.
 *
 * This client never logs tokens, authorization codes or proxy tickets.
 */
@Injectable()
export class QuestCompletionClient {
  private readonly logger = new Logger(QuestCompletionClient.name);
  private readonly isDevLogging: boolean;
  private readonly executablePaths = new Map<string, string>();

  constructor(@Optional() @Inject(ConfigService) config?: ConfigService<AppEnv, true>) {
    this.isDevLogging = isDevLogMode(config);
  }

  async enrollQuest(
    token: string,
    questId: string,
    options: EnrollQuestOptions = {},
  ): Promise<DiscordQuestUserStatus | null> {
    const id = this.parseSnowflake(questId, 'quest');
    const payload = await this.postDiscord(
      `${DISCORD_API_BASE}/quests/${id}/enroll`,
      token,
      {
        location: options.location ?? QUEST_ENROLL_LOCATION,
        is_targeted: options.isTargeted ?? false,
        metadata_raw: null,
        metadata_sealed: null,
        traffic_metadata_raw: null,
        traffic_metadata_sealed: options.trafficMetadataSealed ?? null,
      },
      'enroll in the quest',
    );
    return extractUserStatus(payload);
  }

  async reportVideoProgress(
    token: string,
    questId: string,
    timestamp: number,
  ): Promise<DiscordQuestUserStatus | null> {
    const id = this.parseSnowflake(questId, 'quest');
    const payload = await this.postDiscord(
      `${DISCORD_API_BASE}/quests/${id}/video-progress`,
      token,
      { timestamp },
      'report video quest progress',
    );
    return extractUserStatus(payload);
  }

  async sendHeartbeat(
    token: string,
    questId: string,
    options: { applicationId?: string; applicationName?: string; terminal?: boolean } = {},
  ): Promise<DiscordQuestUserStatus | null> {
    const id = this.parseSnowflake(questId, 'quest');
    const applicationId = options.applicationId
      ? this.parseSnowflake(options.applicationId, 'application')
      : undefined;
    const executablePath = applicationId
      ? await this.resolveExecutablePath(token, applicationId, options.applicationName)
      : undefined;

    const payload = await this.postDiscord(
      `${DISCORD_API_BASE}/quests/${id}/heartbeat`,
      token,
      {
        application_id: applicationId ?? null,
        terminal: options.terminal ?? false,
        executable_path: executablePath ?? 'win64/game.exe',
      },
      'send a quest heartbeat',
    );

    return extractUserStatus(payload);
  }

  async requestApplicationAuthCode(token: string, applicationId: string): Promise<string | null> {
    const appId = this.parseSnowflake(applicationId, 'application');
    const query = new URLSearchParams({
      client_id: appId,
      response_type: 'code',
      scope: 'identify applications.entitlements',
      state: '',
    });

    const payload = await this.postDiscord(
      `${DISCORD_API_BASE}/oauth2/authorize?${query.toString()}`,
      token,
      { authorize: true },
      'authorize the quest application',
    );

    if (!isRecord(payload) || typeof payload.location !== 'string') {
      return null;
    }

    try {
      const code = new URL(payload.location).searchParams.get('code');
      return code && AUTH_CODE_PATTERN.test(code) ? code : null;
    } catch {
      return null;
    }
  }

  async requestProxyTicket(token: string, applicationId: string): Promise<string | undefined> {
    const appId = this.parseSnowflake(applicationId, 'application');
    let payload: unknown;
    try {
      payload = await this.postDiscord(
        `${DISCORD_API_BASE}/applications/${appId}/proxy-tickets`,
        token,
        { use_stateless_ticket: true },
        'request an activity proxy ticket',
      );
    } catch {
      // The proxy ticket is optional; native completion works without a Referer.
      return undefined;
    }

    if (isRecord(payload) && typeof payload.ticket === 'string' && payload.ticket.length > 0) {
      return payload.ticket;
    }
    return undefined;
  }

  /**
   * Completes an achievement quest against the application's activity proxy,
   * using the same authorize + progress requests as Questify's native module.
   */
  async completeAchievementQuest(options: {
    applicationId: string;
    authCode: string;
    progress: number;
    questId: string;
    proxyTicket?: string;
  }): Promise<boolean> {
    const appId = this.parseSnowflake(options.applicationId, 'application');
    const questId = this.parseSnowflake(options.questId, 'quest');
    if (!AUTH_CODE_PATTERN.test(options.authCode)) {
      throw new BadRequestException('Invalid quest application authorization code.');
    }

    const origin = new URL(`https://${appId}.discordsays.com/`);
    const referer = new URL(origin);
    referer.searchParams.set('instance_id', 'example-cl-instance');
    referer.searchParams.set('platform', 'desktop');
    if (options.proxyTicket) {
      referer.searchParams.set('discord_proxy_ticket', options.proxyTicket);
    }

    const authPayload = await this.postExternal(
      new URL('/.proxy/acf/authorize', origin),
      { code: options.authCode },
      { 'Content-Type': 'application/json', 'X-Discord-Quest-ID': questId },
      'authorize the quest application',
    );

    if (
      !isRecord(authPayload) ||
      typeof authPayload.token !== 'string' ||
      !APP_AUTH_TOKEN_PATTERN.test(authPayload.token)
    ) {
      return false;
    }

    const headers: DiscordRequestHeaders = {
      'Content-Type': 'application/json',
      'X-Auth-Token': authPayload.token,
      'X-Discord-Quest-ID': questId,
    };
    if (options.proxyTicket) {
      headers.Referer = referer.toString();
    }

    const progressPayload = await this.postExternal(
      new URL('/.proxy/acf/quest/progress', origin),
      { progress: options.progress, quest_id: questId },
      headers,
      'report achievement quest progress',
    );

    return isRecord(progressPayload) && progressPayload.status === 'ok';
  }

  /**
   * Resolves the Windows executable path Discord expects in game heartbeats.
   * Falls back to a plausible slug when the public application lookup fails.
   */
  private async resolveExecutablePath(
    token: string,
    applicationId: string,
    applicationName?: string,
  ): Promise<string> {
    const cached = this.executablePaths.get(applicationId);
    if (cached) {
      return cached;
    }

    const slug = (applicationName ?? 'game').toLowerCase().replace(/[^a-z0-9_-]/g, '') || 'game';
    const fallback = `win64/${slug}.exe`;

    try {
      const payload = await this.getDiscord(
        `${DISCORD_API_BASE}/applications/public?application_ids=${applicationId}`,
        token,
        'look up the quest application',
      );
      if (Array.isArray(payload)) {
        const apps = payload as Array<{
          executables?: Array<{ name?: unknown; os?: unknown; is_launcher?: unknown }>;
        }>;
        const executables = apps[0]?.executables ?? [];
        const windows =
          executables.find((item) => item.os === 'win32' && !item.is_launcher) ??
          executables.find((item) => item.os === 'win32') ??
          executables[0];
        if (typeof windows?.name === 'string' && windows.name.length > 0) {
          const resolved = windows.name.replace(/^>/, '');
          this.executablePaths.set(applicationId, resolved);
          return resolved;
        }
      }
    } catch {
      // Optional lookup; the derived path is enough for Discord's validation.
    }

    this.executablePaths.set(applicationId, fallback);
    return fallback;
  }

  private async getDiscord(url: string, token: string, action: string): Promise<unknown> {
    return this.request(
      url,
      undefined,
      await buildDiscordDesktopHeaders(token, { includeContentType: false }),
      action,
      true,
    );
  }

  private async postDiscord(
    url: string,
    token: string,
    body: Record<string, unknown>,
    action: string,
  ): Promise<unknown> {
    return this.request(url, body, await buildDiscordDesktopHeaders(token), action, true);
  }

  private async postExternal(
    url: URL,
    body: Record<string, unknown>,
    headers: DiscordRequestHeaders,
    action: string,
  ): Promise<unknown> {
    return this.request(url.toString(), body, headers, action, false);
  }

  private async request(
    url: string,
    body: Record<string, unknown> | undefined,
    headers: DiscordRequestHeaders,
    action: string,
    isDiscord: boolean,
  ): Promise<unknown> {
    const method = body === undefined ? 'GET' : 'POST';
    const startedAt = process.hrtime.bigint();

    if (this.isDevLogging) {
      this.logger.debug(
        `Discord -> ${method} ${url}${body !== undefined ? ` body=${formatLogPayload(body)}` : ''}`,
      );
    }

    let response: Response;
    try {
      response = await fetch(url, {
        method,
        headers,
        body: body === undefined ? undefined : JSON.stringify(body),
        signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
      });
    } catch (error: unknown) {
      if (this.isDevLogging) {
        const detail = error instanceof Error ? `${error.name}: ${error.message}` : String(error);
        this.logger.warn(`Discord <- ${method} ${url} NETWORK_ERROR (${action}): ${detail}`);
      }
      throw new ServiceUnavailableException(`Could not ${action}: Discord was unreachable.`);
    }

    if (isDiscord) {
      recordDiscordServerDate(response.headers.get('date'));
    }

    if (isDiscord && (response.status === 401 || response.status === 403)) {
      if (this.isDevLogging) {
        const rawBody = await readResponseTextSafe(response);
        const debugHeaders = extractDiscordDebugHeaders(response.headers);
        this.logger.warn(
          `Discord <- ${method} ${url} ${response.status} (${action}) headers=${formatLogPayload(debugHeaders)} body=${rawBody}`,
        );
      }
      throw new UnauthorizedException(
        'The saved token for this account is no longer valid. Re-add the account with a fresh token.',
      );
    }
    if (response.status === 429) {
      const retryAfter = response.headers.get('retry-after');
      if (this.isDevLogging) {
        const rawBody = await readResponseTextSafe(response);
        const debugHeaders = extractDiscordDebugHeaders(response.headers);
        this.logger.warn(
          `Discord <- ${method} ${url} 429 RATE_LIMITED (${action}) headers=${formatLogPayload(debugHeaders)} body=${rawBody}`,
        );
      } else {
        this.logger.warn(
          `Discord <- ${method} ${url} 429 RATE_LIMITED (${action})${retryAfter ? ` retry-after=${retryAfter}` : ''}`,
        );
      }
      throw new ServiceUnavailableException(
        `Could not ${action}: Discord rate-limited the request. Wait a few seconds and try again.`,
      );
    }
    if (!response.ok) {
      const rawBody = await readResponseTextSafe(response);
      if (this.isDevLogging) {
        const debugHeaders = extractDiscordDebugHeaders(response.headers);
        this.logger.warn(
          `Discord <- ${method} ${url} ${response.status} (${action}) headers=${formatLogPayload(debugHeaders)} body=${rawBody}`,
        );
      }
      const errorDetail = parseDiscordErrorDetail(rawBody);
      if (isDiscord && response.status === 400) {
        if (errorDetail.message) {
          throw new BadRequestException(
            `Could not ${action}: ${errorDetail.message} (status 400).`,
          );
        }
        throw new BadRequestException(`Could not ${action}: Discord returned status 400.`);
      }
      if (isDiscord && response.status === 404) {
        if (errorDetail.code === DISCORD_ERROR_QUEST_EXPIRED) {
          throw new NotFoundException(
            `Could not ${action}: This quest has expired on Discord (status 404).`,
          );
        }
        if (errorDetail.code === DISCORD_ERROR_UNKNOWN_QUEST) {
          throw new NotFoundException(
            `Could not ${action}: Discord reported this quest is unavailable or no longer active (status 404).`,
          );
        }
        if (errorDetail.message) {
          throw new NotFoundException(`Could not ${action}: ${errorDetail.message} (status 404).`);
        }
        throw new NotFoundException(`Could not ${action}: Discord returned status 404.`);
      }
      if (errorDetail.message) {
        throw new ServiceUnavailableException(
          `Could not ${action}: ${errorDetail.message} (status ${response.status}).`,
        );
      }
      throw new ServiceUnavailableException(
        `Could not ${action}: Discord returned status ${response.status}.`,
      );
    }

    try {
      const payload = (await response.json()) as unknown;
      if (this.isDevLogging) {
        const durationMs = Number(process.hrtime.bigint() - startedAt) / 1_000_000;
        this.logger.debug(
          `Discord <- ${method} ${url} ${response.status} (${durationMs.toFixed(1)}ms) body=${formatLogPayload(payload)}`,
        );
      }
      return payload;
    } catch {
      if (this.isDevLogging) {
        this.logger.warn(`Discord <- ${method} ${url} ${response.status} INVALID_JSON (${action})`);
      }
      throw new ServiceUnavailableException(
        `Could not ${action}: Discord returned an invalid response.`,
      );
    }
  }

  private parseSnowflake(value: string, label: string): string {
    const parsed = SnowflakeIdSchema.safeParse(value);
    if (!parsed.success) {
      throw new BadRequestException(`Invalid Discord ${label} identifier.`);
    }
    return parsed.data;
  }
}

function extractUserStatus(payload: unknown): DiscordQuestUserStatus | null {
  const status = isRecord(payload) && isRecord(payload.user_status) ? payload.user_status : payload;
  return DiscordQuestUserStatusSchema.safeParse(status).data ?? null;
}

function parseDiscordErrorDetail(rawBody: string): { code?: number; message?: string } {
  try {
    const payload: unknown = JSON.parse(rawBody);
    if (!isRecord(payload)) {
      return {};
    }
    const code =
      typeof payload.code === 'number' && Number.isInteger(payload.code) ? payload.code : undefined;
    const rawMessage = typeof payload.message === 'string' ? payload.message.trim() : '';
    const message = rawMessage.length > 0 && rawMessage.length <= 200 ? rawMessage : undefined;
    return { code, message };
  } catch {
    return {};
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}
