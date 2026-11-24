import { randomUUID } from 'node:crypto';

export const DISCORD_API_BASE = 'https://discord.com/api/v9';

// Desktop client identity matching the Discord desktop app. Discord uses these
// headers and super properties to determine quest eligibility (including video
// quests on /quests/@me) and to authorize quest enrollment and heartbeats.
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
let serverClockOffsetMs = 0;

export interface DiscordRequestHeaders {
  [header: string]: string;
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

/**
 * Builds the desktop-client headers Discord expects on quest requests.
 * Never logs or mutates the caller's token.
 */
export async function buildDiscordDesktopHeaders(
  token: string,
  options: { includeContentType?: boolean } = {},
): Promise<DiscordRequestHeaders> {
  const buildNumber = await resolveBuildNumber();
  const headers: DiscordRequestHeaders = {
    accept: '*/*',
    'accept-language': 'en-US;q=0.9',
    authorization: token,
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

  if (options.includeContentType !== false) {
    headers['content-type'] = 'application/json';
  }

  return headers;
}
