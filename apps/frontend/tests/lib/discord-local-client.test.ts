import { DiscordQuestRewardType } from '@discord-utils/shared';
import { afterEach, beforeEach, describe, expect, it, vi, type Mock } from 'vitest';
import {
  buildBrowserDiscordHeaders,
  buildBrowserWebDiscordHeaders,
  classifyLocalAuthError,
  DiscordLocalError,
  enrollQuestLocally,
  fetchQuestsLocally,
  fetchUserBadgesLocally,
  getLocalBrowserClientContext,
  reportVideoProgressLocally,
  requestApplicationAuthCodeLocally,
  requestProxyTicketLocally,
  resetLocalDiscordClientStateForTests,
  sendHeartbeatLocally,
  verifyTokenLocally,
} from '@/lib/discord-local-client';

const QUEST_ID = '1553154139435835392';
const APP_ID = '545364944258990091';
const TOKEN = 'sample.local.discord.token.1234567890';

function makeRawQuest() {
  return {
    id: QUEST_ID,
    config: {
      id: QUEST_ID,
      config_version: 2,
      starts_at: '2026-10-14T17:00:00+00:00',
      expires_at: '2026-11-29T00:00:00+00:00',
      features: [],
      application: { id: APP_ID, name: 'Test Game' },
      assets: {},
      colors: { primary: '#5865F2', secondary: '#111216' },
      messages: { quest_name: 'Test Quest', game_title: 'Test Game' },
      task_config_v2: {
        tasks: {
          WATCH_VIDEO: { type: 'WATCH_VIDEO', target: 30 },
        },
        join_operator: 'or',
      },
      rewards_config: {
        assignment_method: 1,
        rewards: [
          {
            type: DiscordQuestRewardType.VIRTUAL_CURRENCY,
            messages: { name: '200 Orbs' },
            orb_quantity: 200,
          },
        ],
        platforms: [],
      },
    },
    user_status: null,
    targeted_content: [],
    preview: false,
  };
}

describe('discord-local-client', () => {
  let fetchMock: Mock<typeof fetch>;

  beforeEach(() => {
    resetLocalDiscordClientStateForTests();
    fetchMock = vi.fn<typeof fetch>();
    vi.stubGlobal('fetch', fetchMock);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('builds CORS-safe headers without forbidden browser headers and with base64 super properties', () => {
    const headers = buildBrowserDiscordHeaders(TOKEN, { includeContentType: false });

    expect(headers.Authorization).toBe(TOKEN);
    expect(headers['Content-Type']).toBeUndefined();
    expect(headers['X-Discord-Locale']).toBeTruthy();
    expect(headers['X-Discord-Timezone']).toBeTruthy();
    expect(headers['X-Super-Properties']).toBeTruthy();
    // Forbidden Fetch headers must not be set manually.
    expect(headers.Origin).toBeUndefined();
    expect(headers.Referer).toBeUndefined();
    expect(headers['User-Agent']).toBeUndefined();

    const decoded = JSON.parse(
      Buffer.from(headers['X-Super-Properties'] ?? '', 'base64').toString('utf8'),
    ) as Record<string, unknown>;
    expect(decoded.browser).not.toBe('Discord Client');
    expect(decoded.release_channel).toBe('stable');
    expect(String(decoded.browser_user_agent)).not.toContain('Electron/');
    expect(decoded.browser_user_agent).toBe(getLocalBrowserClientContext(TOKEN).userAgent);
    expect(decoded.browser_version).toBe('152.0.7977.167');
    expect(decoded.client_build_number).toBe(698700);
    expect(decoded.client_launch_id).toBe(getLocalBrowserClientContext(TOKEN).clientSessionId);
  });

  it('verifies a token directly against Discord /users/@me with browser web X-Super-Properties and credentials omitted', async () => {
    fetchMock.mockResolvedValue(
      Response.json({
        id: '175928847299117063',
        username: 'devon',
        global_name: 'Devon',
        discriminator: '0',
        avatar: 'abc',
        banner: null,
        accent_color: 0x5865f2,
      }),
    );

    const profile = await verifyTokenLocally(TOKEN);

    expect(profile.username).toBe('devon');
    const [url, init] = fetchMock.mock.calls[0] ?? [];
    expect(String(url)).toBe('https://discord.com/api/v9/users/@me');
    expect(init?.credentials).toBe('omit');
    expect(init?.cache).toBe('no-store');

    const headers = (init?.headers ?? {}) as Record<string, string>;
    expect(headers.Authorization).toBe(TOKEN);
    expect(headers['X-Discord-Locale']).toBeTruthy();
    expect(headers['X-Discord-Timezone']).toBeTruthy();
    expect(headers['X-Super-Properties']).toBeTruthy();
    expect(headers['Content-Type']).toBeUndefined();
    expect(headers.Origin).toBeUndefined();
    expect(headers.Referer).toBeUndefined();
    expect(headers['User-Agent']).toBeUndefined();

    const decoded = JSON.parse(
      Buffer.from(headers['X-Super-Properties'] ?? '', 'base64').toString('utf8'),
    ) as Record<string, unknown>;
    expect(decoded.browser).not.toBe('Discord Client');
    expect(decoded.referrer_current).toBe('https://discord.com/channels/@me');
    expect(decoded.client_launch_id).toBe(getLocalBrowserClientContext(TOKEN).clientSessionId);

    const webHeaders = buildBrowserWebDiscordHeaders(TOKEN, { includeContentType: false });
    const questHeaders = buildBrowserDiscordHeaders(TOKEN, { includeContentType: false });
    const webDecoded = JSON.parse(
      Buffer.from(webHeaders['X-Super-Properties'] ?? '', 'base64').toString('utf8'),
    ) as Record<string, unknown>;
    const questDecoded = JSON.parse(
      Buffer.from(questHeaders['X-Super-Properties'] ?? '', 'base64').toString('utf8'),
    ) as Record<string, unknown>;
    expect(webDecoded.browser).toBe(questDecoded.browser);
    expect(webDecoded.browser_user_agent).toBe(questDecoded.browser_user_agent);
    expect(webDecoded.browser_version).toBe(questDecoded.browser_version);
    expect(webDecoded.client_launch_id).toBe(questDecoded.client_launch_id);
    expect(webDecoded.client_build_number).toBe(questDecoded.client_build_number);
  });

  it('fetches quests directly from /quests/@me and skips unrecognized entries', async () => {
    fetchMock.mockResolvedValue(
      Response.json({
        quests: [makeRawQuest(), { malformed: true }],
      }),
    );

    const quests = await fetchQuestsLocally(TOKEN);
    expect(quests).toHaveLength(1);
    expect(quests[0]?.id).toBe(QUEST_ID);
  });

  it('throws DiscordLocalError with isAuthError on 401 and handles 404 expired quests', async () => {
    fetchMock.mockResolvedValueOnce(
      Response.json({ message: '401: Unauthorized', code: 0 }, { status: 401 }),
    );
    await expect(fetchQuestsLocally(TOKEN)).rejects.toMatchObject({
      name: 'DiscordLocalError',
      status: 401,
      isAuthError: true,
    });

    fetchMock.mockResolvedValueOnce(
      Response.json({ code: 260017, message: 'Quest expired' }, { status: 404 }),
    );
    await expect(enrollQuestLocally(TOKEN, QUEST_ID)).rejects.toMatchObject({
      name: 'DiscordLocalError',
      status: 404,
      code: 260017,
      isNotFound: true,
      isQuestExpired: true,
    });

    fetchMock.mockResolvedValueOnce(
      Response.json({ code: 260008, message: 'Unknown Quest' }, { status: 404 }),
    );
    await expect(enrollQuestLocally(TOKEN, QUEST_ID)).rejects.toMatchObject({
      name: 'DiscordLocalError',
      status: 404,
      code: 260008,
      isNotFound: true,
      isQuestExpired: false,
    });

    fetchMock.mockResolvedValueOnce(
      Response.json({ code: 50001, message: 'Missing Access' }, { status: 403 }),
    );
    await expect(enrollQuestLocally(TOKEN, QUEST_ID)).rejects.toMatchObject({
      name: 'DiscordLocalError',
      status: 403,
      code: 50001,
      isAuthError: false,
      isForbidden: true,
      message: 'Could not enroll in the quest: Missing Access (status 403).',
    });
  });

  it('sends video progress, resolves executable paths for heartbeats, and exchanges oauth/proxy tickets', async () => {
    fetchMock
      .mockResolvedValueOnce(
        Response.json({
          user_status: {
            quest_id: QUEST_ID,
            progress: { WATCH_VIDEO: { value: 12 } },
          },
        }),
      )
      .mockResolvedValueOnce(
        Response.json([
          {
            executables: [{ name: '>win64/testgame.exe', os: 'win32', is_launcher: false }],
          },
        ]),
      )
      .mockResolvedValueOnce(
        Response.json({
          user_status: {
            quest_id: QUEST_ID,
            stream_progress_seconds: 30,
          },
        }),
      )
      .mockResolvedValueOnce(
        Response.json({
          location: 'https://example.com/cb?code=AuthCode789',
        }),
      )
      .mockResolvedValueOnce(Response.json({ ticket: 'proxy-ticket-xyz' }));

    const videoStatus = await reportVideoProgressLocally(TOKEN, QUEST_ID, 12);
    expect(videoStatus?.progress?.WATCH_VIDEO?.value).toBe(12);

    const beatStatus = await sendHeartbeatLocally(TOKEN, QUEST_ID, {
      applicationId: APP_ID,
      applicationName: 'Test Game',
      terminal: false,
    });
    expect(beatStatus?.stream_progress_seconds).toBe(30);
    const heartbeatBody = JSON.parse(String(fetchMock.mock.calls[2]?.[1]?.body ?? '{}')) as {
      executable_path?: string;
    };
    expect(heartbeatBody.executable_path).toBe('win64/testgame.exe');

    const authCode = await requestApplicationAuthCodeLocally(TOKEN, APP_ID);
    expect(authCode).toBe('AuthCode789');

    const proxyTicket = await requestProxyTicketLocally(TOKEN, APP_ID);
    expect(proxyTicket).toBe('proxy-ticket-xyz');
  });

  it('keeps a generic 401 transient when /users/@me succeeds with the same identity', async () => {
    fetchMock.mockResolvedValueOnce(
      Response.json({ message: '401: Unauthorized', code: 0 }, { status: 401 }),
    );
    const caught = await fetchQuestsLocally(TOKEN).catch((error: unknown) => error);
    expect(caught).toBeInstanceOf(DiscordLocalError);

    fetchMock.mockResolvedValueOnce(
      Response.json({
        id: '175928847299117063',
        username: 'devon',
        global_name: 'Devon',
        discriminator: '0',
        avatar: 'abc',
        banner: null,
        accent_color: 0x5865f2,
      }),
    );

    const classified = await classifyLocalAuthError(TOKEN, caught);

    expect(classified).toBeInstanceOf(DiscordLocalError);
    const error = classified as DiscordLocalError;
    expect(error.status).toBe(401);
    expect(error.tokenInvalid).toBe(false);
    expect(error.isTokenRejected).toBe(true);
    expect(error.isAuthError).toBe(false);
    expect(error.message).toContain('token is still valid');
    expect(error.message).not.toContain('no longer valid');

    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(String(fetchMock.mock.calls[1]?.[0])).toBe('https://discord.com/api/v9/users/@me');
    const probeHeaders = (fetchMock.mock.calls[1]?.[1]?.headers ?? {}) as Record<string, string>;
    expect(probeHeaders.Authorization).toBe(TOKEN);
    expect(probeHeaders['X-Super-Properties']).toBe(
      buildBrowserWebDiscordHeaders(TOKEN, { includeContentType: false })['X-Super-Properties'],
    );
    expect(probeHeaders['X-Discord-Locale']).toBeTruthy();
    expect(probeHeaders['X-Discord-Timezone']).toBeTruthy();
  });

  it('confirms the token is invalid only when /users/@me also rejects it', async () => {
    fetchMock.mockResolvedValueOnce(
      Response.json({ message: '401: Unauthorized', code: 0 }, { status: 401 }),
    );
    const caught = await fetchQuestsLocally(TOKEN).catch((error: unknown) => error);

    fetchMock.mockResolvedValueOnce(
      Response.json({ message: '401: Unauthorized', code: 0 }, { status: 401 }),
    );
    const classified = await classifyLocalAuthError(TOKEN, caught);

    expect(classified).toBeInstanceOf(DiscordLocalError);
    const error = classified as DiscordLocalError;
    expect(error.status).toBe(401);
    expect(error.tokenInvalid).toBe(true);
    expect(error.isAuthError).toBe(true);
    expect(error.message).toContain('no longer valid');
  });

  it('passes through non-401 errors without probing /users/@me', async () => {
    const original = new DiscordLocalError('Forbidden', 403);
    const classified = await classifyLocalAuthError(TOKEN, original);

    expect(classified).toBe(original);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('returns deterministic browser identity and build number for heartbeat forwarding', () => {
    const first = getLocalBrowserClientContext(TOKEN);
    const repeated = getLocalBrowserClientContext(TOKEN);
    const other = getLocalBrowserClientContext('other.token.value');

    expect(first).toEqual(repeated);
    expect(first.clientSessionId).toBe(repeated.clientSessionId);
    expect(first.clientSessionId).not.toBe(other.clientSessionId);
    expect(first.clientBuildNumber).toBe(698_700);
    expect(first.browser).toBeTruthy();
    expect(first.browserVersion).toBeTruthy();
    expect(first.userAgent).toBeTruthy();
    expect(first.os).toBeTruthy();
  });

  it('maps network errors to DiscordLocalError without leaking tokens', async () => {
    fetchMock.mockRejectedValue(new TypeError('Failed to fetch'));

    try {
      await fetchQuestsLocally(TOKEN);
      expect.fail('Expected fetchQuestsLocally to reject');
    } catch (caught: unknown) {
      expect(caught).toBeInstanceOf(DiscordLocalError);
      expect((caught as DiscordLocalError).message).not.toContain(TOKEN);
    }
  });

  it('fetches live Discord badges and profile tenure in Local Mode with canary 404 fallback', async () => {
    const userId = '651322441989226499';
    fetchMock.mockImplementation((input) => {
      const url = String(input);
      if (url === `https://discord.com/api/v9/users/${userId}/badges`) {
        return Promise.resolve(new Response('Not Found', { status: 404 }));
      }
      if (url === `https://canary.discord.com/api/v9/users/${userId}/badges`) {
        return Promise.resolve(
          Response.json({
            badges: [
              {
                badge_id: 13,
                name: 'Legacy Username',
                description: 'Unlocked with the release of the username system.',
                info_label: 'julian2012#5708',
                simple_icon_raster_url: 'https://cdn.discordapp.com/badge-icons/legacy.png',
                owned: true,
              },
            ],
          }),
        );
      }
      if (url.startsWith(`https://discord.com/api/v9/users/${userId}/profile`)) {
        return Promise.resolve(
          Response.json({
            badges: [
              { id: 'premium_tenure_12_month_v2', description: 'Subscriber since 2025', icon: 'a' },
              { id: 'guild_booster_lvl4', description: 'Server boosting since 2026', icon: 'b' },
            ],
            premium_type: 2,
          }),
        );
      }
      return Promise.reject(new Error(`Unexpected URL: ${url}`));
    });

    const snapshot = await fetchUserBadgesLocally(TOKEN, userId);

    expect(snapshot.status).toBe('loaded');
    expect(snapshot.nitro.active).toBe(true);
    expect(snapshot.nitro.currentBadgeId).toBe('nitro-12');
    expect(snapshot.boost.active).toBe(true);
    expect(snapshot.boost.currentBadgeId).toBe('boost-6');
    expect(snapshot.badges.some((badge) => badge.name === 'Legacy Username')).toBe(true);
  });
});
