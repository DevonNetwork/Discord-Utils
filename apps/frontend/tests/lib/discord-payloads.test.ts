import { describe, expect, it } from 'vitest';
import {
  buildClassicEmbedPayload,
  buildComponentsV2Payload,
  buildWebhookPayload,
  collectClassicEmbedMedia,
  collectComponentsV2Media,
  ComponentType,
  createEmptyEmbedDraft,
  hasInteractiveComponents,
  countV2Components,
  hexToColorInt,
  isDiscordWebhookUrl,
  IS_COMPONENTS_V2_FLAG,
  validateClassicEmbed,
  validateComponentsV2,
  validateWebhook,
  type ComponentsV2Draft,
  type EmbedDraft,
} from '@/lib/discord-payloads';
import { discordEmojiToApi, parseDiscordEmoji } from '@/lib/discord-emoji';

const draft: EmbedDraft = {
  content: 'Heads up!',
  color: '#5865F2',
  url: 'https://example.com/notes',
  author: 'Mommy Meer',
  authorIconUrl: 'https://example.com/avatar.png',
  title: 'Patch notes',
  description: 'New **features**',
  thumbnailUrl: '',
  imageUrl: 'https://example.com/banner.png',
  fields: [{ name: 'Version', value: '1.2', inline: true }],
  footer: 'Discord Utils',
  footerIconUrl: '',
  timestamp: true,
};

describe('classic embeds', () => {
  it('builds content plus an embed with color int, image and timestamp', () => {
    const payload = buildClassicEmbedPayload(draft, '2026-11-25T00:00:00.000Z');
    expect(payload.content).toBe('Heads up!');
    expect(payload.embeds[0]).toMatchObject({
      author: { name: 'Mommy Meer', icon_url: 'https://example.com/avatar.png' },
      title: 'Patch notes',
      url: 'https://example.com/notes',
      color: 0x5865f2,
      fields: [{ name: 'Version', value: '1.2', inline: true }],
      image: { url: 'https://example.com/banner.png' },
      footer: { text: 'Discord Utils' },
      timestamp: '2026-11-25T00:00:00.000Z',
    });
    expect(payload.embeds[0]).not.toHaveProperty('thumbnail');
  });

  it('omits color when cleared', () => {
    const payload = buildClassicEmbedPayload({ ...draft, color: null }, '2026-11-25T00:00:00.000Z');
    expect(payload.embeds[0]).not.toHaveProperty('color');
  });

  it('assigns distinct attachment filenames for multiple uploaded images', () => {
    const payload = buildClassicEmbedPayload(
      {
        ...draft,
        authorIconUrl: 'blob:http://localhost/author',
        thumbnailUrl: 'blob:http://localhost/thumb',
        imageUrl: 'data:image/png;base64,AAA',
        footerIconUrl: 'blob:http://localhost/footer',
      },
      '2026-11-25T00:00:00.000Z',
    );
    expect(payload.embeds[0]).toMatchObject({
      author: { name: 'Mommy Meer', icon_url: 'attachment://author-icon.png' },
      thumbnail: { url: 'attachment://thumbnail.png' },
      image: { url: 'attachment://image.png' },
      footer: { text: 'Discord Utils', icon_url: 'attachment://footer-icon.png' },
    });
  });

  it('flags limits, bad colors, bad URLs and incomplete fields', () => {
    expect(validateClassicEmbed(draft)).toEqual([]);
    const issues = validateClassicEmbed({
      ...draft,
      title: 'x'.repeat(257),
      color: 'blue',
      thumbnailUrl: 'not a url',
      fields: [{ name: 'Only name', value: '', inline: false }],
    });
    expect(issues.map((issue) => issue.path)).toEqual([
      'title',
      'color',
      'thumbnail.url',
      'fields[0].value',
    ]);
  });

  it('requires a title when a URL is set', () => {
    expect(validateClassicEmbed({ ...draft, title: '' }).map((issue) => issue.path)).toEqual([
      'url',
    ]);
  });

  it('rejects an empty embed', () => {
    const empty = {
      ...draft,
      url: '',
      author: '',
      title: '',
      description: '',
      footer: '',
      imageUrl: '',
      fields: [],
    };
    expect(validateClassicEmbed(empty).map((issue) => issue.path)).toEqual(['embed']);
  });
});

const v2: ComponentsV2Draft = {
  accentColor: '#5865F2',
  blocks: [
    {
      id: 'a',
      type: 'section',
      content: '## Hello',
      accessoryType: 'button',
      button: { label: 'Open', url: 'https://example.com', emoji: '🚀' },
      thumbnailUrl: '',
    },
    { id: 'b', type: 'separator', divider: true, large: false },
    { id: 'c', type: 'text', content: 'Body' },
    {
      id: 'd',
      type: 'buttons',
      buttons: [{ label: 'Docs', url: 'https://discord.com', emoji: null }],
    },
  ],
};

describe('components v2', () => {
  it('maps blocks into a container with the v2 flag', () => {
    const payload = buildComponentsV2Payload(v2);
    expect(payload.flags).toBe(IS_COMPONENTS_V2_FLAG);
    const container = payload.components[0];
    expect(container?.type).toBe(ComponentType.Container);
    expect(container?.accent_color).toBe(0x5865f2);
    expect(container?.components.map((component) => component.type)).toEqual([
      ComponentType.Section,
      ComponentType.Separator,
      ComponentType.TextDisplay,
      ComponentType.ActionRow,
    ]);
    expect(container?.components[0]).toMatchObject({
      accessory: {
        type: ComponentType.Button,
        style: 5,
        url: 'https://example.com',
        emoji: { name: '🚀' },
      },
    });
    expect(container?.components[1]).toEqual({
      type: ComponentType.Separator,
      divider: true,
      spacing: 1,
    });
  });

  it('omits accent_color when cleared', () => {
    const payload = buildComponentsV2Payload({ ...v2, accentColor: null });
    expect(payload.components[0]).not.toHaveProperty('accent_color');
  });

  it('emits valid Discord action buttons without a non-standard top-level interactions key and assigns unique gallery attachments', () => {
    const payload = buildComponentsV2Payload({
      accentColor: '#5865F2',
      blocks: [
        {
          id: 'media-1',
          type: 'media',
          items: [
            { url: 'blob:http://localhost/a', description: 'First' },
            { url: 'blob:http://localhost/b', description: 'Second' },
          ],
        },
        {
          id: 'act-1',
          type: 'action',
          label: 'Confirm',
          emoji: null,
          style: 'Success',
          customId: 'confirm_btn',
          responseEmbed: draft,
        },
      ],
    });
    expect(payload).not.toHaveProperty('interactions');
    expect(payload.components[0]?.components[0]).toMatchObject({
      type: ComponentType.MediaGallery,
      items: [
        { media: { url: 'attachment://media-1-1.png' }, description: 'First' },
        { media: { url: 'attachment://media-1-2.png' }, description: 'Second' },
      ],
    });
    expect(payload.components[0]?.components[1]).toEqual({
      type: ComponentType.ActionRow,
      components: [
        {
          type: ComponentType.Button,
          style: 3,
          label: 'Confirm',
          custom_id: 'confirm_btn',
        },
      ],
    });
  });

  it('counts nested components toward the 40 limit', () => {
    expect(countV2Components(v2)).toBe(1 + 3 + 1 + 1 + 2);
  });

  it('validates text, buttons and row size', () => {
    expect(validateComponentsV2(v2)).toEqual([]);
    const issues = validateComponentsV2({
      accentColor: '#5865F2',
      blocks: [
        { id: 'a', type: 'text', content: ' ' },
        {
          id: 'b',
          type: 'buttons',
          buttons: Array.from({ length: 6 }, () => ({
            label: 'Go',
            url: 'https://x.dev',
            emoji: null,
          })),
        },
        {
          id: 'c',
          type: 'section',
          content: 'Hi',
          accessoryType: 'button',
          button: { label: '', url: 'nope', emoji: null },
          thumbnailUrl: '',
        },
      ],
    });
    expect(issues.map((issue) => issue.path)).toEqual([
      'components[0]',
      'components[1]',
      'components[2].accessory.label',
      'components[2].accessory.url',
    ]);
    expect(validateComponentsV2({ accentColor: '#5865F2', blocks: [] })[0]?.path).toBe(
      'components',
    );
  });
});

describe('discord emoji helpers', () => {
  it('parses unicode and custom Discord emoji markup', () => {
    expect(parseDiscordEmoji('🎉')?.kind).toBe('unicode');
    expect(parseDiscordEmoji('<:wave:123456789012345678>')).toMatchObject({
      kind: 'custom',
      name: 'wave',
      id: '123456789012345678',
      animated: false,
    });
    expect(discordEmojiToApi('<a:bounce:123456789012345678>')).toEqual({
      id: '123456789012345678',
      name: 'bounce',
      animated: true,
    });
  });
});

describe('webhooks', () => {
  it('builds a payload that never pings anyone', () => {
    expect(
      buildWebhookPayload({ username: ' Bot ', avatarUrl: '', content: 'hi @everyone' }),
    ).toEqual({ username: 'Bot', content: 'hi @everyone', allowed_mentions: { parse: [] } });
  });

  it('applies Discord username and content rules', () => {
    const issues = validateWebhook({
      username: 'Discord Helper',
      avatarUrl: 'ftp://x',
      content: '',
    });
    expect(issues.map((issue) => issue.path)).toEqual(['content', 'username', 'avatar_url']);
  });

  it('recognises official webhook URLs only', () => {
    expect(
      isDiscordWebhookUrl(
        'https://discord.com/api/webhooks/123456789012345678/abcdefghijklmnopqrstuvwxyz_-1234',
      ),
    ).toBe(true);
    expect(isDiscordWebhookUrl('https://evil.example/api/webhooks/1/abc')).toBe(false);
  });

  it('converts hex colors', () => {
    expect(hexToColorInt('#FFFFFF')).toBe(0xffffff);
    expect(hexToColorInt('fff')).toBeNull();
  });
});

describe('local media collection', () => {
  it('lists uploaded classic embed images with their attachment filenames', () => {
    const draft = {
      ...createEmptyEmbedDraft(),
      author: 'Release bot',
      authorIconUrl: 'blob:http://localhost/a',
      thumbnailUrl: 'https://cdn.example/x.png',
      imageUrl: 'data:image/png;base64,AAAA',
    };
    expect(collectClassicEmbedMedia(draft)).toEqual([
      { filename: 'author-icon.png', url: 'blob:http://localhost/a' },
      { filename: 'image.png', url: 'data:image/png;base64,AAAA' },
    ]);
    const payload = JSON.stringify(buildClassicEmbedPayload(draft, ''));
    expect(payload).toContain('attachment://author-icon.png');
    expect(payload).toContain('attachment://image.png');
  });

  it('lists uploaded Components V2 media and flags interactive blocks', () => {
    const draft: ComponentsV2Draft = {
      accentColor: null,
      blocks: [
        { id: 'a', type: 'text', content: 'hi' },
        {
          id: 'b',
          type: 'media',
          items: [
            { url: 'https://cdn.example/1.png', description: '' },
            { url: 'blob:http://localhost/2', description: '' },
          ],
        },
      ],
    };
    expect(collectComponentsV2Media(draft)).toEqual([
      { filename: 'media-2-2.png', url: 'blob:http://localhost/2' },
    ]);
    expect(JSON.stringify(buildComponentsV2Payload(draft))).toContain('attachment://media-2-2.png');
    expect(hasInteractiveComponents(draft)).toBe(false);
  });
});
