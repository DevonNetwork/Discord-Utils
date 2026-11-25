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
export const IS_COMPONENTS_V2_FLAG = 1 << 15;

export const ComponentType = {
  ActionRow: 1,
  Button: 2,
  Section: 9,
  TextDisplay: 10,
  Separator: 14,
  Container: 17,
} as const;

export const ButtonStyle = { Link: 5 } as const;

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

function tooLong(path: string, value: string, limit: number): ValidationIssue | null {
  return value.length > limit ? { path, message: `Must be ${limit} characters or fewer.` } : null;
}

function badUrl(path: string, value: string): ValidationIssue | null {
  return value.trim() && !isHttpUrl(value.trim())
    ? { path, message: 'Must be an http(s) URL.' }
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
  color: string;
  url: string;
  author: string;
  title: string;
  description: string;
  thumbnailUrl: string;
  imageUrl: string;
  fields: EmbedFieldDraft[];
  footer: string;
  timestamp: boolean;
}

function filledFields(draft: EmbedDraft): EmbedFieldDraft[] {
  return draft.fields.filter((field) => field.name.trim() || field.value.trim());
}

export function buildClassicEmbedPayload(draft: EmbedDraft, nowIso: string) {
  const fields = filledFields(draft).map(({ name, value, inline }) => ({ name, value, inline }));
  const embed = {
    ...(draft.author.trim() ? { author: { name: draft.author } } : {}),
    ...(draft.title.trim() ? { title: draft.title } : {}),
    ...(draft.url.trim() ? { url: draft.url.trim() } : {}),
    ...(draft.description.trim() ? { description: draft.description } : {}),
    color: hexToColorInt(draft.color) ?? 0x5865f2,
    ...(fields.length ? { fields } : {}),
    ...(draft.thumbnailUrl.trim() ? { thumbnail: { url: draft.thumbnailUrl.trim() } } : {}),
    ...(draft.imageUrl.trim() ? { image: { url: draft.imageUrl.trim() } } : {}),
    ...(draft.footer.trim() ? { footer: { text: draft.footer } } : {}),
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
    hexToColorInt(draft.color) === null
      ? { path: 'color', message: 'Use a hex color like #5865F2.' }
      : null,
    badUrl('url', draft.url),
    draft.url.trim() && !draft.title.trim()
      ? { path: 'url', message: 'A URL needs a title to attach to.' }
      : null,
    badUrl('thumbnail.url', draft.thumbnailUrl),
    badUrl('image.url', draft.imageUrl),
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
}

export type V2Block =
  | { id: string; type: 'text'; content: string }
  | { id: string; type: 'section'; content: string; button: LinkButtonDraft }
  | { id: string; type: 'buttons'; buttons: LinkButtonDraft[] }
  | { id: string; type: 'separator'; divider: boolean; large: boolean };

export interface ComponentsV2Draft {
  accentColor: string;
  blocks: V2Block[];
}

function linkButton(button: LinkButtonDraft) {
  return {
    type: ComponentType.Button,
    style: ButtonStyle.Link,
    label: button.label,
    url: button.url.trim(),
  };
}

function blockToComponent(block: V2Block) {
  switch (block.type) {
    case 'text':
      return { type: ComponentType.TextDisplay, content: block.content };
    case 'section':
      return {
        type: ComponentType.Section,
        components: [{ type: ComponentType.TextDisplay, content: block.content }],
        accessory: linkButton(block.button),
      };
    case 'buttons':
      return { type: ComponentType.ActionRow, components: block.buttons.map(linkButton) };
    case 'separator':
      return {
        type: ComponentType.Separator,
        divider: block.divider,
        spacing: block.large ? 2 : 1,
      };
  }
}

export function buildComponentsV2Payload(draft: ComponentsV2Draft) {
  return {
    flags: IS_COMPONENTS_V2_FLAG,
    components: [
      {
        type: ComponentType.Container,
        accent_color: hexToColorInt(draft.accentColor) ?? 0x5865f2,
        components: draft.blocks.map(blockToComponent),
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
    hexToColorInt(draft.accentColor) === null
      ? { path: 'accent_color', message: 'Use a hex color like #5865F2.' }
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
            ...validateButton(`${path}.accessory`, block.button),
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
