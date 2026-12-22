import { afterEach, beforeEach, describe, expect, it, vi, type Mock } from 'vitest';
import {
  buildDiscordDesktopHeaders,
  buildDiscordRemoteAuthHeaders,
  configureDiscordDesktopIdentity,
  deriveDiscordTokenSessionId,
  rememberDiscordTokenBrowserContext,
  resetDiscordDesktopIdentityForTests,
  resetDiscordTokenBrowserContextsForTests,
} from '../../../src/modules/accounts/discord-desktop-headers';

const BROWSER_CONTEXT = {
  browser: 'Chrome',
  browserVersion: '152.0.7977.167',
  userAgent:
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/152.0.7977.167 Safari/537.36',
  os: 'Windows',
  osVersion: '10',
  locale: 'en-US',
  timezone: 'Europe/London',
};

const UUID_V4_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function decodeSuperProperties(headerValue: string | undefined): Record<string, unknown> {
  return JSON.parse(Buffer.from(headerValue ?? '', 'base64').toString('utf8')) as Record<
    string,
    unknown
  >;
}

describe('discord-desktop-headers', () => {
  let fetchMock: Mock<typeof fetch>;

  beforeEach(() => {
    fetchMock = vi.fn<typeof fetch>(async () => {
      return new Response('<script>BUILD_NUMBER:"123456"</script>', { status: 200 });
    });
    vi.stubGlobal('fetch', fetchMock);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    resetDiscordDesktopIdentityForTests();
    resetDiscordTokenBrowserContextsForTests();
  });

  it('derives deterministic per-token UUIDv4 session IDs that differ across distinct accounts', () => {
    const firstA = deriveDiscordTokenSessionId('token-account-a');
    const firstB = deriveDiscordTokenSessionId('token-account-a');
    const second = deriveDiscordTokenSessionId('token-account-b');

    expect(firstA).toMatch(UUID_V4_PATTERN);
    expect(firstA).toBe(firstB);
    expect(second).toMatch(UUID_V4_PATTERN);
    expect(second).not.toBe(firstA);
  });

  it('isolates client session IDs across accounts and honors forwarded browser telemetry overrides', async () => {
    const headersA = await buildDiscordDesktopHeaders('token-account-a');
    const headersB = await buildDiscordDesktopHeaders('token-account-b');
    const propsA = decodeSuperProperties(headersA['x-super-properties']);
    const propsB = decodeSuperProperties(headersB['x-super-properties']);

    expect(propsA.client_launch_id).toBe(deriveDiscordTokenSessionId('token-account-a'));
    expect(propsA.client_launch_id).not.toBe(propsB.client_launch_id);
    expect(propsA.client_heartbeat_session_id).toMatch(UUID_V4_PATTERN);
    expect(propsA.client_heartbeat_session_id).not.toBe(propsA.client_launch_id);
    expect(propsA.client_heartbeat_session_id).not.toBe(propsB.client_heartbeat_session_id);
    expect(headersA['user-agent']).toContain('discord/1.0.175');
    expect(headersA['user-agent']).toContain('Chrome/152.0.7977.169');
    expect(headersA['user-agent']).toContain('Electron/44.12.1');
    expect(headersA['sec-ch-ua']).toContain('"Google Chrome";v="152"');
    expect(propsA.browser).toBe('Discord Client');
    expect(propsA.client_version).toBe('1.0.175');
    expect(propsA.browser_version).toBe('44.12.1');
    expect(propsA.client_build_number).toBe(698_224);
    expect(propsA.native_build_number).toBe(101_989);
    expect(propsA.os_version).toBe('10.0.26300');
    expect(propsA.os_sdk_version).toBe('26300');
    expect(propsA.os_build_revision).toBe('10251');
    expect(propsA.os_version_is_release).toBe(true);
    expect(propsA.design_id).toBe(4);

    const forwardedSessionId = '11111111-2222-4333-8444-555555555555';
    const customHeaders = await buildDiscordDesktopHeaders('token-account-a', {
      includeContentType: false,
      referrerCurrent: 'https://discord.com/channels/@me',
      locale: 'tr-TR',
      timezone: 'Europe/Istanbul',
      clientSessionId: forwardedSessionId,
    });

    expect(customHeaders['content-type']).toBeUndefined();
    expect(customHeaders.referer).toBe('https://discord.com/channels/@me');
    expect(customHeaders['x-discord-locale']).toBe('tr-TR');
    expect(customHeaders['x-discord-timezone']).toBe('Europe/Istanbul');
    expect(customHeaders['accept-language']).toBe('tr-TR;q=0.9');

    const customProps = decodeSuperProperties(customHeaders['x-super-properties']);
    expect(customProps.system_locale).toBe('tr-TR');
    expect(customProps.client_launch_id).toBe(forwardedSessionId);
    expect(customProps.client_heartbeat_session_id).toMatch(UUID_V4_PATTERN);
    expect(customProps.client_heartbeat_session_id).not.toBe(forwardedSessionId);
  });

  it('overrides desktop identity with forwarded browser identity for Local Mode heartbeats', async () => {
    const browserUserAgent =
      'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) ' +
      'Chrome/152.0.7977.167 Safari/537.36';
    const sessionId = deriveDiscordTokenSessionId('token-account-a');

    const headers = await buildDiscordDesktopHeaders('token-account-a', {
      locale: 'en-US',
      timezone: 'Europe/London',
      clientSessionId: sessionId,
      clientBuildNumber: 698_700,
      browser: 'Chrome',
      browserVersion: '152.0.7977.167',
      userAgent: browserUserAgent,
      os: 'Windows',
      osVersion: '10',
    });

    expect(headers['user-agent']).toBe(browserUserAgent);
    expect(headers['sec-ch-ua']).toContain('"Google Chrome";v="152"');
    expect(headers['sec-ch-ua-platform']).toBe('"Windows"');
    expect(headers['x-discord-locale']).toBe('en-US');
    expect(headers['x-discord-timezone']).toBe('Europe/London');

    const props = decodeSuperProperties(headers['x-super-properties']);
    expect(props.browser).toBe('Chrome');
    expect(props.browser_user_agent).toBe(browserUserAgent);
    expect(props.browser_version).toBe('152.0.7977.167');
    expect(props.os).toBe('Windows');
    expect(props.os_version).toBe('10');
    expect(props.client_build_number).toBe(698_700);
    expect(props.referrer_current).toBe('https://discord.com/quests');
    expect(props.client_launch_id).toBe(sessionId);
    expect(props.client_heartbeat_session_id).toBe(sessionId);
  });

  it('reuses remembered browser context for the same token and clears it when reset', async () => {
    rememberDiscordTokenBrowserContext('token-account-browser', BROWSER_CONTEXT);

    const browserHeaders = await buildDiscordDesktopHeaders('token-account-browser', {
      includeContentType: false,
    });
    expect(browserHeaders['user-agent']).toBe(BROWSER_CONTEXT.userAgent);
    expect(browserHeaders['x-discord-locale']).toBe('en-US');
    expect(browserHeaders['x-discord-timezone']).toBe('Europe/London');
    const browserProps = decodeSuperProperties(browserHeaders['x-super-properties']);
    expect(browserProps.browser).toBe('Chrome');
    expect(browserProps.browser_version).toBe(BROWSER_CONTEXT.browserVersion);
    expect(browserProps.client_build_number).toBe(698_700);
    expect(browserProps.client_heartbeat_session_id).toBe(browserProps.client_launch_id);

    const desktopHeaders = await buildDiscordDesktopHeaders('token-account-browser', {
      includeContentType: false,
      useDesktopUserAgent: true,
    });
    expect(desktopHeaders['user-agent']).toContain('discord/1.0.175');
    const desktopProps = decodeSuperProperties(desktopHeaders['x-super-properties']);
    expect(desktopProps.browser).toBe('Chrome');
    expect(desktopProps.browser_user_agent).toBe(BROWSER_CONTEXT.userAgent);

    rememberDiscordTokenBrowserContext('token-account-browser', null);
    const resetHeaders = await buildDiscordDesktopHeaders('token-account-browser');
    expect(resetHeaders['user-agent']).toContain('discord/1.0.175');
    const resetProps = decodeSuperProperties(resetHeaders['x-super-properties']);
    expect(resetProps.browser).toBe('Discord Client');
  });

  it('switches to the legacy Electron profile and honors field overrides', async () => {
    configureDiscordDesktopIdentity({ profile: 'electron' });
    const electronHeaders = await buildDiscordDesktopHeaders('token-account-a');
    const electronProps = decodeSuperProperties(electronHeaders['x-super-properties']);

    expect(electronHeaders['user-agent']).toContain('discord/1.0.9275');
    expect(electronHeaders['user-agent']).toContain('Electron/44.13.2');
    expect(electronProps.client_version).toBe('1.0.9275');
    expect(electronProps.browser_version).toBe('44.13.2');
    expect(electronProps.client_build_number).toBe(698_700);
    expect(electronProps.native_build_number).toBe(101_988);
    expect(electronProps.design_id).toBeUndefined();

    configureDiscordDesktopIdentity({
      profile: 'phoenix',
      clientVersion: '1.0.200',
      clientBuildNumber: 700_000,
      nativeBuildNumber: 102_000,
    });
    const customHeaders = await buildDiscordDesktopHeaders('token-account-a');
    const customProps = decodeSuperProperties(customHeaders['x-super-properties']);
    expect(customHeaders['user-agent']).toContain('discord/1.0.200');
    expect(customProps.client_build_number).toBe(700_000);
    expect(customProps.native_build_number).toBe(102_000);
  });

  it('keeps Phoenix defaults when environment identity overrides are undefined', async () => {
    configureDiscordDesktopIdentity({
      profile: 'phoenix',
      clientVersion: undefined,
      clientBuildNumber: undefined,
      nativeBuildNumber: undefined,
      chromeVersion: undefined,
      electronVersion: undefined,
      osVersion: undefined,
      osSdkVersion: undefined,
      osBuildRevision: undefined,
    });
    const headers = await buildDiscordDesktopHeaders('token-account-a');
    const props = decodeSuperProperties(headers['x-super-properties']);

    expect(headers['user-agent']).toContain('discord/1.0.175');
    expect(headers['user-agent']).toContain('Chrome/152.0.7977.169');
    expect(headers['user-agent']).toContain('Electron/44.12.1');
    expect(props.client_build_number).toBe(698_224);
    expect(props.native_build_number).toBe(101_989);
  });

  it('generates distinct session IDs for each Remote Auth QR ticket exchange', async () => {
    const first = decodeSuperProperties(
      (await buildDiscordRemoteAuthHeaders())['x-super-properties'],
    );
    const second = decodeSuperProperties(
      (await buildDiscordRemoteAuthHeaders())['x-super-properties'],
    );

    expect(String(first.client_launch_id)).toMatch(UUID_V4_PATTERN);
    expect(String(second.client_launch_id)).toMatch(UUID_V4_PATTERN);
    expect(first.client_launch_id).not.toBe(second.client_launch_id);
  });
});
