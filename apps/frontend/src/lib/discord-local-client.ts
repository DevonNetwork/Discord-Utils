import {
  deriveFallbackExecutablePath,
  DISCORD_API_BASE,
  DISCORD_ERROR_QUEST_EXPIRED,
  DISCORD_ERROR_UNKNOWN_QUEST,
  DiscordAccountProfileSchema,
  extractDiscordAuthCodeFromAuthorizePayload,
  extractDiscordProxyTicket,
  extractDiscordQuestUserStatus,
  parseDiscordApiErrorDetail,
  parseDiscordQuestsPayload,
  QUEST_ENROLL_LOCATION,
  resolveWindowsExecutablePath,
  SnowflakeIdSchema,
  type DiscordAccountProfile,
  type DiscordQuest,
  type DiscordQuestUserStatus,
  type QuestEnrollOptions,
} from '@discord-utils/shared';

const DEFAULT_REQUEST_TIMEOUT_MS = 25_000;
const FALLBACK_BUILD_NUMBER = 650200;
const CLIENT_VERSION = '1.0.1281';
const CHROME_VERSION = '152.0.7977.167';
const ELECTRON_VERSION = '44.9.3';

let serverClockOffsetMs = 0;
let cachedSessionId: string | null = null;
const executablePaths = new Map<string, string>();

export class DiscordLocalError extends Error {
  readonly status: number;
  readonly code?: number;

  constructor(message: string, status: number, code?: number) {
    super(message);
    this.name = 'DiscordLocalError';
    this.status = status;
    this.code = code;
  }

  get isAuthError(): boolean {
    return this.status === 401;
  }

  get isForbidden(): boolean {
    return this.status === 403;
  }

  get isBadRequest(): boolean {
    return this.status === 400;
  }

  get isNotFound(): boolean {
    return this.status === 404;
  }

  get isRateLimited(): boolean {
    return this.status === 429;
  }
}

export function recordLocalDiscordServerDate(dateHeader: string | null): void {
  if (!dateHeader) {
    return;
  }
  const serverMs = Date.parse(dateHeader);
  if (Number.isFinite(serverMs)) {
    serverClockOffsetMs = serverMs - Date.now();
  }
}

export function getLocalDiscordServerNowMs(): number {
  return Date.now() + serverClockOffsetMs;
}

export function resetLocalDiscordClientStateForTests(): void {
  serverClockOffsetMs = 0;
  cachedSessionId = null;
  executablePaths.clear();
}

function getSessionUuid(): string {
  if (cachedSessionId) {
    return cachedSessionId;
  }
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    cachedSessionId = crypto.randomUUID();
  } else {
    cachedSessionId = '00000000-0000-4000-8000-000000000000';
  }
  return cachedSessionId;
}

function encodeBase64Utf8(value: string): string {
  if (typeof TextEncoder !== 'undefined' && typeof btoa === 'function') {
    const bytes = new TextEncoder().encode(value);
    let binary = '';
    for (const byte of bytes) {
      binary += String.fromCharCode(byte);
    }
    return btoa(binary);
  }
  if (typeof Buffer !== 'undefined') {
    return Buffer.from(value, 'utf8').toString('base64');
  }
  return btoa(value);
}

function buildDesktopClientUserAgent(platformToken: string): string {
  return (
    `Mozilla/5.0 (${platformToken}) AppleWebKit/537.36 (KHTML, like Gecko) ` +
    `discord/${CLIENT_VERSION} Chrome/${CHROME_VERSION} Electron/${ELECTRON_VERSION} Safari/537.36`
  );
}

function detectClientPlatform(): { os: string; osVersion: string; userAgent: string } {
  const windowsUa = buildDesktopClientUserAgent('Windows NT 10.0; WOW64');

  if (typeof navigator === 'undefined' || typeof navigator.userAgent !== 'string') {
    return { os: 'Windows', osVersion: '10', userAgent: windowsUa };
  }

  const ua = navigator.userAgent;
  if (/Mac OS X|Macintosh/i.test(ua)) {
    return {
      os: 'Mac OS X',
      osVersion: '10.15.7',
      userAgent: buildDesktopClientUserAgent('Macintosh; Intel Mac OS X 10_15_7'),
    };
  }
  if (/Linux/i.test(ua) && !/Android/i.test(ua)) {
    return {
      os: 'Linux',
      osVersion: '',
      userAgent: buildDesktopClientUserAgent('X11; Linux x86_64'),
    };
  }
  return { os: 'Windows', osVersion: '10', userAgent: windowsUa };
}

function resolveBrowserLocale(): string {
  if (typeof navigator !== 'undefined' && typeof navigator.language === 'string') {
    const trimmed = navigator.language.trim();
    if (trimmed.length > 0) {
      return trimmed;
    }
  }
  return 'en-US';
}

function resolveBrowserTimezone(): string {
  try {
    const tz = Intl.DateTimeFormat().resolvedOptions().timeZone;
    if (typeof tz === 'string' && tz.trim().length > 0) {
      return tz.trim();
    }
  } catch {
    // Fall back to UTC if Intl timezone lookup is unavailable.
  }
  return 'UTC';
}

/**
 * Builds CORS-safe Discord API headers for direct browser-to-Discord requests.
 * Forbidden Fetch headers (Origin, Referer, User-Agent, Sec-*) are intentionally
 * omitted because the browser controls them automatically.
 */
export function buildBrowserDiscordHeaders(
  token: string,
  options: { includeContentType?: boolean } = {},
): Record<string, string> {
  const locale = resolveBrowserLocale();
  const timezone = resolveBrowserTimezone();
  const platform = detectClientPlatform();
  const sessionId = getSessionUuid();

  const superProperties = encodeBase64Utf8(
    JSON.stringify({
      os: platform.os,
      browser: 'Discord Client',
      device: '',
      system_locale: locale,
      has_client_mods: false,
      browser_user_agent: platform.userAgent,
      browser_version: CHROME_VERSION,
      os_version: platform.osVersion,
      referrer: 'https://discord.com/',
      referring_domain: 'discord.com',
      referrer_current: 'https://discord.com/quests',
      referring_domain_current: 'discord.com',
      release_channel: 'stable',
      client_build_number: FALLBACK_BUILD_NUMBER,
      client_event_source: null,
      client_launch_id: sessionId,
      client_app_state: 'focused',
      client_heartbeat_session_id: sessionId,
    }),
  );

  const headers: Record<string, string> = {
    Authorization: token,
    'X-Discord-Locale': locale,
    'X-Discord-Timezone': timezone,
    'X-Super-Properties': superProperties,
  };

  if (options.includeContentType !== false) {
    headers['Content-Type'] = 'application/json';
  }

  return headers;
}

function combineAbortSignals(
  timeoutMs: number,
  externalSignal?: AbortSignal,
): { signal: AbortSignal; cleanup: () => void } {
  const controller = new AbortController();
  const timer = setTimeout(() => {
    controller.abort(new DOMException('Request timed out.', 'TimeoutError'));
  }, timeoutMs);

  const onExternalAbort = () => {
    controller.abort(externalSignal?.reason ?? new DOMException('Request aborted.', 'AbortError'));
  };

  if (externalSignal) {
    if (externalSignal.aborted) {
      onExternalAbort();
    } else {
      externalSignal.addEventListener('abort', onExternalAbort, { once: true });
    }
  }

  return {
    signal: controller.signal,
    cleanup: () => {
      clearTimeout(timer);
      externalSignal?.removeEventListener('abort', onExternalAbort);
    },
  };
}

function parseSnowflake(value: string, label: string): string {
  const parsed = SnowflakeIdSchema.safeParse(value);
  if (!parsed.success) {
    throw new DiscordLocalError(`Invalid Discord ${label} identifier.`, 400);
  }
  return parsed.data;
}

async function requestDiscordJson(
  url: string,
  options: {
    method: 'GET' | 'POST';
    headers: Record<string, string>;
    body?: Record<string, unknown>;
    action: string;
    authErrorMessage?: string;
    treatForbiddenAsAuthError?: boolean;
    signal?: AbortSignal;
  },
): Promise<unknown> {
  const { signal, cleanup } = combineAbortSignals(DEFAULT_REQUEST_TIMEOUT_MS, options.signal);

  let response: Response;
  try {
    response = await fetch(url, {
      method: options.method,
      headers: options.headers,
      body: options.body === undefined ? undefined : JSON.stringify(options.body),
      credentials: 'omit',
      cache: 'no-store',
      signal,
    });
  } catch (caught: unknown) {
    cleanup();
    if (options.signal?.aborted) {
      throw new DOMException('The operation was aborted.', 'AbortError');
    }
    if (caught instanceof DOMException && caught.name === 'AbortError') {
      throw new DiscordLocalError(`Could not ${options.action}: Discord timed out.`, 504);
    }
    throw new DiscordLocalError(
      `Could not ${options.action} directly from your browser. Check your connection or switch to Server Mode.`,
      0,
    );
  } finally {
    cleanup();
  }

  recordLocalDiscordServerDate(response.headers.get('date'));

  if (
    response.status === 401 ||
    (response.status === 403 && options.treatForbiddenAsAuthError === true)
  ) {
    throw new DiscordLocalError(
      options.authErrorMessage ??
        'The saved token for this account is no longer valid. Re-add the account with a fresh token.',
      response.status,
    );
  }

  if (response.status === 429) {
    throw new DiscordLocalError(
      `Could not ${options.action}: Discord rate-limited the request. Wait a few seconds and try again.`,
      429,
    );
  }

  if (!response.ok) {
    let rawBody = '';
    try {
      rawBody = await response.text();
    } catch {
      rawBody = '';
    }
    const detail = parseDiscordApiErrorDetail(rawBody);

    if (response.status === 400) {
      throw new DiscordLocalError(
        detail.message
          ? `Could not ${options.action}: ${detail.message} (status 400).`
          : `Could not ${options.action}: Discord returned status 400.`,
        400,
        detail.code,
      );
    }

    if (response.status === 403) {
      throw new DiscordLocalError(
        detail.message
          ? `Could not ${options.action}: ${detail.message} (status 403).`
          : `Could not ${options.action}: Discord rejected this request (status 403).`,
        403,
        detail.code,
      );
    }

    if (response.status === 404) {
      if (detail.code === DISCORD_ERROR_QUEST_EXPIRED) {
        throw new DiscordLocalError(
          `Could not ${options.action}: This quest has expired on Discord (status 404).`,
          404,
          detail.code,
        );
      }
      if (detail.code === DISCORD_ERROR_UNKNOWN_QUEST) {
        throw new DiscordLocalError(
          `Could not ${options.action}: Discord reported this quest is unavailable or no longer active (status 404).`,
          404,
          detail.code,
        );
      }
      throw new DiscordLocalError(
        detail.message
          ? `Could not ${options.action}: ${detail.message} (status 404).`
          : `Could not ${options.action}: Discord returned status 404.`,
        404,
        detail.code,
      );
    }

    throw new DiscordLocalError(
      detail.message
        ? `Could not ${options.action}: ${detail.message} (status ${response.status}).`
        : `Could not ${options.action}: Discord returned status ${response.status}.`,
      response.status,
      detail.code,
    );
  }

  try {
    return (await response.json()) as unknown;
  } catch {
    throw new DiscordLocalError(
      `Could not ${options.action}: Discord returned an invalid response.`,
      502,
    );
  }
}

/**
 * Verifies a user-supplied Discord account token directly from the browser via
 * `GET /users/@me` so Discord sees the user's own IP instead of the server IP.
 */
export async function verifyTokenLocally(
  token: string,
  signal?: AbortSignal,
): Promise<DiscordAccountProfile> {
  const payload = await requestDiscordJson(`${DISCORD_API_BASE}/users/@me`, {
    method: 'GET',
    headers: {
      Authorization: token,
      Accept: 'application/json',
    },
    action: 'verify that account token',
    authErrorMessage:
      'Discord rejected that account token. Double-check that it is valid and has not expired.',
    treatForbiddenAsAuthError: true,
    signal,
  });

  const parsed = DiscordAccountProfileSchema.safeParse(payload);
  if (!parsed.success) {
    throw new DiscordLocalError('Received an unexpected profile response from Discord.', 502);
  }

  return parsed.data;
}

/**
 * Queries `GET /quests/@me` directly from the user's browser so location-specific
 * quests and IP checks reflect the user's own connection.
 */
export async function fetchQuestsLocally(
  token: string,
  signal?: AbortSignal,
): Promise<DiscordQuest[]> {
  const payload = await requestDiscordJson(`${DISCORD_API_BASE}/quests/@me`, {
    method: 'GET',
    headers: buildBrowserDiscordHeaders(token, { includeContentType: false }),
    action: 'fetch available quests',
    signal,
  });

  const parsed = parseDiscordQuestsPayload(payload);
  if (!parsed) {
    throw new DiscordLocalError('Received an unexpected quests payload from Discord.', 502);
  }

  return parsed.quests;
}

export async function enrollQuestLocally(
  token: string,
  questId: string,
  options: QuestEnrollOptions = {},
  signal?: AbortSignal,
): Promise<DiscordQuestUserStatus | null> {
  const id = parseSnowflake(questId, 'quest');
  const payload = await requestDiscordJson(`${DISCORD_API_BASE}/quests/${id}/enroll`, {
    method: 'POST',
    headers: buildBrowserDiscordHeaders(token),
    body: {
      location: options.location ?? QUEST_ENROLL_LOCATION,
      is_targeted: options.isTargeted ?? false,
      metadata_raw: null,
      metadata_sealed: null,
      traffic_metadata_raw: null,
      traffic_metadata_sealed: options.trafficMetadataSealed ?? null,
    },
    action: 'enroll in the quest',
    signal,
  });

  return extractDiscordQuestUserStatus(payload);
}

export async function reportVideoProgressLocally(
  token: string,
  questId: string,
  timestamp: number,
  signal?: AbortSignal,
): Promise<DiscordQuestUserStatus | null> {
  const id = parseSnowflake(questId, 'quest');
  const payload = await requestDiscordJson(`${DISCORD_API_BASE}/quests/${id}/video-progress`, {
    method: 'POST',
    headers: buildBrowserDiscordHeaders(token),
    body: { timestamp },
    action: 'report video quest progress',
    signal,
  });

  return extractDiscordQuestUserStatus(payload);
}

async function resolveExecutablePathLocally(
  token: string,
  applicationId: string,
  applicationName?: string,
  signal?: AbortSignal,
): Promise<string> {
  const cached = executablePaths.get(applicationId);
  if (cached) {
    return cached;
  }

  const fallback = deriveFallbackExecutablePath(applicationName);

  try {
    const payload = await requestDiscordJson(
      `${DISCORD_API_BASE}/applications/public?application_ids=${applicationId}`,
      {
        method: 'GET',
        headers: buildBrowserDiscordHeaders(token, { includeContentType: false }),
        action: 'look up the quest application',
        signal,
      },
    );
    const resolved = resolveWindowsExecutablePath(payload);
    if (resolved) {
      executablePaths.set(applicationId, resolved);
      return resolved;
    }
  } catch (caught: unknown) {
    if (caught instanceof DOMException && caught.name === 'AbortError') {
      throw caught;
    }
    // Optional lookup; the derived fallback path is sufficient for Discord validation.
  }

  executablePaths.set(applicationId, fallback);
  return fallback;
}

export async function sendHeartbeatLocally(
  token: string,
  questId: string,
  options: { applicationId?: string; applicationName?: string; terminal?: boolean } = {},
  signal?: AbortSignal,
): Promise<DiscordQuestUserStatus | null> {
  const id = parseSnowflake(questId, 'quest');
  const applicationId = options.applicationId
    ? parseSnowflake(options.applicationId, 'application')
    : undefined;
  const executablePath = applicationId
    ? await resolveExecutablePathLocally(token, applicationId, options.applicationName, signal)
    : undefined;

  const payload = await requestDiscordJson(`${DISCORD_API_BASE}/quests/${id}/heartbeat`, {
    method: 'POST',
    headers: buildBrowserDiscordHeaders(token),
    body: {
      application_id: applicationId ?? null,
      terminal: options.terminal ?? false,
      executable_path: executablePath ?? 'win64/game.exe',
    },
    action: 'send a quest heartbeat',
    authErrorMessage:
      'Discord rejected the browser quest heartbeat because play quests require desktop Electron headers.',
    signal,
  });

  return extractDiscordQuestUserStatus(payload);
}

export async function requestApplicationAuthCodeLocally(
  token: string,
  applicationId: string,
  signal?: AbortSignal,
): Promise<string | null> {
  const appId = parseSnowflake(applicationId, 'application');
  const query = new URLSearchParams({
    client_id: appId,
    response_type: 'code',
    scope: 'identify applications.entitlements',
    state: '',
  });

  const payload = await requestDiscordJson(
    `${DISCORD_API_BASE}/oauth2/authorize?${query.toString()}`,
    {
      method: 'POST',
      headers: buildBrowserDiscordHeaders(token),
      body: { authorize: true },
      action: 'authorize the quest application',
      signal,
    },
  );

  return extractDiscordAuthCodeFromAuthorizePayload(payload);
}

export async function requestProxyTicketLocally(
  token: string,
  applicationId: string,
  signal?: AbortSignal,
): Promise<string | undefined> {
  const appId = parseSnowflake(applicationId, 'application');
  try {
    const payload = await requestDiscordJson(
      `${DISCORD_API_BASE}/applications/${appId}/proxy-tickets`,
      {
        method: 'POST',
        headers: buildBrowserDiscordHeaders(token),
        body: { use_stateless_ticket: true },
        action: 'request an activity proxy ticket',
        signal,
      },
    );
    return extractDiscordProxyTicket(payload);
  } catch (caught: unknown) {
    if (caught instanceof DOMException && caught.name === 'AbortError') {
      throw caught;
    }
    // Proxy ticket is optional; achievement completion can proceed without it.
    return undefined;
  }
}
