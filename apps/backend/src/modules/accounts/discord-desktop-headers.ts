import { createHash, randomUUID } from 'node:crypto';
import {
  deriveDiscordSessionId,
  DISCORD_WEB_FALLBACK_BUILD_NUMBER,
  resolveDiscordDesktopIdentity,
  type DiscordBrowserClientContext,
  type DiscordDesktopClientIdentity,
  type DiscordDesktopClientProfileName,
  type DiscordDesktopClientProfileOverrides,
} from '@discord-utils/shared';

export const DISCORD_API_BASE = 'https://discord.com/api/v9';

const DEFAULT_LOCALE = 'en-US';
const DEFAULT_TIMEZONE = 'UTC';

export interface DiscordDesktopIdentityConfig extends DiscordDesktopClientProfileOverrides {
  profile?: DiscordDesktopClientProfileName;
}

// Default to the Rust/Phoenix desktop identity. The backend can switch to the
// legacy Electron profile or override individual version/build fields through
// environment configuration so future Discord client updates stay supported.
let activeDesktopIdentity: DiscordDesktopClientIdentity = resolveDiscordDesktopIdentity('phoenix');

export function configureDiscordDesktopIdentity(config: DiscordDesktopIdentityConfig = {}): void {
  const { profile, ...overrides } = config;
  activeDesktopIdentity = resolveDiscordDesktopIdentity(profile ?? 'phoenix', overrides);
}

export function getDiscordDesktopIdentity(): DiscordDesktopClientIdentity {
  return activeDesktopIdentity;
}

export function getDiscordDesktopUserAgent(): string {
  return activeDesktopIdentity.userAgent;
}

export function resetDiscordDesktopIdentityForTests(): void {
  configureDiscordDesktopIdentity();
}

// Browser-minted tokens must be used with the browser web-client fingerprint
// (not a desktop Electron/Phoenix fingerprint) or Discord revokes them soon
// after the first backend call. Contexts are keyed by a hash of the token so
// the raw token is not used as a map key.
const MAX_TOKEN_BROWSER_CONTEXTS = 5_000;
const tokenBrowserContexts = new Map<string, DiscordBrowserClientContext>();

function hashTokenContextKey(token: string): string {
  return createHash('sha256').update(token).digest('hex');
}

export function rememberDiscordTokenBrowserContext(
  token: string,
  context: DiscordBrowserClientContext | null | undefined,
): void {
  if (!token) {
    return;
  }
  const key = hashTokenContextKey(token);
  if (context) {
    tokenBrowserContexts.delete(key);
    if (tokenBrowserContexts.size >= MAX_TOKEN_BROWSER_CONTEXTS) {
      const oldestKey = tokenBrowserContexts.keys().next().value;
      if (oldestKey !== undefined) {
        tokenBrowserContexts.delete(oldestKey);
      }
    }
    tokenBrowserContexts.set(key, context);
  } else {
    tokenBrowserContexts.delete(key);
  }
}

export function getDiscordTokenBrowserContext(token: string): DiscordBrowserClientContext | null {
  if (!token) {
    return null;
  }
  return tokenBrowserContexts.get(hashTokenContextKey(token)) ?? null;
}

export function resetDiscordTokenBrowserContextsForTests(): void {
  tokenBrowserContexts.clear();
}

let serverClockOffsetMs = 0;

export interface DiscordRequestHeaders {
  [header: string]: string;
}

export interface DiscordDesktopHeaderOptions {
  includeContentType?: boolean;
  referrerCurrent?: string;
  locale?: string;
  timezone?: string;
  clientSessionId?: string;
  /** Browser identity forwarded by Local Mode so relayed heartbeats match browser requests. */
  clientBuildNumber?: number;
  browser?: string;
  browserVersion?: string;
  userAgent?: string;
  os?: string;
  osVersion?: string;
  /**
   * Keeps browser web-client X-Super-Properties but sends the active desktop
   * Electron/Phoenix User-Agent header. Discord's play-quest heartbeat endpoint
   * requires an Electron-style User-Agent while the token still needs matching
   * browser super-properties to survive.
   */
  useDesktopUserAgent?: boolean;
}

/**
 * Derives a stable, per-token UUIDv4 session identifier using the same
 * deterministic helper as the browser client, so restarting the backend or
 * reloading the browser never rotates the session ID for the same token.
 */
export function deriveDiscordTokenSessionId(token: string): string {
  return deriveDiscordSessionId(token);
}

/**
 * Records the offset between Discord's authoritative UTC `Date` HTTP header
 * and local wall-clock time so time-paced requests stay aligned even if the
 * host machine's clock is skewed.
 */
export function recordDiscordServerDate(dateHeader: string | null): void {
  if (!dateHeader) {
    return;
  }
  const serverMs = Date.parse(dateHeader);
  if (Number.isFinite(serverMs)) {
    serverClockOffsetMs = serverMs - Date.now();
  }
}

/** Returns the current timestamp adjusted to Discord's last observed server clock. */
export function getDiscordServerNowMs(): number {
  return Date.now() + serverClockOffsetMs;
}

interface DiscordClientIdentity {
  os: string;
  osVersion: string;
  browser: string;
  browserVersion: string;
  userAgent: string;
  clientBuildNumber?: number;
}

function resolveClientIdentity(options: DiscordDesktopHeaderOptions): DiscordClientIdentity {
  const hasBrowserOverride = Boolean(options.browser || options.userAgent);
  if (hasBrowserOverride) {
    return {
      os: options.os?.trim() || 'Windows',
      osVersion: options.osVersion?.trim() || '10',
      browser: options.browser?.trim() || 'Chrome',
      browserVersion: options.browserVersion?.trim() || activeDesktopIdentity.chromeVersion,
      userAgent: options.userAgent?.trim() || activeDesktopIdentity.userAgent,
      clientBuildNumber: options.clientBuildNumber,
    };
  }

  return {
    os: options.os?.trim() || 'Windows',
    osVersion: options.osVersion?.trim() || activeDesktopIdentity.osVersion,
    browser: 'Discord Client',
    browserVersion: options.browserVersion?.trim() || activeDesktopIdentity.electronVersion,
    userAgent: options.userAgent?.trim() || activeDesktopIdentity.userAgent,
    clientBuildNumber: options.clientBuildNumber ?? activeDesktopIdentity.clientBuildNumber,
  };
}

function resolveChromeMajorVersion(browserVersion: string): string {
  const major = browserVersion.split('.')[0];
  return major && /^\d+$/.test(major) ? major : (activeDesktopIdentity.chromeMajorVersion ?? '152');
}

function formatSecChUa(browser: string, browserVersion: string): string {
  if (browser === 'Discord Client') {
    return activeDesktopIdentity.secChUa;
  }
  const major = resolveChromeMajorVersion(browserVersion);
  const brand =
    browser === 'Edge' ? 'Microsoft Edge' : browser === 'Opera' ? 'Opera' : 'Google Chrome';
  return `"Chromium";v="${major}", "${brand}";v="${major}", "Not-A.Brand";v="99"`;
}

async function buildSuperPropertiesHeader(options: {
  referrerCurrent: string;
  locale: string;
  sessionId: string;
  identity: DiscordClientIdentity;
}): Promise<string> {
  const isDesktopClient = options.identity.browser === 'Discord Client';
  const buildNumber =
    options.identity.clientBuildNumber ??
    (isDesktopClient ? activeDesktopIdentity.clientBuildNumber : DISCORD_WEB_FALLBACK_BUILD_NUMBER);
  // Browser-direct requests reuse the deterministic launch session ID for both
  // fields, so backend calls that claim the browser identity must match exactly.
  const heartbeatSessionId = isDesktopClient
    ? deriveDiscordSessionId(`heartbeat:${options.sessionId}`)
    : options.sessionId;
  const properties: Record<string, unknown> = {
    os: options.identity.os,
    browser: options.identity.browser,
    system_locale: options.locale,
    has_client_mods: false,
    browser_user_agent: options.identity.userAgent,
    browser_version: options.identity.browserVersion,
    os_version: options.identity.osVersion,
    release_channel: 'stable',
    client_build_number: buildNumber,
    client_event_source: null,
    client_launch_id: options.sessionId,
    client_app_state: 'focused',
    client_heartbeat_session_id: heartbeatSessionId,
  };

  if (isDesktopClient) {
    properties.client_version = activeDesktopIdentity.clientVersion;
    properties.os_version_is_release = true;
    properties.os_sdk_version = activeDesktopIdentity.osSdkVersion;
    properties.os_arch = 'x64';
    properties.app_arch = 'x64';
    properties.os_build_revision = activeDesktopIdentity.osBuildRevision;
    properties.native_build_number = activeDesktopIdentity.nativeBuildNumber;
    if (activeDesktopIdentity.designId !== undefined) {
      properties.design_id = activeDesktopIdentity.designId;
    }
  } else {
    properties.device = '';
    properties.referrer = 'https://discord.com/';
    properties.referring_domain = 'discord.com';
    properties.referrer_current = options.referrerCurrent;
    properties.referring_domain_current = 'discord.com';
  }

  return Buffer.from(JSON.stringify(properties)).toString('base64');
}

/**
 * Builds the desktop-client headers Discord expects on authenticated requests.
 * When Local Mode forwards its browser identity, those fields override the
 * desktop defaults so relayed requests match browser-direct requests.
 * Never logs or mutates the caller's token.
 */
export async function buildDiscordDesktopHeaders(
  token: string,
  options: DiscordDesktopHeaderOptions = {},
): Promise<DiscordRequestHeaders> {
  const storedBrowserContext = getDiscordTokenBrowserContext(token);
  const resolvedOptions: DiscordDesktopHeaderOptions = storedBrowserContext
    ? {
        ...options,
        locale: options.locale ?? storedBrowserContext.locale,
        timezone: options.timezone ?? storedBrowserContext.timezone,
        clientBuildNumber: options.clientBuildNumber ?? DISCORD_WEB_FALLBACK_BUILD_NUMBER,
        browser: options.browser ?? storedBrowserContext.browser,
        browserVersion: options.browserVersion ?? storedBrowserContext.browserVersion,
        userAgent: options.userAgent ?? storedBrowserContext.userAgent,
        os: options.os ?? storedBrowserContext.os,
        osVersion: options.osVersion ?? storedBrowserContext.osVersion,
      }
    : options;

  const referrerCurrent = resolvedOptions.referrerCurrent ?? 'https://discord.com/quests';
  const locale = resolvedOptions.locale?.trim() || DEFAULT_LOCALE;
  const timezone = resolvedOptions.timezone?.trim() || DEFAULT_TIMEZONE;
  const sessionId = resolvedOptions.clientSessionId?.trim() || deriveDiscordTokenSessionId(token);
  const identity = resolveClientIdentity(resolvedOptions);

  const superProperties = await buildSuperPropertiesHeader({
    referrerCurrent,
    locale,
    sessionId,
    identity,
  });
  const headers: DiscordRequestHeaders = {
    accept: '*/*',
    'accept-language': `${locale};q=0.9`,
    authorization: token,
    origin: 'https://discord.com',
    referer: referrerCurrent,
    'user-agent': resolvedOptions.useDesktopUserAgent
      ? activeDesktopIdentity.userAgent
      : identity.userAgent,
    'sec-ch-ua': formatSecChUa(identity.browser, identity.browserVersion),
    'sec-ch-ua-mobile': '?0',
    'sec-ch-ua-platform': `"${identity.os}"`,
    'x-discord-locale': locale,
    'x-discord-timezone': timezone,
    'x-super-properties': superProperties,
  };

  if (resolvedOptions.includeContentType !== false) {
    headers['content-type'] = 'application/json';
  }

  return headers;
}

/**
 * Builds unauthenticated desktop-client headers for Discord Remote Auth v2
 * ticket exchanges (`POST /users/@me/remote-auth/login`).
 */
export async function buildDiscordRemoteAuthHeaders(): Promise<DiscordRequestHeaders> {
  const superProperties = await buildSuperPropertiesHeader({
    referrerCurrent: 'https://discord.com/channels/@me',
    locale: DEFAULT_LOCALE,
    sessionId: randomUUID(),
    identity: resolveClientIdentity({}),
  });
  return {
    accept: '*/*',
    'accept-language': DEFAULT_LOCALE,
    'content-type': 'application/json',
    origin: 'https://discord.com',
    referer: 'https://discord.com/channels/@me',
    'sec-fetch-dest': 'empty',
    'sec-fetch-mode': 'cors',
    'sec-fetch-site': 'same-origin',
    'sec-ch-ua': formatSecChUa('Discord Client', activeDesktopIdentity.chromeVersion),
    'sec-ch-ua-mobile': '?0',
    'sec-ch-ua-platform': '"Windows"',
    'user-agent': activeDesktopIdentity.userAgent,
    'x-debug-options': 'bugReporterEnabled',
    'x-discord-locale': DEFAULT_LOCALE,
    'x-discord-timezone': DEFAULT_TIMEZONE,
    'x-super-properties': superProperties,
  };
}
