import type { ValidationIssue } from './discord-payloads';

export type CommandKind = 'slash' | 'user' | 'message';

export type OptionKind =
  | 'subcommand'
  | 'group'
  | 'string'
  | 'integer'
  | 'number'
  | 'boolean'
  | 'user'
  | 'channel'
  | 'role'
  | 'mentionable'
  | 'attachment';

export type CommandContext = 'guild' | 'botDm' | 'privateChannel';
export type IntegrationType = 'guildInstall' | 'userInstall';

export interface ChoiceDraft {
  id: string;
  name: string;
  value: string;
}

export interface OptionDraft {
  id: string;
  kind: OptionKind;
  name: string;
  description: string;
  required: boolean;
  autocomplete: boolean;
  choices: ChoiceDraft[];
  min: string;
  max: string;
  channelTypes: number[];
  options: OptionDraft[];
}

export interface CommandDraft {
  kind: CommandKind;
  name: string;
  description: string;
  nsfw: boolean;
  contexts: CommandContext[];
  integrations: IntegrationType[];
  defaultPermissions: string | null;
  options: OptionDraft[];
}

export const COMMAND_TYPE_IDS: Record<CommandKind, number> = { slash: 1, user: 2, message: 3 };

export const OPTION_TYPE_IDS: Record<OptionKind, number> = {
  subcommand: 1,
  group: 2,
  string: 3,
  integer: 4,
  boolean: 5,
  user: 6,
  channel: 7,
  role: 8,
  mentionable: 9,
  number: 10,
  attachment: 11,
};

export const VALUE_OPTION_KINDS: readonly OptionKind[] = [
  'string',
  'integer',
  'number',
  'boolean',
  'user',
  'channel',
  'role',
  'mentionable',
  'attachment',
];

export const COMMAND_CONTEXTS: readonly CommandContext[] = ['guild', 'botDm', 'privateChannel'];
export const INTEGRATION_TYPES: readonly IntegrationType[] = ['guildInstall', 'userInstall'];

export const CONTEXT_IDS: Record<CommandContext, number> = {
  guild: 0,
  botDm: 1,
  privateChannel: 2,
};

export const INTEGRATION_IDS: Record<IntegrationType, number> = {
  guildInstall: 0,
  userInstall: 1,
};

export const CHANNEL_TYPES = [
  { id: 0, key: 'text' },
  { id: 2, key: 'voice' },
  { id: 4, key: 'category' },
  { id: 5, key: 'announcement' },
  { id: 13, key: 'stage' },
  { id: 15, key: 'forum' },
  { id: 16, key: 'media' },
  { id: 11, key: 'publicThread' },
  { id: 12, key: 'privateThread' },
  { id: 10, key: 'announcementThread' },
] as const;

export const COMMAND_LIMITS = {
  name: 32,
  description: 100,
  options: 25,
  choices: 25,
  choiceName: 100,
  choiceValue: 100,
  stringLength: 6000,
  totalCharacters: 4000,
} as const;

const SLASH_NAME_PATTERN = /^[-_'\p{L}\p{N}\p{sc=Deva}\p{sc=Thai}]{1,32}$/u;
const MAX_SAFE_DISCORD_INTEGER = 2 ** 53;

let idSequence = 0;
export function createDraftId(): string {
  idSequence += 1;
  return `d${idSequence}`;
}

export function isContainerKind(kind: OptionKind): boolean {
  return kind === 'subcommand' || kind === 'group';
}

export function supportsChoices(kind: OptionKind): boolean {
  return kind === 'string' || kind === 'integer' || kind === 'number';
}

export function createOptionDraft(kind: OptionKind, patch: Partial<OptionDraft> = {}): OptionDraft {
  return {
    id: createDraftId(),
    kind,
    name: '',
    description: '',
    required: false,
    autocomplete: false,
    choices: [],
    min: '',
    max: '',
    channelTypes: [],
    options: [],
    ...patch,
  };
}

export function createChoiceDraft(name = '', value = ''): ChoiceDraft {
  return { id: createDraftId(), name, value };
}

export function createEmptyCommandDraft(kind: CommandKind = 'slash'): CommandDraft {
  return {
    kind,
    name: '',
    description: '',
    nsfw: false,
    contexts: ['guild'],
    integrations: ['guildInstall'],
    defaultPermissions: null,
    options: [],
  };
}

export function sanitizeSlashName(value: string): string {
  return value.toLowerCase().replace(/\s+/g, '-');
}

export function createExampleCommand(kind: CommandKind): CommandDraft {
  if (kind === 'user') {
    return {
      ...createEmptyCommandDraft('user'),
      name: 'View Profile Card',
      contexts: ['guild', 'botDm', 'privateChannel'],
      integrations: ['guildInstall', 'userInstall'],
    };
  }
  if (kind === 'message') {
    return { ...createEmptyCommandDraft('message'), name: 'Report Message' };
  }
  return {
    ...createEmptyCommandDraft('slash'),
    name: 'mod',
    description: 'Moderation tools for this server',
    defaultPermissions: String(1 << 2),
    options: [
      createOptionDraft('subcommand', {
        name: 'ban',
        description: 'Ban a member from the server',
        options: [
          createOptionDraft('user', { name: 'member', description: 'Who to ban', required: true }),
          createOptionDraft('string', {
            name: 'reason',
            description: 'Shown in the audit log',
            max: '512',
          }),
          createOptionDraft('integer', {
            name: 'delete_messages',
            description: 'Remove their recent messages',
            choices: [
              createChoiceDraft("Don't delete any", '0'),
              createChoiceDraft('Previous hour', '3600'),
              createChoiceDraft('Previous 24 hours', '86400'),
              createChoiceDraft('Previous 7 days', '604800'),
            ],
          }),
        ],
      }),
      createOptionDraft('subcommand', {
        name: 'timeout',
        description: 'Stop a member from chatting for a while',
        options: [
          createOptionDraft('user', {
            name: 'member',
            description: 'Who to time out',
            required: true,
          }),
          createOptionDraft('integer', {
            name: 'minutes',
            description: 'How long the timeout lasts',
            required: true,
            min: '1',
            max: '40320',
          }),
          createOptionDraft('string', { name: 'reason', description: 'Shown in the audit log' }),
        ],
      }),
    ],
  };
}

function parseInteger(raw: string): number | null {
  const trimmed = raw.trim();
  if (!/^-?\d+$/.test(trimmed)) return null;
  const value = Number(trimmed);
  return Math.abs(value) <= MAX_SAFE_DISCORD_INTEGER ? value : null;
}

function parseNumber(raw: string): number | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  const value = Number(trimmed);
  return Number.isFinite(value) && Math.abs(value) <= MAX_SAFE_DISCORD_INTEGER ? value : null;
}

function parseOptionNumber(kind: OptionKind, raw: string): number | null {
  return kind === 'number' ? parseNumber(raw) : parseInteger(raw);
}

function validateSlashName(name: string, path: string): ValidationIssue | null {
  if (!name) return { path, message: 'Name is required.' };
  if (!SLASH_NAME_PATTERN.test(name)) {
    return { path, message: "Use 1–32 letters, numbers, - _ or ' with no spaces." };
  }
  if (name !== name.toLowerCase()) return { path, message: 'Must be lowercase.' };
  return null;
}

function validateDescription(description: string, path: string): ValidationIssue | null {
  if (!description.trim()) return { path, message: 'Description is required.' };
  if (description.length > COMMAND_LIMITS.description) {
    return { path, message: `Must be ${COMMAND_LIMITS.description} characters or fewer.` };
  }
  return null;
}

function validateChoices(option: OptionDraft, path: string): ValidationIssue[] {
  const issues: ValidationIssue[] = [];
  if (option.choices.length > COMMAND_LIMITS.choices) {
    issues.push({ path, message: `At most ${COMMAND_LIMITS.choices} choices.` });
  }
  if (option.autocomplete && option.choices.length > 0) {
    issues.push({ path, message: "Autocomplete can't be combined with fixed choices." });
  }
  option.choices.forEach((item, index) => {
    const itemPath = `${path}[${index}]`;
    if (!item.name.trim()) {
      issues.push({ path: `${itemPath}.name`, message: 'Name is required.' });
    } else if (item.name.length > COMMAND_LIMITS.choiceName) {
      issues.push({
        path: `${itemPath}.name`,
        message: `Must be ${COMMAND_LIMITS.choiceName} characters or fewer.`,
      });
    }
    if (option.kind === 'string') {
      if (!item.value) {
        issues.push({ path: `${itemPath}.value`, message: 'Value is required.' });
      } else if (item.value.length > COMMAND_LIMITS.choiceValue) {
        issues.push({
          path: `${itemPath}.value`,
          message: `Must be ${COMMAND_LIMITS.choiceValue} characters or fewer.`,
        });
      }
    } else if (parseOptionNumber(option.kind, item.value) === null) {
      issues.push({
        path: `${itemPath}.value`,
        message: option.kind === 'integer' ? 'Must be a whole number.' : 'Must be a number.',
      });
    }
  });
  return issues;
}

function validateRange(option: OptionDraft, path: string): ValidationIssue[] {
  const issues: ValidationIssue[] = [];
  const min = option.min.trim();
  const max = option.max.trim();
  if (!min && !max) return issues;

  if (option.kind === 'string') {
    const minLength = min ? parseInteger(min) : 0;
    const maxLength = max ? parseInteger(max) : COMMAND_LIMITS.stringLength;
    if (minLength === null || minLength < 0 || minLength > COMMAND_LIMITS.stringLength) {
      issues.push({ path: `${path}.min_length`, message: 'Must be between 0 and 6000.' });
    }
    if (maxLength === null || maxLength < 1 || maxLength > COMMAND_LIMITS.stringLength) {
      issues.push({ path: `${path}.max_length`, message: 'Must be between 1 and 6000.' });
    }
    if (minLength !== null && maxLength !== null && minLength > maxLength) {
      issues.push({ path: `${path}.min_length`, message: "Can't be larger than the maximum." });
    }
    return issues;
  }

  const message = option.kind === 'integer' ? 'Must be a whole number.' : 'Must be a number.';
  const minValue = min ? parseOptionNumber(option.kind, min) : null;
  const maxValue = max ? parseOptionNumber(option.kind, max) : null;
  if (min && minValue === null) issues.push({ path: `${path}.min_value`, message });
  if (max && maxValue === null) issues.push({ path: `${path}.max_value`, message });
  if (minValue !== null && maxValue !== null && minValue > maxValue) {
    issues.push({ path: `${path}.min_value`, message: "Can't be larger than the maximum." });
  }
  return issues;
}

type OptionLevel = 'root' | 'group' | 'subcommand';

function validateOptionList(
  options: readonly OptionDraft[],
  path: string,
  level: OptionLevel,
): ValidationIssue[] {
  const issues: ValidationIssue[] = [];
  if (options.length > COMMAND_LIMITS.options) {
    issues.push({ path, message: `At most ${COMMAND_LIMITS.options} options per level.` });
  }

  const containers = options.filter((option) => isContainerKind(option.kind)).length;
  if (level === 'root' && containers > 0 && containers < options.length) {
    issues.push({
      path,
      message: "Subcommands can't sit next to regular options. Move the options into a subcommand.",
    });
  }

  const seen = new Set<string>();
  let sawOptional = false;

  options.forEach((option, index) => {
    const optionPath = `${path}[${index}]`;
    const nameIssue = validateSlashName(option.name, `${optionPath}.name`);
    if (nameIssue) {
      issues.push(nameIssue);
    } else if (seen.has(option.name)) {
      issues.push({
        path: `${optionPath}.name`,
        message: 'Names must be unique on the same level.',
      });
    }
    seen.add(option.name);

    const descriptionIssue = validateDescription(option.description, `${optionPath}.description`);
    if (descriptionIssue) issues.push(descriptionIssue);

    if (level === 'group' && option.kind !== 'subcommand') {
      issues.push({ path: optionPath, message: 'A group can only contain subcommands.' });
    }
    if (level === 'subcommand' && isContainerKind(option.kind)) {
      issues.push({ path: optionPath, message: "Subcommands can't be nested this deep." });
    }

    if (option.kind === 'group') {
      if (option.options.length === 0) {
        issues.push({ path: optionPath, message: 'A group needs at least one subcommand.' });
      }
      issues.push(...validateOptionList(option.options, `${optionPath}.options`, 'group'));
      return;
    }
    if (option.kind === 'subcommand') {
      issues.push(...validateOptionList(option.options, `${optionPath}.options`, 'subcommand'));
      return;
    }

    if (option.required && sawOptional) {
      issues.push({
        path: optionPath,
        message: 'Required options must come before optional ones.',
      });
    }
    if (!option.required) sawOptional = true;

    if (supportsChoices(option.kind)) {
      issues.push(...validateChoices(option, `${optionPath}.choices`));
      issues.push(...validateRange(option, optionPath));
    }
  });

  return issues;
}

function countOptionCharacters(option: OptionDraft): number {
  return (
    option.name.length +
    option.description.length +
    option.choices.reduce((total, item) => total + item.name.length + item.value.length, 0) +
    option.options.reduce((total, child) => total + countOptionCharacters(child), 0)
  );
}

export function countCommandCharacters(draft: CommandDraft): number {
  if (draft.kind !== 'slash') return draft.name.length;
  return (
    draft.name.length +
    draft.description.length +
    draft.options.reduce((total, option) => total + countOptionCharacters(option), 0)
  );
}

export function validateCommand(draft: CommandDraft): ValidationIssue[] {
  const issues: ValidationIssue[] = [];

  if (draft.kind === 'slash') {
    const nameIssue = validateSlashName(draft.name, 'name');
    if (nameIssue) issues.push(nameIssue);
    const descriptionIssue = validateDescription(draft.description, 'description');
    if (descriptionIssue) issues.push(descriptionIssue);
    issues.push(...validateOptionList(draft.options, 'options', 'root'));
  } else if (!draft.name.trim()) {
    issues.push({ path: 'name', message: 'Name is required.' });
  } else if (draft.name.length > COMMAND_LIMITS.name) {
    issues.push({ path: 'name', message: `Must be ${COMMAND_LIMITS.name} characters or fewer.` });
  }

  if (draft.contexts.length === 0) {
    issues.push({ path: 'contexts', message: 'Pick at least one place the command can be used.' });
  }
  if (draft.integrations.length === 0) {
    issues.push({ path: 'integration_types', message: 'Pick at least one install type.' });
  }
  if (draft.defaultPermissions !== null && !/^\d+$/.test(draft.defaultPermissions)) {
    issues.push({
      path: 'default_member_permissions',
      message: 'Must be a permission bitfield made of digits.',
    });
  }

  const total = countCommandCharacters(draft);
  if (total > COMMAND_LIMITS.totalCharacters) {
    issues.push({
      path: 'command',
      message: `Names, descriptions and choices add up to ${total} characters. The limit is ${COMMAND_LIMITS.totalCharacters}.`,
    });
  }

  return issues;
}

function buildOptionPayload(option: OptionDraft): Record<string, unknown> {
  const payload: Record<string, unknown> = {
    type: OPTION_TYPE_IDS[option.kind],
    name: option.name,
    description: option.description,
  };

  if (isContainerKind(option.kind)) {
    if (option.options.length > 0) payload.options = option.options.map(buildOptionPayload);
    return payload;
  }

  if (option.required) payload.required = true;

  if (supportsChoices(option.kind)) {
    if (option.choices.length > 0) {
      payload.choices = option.choices.map((item) => ({
        name: item.name,
        value:
          option.kind === 'string'
            ? item.value
            : (parseOptionNumber(option.kind, item.value) ?? item.value),
      }));
    } else if (option.autocomplete) {
      payload.autocomplete = true;
    }
  }

  if (option.kind === 'string') {
    const minLength = parseInteger(option.min);
    const maxLength = parseInteger(option.max);
    if (minLength !== null) payload.min_length = minLength;
    if (maxLength !== null) payload.max_length = maxLength;
  } else if (option.kind === 'integer' || option.kind === 'number') {
    const minValue = parseOptionNumber(option.kind, option.min);
    const maxValue = parseOptionNumber(option.kind, option.max);
    if (minValue !== null) payload.min_value = minValue;
    if (maxValue !== null) payload.max_value = maxValue;
  }

  if (option.kind === 'channel' && option.channelTypes.length > 0) {
    payload.channel_types = [...option.channelTypes];
  }

  return payload;
}

export function buildCommandPayload(draft: CommandDraft): Record<string, unknown> {
  const payload: Record<string, unknown> = {
    name: draft.name,
    type: COMMAND_TYPE_IDS[draft.kind],
  };

  if (draft.kind === 'slash') {
    payload.description = draft.description;
    if (draft.options.length > 0) payload.options = draft.options.map(buildOptionPayload);
  }

  payload.default_member_permissions = draft.defaultPermissions;
  if (draft.nsfw) payload.nsfw = true;
  payload.contexts = COMMAND_CONTEXTS.filter((context) => draft.contexts.includes(context)).map(
    (context) => CONTEXT_IDS[context],
  );
  payload.integration_types = INTEGRATION_TYPES.filter((type) =>
    draft.integrations.includes(type),
  ).map((type) => INTEGRATION_IDS[type]);

  return payload;
}

export interface CommandUsage {
  id: string;
  path: string[];
  description: string;
  options: readonly OptionDraft[];
}

export function listCommandUsages(draft: CommandDraft): CommandUsage[] {
  const root = draft.name || 'command';
  const containers = draft.options.filter((option) => isContainerKind(option.kind));
  if (containers.length === 0) {
    return [{ id: 'root', path: [root], description: draft.description, options: draft.options }];
  }

  return containers.flatMap((option) => {
    if (option.kind === 'group') {
      return option.options
        .filter((child) => child.kind === 'subcommand')
        .map((child) => ({
          id: child.id,
          path: [root, option.name || 'group', child.name || 'subcommand'],
          description: child.description,
          options: child.options,
        }));
    }
    return [
      {
        id: option.id,
        path: [root, option.name || 'subcommand'],
        description: option.description,
        options: option.options,
      },
    ];
  });
}

export type CommandScope = 'global' | 'guild';

export function buildRegisterCurl(payload: unknown, scope: CommandScope): string {
  const endpoint =
    scope === 'guild'
      ? 'https://discord.com/api/v10/applications/$APPLICATION_ID/guilds/$GUILD_ID/commands'
      : 'https://discord.com/api/v10/applications/$APPLICATION_ID/commands';
  const body = JSON.stringify(payload, null, 2).replace(/'/g, `'\\''`);
  return [
    `curl -X POST "${endpoint}" \\`,
    '  -H "Authorization: Bot $BOT_TOKEN" \\',
    '  -H "Content-Type: application/json" \\',
    `  -d '${body}'`,
  ].join('\n');
}
