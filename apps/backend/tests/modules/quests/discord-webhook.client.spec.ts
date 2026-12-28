import { afterEach, beforeEach, describe, expect, it, vi, type Mock } from 'vitest';
import type { QuestNotificationPayload } from '@discord-utils/shared';
import { DiscordWebhookClient } from '../../../src/modules/quests/discord-webhook.client';

const WEBHOOK = 'https://discord.com/api/webhooks/123456789012345678/token-value';
const LOGO = 'https://cdn.discordapp.com/quests/1/game-tile.png';
const REWARD = 'https://cdn.discordapp.com/quests/1/reward.png';
const TINY_PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==',
  'base64',
);

function payloadWithAccessory(accessoryUrl: string): QuestNotificationPayload {
  return {
    flags: 1 << 15,
    allowed_mentions: { parse: [] },
    components: [
      {
        type: 17,
        components: [
          {
            type: 9,
            components: [{ type: 10, content: '**Quest Info**\n**Platforms** Desktop' }],
            accessory: { type: 11, media: { url: accessoryUrl } },
          },
        ],
      },
    ],
  };
}

describe('DiscordWebhookClient', () => {
  let fetchMock: Mock<typeof fetch>;

  beforeEach(() => {
    fetchMock = vi.fn<typeof fetch>(async (input) => {
      const url = String(input);
      if (url.startsWith('https://cdn.discordapp.com/')) {
        return new Response(new Uint8Array(TINY_PNG), { status: 200 });
      }
      return new Response(null, { status: 204 });
    });
    vi.stubGlobal('fetch', fetchMock);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  function webhookCall(): { url: string; init: RequestInit } {
    const call = fetchMock.mock.calls.find((entry) => String(entry[0]).includes('/webhooks/'));
    expect(call, 'webhook request').toBeDefined();
    return { url: String(call?.[0]), init: (call?.[1] ?? {}) as RequestInit };
  }

  it('posts plain JSON when the card carries no thumbnail', async () => {
    const payload: QuestNotificationPayload = {
      flags: 1 << 15,
      allowed_mentions: { parse: [] },
      components: [{ type: 17, components: [{ type: 10, content: '## New Quest' }] }],
    };

    const result = await new DiscordWebhookClient().send(WEBHOOK, payload);

    expect(result).toBe('sent');
    const { url, init } = webhookCall();
    expect(url).toContain('with_components=true');
    expect(init.headers).toEqual({ 'Content-Type': 'application/json' });
    expect(init.body).toBe(JSON.stringify(payload));
  });

  it('fits accessory images into a square and attaches them to the message', async () => {
    const result = await new DiscordWebhookClient().send(WEBHOOK, payloadWithAccessory(LOGO));

    expect(result).toBe('sent');

    const imageCall = fetchMock.mock.calls.find((entry) => String(entry[0]) === LOGO);
    expect(imageCall, 'thumbnail fetch').toBeDefined();

    const { init } = webhookCall();
    expect(init.body).toBeInstanceOf(FormData);

    const form = init.body as FormData;
    const sent = JSON.parse(String(form.get('payload_json'))) as QuestNotificationPayload;
    const accessory = sent.components[0]?.components[0];

    expect(accessory?.type === 9 && accessory.accessory?.media.url).toBe(
      'attachment://thumbnail-1.png',
    );
    expect(form.get('files[0]')).toBeInstanceOf(Blob);
  });

  it('keeps the original thumbnail URL when the image cannot be fetched', async () => {
    fetchMock.mockImplementation(async (input) => {
      const url = String(input);
      if (url.startsWith('https://cdn.discordapp.com/')) {
        return new Response('nope', { status: 404 });
      }
      return new Response(null, { status: 204 });
    });

    const result = await new DiscordWebhookClient().send(WEBHOOK, payloadWithAccessory(REWARD));

    expect(result).toBe('sent');
    const { init } = webhookCall();
    expect(init.headers).toEqual({ 'Content-Type': 'application/json' });

    const sent = JSON.parse(String(init.body)) as QuestNotificationPayload;
    const accessory = sent.components[0]?.components[0];
    expect(accessory?.type === 9 && accessory.accessory?.media.url).toBe(REWARD);
  });
});
