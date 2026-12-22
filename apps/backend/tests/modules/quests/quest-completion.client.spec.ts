import { BadRequestException, ForbiddenException, Logger, NotFoundException } from '@nestjs/common';
import type { ConfigService } from '@nestjs/config';
import { afterEach, beforeEach, describe, expect, it, vi, type Mock } from 'vitest';
import type { AppEnv } from '../../../src/config/env.validation';
import { resetDiscordDesktopIdentityForTests } from '../../../src/modules/accounts/discord-desktop-headers';
import {
  QuestCompletionClient,
  QuestExpiredException,
} from '../../../src/modules/quests/quest-completion.client';
import { resetDiscordTokenBrowserContextsForTests } from '../../../src/modules/accounts/discord-desktop-headers';

const QUEST_ID = '1553154139435835392';
const APP_ID = '545364944258990091';
const TOKEN = 'user-token-secret';
const API = 'https://discord.com/api/v9';

describe('QuestCompletionClient', () => {
  let fetchMock: Mock<typeof fetch>;
  let queue: Response[];

  beforeEach(() => {
    queue = [];
    fetchMock = vi.fn<typeof fetch>(async (input) => {
      const url = String(input);
      if (url === 'https://discord.com/app') {
        return new Response('<script>BUILD_NUMBER:"123456"</script>', { status: 200 });
      }
      if (url.includes('/applications/public')) {
        return Response.json([
          { executables: [{ name: '>Game-Win64-Shipping.exe', os: 'win32' }] },
        ]);
      }
      return queue.shift() ?? Response.json({});
    });
    vi.stubGlobal('fetch', fetchMock);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    resetDiscordDesktopIdentityForTests();
    resetDiscordTokenBrowserContextsForTests();
  });

  function callFor(fragment: string): { url: string; init: RequestInit } {
    const call = fetchMock.mock.calls.find((entry) => String(entry[0]).includes(fragment));
    expect(call, `request for ${fragment}`).toBeDefined();
    return { url: String(call?.[0]), init: (call?.[1] ?? {}) as RequestInit };
  }

  it('enrolls through the same Discord endpoint and payload as the desktop client', async () => {
    queue.push(
      Response.json({
        user_id: '123',
        quest_id: QUEST_ID,
        enrolled_at: '2026-11-24T00:00:00+00:00',
      }),
    );

    const status = await new QuestCompletionClient().enrollQuest(TOKEN, QUEST_ID, {
      trafficMetadataSealed: 'sealed-blob',
    });

    const { url, init } = callFor(`/quests/${QUEST_ID}/enroll`);
    expect(url).toBe(`${API}/quests/${QUEST_ID}/enroll`);
    expect(init.method).toBe('POST');
    expect(JSON.parse(String(init.body))).toEqual({
      location: 11,
      is_targeted: false,
      metadata_raw: null,
      metadata_sealed: null,
      traffic_metadata_raw: null,
      traffic_metadata_sealed: 'sealed-blob',
    });
    expect(status?.enrolled_at).toBe('2026-11-24T00:00:00+00:00');
    const headers = init.headers as Record<string, string>;
    expect(headers.authorization).toBe(TOKEN);
    expect(headers['x-super-properties']).toBeTruthy();
    expect(headers['user-agent']).toContain('discord/');
    expect(headers.origin).toBe('https://discord.com');
  });

  it('surfaces Discord 404 quest error reasons clearly without leaking tokens', async () => {
    queue.push(
      Response.json({ message: 'Quest has expired', code: 260017 }, { status: 404 }),
      Response.json({ message: 'Unknown Quest', code: 260008 }, { status: 404 }),
    );
    const client = new QuestCompletionClient();

    const expiredError = await client.enrollQuest(TOKEN, QUEST_ID).catch((err: unknown) => err);
    expect(expiredError).toBeInstanceOf(QuestExpiredException);
    expect(expiredError).toBeInstanceOf(NotFoundException);
    expect((expiredError as Error).message).toBe(
      'Could not enroll in the quest: This quest has expired on Discord (status 404).',
    );
    const unknownError = await client.enrollQuest(TOKEN, QUEST_ID).catch((err: unknown) => err);
    expect(unknownError).toBeInstanceOf(NotFoundException);
    expect(unknownError).not.toBeInstanceOf(QuestExpiredException);
    expect((unknownError as Error).message).toBe(
      'Could not enroll in the quest: Discord reported this quest is unavailable or no longer active (status 404).',
    );
  });

  it('throws BadRequestException when Discord rejects video progress with 400', async () => {
    queue.push(
      Response.json(
        { message: '400: Bad Request', code: 0 },
        { status: 400, headers: { Date: new Date().toUTCString() } },
      ),
    );

    await expect(
      new QuestCompletionClient().reportVideoProgress(TOKEN, QUEST_ID, 30),
    ).rejects.toThrow(BadRequestException);
  });

  it('reports video progress as a playback timestamp', async () => {
    queue.push(Response.json({}));

    await new QuestCompletionClient().reportVideoProgress(TOKEN, QUEST_ID, 42);

    const { url, init } = callFor(`/quests/${QUEST_ID}/video-progress`);
    expect(url).toBe(`${API}/quests/${QUEST_ID}/video-progress`);
    expect(JSON.parse(String(init.body))).toEqual({ timestamp: 42 });
  });

  it('sends play heartbeats with the desktop executable path', async () => {
    queue.push(Response.json({ quest_id: QUEST_ID, progress: { PLAY_ON_DESKTOP: { value: 12 } } }));

    const status = await new QuestCompletionClient().sendHeartbeat(TOKEN, QUEST_ID, {
      applicationId: APP_ID,
      applicationName: 'Test Game',
    });

    const { url, init } = callFor(`/quests/${QUEST_ID}/heartbeat`);
    expect(url).toBe(`${API}/quests/${QUEST_ID}/heartbeat`);
    expect(JSON.parse(String(init.body))).toEqual({
      application_id: APP_ID,
      terminal: false,
      executable_path: 'Game-Win64-Shipping.exe',
    });
    expect(status?.progress?.['PLAY_ON_DESKTOP']?.value).toBe(12);
  });

  it('skips server-side /applications/public lookup and keeps browser fingerprints with a Phoenix desktop heartbeat UA', async () => {
    queue.push(Response.json({ quest_id: QUEST_ID, progress: { PLAY_ON_DESKTOP: { value: 30 } } }));
    const sessionId = '11111111-2222-4333-8444-555555555555';
    const browserUserAgent = 'Mozilla/5.0 Chrome/152.0.7977.167 Safari/537.36';

    const status = await new QuestCompletionClient().sendHeartbeat(TOKEN, QUEST_ID, {
      applicationId: APP_ID,
      applicationName: 'Test Game',
      executablePath: 'win64/browser-resolved.exe',
      locale: 'tr-TR',
      timezone: 'Europe/Istanbul',
      clientSessionId: sessionId,
      clientBuildNumber: 698_700,
      browser: 'Chrome',
      browserVersion: '152.0.7977.167',
      browserUserAgent,
      os: 'Windows',
      osVersion: '10',
    });

    expect(
      fetchMock.mock.calls.some((entry) => String(entry[0]).includes('/applications/public')),
    ).toBe(false);
    const heartbeatCalls = fetchMock.mock.calls.filter((entry) =>
      String(entry[0]).includes(`/quests/${QUEST_ID}/heartbeat`),
    );
    expect(heartbeatCalls).toHaveLength(1);
    const { init } = callFor(`/quests/${QUEST_ID}/heartbeat`);
    expect(JSON.parse(String(init.body))).toEqual({
      application_id: APP_ID,
      terminal: false,
      executable_path: 'win64/browser-resolved.exe',
    });

    const headers = init.headers as Record<string, string>;
    expect(headers['x-discord-locale']).toBe('tr-TR');
    expect(headers['x-discord-timezone']).toBe('Europe/Istanbul');
    expect(headers['user-agent']).toContain('discord/1.0.175');
    expect(headers['user-agent']).toContain('Electron/44.12.1');
    expect(headers['sec-ch-ua']).toContain('"Google Chrome";v="152"');
    const superProps = JSON.parse(
      Buffer.from(headers['x-super-properties'] ?? '', 'base64').toString('utf8'),
    ) as Record<string, unknown>;
    expect(superProps.browser).toBe('Chrome');
    expect(superProps.browser_user_agent).toBe(browserUserAgent);
    expect(superProps.browser_version).toBe('152.0.7977.167');
    expect(superProps.os).toBe('Windows');
    expect(superProps.os_version).toBe('10');
    expect(superProps.client_build_number).toBe(698_700);
    expect(superProps.client_version).toBeUndefined();
    expect(superProps.native_build_number).toBeUndefined();
    expect(superProps.referrer_current).toBe('https://discord.com/quests');
    expect(superProps.client_launch_id).toBe(sessionId);
    expect(superProps.client_heartbeat_session_id).toBe(sessionId);
    expect(status?.progress?.['PLAY_ON_DESKTOP']?.value).toBe(30);
  });

  it('probes /users/@me with the same desktop identity when a heartbeat is rejected with 401', async () => {
    queue.push(
      Response.json({ message: '401: Unauthorized', code: 0 }, { status: 401 }),
      Response.json({ id: '123', username: 'devon' }),
    );

    await expect(
      new QuestCompletionClient().sendHeartbeat(TOKEN, QUEST_ID, {
        applicationId: APP_ID,
        executablePath: 'win64/browser-resolved.exe',
        locale: 'en-US',
        timezone: 'Africa/Cairo',
        clientSessionId: '11111111-2222-4333-8444-555555555555',
        browser: 'Chrome',
        browserVersion: '152.0.7977.167',
        browserUserAgent: 'Mozilla/5.0 Chrome/152.0.7977.167 Safari/537.36',
      }),
    ).rejects.toThrow('Discord rejected this request, but the account token is still valid');

    const heartbeatCalls = fetchMock.mock.calls.filter((entry) =>
      String(entry[0]).includes(`/quests/${QUEST_ID}/heartbeat`),
    );
    expect(heartbeatCalls).toHaveLength(1);
    const heartbeatHeaders = (heartbeatCalls[0]?.[1]?.headers ?? {}) as Record<string, string>;
    const probeCall = fetchMock.mock.calls.find((entry) => String(entry[0]).endsWith('/users/@me'));
    expect(probeCall).toBeDefined();
    const probeHeaders = (probeCall?.[1]?.headers ?? {}) as Record<string, string>;
    expect(heartbeatHeaders['user-agent']).toContain('discord/1.0.175');
    expect(probeHeaders['user-agent']).toBe(heartbeatHeaders['user-agent']);
    expect(probeHeaders['x-super-properties']).toBe(heartbeatHeaders['x-super-properties']);
  });

  it('completes achievement quests through the activity app proxy', async () => {
    queue.push(
      Response.json({ location: `https://discord.com/oauth2/authorized?code=abc123` }),
      Response.json({ ticket: 'proxy-ticket-value' }),
      Response.json({ token: 'header.payload.signature' }),
      Response.json({ status: 'ok' }),
    );

    const client = new QuestCompletionClient();
    const authCode = await client.requestApplicationAuthCode(TOKEN, APP_ID);
    const proxyTicket = await client.requestProxyTicket(TOKEN, APP_ID);
    const completed = await client.completeAchievementQuest({
      applicationId: APP_ID,
      authCode: authCode ?? '',
      progress: 60,
      questId: QUEST_ID,
      proxyTicket,
    });

    expect(completed).toBe(true);
    expect(callFor('/oauth2/authorize').url).toContain(`client_id=${APP_ID}`);
    expect(callFor(`/applications/${APP_ID}/proxy-tickets`).url).toBe(
      `${API}/applications/${APP_ID}/proxy-tickets`,
    );

    const authorize = callFor('/.proxy/acf/authorize');
    expect(authorize.url).toBe(`https://${APP_ID}.discordsays.com/.proxy/acf/authorize`);
    expect(JSON.parse(String(authorize.init.body))).toEqual({ code: 'abc123' });
    expect((authorize.init.headers as Record<string, string>)['X-Discord-Quest-ID']).toBe(QUEST_ID);

    const progress = callFor('/.proxy/acf/quest/progress');
    expect(progress.url).toBe(`https://${APP_ID}.discordsays.com/.proxy/acf/quest/progress`);
    expect(JSON.parse(String(progress.init.body))).toEqual({
      progress: 60,
      quest_id: QUEST_ID,
    });
    expect((progress.init.headers as Record<string, string>)['X-Auth-Token']).toBe(
      'header.payload.signature',
    );
    expect((progress.init.headers as Record<string, string>).Referer).toContain(
      'discord_proxy_ticket=proxy-ticket-value',
    );
  });

  it('never surfaces the user token in failures', async () => {
    queue.push(new Response('unauthorized', { status: 401 }));
    const client = new QuestCompletionClient();

    let caught: unknown = null;
    try {
      await client.enrollQuest(TOKEN, QUEST_ID);
    } catch (error: unknown) {
      caught = error;
    }
    expect(caught).toBeInstanceOf(Error);
    if (caught instanceof Error) {
      expect(caught.message).not.toContain(TOKEN);
    }
  });

  it('throws ForbiddenException with Discord detail on 403 instead of claiming the token expired', async () => {
    queue.push(Response.json({ message: 'Missing Access', code: 50001 }, { status: 403 }));
    const client = new QuestCompletionClient();

    await expect(client.sendHeartbeat(TOKEN, QUEST_ID, { applicationId: APP_ID })).rejects.toThrow(
      ForbiddenException,
    );
    queue.push(Response.json({ message: 'Missing Access', code: 50001 }, { status: 403 }));
    await expect(client.sendHeartbeat(TOKEN, QUEST_ID, { applicationId: APP_ID })).rejects.toThrow(
      'Could not send a quest heartbeat: Missing Access (status 403).',
    );
  });

  it('rejects non-snowflake identifiers before making a request', async () => {
    await expect(
      new QuestCompletionClient().enrollQuest(TOKEN, 'https://evil.example'),
    ).rejects.toThrow('Invalid Discord quest identifier.');
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('logs Discord 429 headers and body in dev log mode without leaking the user token', async () => {
    const warnSpy = vi.spyOn(Logger.prototype, 'warn').mockImplementation(() => undefined);
    vi.spyOn(Logger.prototype, 'debug').mockImplementation(() => undefined);
    queue.push(
      Response.json(
        { message: 'You are being rate limited.', retry_after: 4.2, global: false },
        {
          status: 429,
          headers: {
            'retry-after': '4.2',
            'x-ratelimit-bucket': 'quest-enroll-bucket',
          },
        },
      ),
    );
    const devConfig = { get: () => 'dev' } as unknown as ConfigService<AppEnv, true>;
    const client = new QuestCompletionClient(devConfig);

    await expect(client.enrollQuest(TOKEN, QUEST_ID)).rejects.toThrow(
      'Could not enroll in the quest: Discord rate-limited the request. Wait a few seconds and try again.',
    );

    const warnOutput = warnSpy.mock.calls.map((call) => String(call[0])).join('\n');
    expect(warnOutput).toContain('429 RATE_LIMITED');
    expect(warnOutput).toContain('quest-enroll-bucket');
    expect(warnOutput).toContain('You are being rate limited.');
    expect(warnOutput).not.toContain(TOKEN);
    vi.restoreAllMocks();
  });
});
