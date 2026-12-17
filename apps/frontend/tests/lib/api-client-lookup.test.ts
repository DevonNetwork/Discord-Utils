import { afterEach, beforeEach, describe, expect, it, vi, type Mock } from 'vitest';
import {
  ApiClientError,
  lookupAdvancedDiscordUser,
  lookupBasicDiscordUser,
  saveBotToken,
} from '@/lib/api-client';

const RESPONSE = {
  mode: 'advanced',
  user: {
    id: '175928847299117063',
    username: 'mod',
    globalName: null,
    discriminator: '0',
    avatarUrl: 'https://cdn.discordapp.com/embed/avatars/0.png',
    bannerUrl: null,
    accentColor: null,
    avatarDecorationUrl: null,
    guildTag: null,
    bot: false,
    system: false,
    publicFlags: 0,
    createdAt: '2016-04-30T11:18:25.796Z',
  },
  badges: [],
  profile: null,
};

const BOT_TOKEN = `${'a'.repeat(26)}.${'b'.repeat(6)}.${'c'.repeat(38)}`;

describe('user lookup requests', () => {
  let fetchMock: Mock<typeof fetch>;

  beforeEach(() => {
    fetchMock = vi.fn<typeof fetch>();
    vi.stubGlobal('fetch', fetchMock);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('sends the account with the session cookie in advanced mode', async () => {
    fetchMock.mockResolvedValue(Response.json(RESPONSE));

    const result = await lookupAdvancedDiscordUser('175928847299117063', 'acc1');

    const [url, init] = fetchMock.mock.calls[0] ?? [];
    expect(String(url)).toMatch(/\/lookup\/users\/175928847299117063\?accountId=acc1$/);
    expect(init?.credentials).toBe('include');
    expect(result.user.username).toBe('mod');
  });

  it('never sends the bot token in basic lookups', async () => {
    fetchMock.mockResolvedValue(Response.json({ ...RESPONSE, mode: 'basic' }));
    await lookupBasicDiscordUser('175928847299117063');
    const [url, init] = fetchMock.mock.calls[0] ?? [];
    expect(String(url)).toMatch(/\/lookup\/users\/175928847299117063\/basic$/);
    expect(init?.method).toBe('GET');
    expect(init?.body).toBeUndefined();
  });

  it('saves the bot token through the request body, never the URL', async () => {
    const bot = {
      id: '218779355461976064',
      username: 'helper',
      avatarUrl: 'https://cdn.discordapp.com/embed/avatars/0.png',
      savedAt: '2026-12-18T00:00:00.000Z',
    };
    fetchMock.mockResolvedValue(Response.json({ bot }));
    await expect(saveBotToken(BOT_TOKEN)).resolves.toEqual({ bot });
    const [url, init] = fetchMock.mock.calls[0] ?? [];
    expect(String(url)).toMatch(/\/lookup\/bot-token$/);
    expect(init?.method).toBe('PUT');
    expect(init?.body).toBe(JSON.stringify({ botToken: BOT_TOKEN }));
  });

  it('rejects invalid IDs and tokens before calling the API', async () => {
    await expect(lookupBasicDiscordUser('abc')).rejects.toThrow();
    await expect(saveBotToken('nope')).rejects.toThrow();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('surfaces backend error messages', async () => {
    fetchMock.mockResolvedValue(
      Response.json(
        {
          statusCode: 404,
          error: 'Not Found',
          message: 'No Discord user with that ID.',
          path: '/api/v1/lookup/users/1',
          timestamp: '2026-11-27T00:00:00.000Z',
        },
        { status: 404 },
      ),
    );
    const error = await lookupBasicDiscordUser('175928847299117063').catch(
      (caught: unknown) => caught,
    );
    expect(error).toBeInstanceOf(ApiClientError);
    expect(error).toMatchObject({ status: 404, message: 'No Discord user with that ID.' });
  });
});
