import { afterEach, beforeEach, describe, expect, it, vi, type Mock } from 'vitest';
import {
  buildWebhookAvatarUrl,
  buildWebhookRequestBody,
  deleteWebhookMessage,
  executeWebhook,
  fetchWebhookInfo,
  normalizeWebhookUrl,
  SUPPRESS_NOTIFICATIONS_FLAG,
  WebhookRequestError,
  withMessageFlags,
  withoutPings,
} from '@/lib/discord-webhook';

const URL_BASE =
  'https://discord.com/api/webhooks/123456789012345678/abcdefghijklmnopqrstuvwxyz_-0123';

describe('normalizeWebhookUrl', () => {
  it('accepts webhook URLs and strips query strings and trailing slashes', () => {
    expect(normalizeWebhookUrl(`  ${URL_BASE}/?wait=true `)).toBe(URL_BASE);
    expect(
      normalizeWebhookUrl(URL_BASE.replace('discord.com', 'canary.discord.com')),
    ).not.toBeNull();
  });

  it('rejects anything that is not a Discord webhook URL', () => {
    expect(normalizeWebhookUrl('')).toBeNull();
    expect(normalizeWebhookUrl('https://example.com/api/webhooks/1/abc')).toBeNull();
    expect(
      normalizeWebhookUrl('http://discord.com/api/webhooks/123456789012345678/abc'),
    ).toBeNull();
  });
});

describe('payload helpers', () => {
  it('builds the webhook avatar URL only when an avatar exists', () => {
    expect(buildWebhookAvatarUrl({ id: '1', avatar: 'hash' })).toBe(
      'https://cdn.discordapp.com/avatars/1/hash.png?size=128',
    );
    expect(buildWebhookAvatarUrl({ id: '1', avatar: null })).toBeNull();
  });

  it('adds the silent flag while keeping existing flags', () => {
    expect(withMessageFlags({ content: 'hi' }, false)).toEqual({ content: 'hi' });
    expect(withMessageFlags({ flags: 1 << 15 }, true)).toEqual({
      flags: (1 << 15) | SUPPRESS_NOTIFICATIONS_FLAG,
    });
  });

  it('disables pings unless the payload sets its own mention rules', () => {
    expect(withoutPings({ content: '@everyone' })).toEqual({
      content: '@everyone',
      allowed_mentions: { parse: [] },
    });
    const custom = { content: 'hi', allowed_mentions: { parse: ['users'] } };
    expect(withoutPings(custom)).toBe(custom);
  });

  it('sends JSON without attachments and multipart with them', () => {
    const json = buildWebhookRequestBody({ content: 'hi' });
    expect(json.headers['Content-Type']).toBe('application/json');
    expect(json.body).toBe('{"content":"hi"}');

    const multipart = buildWebhookRequestBody({ content: 'hi' }, [
      { filename: 'image.png', blob: new Blob(['x'], { type: 'image/png' }) },
    ]);
    expect(multipart.headers).toEqual({});
    const form = multipart.body as FormData;
    expect(JSON.parse(String(form.get('payload_json')))).toEqual({
      content: 'hi',
      attachments: [{ id: 0, filename: 'image.png' }],
    });
    expect((form.get('files[0]') as File).name).toBe('image.png');
  });
});

describe('webhook requests', () => {
  let fetchMock: Mock<typeof fetch>;

  beforeEach(() => {
    fetchMock = vi.fn<typeof fetch>();
    vi.stubGlobal('fetch', fetchMock);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('fetches and validates webhook info without sending cookies', async () => {
    fetchMock.mockResolvedValue(
      Response.json({ id: '1', type: 1, name: 'Alerts', avatar: null, channel_id: '2' }),
    );

    const info = await fetchWebhookInfo(URL_BASE);

    expect(info.name).toBe('Alerts');
    const [, init] = fetchMock.mock.calls[0] ?? [];
    expect(init?.method).toBe('GET');
    expect(init?.credentials).toBe('omit');
  });

  it('maps 404 to a not_found error', async () => {
    fetchMock.mockResolvedValue(
      Response.json({ message: 'Unknown Webhook', code: 10015 }, { status: 404 }),
    );

    const error = await fetchWebhookInfo(URL_BASE).catch((caught: unknown) => caught);
    expect(error).toBeInstanceOf(WebhookRequestError);
    expect((error as WebhookRequestError).kind).toBe('not_found');
  });

  it('reports rate limits with the retry delay', async () => {
    fetchMock.mockResolvedValue(Response.json({ retry_after: 2.3 }, { status: 429 }));

    const error = await executeWebhook(URL_BASE, { content: 'hi' }).catch(
      (caught: unknown) => caught,
    );
    expect((error as WebhookRequestError).kind).toBe('rate_limited');
    expect((error as WebhookRequestError).retryAfterSeconds).toBe(3);
  });

  it('maps network failures to a network error', async () => {
    fetchMock.mockRejectedValue(new TypeError('Failed to fetch'));

    const error = await executeWebhook(URL_BASE, { content: 'hi' }).catch(
      (caught: unknown) => caught,
    );
    expect((error as WebhookRequestError).kind).toBe('network');
  });

  it('waits for the message and enables components when the payload has them', async () => {
    fetchMock.mockResolvedValue(Response.json({ id: '99', channel_id: '2' }));

    const message = await executeWebhook(
      URL_BASE,
      { flags: 1 << 15, components: [{}] },
      {
        silent: true,
      },
    );

    expect(message.id).toBe('99');
    const [url, init] = fetchMock.mock.calls[0] ?? [];
    const query = new URL(String(url)).searchParams;
    expect(query.get('wait')).toBe('true');
    expect(query.get('with_components')).toBe('true');
    expect(JSON.parse(String(init?.body)).flags).toBe((1 << 15) | SUPPRESS_NOTIFICATIONS_FLAG);
  });

  it('does not request components for plain messages', async () => {
    fetchMock.mockResolvedValue(Response.json({ id: '99', channel_id: '2' }));

    await executeWebhook(URL_BASE, { content: 'hi' });

    const [url] = fetchMock.mock.calls[0] ?? [];
    expect(new URL(String(url)).searchParams.has('with_components')).toBe(false);
  });

  it('deletes a sent message by ID', async () => {
    fetchMock.mockResolvedValue(new Response(null, { status: 204 }));

    await deleteWebhookMessage(URL_BASE, '99');

    const [url, init] = fetchMock.mock.calls[0] ?? [];
    expect(String(url)).toBe(`${URL_BASE}/messages/99`);
    expect(init?.method).toBe('DELETE');
  });
});
