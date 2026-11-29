import { afterEach, beforeEach, describe, expect, it, vi, type Mock } from 'vitest';
import { ApiClientError, lookupDiscordUser } from '@/lib/api-client';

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

describe('lookupDiscordUser', () => {
  let fetchMock: Mock<typeof fetch>;

  beforeEach(() => {
    fetchMock = vi.fn<typeof fetch>();
    vi.stubGlobal('fetch', fetchMock);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('sends mode and account with the session cookie', async () => {
    fetchMock.mockResolvedValue(Response.json(RESPONSE));

    const result = await lookupDiscordUser('175928847299117063', 'advanced', 'acc1');

    const [url, init] = fetchMock.mock.calls[0] ?? [];
    expect(String(url)).toMatch(
      /\/lookup\/users\/175928847299117063\?mode=advanced&accountId=acc1$/,
    );
    expect(init?.credentials).toBe('include');
    expect(result.user.username).toBe('mod');
  });

  it('omits the account in basic mode', async () => {
    fetchMock.mockResolvedValue(Response.json({ ...RESPONSE, mode: 'basic' }));
    await lookupDiscordUser('175928847299117063', 'basic', 'acc1');
    expect(String(fetchMock.mock.calls[0]?.[0])).toMatch(/\?mode=basic$/);
  });

  it('rejects invalid IDs before calling the API', async () => {
    await expect(lookupDiscordUser('abc', 'basic')).rejects.toThrow();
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
    const error = await lookupDiscordUser('175928847299117063', 'basic').catch(
      (caught: unknown) => caught,
    );
    expect(error).toBeInstanceOf(ApiClientError);
    expect(error).toMatchObject({ status: 404, message: 'No Discord user with that ID.' });
  });
});
