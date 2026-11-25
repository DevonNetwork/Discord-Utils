import { afterEach, beforeEach, describe, expect, it, vi, type Mock } from 'vitest';
import {
  buildDiscordDesktopHeaders,
  buildDiscordRemoteAuthHeaders,
  deriveDiscordTokenSessionId,
} from '../../../src/modules/accounts/discord-desktop-headers';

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

    expect(propsA.client_launch_id).not.toBe(propsB.client_launch_id);
    expect(propsA.client_heartbeat_session_id).toBe(propsA.client_launch_id);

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
    expect(customProps.referrer_current).toBe('https://discord.com/channels/@me');
    expect(customProps.client_launch_id).toBe(forwardedSessionId);
    expect(customProps.client_heartbeat_session_id).toBe(forwardedSessionId);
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
