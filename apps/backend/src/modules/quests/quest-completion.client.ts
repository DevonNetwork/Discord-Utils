import { randomUUID } from 'node:crypto';
import {
  BadRequestException,
  Injectable,
  NotFoundException,
  ServiceUnavailableException,
  UnauthorizedException,
} from '@nestjs/common';
import {
  DiscordQuestUserStatusSchema,
  SnowflakeIdSchema,
  type DiscordQuestUserStatus,
} from '@discord-utils/shared';

const DISCORD_API_BASE = 'https://discord.com/api/v9';
const REQUEST_TIMEOUT_MS = 30_000;
// QuestTargetedContent.QUEST_HOME_DESKTOP from Discord's quest enums. The API
// expects the numeric location, not the string analytics "surface" value.
const QUEST_ENROLL_LOCATION = 11;
const AUTH_CODE_PATTERN = /^[A-Za-z0-9]+$/;
const APP_AUTH_TOKEN_PATTERN = /^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/;

// Desktop client identity from the working Discord-Quests-Bot. Discord only
// accepts play heartbeats when the request looks like it came from a desktop
// session, so these headers and super properties are all required together.
const CLIENT_VERSION = '1.0.1281';
const CHROME_VERSION = '152.0.7977.167';
const ELECTRON_VERSION = '44.9.3';
const CHROME_MAJOR_VERSION = CHROME_VERSION.split('.')[0];
const USER_AGENT =
  `Mozilla/5.0 (Windows NT 10.0; WOW64) AppleWebKit/537.36 (KHTML, like Gecko) ` +
  `discord/${CLIENT_VERSION} Chrome/${CHROME_VERSION} Electron/${ELECTRON_VERSION} Safari/537.36`;
const CLIENT_SESSION_ID = randomUUID();
const FALLBACK_BUILD_NUMBER = 650200;
const BUILD_NUMBER_CACHE_TTL_MS = 24 * 60 * 60 * 1000;

let cachedBuildNumber = FALLBACK_BUILD_NUMBER;
let buildNumberCheckedAt = 0;

interface CompletionHeaders {
  [header: string]: string;
}

/** Reads Discord's current client build number from its app shell. */
async function resolveBuildNumber(): Promise<number> {
  if (Date.now() - buildNumberCheckedAt < BUILD_NUMBER_CACHE_TTL_MS) {
    return cachedBuildNumber;
  }
  buildNumberCheckedAt = Date.now();

  try {
    const response = await fetch('https://discord.com/app', {
      headers: { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64)' },
      signal: AbortSignal.timeout(5000),
    });
    if (response.ok) {
      const html = await response.text();
      const match = html.match(/BUILD_NUMBER["']?\s*:\s*["']?(\d+)/i);
      const parsed = match?.[1] ? Number.parseInt(match[1], 10) : Number.NaN;
      if (Number.isSafeInteger(parsed) && parsed > 0) {
        cachedBuildNumber = parsed;
      }
    }
  } catch {
    // Keep the last known build number; it only affects fingerprinting.
  }

  return cachedBuildNumber;
}

/**
 * Builds the desktop-client headers Discord expects on quest requests. The
 * user-agent, origin/referer, sec-ch-* hints and x-super-properties blob must
 * be sent together; play heartbeats are rejected with 401 otherwise.
 */
async function buildDiscordHeaders(token: string): Promise<CompletionHeaders> {
  const buildNumber = await resolveBuildNumber();
  return {
    accept: '*/*',
    'accept-language': 'en-US;q=0.9',
    authorization: token,
    'content-type': 'application/json',
    origin: 'https://discord.com',
    referer: 'https://discord.com/quests',
    'user-agent': USER_AGENT,
    'sec-ch-ua': `"Chromium";v="${CHROME_MAJOR_VERSION}", "Google Chrome";v="${CHROME_MAJOR_VERSION}", "Not-A.Brand";v="99"`,
    'sec-ch-ua-mobile': '?0',
    'sec-ch-ua-platform': '"Windows"',
    'x-discord-locale': 'en-US',
    'x-discord-timezone': 'UTC',
    'x-super-properties': Buffer.from(
      JSON.stringify({
        os: 'Windows',
        browser: 'Discord Client',
        device: '',
        system_locale: 'en-US',
        has_client_mods: false,
        browser_user_agent: USER_AGENT,
        browser_version: CHROME_VERSION,
        os_version: '10',
        referrer: 'https://discord.com/',
        referring_domain: 'discord.com',
        referrer_current: 'https://discord.com/quests',
        referring_domain_current: 'discord.com',
        release_channel: 'stable',
        client_build_number: buildNumber,
        client_event_source: null,
        client_launch_id: CLIENT_SESSION_ID,
        client_app_state: 'focused',
        client_heartbeat_session_id: CLIENT_SESSION_ID,
      }),
    ).toString('base64'),
  };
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
  private readonly executablePaths = new Map<string, string>();

  async enrollQuest(token: string, questId: string): Promise<void> {
    const id = this.parseSnowflake(questId, 'quest');
    await this.postDiscord(
      `${DISCORD_API_BASE}/quests/${id}/enroll`,
      token,
      {
        location: QUEST_ENROLL_LOCATION,
        is_targeted: false,
      },
      'enroll in the quest',
    );
  }

  async reportVideoProgress(token: string, questId: string, timestamp: number): Promise<void> {
    const id = this.parseSnowflake(questId, 'quest');
    await this.postDiscord(
      `${DISCORD_API_BASE}/quests/${id}/video-progress`,
      token,
      { timestamp },
      'report video quest progress',
    );
  }

  async sendHeartbeat(
    token: string,
    questId: string,
    options: { applicationId?: string; applicationName?: string; terminal?: boolean } = {},
  ): Promise<DiscordQuestUserStatus | null> {
    const id = this.parseSnowflake(questId, 'quest');
    if (options.applicationId) {
      this.parseSnowflake(options.applicationId, 'application');
    }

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

    const status =
      isRecord(payload) && isRecord(payload.user_status) ? payload.user_status : payload;
    return DiscordQuestUserStatusSchema.safeParse(status).data ?? null;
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

    const headers: CompletionHeaders = {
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
    return this.request(url, undefined, await buildDiscordHeaders(token), action, true);
  }

  private async postDiscord(
    url: string,
    token: string,
    body: Record<string, unknown>,
    action: string,
  ): Promise<unknown> {
    return this.request(url, body, await buildDiscordHeaders(token), action, true);
  }

  private async postExternal(
    url: URL,
    body: Record<string, unknown>,
    headers: CompletionHeaders,
    action: string,
  ): Promise<unknown> {
    return this.request(url.toString(), body, headers, action, false);
  }

  private async request(
    url: string,
    body: Record<string, unknown> | undefined,
    headers: CompletionHeaders,
    action: string,
    isDiscord: boolean,
  ): Promise<unknown> {
    let response: Response;
    try {
      response = await fetch(url, {
        method: body === undefined ? 'GET' : 'POST',
        headers,
        body: body === undefined ? undefined : JSON.stringify(body),
        signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
      });
    } catch {
      throw new ServiceUnavailableException(`Could not ${action}: Discord was unreachable.`);
    }

    if (isDiscord && (response.status === 401 || response.status === 403)) {
      throw new UnauthorizedException(
        'The saved token for this account is no longer valid. Re-add the account with a fresh token.',
      );
    }
    if (response.status === 429) {
      throw new ServiceUnavailableException(
        `Could not ${action}: Discord rate-limited the request. Wait a few seconds and try again.`,
      );
    }
    if (isDiscord && response.status === 404 && action === 'enroll in the quest') {
      throw new NotFoundException(
        'This quest is no longer available or has expired. Refresh the quest list.',
      );
    }
    if (!response.ok) {
      throw new ServiceUnavailableException(
        `Could not ${action}: Discord returned status ${response.status}.`,
      );
    }

    try {
      return (await response.json()) as unknown;
    } catch {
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

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}
