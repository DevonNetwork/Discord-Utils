import {
  buildDiscordBadgesSnapshot,
  createEmptyDiscordBadgesSnapshot,
  deriveDiscordSessionId,
  deriveFallbackExecutablePath,
  DISCORD_API_BASE,
  DISCORD_ERROR_QUEST_EXPIRED,
  DISCORD_ERROR_UNKNOWN_QUEST,
  DISCORD_WEB_FALLBACK_BUILD_NUMBER,
  DiscordAccountProfileSchema,
  extractDiscordAuthCodeFromAuthorizePayload,
  extractDiscordProxyTicket,
  extractDiscordQuestUserStatus,
  parseDiscordApiErrorDetail,
  parseDiscordQuestsPayload,
  parseDiscordUserBadgesPayload,
  parseDiscordUserProfileBadgesPayload,
  QUEST_ENROLL_LOCATION,
  resolveWindowsExecutablePath,
  SnowflakeIdSchema,
  type DiscordAccountProfile,
  type DiscordBadgesSnapshot,
  type DiscordQuest,
  type DiscordQuestUserStatus,
  type DiscordRawBadge,
  type DiscordUserProfileBadgesPayload,
  type QuestEnrollOptions,
} from '@discord-utils/shared';

const DEFAULT_REQUEST_TIMEOUT_MS = 25_000;

let serverClockOffsetMs = 0;
const executablePaths = new Map<string, string>();

export class DiscordLocalError extends Error {
  readonly status: number;
  readonly code?: number;
  /**
   * `undefined` means "not verified yet"; `true` means `/users/@me`
   * confirmed the token is invalid; `false` means the token is still valid.
   */
  readonly tokenInvalid?: boolean;

  constructor(message: string, status: number, code?: number, tokenInvalid?: boolean) {
    super(message);
    this.name = 'DiscordLocalError';
    this.status = status;
    this.code = code;
    this.tokenInvalid = tokenInvalid;
  }

  get isAuthError(): boolean {
    return this.status === 401 && this.tokenInvalid !== false;
  }

  get isTokenRejected(): boolean {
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

  get isQuestExpired(): boolean {
    return this.status === 404 && this.code === DISCORD_ERROR_QUEST_EXPIRED;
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
  executablePaths.clear();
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

function detectBrowserWebClient(): {
  os: string;
  osVersion: string;
  browser: string;
  browserVersion: string;
  userAgent: string;
} {
  const fallbackUa =
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/152.0.7977.167 Safari/537.36';
  const ua =
    typeof navigator !== 'undefined' &&
    typeof navigator.userAgent === 'string' &&
    navigator.userAgent.trim().length > 0
      ? navigator.userAgent.trim()
      : fallbackUa;

  let os = 'Windows';
  let osVersion = '10';
  if (/Mac OS X|Macintosh/i.test(ua)) {
    os = 'Mac OS X';
    const match = ua.match(/Mac OS X\s+([\d_]+)/i);
    osVersion = match?.[1] ? match[1].replace(/_/g, '.') : '10.15.7';
  } else if (/Android/i.test(ua)) {
    os = 'Android';
    const match = ua.match(/Android\s+([\d.]+)/i);
    osVersion = match?.[1] ?? '';
  } else if (/iPhone|iPad|iPod/i.test(ua)) {
    os = 'iOS';
    const match = ua.match(/OS\s+([\d_]+)/i);
    osVersion = match?.[1] ? match[1].replace(/_/g, '.') : '';
  } else if (/Linux/i.test(ua)) {
    os = 'Linux';
    osVersion = '';
  }

  let browser = 'Chrome';
  let browserVersion = '152.0.7977.167';
  const edgeMatch = ua.match(/Edg\/([\d.]+)/);
  const operaMatch = ua.match(/OPR\/([\d.]+)/);
  const firefoxMatch = ua.match(/Firefox\/([\d.]+)/);
  const chromeMatch = ua.match(/Chrome\/([\d.]+)/);
  const safariMatch = ua.match(/Version\/([\d.]+).*Safari\//);

  if (edgeMatch?.[1]) {
    browser = 'Edge';
    browserVersion = edgeMatch[1];
  } else if (operaMatch?.[1]) {
    browser = 'Opera';
    browserVersion = operaMatch[1];
  } else if (firefoxMatch?.[1]) {
    browser = 'Firefox';
    browserVersion = firefoxMatch[1];
  } else if (chromeMatch?.[1]) {
    browser = 'Chrome';
    browserVersion = chromeMatch[1];
  } else if (safariMatch?.[1]) {
    browser = 'Safari';
    browserVersion = safariMatch[1];
  }

  return { os, osVersion, browser, browserVersion, userAgent: ua };
}

export interface LocalBrowserClientContext {
  locale: string;
  timezone: string;
  clientSessionId: string;
  clientBuildNumber: number;
  browser: string;
  browserVersion: string;
  userAgent: string;
  os: string;
  osVersion: string;
}

/**
 * Returns the browser's locale, IANA timezone, deterministic per-token session
 * UUID, and browser identity fields so relayed play-quest heartbeats stay
 * aligned with Local Mode browser requests.
 */
export function getLocalBrowserClientContext(token?: string): LocalBrowserClientContext {
  const webClient = detectBrowserWebClient();
  return {
    locale: resolveBrowserLocale(),
    timezone: resolveBrowserTimezone(),
    clientSessionId: deriveDiscordSessionId(token ?? 'discord-utils-browser-session'),
    clientBuildNumber: DISCORD_WEB_FALLBACK_BUILD_NUMBER,
    browser: webClient.browser,
    browserVersion: webClient.browserVersion,
    userAgent: webClient.userAgent,
    os: webClient.os,
    osVersion: webClient.osVersion,
  };
}

function buildBrowserDiscordHeadersWithReferrer(
  token: string,
  options: { includeContentType?: boolean; referrerCurrent?: string },
  defaultReferrerCurrent: string,
): Record<string, string> {
  const { locale, timezone, clientSessionId } = getLocalBrowserClientContext(token);
  const webClient = detectBrowserWebClient();
  const referrerCurrent = options.referrerCurrent ?? defaultReferrerCurrent;

  const superProperties = encodeBase64Utf8(
    JSON.stringify({
      os: webClient.os,
      browser: webClient.browser,
      device: '',
      system_locale: locale,
      has_client_mods: false,
      browser_user_agent: webClient.userAgent,
      browser_version: webClient.browserVersion,
      os_version: webClient.osVersion,
      referrer: 'https://discord.com/',
      referring_domain: 'discord.com',
      referrer_current: referrerCurrent,
      referring_domain_current: 'discord.com',
      release_channel: 'stable',
      client_build_number: DISCORD_WEB_FALLBACK_BUILD_NUMBER,
      client_event_source: null,
      client_launch_id: clientSessionId,
      client_app_state: 'focused',
      client_heartbeat_session_id: clientSessionId,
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

/**
 * Builds CORS-safe Web-client Discord headers whose `X-Super-Properties` match
 * the user's actual browser identity. All browser-direct Discord requests use
 * the same identity and deterministic session ID for a given token.
 */
export function buildBrowserWebDiscordHeaders(
  token: string,
  options: { includeContentType?: boolean; referrerCurrent?: string } = {},
): Record<string, string> {
  return buildBrowserDiscordHeadersWithReferrer(token, options, 'https://discord.com/channels/@me');
}

/**
 * Builds CORS-safe Discord API headers for direct browser-to-Discord quest requests.
 * Forbidden Fetch headers (Origin, Referer, User-Agent, Sec-*) are intentionally
 * omitted because the browser controls them automatically. The claimed browser
 * identity matches the actual browser UA instead of mixing a fake Electron UA.
 */
export function buildBrowserDiscordHeaders(
  token: string,
  options: { includeContentType?: boolean; referrerCurrent?: string } = {},
): Record<string, string> {
  return buildBrowserDiscordHeadersWithReferrer(token, options, 'https://discord.com/quests');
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
    let rawAuthBody = '';
    try {
      rawAuthBody = await response.text();
    } catch {
      rawAuthBody = '';
    }
    const authDetail = parseDiscordApiErrorDetail(rawAuthBody);
    const baseMessage =
      options.authErrorMessage ??
      'The saved token for this account is no longer valid. Re-add the account with a fresh token.';
    const context = [
      options.action,
      `status ${response.status}`,
      authDetail.code === undefined ? null : `code ${authDetail.code}`,
      authDetail.message ?? null,
    ]
      .filter((part): part is string => part !== null)
      .join('; ');

    throw new DiscordLocalError(`${baseMessage} (${context})`, response.status, authDetail.code);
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
 * `GET /users/@me` with consistent browser `X-Super-Properties` so Discord sees
 * the user's own IP and real browser fingerprint instead of the server IP.
 */
export async function verifyTokenLocally(
  token: string,
  signal?: AbortSignal,
): Promise<DiscordAccountProfile> {
  const payload = await requestDiscordJson(`${DISCORD_API_BASE}/users/@me`, {
    method: 'GET',
    headers: buildBrowserWebDiscordHeaders(token, {
      includeContentType: false,
      referrerCurrent: 'https://discord.com/channels/@me',
    }),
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

const GENERIC_INVALID_TOKEN_MESSAGE =
  'The saved token for this account is no longer valid. Re-add the account with a fresh token.';
const TOKEN_STILL_VALID_MESSAGE =
  'Discord temporarily rejected this request, but your token is still valid. Try again.';

/**
 * Discord often returns a generic `401: Unauthorized` (code 0) for transient
 * fingerprint/session mismatches. Before clearing the cached token or asking
 * the user to re-add the account, probe `/users/@me` with the same identity.
 */
export async function classifyLocalAuthError(
  token: string,
  caught: unknown,
  signal?: AbortSignal,
): Promise<unknown> {
  if (
    !(caught instanceof DiscordLocalError) ||
    !caught.isTokenRejected ||
    caught.tokenInvalid !== undefined
  ) {
    return caught;
  }

  try {
    await verifyTokenLocally(token, signal);
    const message = caught.message.includes(GENERIC_INVALID_TOKEN_MESSAGE)
      ? caught.message.replace(GENERIC_INVALID_TOKEN_MESSAGE, TOKEN_STILL_VALID_MESSAGE)
      : caught.message;
    return new DiscordLocalError(message, caught.status, caught.code, false);
  } catch (probe: unknown) {
    if (probe instanceof DOMException && probe.name === 'AbortError') {
      throw probe;
    }
    if (probe instanceof DiscordLocalError && (probe.status === 401 || probe.status === 403)) {
      return new DiscordLocalError(caught.message, caught.status, caught.code, true);
    }
    return new DiscordLocalError(
      caught.message.includes(GENERIC_INVALID_TOKEN_MESSAGE)
        ? caught.message.replace(GENERIC_INVALID_TOKEN_MESSAGE, TOKEN_STILL_VALID_MESSAGE)
        : caught.message,
      caught.status,
      caught.code,
      false,
    );
  }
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

async function fetchUserBadgesDirectoryLocally(
  userId: string,
  headers: Record<string, string>,
  signal?: AbortSignal,
): Promise<unknown> {
  try {
    return await requestDiscordJson(`${DISCORD_API_BASE}/users/${userId}/badges`, {
      method: 'GET',
      headers,
      action: 'fetch Discord badges',
      signal,
    });
  } catch (caught: unknown) {
    if (caught instanceof DiscordLocalError && caught.isNotFound) {
      return requestDiscordJson(`https://canary.discord.com/api/v9/users/${userId}/badges`, {
        method: 'GET',
        headers,
        action: 'fetch Discord badges',
        signal,
      });
    }
    throw caught;
  }
}

/**
 * Fetches live Discord badges directly from the user's browser using
 * `GET /users/{userId}/badges` plus `GET /users/{userId}/profile` enrichment
 * so Nitro tenure, Server Boost tier, and all profile badges load via the
 * user's own IP in Local Mode.
 */
export async function fetchUserBadgesLocally(
  token: string,
  discordUserId: string,
  signal?: AbortSignal,
): Promise<DiscordBadgesSnapshot> {
  const userId = parseSnowflake(discordUserId, 'user');
  const headers = buildBrowserWebDiscordHeaders(token, {
    includeContentType: false,
    referrerCurrent: 'https://discord.com/channels/@me',
  });

  const [badgesResult, profileResult] = await Promise.allSettled([
    fetchUserBadgesDirectoryLocally(userId, headers, signal),
    requestDiscordJson(
      `${DISCORD_API_BASE}/users/${userId}/profile?with_mutual_guilds=false&with_mutual_friends=false&with_mutual_friends_count=false`,
      {
        method: 'GET',
        headers,
        action: 'fetch Discord profile badges',
        signal,
      },
    ),
  ]);

  if (signal?.aborted) {
    throw new DOMException('The operation was aborted.', 'AbortError');
  }

  let rawBadges: DiscordRawBadge[] | null = null;
  if (badgesResult.status === 'fulfilled') {
    const parsed = parseDiscordUserBadgesPayload(badgesResult.value);
    if (parsed) {
      rawBadges = parsed.badges;
    }
  }

  let profile: DiscordUserProfileBadgesPayload | null = null;
  if (profileResult.status === 'fulfilled') {
    profile = parseDiscordUserProfileBadgesPayload(profileResult.value);
  }

  if (!rawBadges && !profile) {
    if (badgesResult.status === 'rejected' && badgesResult.reason instanceof DiscordLocalError) {
      throw badgesResult.reason;
    }
    if (profileResult.status === 'rejected' && profileResult.reason instanceof DiscordLocalError) {
      throw profileResult.reason;
    }
    return createEmptyDiscordBadgesSnapshot('unavailable');
  }

  return buildDiscordBadgesSnapshot({
    rawBadges,
    profile,
    now: new Date(getLocalDiscordServerNowMs()),
  });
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

export async function resolveExecutablePathLocally(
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
