import { afterEach, beforeEach, describe, expect, it, vi, type Mock } from 'vitest';
import {
  DiscordRemoteAuthClient,
  RemoteAuthProtocolError,
} from '../../../src/modules/remote-auth/discord-remote-auth.client';

describe('DiscordRemoteAuthClient', () => {
  let fetchMock: Mock<typeof fetch>;

  beforeEach(() => {
    fetchMock = vi.fn<typeof fetch>();
    vi.stubGlobal('fetch', fetchMock);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('exchanges a remote-auth ticket using Origin and desktop headers without Authorization', async () => {
    fetchMock.mockImplementation((input) => {
      const url = String(input);
      if (url === 'https://discord.com/app') {
        return Promise.resolve(new Response('BUILD_NUMBER:"650300"', { status: 200 }));
      }
      return Promise.resolve(
        Response.json({
          encrypted_token: 'base64-encrypted-token-payload',
        }),
      );
    });

    const client = new DiscordRemoteAuthClient();
    const encryptedToken = await client.exchangeTicketForEncryptedToken('ticket-123');

    expect(encryptedToken).toBe('base64-encrypted-token-payload');
    const loginCall = fetchMock.mock.calls.find(([url]) =>
      String(url).includes('/users/@me/remote-auth/login'),
    );
    expect(loginCall).toBeDefined();

    const [, init] = loginCall ?? [];
    expect(init?.method).toBe('POST');
    expect(init?.body).toBe(JSON.stringify({ ticket: 'ticket-123' }));

    const headers = init?.headers as Record<string, string>;
    expect(headers.origin).toBe('https://discord.com');
    expect(headers.referer).toBe('https://discord.com/channels/@me');
    expect(headers['x-super-properties']).toBeTruthy();
    expect(headers.authorization).toBeUndefined();
  });

  it('classifies Discord CAPTCHA challenges cleanly as captcha_required', async () => {
    fetchMock.mockImplementation((input) => {
      if (String(input) === 'https://discord.com/app') {
        return Promise.resolve(new Response('', { status: 200 }));
      }
      return Promise.resolve(
        Response.json(
          {
            captcha_key: ['captcha-required'],
            captcha_sitekey: 'site-key-value',
            captcha_service: 'hcaptcha',
          },
          { status: 400 },
        ),
      );
    });

    const client = new DiscordRemoteAuthClient();
    await expect(client.exchangeTicketForEncryptedToken('ticket-captcha')).rejects.toMatchObject({
      name: RemoteAuthProtocolError.name,
      errorCode: 'captcha_required',
    });
  });

  it('classifies HTTP 429 as rate_limited', async () => {
    fetchMock.mockImplementation((input) => {
      if (String(input) === 'https://discord.com/app') {
        return Promise.resolve(new Response('', { status: 200 }));
      }
      return Promise.resolve(new Response('Too Many Requests', { status: 429 }));
    });

    const client = new DiscordRemoteAuthClient();
    await expect(client.exchangeTicketForEncryptedToken('ticket-429')).rejects.toMatchObject({
      name: RemoteAuthProtocolError.name,
      errorCode: 'rate_limited',
    });
  });

  it('classifies network errors as ticket_exchange_failed', async () => {
    fetchMock.mockImplementation((input) => {
      if (String(input) === 'https://discord.com/app') {
        return Promise.resolve(new Response('', { status: 200 }));
      }
      return Promise.reject(new Error('socket hang up'));
    });

    const client = new DiscordRemoteAuthClient();
    await expect(client.exchangeTicketForEncryptedToken('ticket-net')).rejects.toMatchObject({
      name: RemoteAuthProtocolError.name,
      errorCode: 'ticket_exchange_failed',
    });
  });
});
