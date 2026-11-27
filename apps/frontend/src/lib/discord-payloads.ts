import { discordEmojiToApi } from '@/lib/discord-emoji';

export const EMBED_LIMITS = {
  title: 256,
  description: 4096,
  fields: 25,
  fieldName: 256,
  fieldValue: 1024,
  footer: 2048,
  author: 256,
  total: 6000,
} as const;

export const MESSAGE_CONTENT_LIMIT = 2000;
export const WEBHOOK_USERNAME_LIMIT = 80;
export const COMPONENTS_V2_TEXT_LIMIT = 4000;
export const COMPONENTS_V2_MAX_COMPONENTS = 40;
export const ACTION_ROW_BUTTON_LIMIT = 5;
export const BUTTON_LABEL_LIMIT = 80;
export const MEDIA_GALLERY_ITEM_LIMIT = 10;
export const IS_COMPONENTS_V2_FLAG = 1 << 15;

export const ComponentType = {
  ActionRow: 1,
  Button: 2,
  Section: 9,
  TextDisplay: 10,
  Thumbnail: 11,
  MediaGallery: 12,
  File: 13,
  Separator: 14,
  Container: 17,
} as const;

export const ButtonStyle = {
  Primary: 1,
  Secondary: 2,
  Success: 3,
  Danger: 4,
  Link: 5,
} as const;

export interface ValidationIssue {
  path: string;
  message: string;
}

export function hexToColorInt(hex: string): number | null {
  const match = /^#?([0-9a-f]{6})$/i.exec(hex.trim());
  return match?.[1] ? Number.parseInt(match[1], 16) : null;
}

export function isHttpUrl(value: string): boolean {
  try {
    const url = new URL(value);
    return url.protocol === 'https:' || url.protocol === 'http:';
  } catch {
    return false;
  }
}

export function isMediaUrl(value: string): boolean {
  const trimmed = value.trim();
  if (!trimmed) return false;
  if (trimmed.startsWith('blob:') || trimmed.startsWith('data:image/')) return true;
  return isHttpUrl(trimmed);
}

function tooLong(path: string, value: string, limit: number): ValidationIssue | null {
  return value.length > limit ? { path, message: `Must be ${limit} characters or fewer.` } : null;
}

function badUrl(path: string, value: string): ValidationIssue | null {
  return value.trim() && !isHttpUrl(value.trim())
    ? { path, message: 'Must be an http(s) URL.' }
    : null;
}

function badMediaUrl(path: string, value: string): ValidationIssue | null {
  return value.trim() && !isMediaUrl(value.trim())
    ? { path, message: 'Must be an http(s) URL or uploaded image.' }
    : null;
}

function compact(issues: (ValidationIssue | null)[]): ValidationIssue[] {
  return issues.filter((issue): issue is ValidationIssue => issue !== null);
}

export interface EmbedFieldDraft {
  name: string;
  value: string;
  inline: boolean;
}

export interface EmbedDraft {
  content: string;
  color: string | null;
  url: string;
  author: string;
  authorIconUrl: string;
  title: string;
  description: string;
  thumbnailUrl: string;
  imageUrl: string;
  fields: EmbedFieldDraft[];
  footer: string;
  footerIconUrl: string;
  timestamp: boolean;
}

export function createEmptyEmbedDraft(): EmbedDraft {
  return {
    content: '',
    color: '#5865F2',
    url: '',
    author: '',
    authorIconUrl: '',
    title: '',
    description: '',
    thumbnailUrl: '',
    imageUrl: '',
    fields: [],
    footer: '',
    footerIconUrl: '',
    timestamp: false,
  };
}

function filledFields(draft: EmbedDraft): EmbedFieldDraft[] {
  return draft.fields.filter((field) => field.name.trim() || field.value.trim());
}

function payloadMediaUrl(value: string, attachmentName = 'upload'): string | null {
  const trimmed = value.trim();
  if (!trimmed) return null;
  if (trimmed.startsWith('blob:') || trimmed.startsWith('data:')) {
    return `attachment://${attachmentName}.png`;
  }
  return isHttpUrl(trimmed) ? trimmed : null;
}

export function buildClassicEmbedPayload(draft: EmbedDraft, nowIso: string) {
  const fields = filledFields(draft).map(({ name, value, inline }) => ({ name, value, inline }));
  const color = draft.color ? hexToColorInt(draft.color) : null;
  const authorIcon = payloadMediaUrl(draft.authorIconUrl, 'author-icon');
  const footerIcon = payloadMediaUrl(draft.footerIconUrl, 'footer-icon');
  const thumbnail = payloadMediaUrl(draft.thumbnailUrl, 'thumbnail');
  const image = payloadMediaUrl(draft.imageUrl, 'image');

  const embed = {
    ...(draft.author.trim()
      ? {
          author: {
            name: draft.author,
            ...(authorIcon ? { icon_url: authorIcon } : {}),
          },
        }
      : {}),
    ...(draft.title.trim() ? { title: draft.title } : {}),
    ...(draft.url.trim() ? { url: draft.url.trim() } : {}),
    ...(draft.description.trim() ? { description: draft.description } : {}),
    ...(color !== null ? { color } : {}),
    ...(fields.length ? { fields } : {}),
    ...(thumbnail ? { thumbnail: { url: thumbnail } } : {}),
    ...(image ? { image: { url: image } } : {}),
    ...(draft.footer.trim()
      ? {
          footer: {
            text: draft.footer,
            ...(footerIcon ? { icon_url: footerIcon } : {}),
          },
        }
      : {}),
    ...(draft.timestamp ? { timestamp: nowIso } : {}),
  };
  return {
    ...(draft.content.trim() ? { content: draft.content } : {}),
    embeds: [embed],
  };
}

export function validateClassicEmbed(draft: EmbedDraft): ValidationIssue[] {
  const fields = filledFields(draft);
  const issues = compact([
    tooLong('content', draft.content, MESSAGE_CONTENT_LIMIT),
    tooLong('author.name', draft.author, EMBED_LIMITS.author),
    tooLong('title', draft.title, EMBED_LIMITS.title),
    tooLong('description', draft.description, EMBED_LIMITS.description),
    tooLong('footer.text', draft.footer, EMBED_LIMITS.footer),
    draft.color !== null && hexToColorInt(draft.color) === null
      ? { path: 'color', message: 'Use a hex color like #5865F2.' }
      : null,
    badUrl('url', draft.url),
    draft.url.trim() && !draft.title.trim()
      ? { path: 'url', message: 'A URL needs a title to attach to.' }
      : null,
    badMediaUrl('author.icon_url', draft.authorIconUrl),
    badMediaUrl('thumbnail.url', draft.thumbnailUrl),
    badMediaUrl('image.url', draft.imageUrl),
    badMediaUrl('footer.icon_url', draft.footerIconUrl),
    fields.length > EMBED_LIMITS.fields
      ? { path: 'fields', message: `An embed can have at most ${EMBED_LIMITS.fields} fields.` }
      : null,
    ...fields.flatMap((field, index) => [
      field.name.trim()
        ? null
        : { path: `fields[${index}].name`, message: 'Field name is required.' },
      field.value.trim()
        ? null
        : { path: `fields[${index}].value`, message: 'Field value is required.' },
      tooLong(`fields[${index}].name`, field.name, EMBED_LIMITS.fieldName),
      tooLong(`fields[${index}].value`, field.value, EMBED_LIMITS.fieldValue),
    ]),
  ]);

  const total = [draft.author, draft.title, draft.description, draft.footer]
    .concat(fields.flatMap((field) => [field.name, field.value]))
    .reduce((sum, text) => sum + text.length, 0);
  if (total > EMBED_LIMITS.total) {
    issues.push({
      path: 'embed',
      message: `All text together must be ${EMBED_LIMITS.total} characters or fewer.`,
    });
  }
  if (total === 0 && !draft.imageUrl.trim() && !draft.thumbnailUrl.trim()) {
    issues.push({ path: 'embed', message: 'Add a title, description, field or image.' });
  }
  return issues;
}

export interface LinkButtonDraft {
  label: string;
  url: string;
  emoji: string | null;
}

export interface MediaGalleryItemDraft {
  url: string;
  description: string;
}

export type V2Block =
  | { id: string; type: 'text'; content: string }
  | {
      id: string;
      type: 'section';
      content: string;
      accessoryType: 'button' | 'thumbnail';
      button: LinkButtonDraft;
      thumbnailUrl: string;
    }
  | { id: string; type: 'buttons'; buttons: LinkButtonDraft[] }
  | { id: string; type: 'separator'; divider: boolean; large: boolean }
  | { id: string; type: 'media'; items: MediaGalleryItemDraft[] }
  | {
      id: string;
      type: 'action';
      label: string;
      emoji: string | null;
      style: keyof typeof ButtonStyle;
      customId: string;
      responseEmbed: EmbedDraft;
    };

export interface ComponentsV2Draft {
  accentColor: string | null;
  blocks: V2Block[];
}

export function createEmptyLinkButton(): LinkButtonDraft {
  return { label: 'Visit', url: 'https://discord.com', emoji: null };
}

function linkButton(button: LinkButtonDraft) {
  const emoji = discordEmojiToApi(button.emoji);
  return {
    type: ComponentType.Button,
    style: ButtonStyle.Link,
    label: button.label,
    url: button.url.trim(),
    ...(emoji ? { emoji } : {}),
  };
}

function blockToComponent(block: V2Block, blockIndex: number) {
  switch (block.type) {
    case 'text':
      return { type: ComponentType.TextDisplay, content: block.content };
    case 'section':
      return {
        type: ComponentType.Section,
        components: [{ type: ComponentType.TextDisplay, content: block.content }],
        accessory:
          block.accessoryType === 'thumbnail'
            ? {
                type: ComponentType.Thumbnail,
                media: {
                  url:
                    payloadMediaUrl(block.thumbnailUrl, `section-${blockIndex + 1}-thumbnail`) ??
                    block.thumbnailUrl.trim(),
                },
              }
            : linkButton(block.button),
      };
    case 'buttons':
      return { type: ComponentType.ActionRow, components: block.buttons.map(linkButton) };
    case 'separator':
      return {
        type: ComponentType.Separator,
        divider: block.divider,
        spacing: block.large ? 2 : 1,
      };
    case 'media':
      return {
        type: ComponentType.MediaGallery,
        items: block.items.map((item, itemIndex) => ({
          media: {
            url:
              payloadMediaUrl(item.url, `media-${blockIndex + 1}-${itemIndex + 1}`) ??
              item.url.trim(),
          },
          ...(item.description.trim() ? { description: item.description.trim() } : {}),
        })),
      };
    case 'action': {
      const emoji = discordEmojiToApi(block.emoji);
      return {
        type: ComponentType.ActionRow,
        components: [
          {
            type: ComponentType.Button,
            style:
              ButtonStyle[block.style] === ButtonStyle.Link
                ? ButtonStyle.Primary
                : ButtonStyle[block.style],
            label: block.label,
            custom_id: block.customId,
            ...(emoji ? { emoji } : {}),
          },
        ],
      };
    }
  }
}

export interface LocalMediaReference {
  filename: string;
  url: string;
}

function isLocalMediaUrl(value: string): boolean {
  const trimmed = value.trim();
  return trimmed.startsWith('blob:') || trimmed.startsWith('data:');
}

function localMedia(candidates: readonly (readonly [string, string])[]): LocalMediaReference[] {
  return candidates
    .filter(([url]) => isLocalMediaUrl(url))
    .map(([url, name]) => ({ filename: `${name}.png`, url: url.trim() }));
}

export function collectClassicEmbedMedia(draft: EmbedDraft): LocalMediaReference[] {
  return localMedia([
    [draft.authorIconUrl, 'author-icon'],
    [draft.footerIconUrl, 'footer-icon'],
    [draft.thumbnailUrl, 'thumbnail'],
    [draft.imageUrl, 'image'],
  ]);
}

export function collectComponentsV2Media(draft: ComponentsV2Draft): LocalMediaReference[] {
  return localMedia(
    draft.blocks.flatMap((block, blockIndex): (readonly [string, string])[] => {
      if (block.type === 'section' && block.accessoryType === 'thumbnail') {
        return [[block.thumbnailUrl, `section-${blockIndex + 1}-thumbnail`]];
      }
      if (block.type === 'media') {
        return block.items.map(
          (item, itemIndex) => [item.url, `media-${blockIndex + 1}-${itemIndex + 1}`] as const,
        );
      }
      return [];
    }),
  );
}

export function hasInteractiveComponents(draft: ComponentsV2Draft): boolean {
  return draft.blocks.some((block) => block.type === 'action');
}

export function buildComponentsV2Payload(draft: ComponentsV2Draft) {
  const accent = draft.accentColor ? hexToColorInt(draft.accentColor) : null;

  return {
    flags: IS_COMPONENTS_V2_FLAG,
    components: [
      {
        type: ComponentType.Container,
        ...(accent !== null ? { accent_color: accent } : {}),
        components: draft.blocks.map((block, index) => blockToComponent(block, index)),
      },
    ],
  };
}

export function countV2Components(draft: ComponentsV2Draft): number {
  return draft.blocks.reduce((total, block) => {
    switch (block.type) {
      case 'section':
        return total + 3;
      case 'buttons':
        return total + 1 + block.buttons.length;
      case 'media':
        return total + 1 + block.items.length;
      case 'action':
        return total + 2;
      default:
        return total + 1;
    }
  }, 1);
}

function validateButton(path: string, button: LinkButtonDraft): (ValidationIssue | null)[] {
  return [
    button.label.trim() ? null : { path: `${path}.label`, message: 'Button label is required.' },
    tooLong(`${path}.label`, button.label, BUTTON_LABEL_LIMIT),
    isHttpUrl(button.url.trim())
      ? null
      : { path: `${path}.url`, message: 'Link buttons need an http(s) URL.' },
    button.emoji && !discordEmojiToApi(button.emoji)
      ? { path: `${path}.emoji`, message: 'Use a unicode emoji or Discord custom emoji markup.' }
      : null,
  ];
}

export function validateComponentsV2(draft: ComponentsV2Draft): ValidationIssue[] {
  const texts = draft.blocks.flatMap((block) =>
    block.type === 'text' || block.type === 'section' ? [block.content] : [],
  );
  const totalText = texts.reduce((sum, text) => sum + text.length, 0);
  const componentCount = countV2Components(draft);

  return compact([
    draft.blocks.length === 0
      ? { path: 'components', message: 'Add at least one component.' }
      : null,
    draft.accentColor !== null && hexToColorInt(draft.accentColor) === null
      ? { path: 'accent_color', message: 'Use a hex color like #5865F2, or clear the color.' }
      : null,
    totalText > COMPONENTS_V2_TEXT_LIMIT
      ? {
          path: 'components',
          message: `Text displays must total ${COMPONENTS_V2_TEXT_LIMIT} characters or fewer.`,
        }
      : null,
    componentCount > COMPONENTS_V2_MAX_COMPONENTS
      ? {
          path: 'components',
          message: `A message can hold at most ${COMPONENTS_V2_MAX_COMPONENTS} components.`,
        }
      : null,
    ...draft.blocks.flatMap((block, index) => {
      const path = `components[${index}]`;
      switch (block.type) {
        case 'text':
          return [block.content.trim() ? null : { path, message: 'Text cannot be empty.' }];
        case 'section':
          return [
            block.content.trim() ? null : { path, message: 'Section text cannot be empty.' },
            ...(block.accessoryType === 'button'
              ? validateButton(`${path}.accessory`, block.button)
              : [
                  isMediaUrl(block.thumbnailUrl.trim())
                    ? null
                    : {
                        path: `${path}.accessory.media.url`,
                        message: 'Thumbnail needs an image URL or upload.',
                      },
                ]),
          ];
        case 'buttons':
          return [
            block.buttons.length === 0 ? { path, message: 'Add at least one button.' } : null,
            block.buttons.length > ACTION_ROW_BUTTON_LIMIT
              ? { path, message: `A row holds at most ${ACTION_ROW_BUTTON_LIMIT} buttons.` }
              : null,
            ...block.buttons.flatMap((button, buttonIndex) =>
              validateButton(`${path}.components[${buttonIndex}]`, button),
            ),
          ];
        case 'separator':
          return [];
        case 'media':
          return [
            block.items.length === 0 ? { path, message: 'Add at least one media item.' } : null,
            block.items.length > MEDIA_GALLERY_ITEM_LIMIT
              ? {
                  path,
                  message: `A gallery holds at most ${MEDIA_GALLERY_ITEM_LIMIT} items.`,
                }
              : null,
            ...block.items.flatMap((item, itemIndex) => [
              isMediaUrl(item.url.trim())
                ? null
                : {
                    path: `${path}.items[${itemIndex}].url`,
                    message: 'Media items need an image URL or upload.',
                  },
              tooLong(`${path}.items[${itemIndex}].description`, item.description, 1024),
            ]),
          ];
        case 'action':
          return [
            block.label.trim()
              ? null
              : { path: `${path}.label`, message: 'Action label is required.' },
            tooLong(`${path}.label`, block.label, BUTTON_LABEL_LIMIT),
            block.customId.trim()
              ? null
              : { path: `${path}.custom_id`, message: 'custom_id is required.' },
            block.emoji && !discordEmojiToApi(block.emoji)
              ? { path: `${path}.emoji`, message: 'Use a unicode emoji or Discord custom emoji.' }
              : null,
            block.style === 'Link'
              ? { path: `${path}.style`, message: 'Interactive actions cannot use Link style.' }
              : null,
            ...validateClassicEmbed({ ...block.responseEmbed, content: '' }).map((issue) => ({
              path: `${path}.response.${issue.path}`,
              message: issue.message,
            })),
          ];
      }
    }),
  ]);
}

export interface WebhookDraft {
  username: string;
  avatarUrl: string;
  content: string;
}

export function buildWebhookPayload(draft: WebhookDraft) {
  return {
    ...(draft.username.trim() ? { username: draft.username.trim() } : {}),
    ...(draft.avatarUrl.trim() ? { avatar_url: draft.avatarUrl.trim() } : {}),
    content: draft.content,
    allowed_mentions: { parse: [] as string[] },
  };
}

export function validateWebhook(draft: WebhookDraft): ValidationIssue[] {
  const username = draft.username.trim();
  return compact([
    draft.content.trim() ? null : { path: 'content', message: 'Content cannot be empty.' },
    tooLong('content', draft.content, MESSAGE_CONTENT_LIMIT),
    tooLong('username', username, WEBHOOK_USERNAME_LIMIT),
    /discord|clyde/i.test(username)
      ? { path: 'username', message: 'Webhook names cannot contain “discord” or “clyde”.' }
      : null,
    draft.avatarUrl.trim() && !isHttpUrl(draft.avatarUrl.trim())
      ? { path: 'avatar_url', message: 'Avatar must be an http(s) URL.' }
      : null,
  ]);
}

const WEBHOOK_URL_PATTERN =
  /^https:\/\/(?:(?:canary|ptb)\.)?discord(?:app)?\.com\/api\/(?:v\d+\/)?webhooks\/\d{17,20}\/[\w-]{20,}$/;

export function isDiscordWebhookUrl(value: string): boolean {
  return WEBHOOK_URL_PATTERN.test(value.trim());
}
