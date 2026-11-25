import { createHmac, randomBytes, randomUUID } from 'node:crypto';

export const DISCORD_API_BASE = 'https://discord.com/api/v9';

// Desktop client identity matching the Discord desktop app. Discord uses these
// headers and super properties to determine quest eligibility (including video
// quests on /quests/@me) and to authorize quest enrollment and heartbeats.
const CLIENT_VERSION = '1.0.1281';
const CHROME_VERSION = '152.0.7977.167';
const ELECTRON_VERSION = '44.9.3';
const CHROME_MAJOR_VERSION = CHROME_VERSION.split('.')[0];
export const DISCORD_DESKTOP_USER_AGENT =
  `Mozilla/5.0 (Windows NT 10.0; WOW64) AppleWebKit/537.36 (KHTML, like Gecko) ` +
  `discord/${CLIENT_VERSION} Chrome/${CHROME_VERSION} Electron/${ELECTRON_VERSION} Safari/537.36`;
const PROCESS_SESSION_SALT = randomBytes(32);
const FALLBACK_BUILD_NUMBER = 650200;
const BUILD_NUMBER_CACHE_TTL_MS = 24 * 60 * 60 * 1000;
const DEFAULT_LOCALE = 'en-US';
const DEFAULT_TIMEZONE = 'UTC';

let cachedBuildNumber = FALLBACK_BUILD_NUMBER;
let buildNumberCheckedAt = 0;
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
}

/**
 * Derives a stable, per-token UUIDv4 session identifier keyed with an ephemeral
 * per-process secret so distinct Discord accounts never share the same
 * `client_launch_id` / `client_heartbeat_session_id` across server requests.
 */
export function deriveDiscordTokenSessionId(token: string): string {
  const digest = createHmac('sha256', PROCESS_SESSION_SALT).update(token).digest();
  const bytes = Buffer.from(digest.subarray(0, 16));
  bytes[6] = ((bytes[6] ?? 0) & 0x0f) | 0x40;
  bytes[8] = ((bytes[8] ?? 0) & 0x3f) | 0x80;
  const hex = bytes.toString('hex');
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20, 32)}`;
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

async function buildSuperPropertiesHeader(options: {
  referrerCurrent: string;
  locale: string;
  sessionId: string;
}): Promise<string> {
  const buildNumber = await resolveBuildNumber();
  return Buffer.from(
    JSON.stringify({
      os: 'Windows',
      browser: 'Discord Client',
      device: '',
      system_locale: options.locale,
      has_client_mods: false,
      browser_user_agent: DISCORD_DESKTOP_USER_AGENT,
      browser_version: CHROME_VERSION,
      os_version: '10',
      referrer: 'https://discord.com/',
      referring_domain: 'discord.com',
      referrer_current: options.referrerCurrent,
      referring_domain_current: 'discord.com',
      release_channel: 'stable',
      client_build_number: buildNumber,
      client_event_source: null,
      client_launch_id: options.sessionId,
      client_app_state: 'focused',
      client_heartbeat_session_id: options.sessionId,
    }),
  ).toString('base64');
}

/**
 * Builds the desktop-client headers Discord expects on authenticated requests.
 * Never logs or mutates the caller's token.
 */
export async function buildDiscordDesktopHeaders(
  token: string,
  options: DiscordDesktopHeaderOptions = {},
): Promise<DiscordRequestHeaders> {
  const referrerCurrent = options.referrerCurrent ?? 'https://discord.com/quests';
  const locale = options.locale?.trim() || DEFAULT_LOCALE;
  const timezone = options.timezone?.trim() || DEFAULT_TIMEZONE;
  const sessionId = options.clientSessionId?.trim() || deriveDiscordTokenSessionId(token);

  const superProperties = await buildSuperPropertiesHeader({
    referrerCurrent,
    locale,
    sessionId,
  });
  const headers: DiscordRequestHeaders = {
    accept: '*/*',
    'accept-language': `${locale};q=0.9`,
    authorization: token,
    origin: 'https://discord.com',
    referer: referrerCurrent,
    'user-agent': DISCORD_DESKTOP_USER_AGENT,
    'sec-ch-ua': `"Chromium";v="${CHROME_MAJOR_VERSION}", "Google Chrome";v="${CHROME_MAJOR_VERSION}", "Not-A.Brand";v="99"`,
    'sec-ch-ua-mobile': '?0',
    'sec-ch-ua-platform': '"Windows"',
    'x-discord-locale': locale,
    'x-discord-timezone': timezone,
    'x-super-properties': superProperties,
  };

  if (options.includeContentType !== false) {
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
    'sec-ch-ua': `"Chromium";v="${CHROME_MAJOR_VERSION}", "Google Chrome";v="${CHROME_MAJOR_VERSION}", "Not-A.Brand";v="99"`,
    'sec-ch-ua-mobile': '?0',
    'sec-ch-ua-platform': '"Windows"',
    'user-agent': DISCORD_DESKTOP_USER_AGENT,
    'x-debug-options': 'bugReporterEnabled',
    'x-discord-locale': DEFAULT_LOCALE,
    'x-discord-timezone': DEFAULT_TIMEZONE,
    'x-super-properties': superProperties,
  };
}
