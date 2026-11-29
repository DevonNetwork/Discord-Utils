import { describe, expect, it } from 'vitest';
import {
  buildCommandPayload,
  buildRegisterCurl,
  countCommandCharacters,
  createEmptyCommandDraft,
  createExampleCommand,
  createOptionDraft,
  listCommandUsages,
  sanitizeSlashName,
  validateCommand,
  type CommandDraft,
} from '@/lib/discord-commands';

function slash(patch: Partial<CommandDraft> = {}): CommandDraft {
  return { ...createEmptyCommandDraft('slash'), name: 'ping', description: 'Pong', ...patch };
}

function paths(draft: CommandDraft): string[] {
  return validateCommand(draft).map((issue) => issue.path);
}

describe('validateCommand', () => {
  it('accepts every built-in example', () => {
    expect(validateCommand(createExampleCommand('slash'))).toEqual([]);
    expect(validateCommand(createExampleCommand('user'))).toEqual([]);
    expect(validateCommand(createExampleCommand('message'))).toEqual([]);
  });

  it('requires a lowercase slash name without spaces', () => {
    expect(paths(slash({ name: '' }))).toContain('name');
    expect(paths(slash({ name: 'Ping' }))).toContain('name');
    expect(paths(slash({ name: 'two words' }))).toContain('name');
    expect(paths(slash({ name: 'a'.repeat(33) }))).toContain('name');
    expect(paths(slash({ name: "it's-ok_2" }))).toEqual([]);
    expect(paths(slash({ name: 'مرحبا' }))).toEqual([]);
  });

  it('requires a slash description of at most 100 characters', () => {
    expect(paths(slash({ description: ' ' }))).toContain('description');
    expect(paths(slash({ description: 'x'.repeat(100) }))).toEqual([]);
    expect(paths(slash({ description: 'x'.repeat(101) }))).toContain('description');
  });

  it('allows spaces and capitals in context menu names', () => {
    const draft = { ...createEmptyCommandDraft('user'), name: 'View Profile Card' };
    expect(validateCommand(draft)).toEqual([]);
    expect(paths({ ...draft, name: 'x'.repeat(33) })).toContain('name');
  });

  it('rejects subcommands mixed with regular options at the root', () => {
    const draft = slash({
      options: [
        createOptionDraft('subcommand', { name: 'a', description: 'A' }),
        createOptionDraft('string', { name: 'b', description: 'B' }),
      ],
    });
    expect(paths(draft)).toContain('options');
  });

  it('requires required options to come first', () => {
    const draft = slash({
      options: [
        createOptionDraft('string', { name: 'a', description: 'A' }),
        createOptionDraft('string', { name: 'b', description: 'B', required: true }),
      ],
    });
    expect(paths(draft)).toContain('options[1]');
  });

  it('rejects duplicate sibling names', () => {
    const draft = slash({
      options: [
        createOptionDraft('string', { name: 'a', description: 'A' }),
        createOptionDraft('user', { name: 'a', description: 'B' }),
      ],
    });
    expect(paths(draft)).toContain('options[1].name');
  });

  it('only allows subcommands inside groups and requires at least one', () => {
    const empty = slash({ options: [createOptionDraft('group', { name: 'g', description: 'G' })] });
    expect(paths(empty)).toContain('options[0]');

    const wrongChild = slash({
      options: [
        createOptionDraft('group', {
          name: 'g',
          description: 'G',
          options: [createOptionDraft('string', { name: 's', description: 'S' })],
        }),
      ],
    });
    expect(paths(wrongChild)).toContain('options[0].options[0]');
  });

  it('validates integer choices and blocks choices with autocomplete', () => {
    const draft = slash({
      options: [
        createOptionDraft('integer', {
          name: 'n',
          description: 'N',
          autocomplete: true,
          choices: [{ id: 'c1', name: 'One', value: '1.5' }],
        }),
      ],
    });
    const found = paths(draft);
    expect(found).toContain('options[0].choices');
    expect(found).toContain('options[0].choices[0].value');
  });

  it('checks string length bounds and numeric ranges', () => {
    const lengths = slash({
      options: [createOptionDraft('string', { name: 's', description: 'S', min: '10', max: '5' })],
    });
    expect(paths(lengths)).toContain('options[0].min_length');

    const tooLong = slash({
      options: [createOptionDraft('string', { name: 's', description: 'S', max: '6001' })],
    });
    expect(paths(tooLong)).toContain('options[0].max_length');

    const range = slash({
      options: [createOptionDraft('number', { name: 'n', description: 'N', min: 'x' })],
    });
    expect(paths(range)).toContain('options[0].min_value');
  });

  it('requires at least one context and install type', () => {
    const found = paths(slash({ contexts: [], integrations: [] }));
    expect(found).toContain('contexts');
    expect(found).toContain('integration_types');
  });

  it('rejects non-numeric default permissions', () => {
    expect(paths(slash({ defaultPermissions: 'abc' }))).toContain('default_member_permissions');
    expect(paths(slash({ defaultPermissions: '0' }))).toEqual([]);
  });

  it('enforces the 4000 character total', () => {
    const options = Array.from({ length: 25 }, (_, index) =>
      createOptionDraft('string', {
        name: `o${index}`,
        description: 'x'.repeat(100),
        choices: Array.from({ length: 2 }, (__, choiceIndex) => ({
          id: `${index}-${choiceIndex}`,
          name: 'y'.repeat(60),
          value: 'z',
        })),
      }),
    );
    const draft = slash({ options });
    expect(countCommandCharacters(draft)).toBeGreaterThan(4000);
    expect(paths(draft)).toContain('command');
  });
});

describe('buildCommandPayload', () => {
  it('builds a Discord application command payload', () => {
    const draft = slash({
      nsfw: true,
      contexts: ['privateChannel', 'guild'],
      integrations: ['userInstall', 'guildInstall'],
      defaultPermissions: '8',
      options: [
        createOptionDraft('integer', {
          name: 'n',
          description: 'N',
          required: true,
          min: '1',
          max: '10',
          choices: [{ id: 'c', name: 'One', value: '1' }],
        }),
        createOptionDraft('string', { name: 's', description: 'S', autocomplete: true, max: '50' }),
        createOptionDraft('channel', { name: 'c', description: 'C', channelTypes: [0, 5] }),
      ],
    });

    expect(buildCommandPayload(draft)).toEqual({
      name: 'ping',
      type: 1,
      description: 'Pong',
      options: [
        {
          type: 4,
          name: 'n',
          description: 'N',
          required: true,
          choices: [{ name: 'One', value: 1 }],
          min_value: 1,
          max_value: 10,
        },
        { type: 3, name: 's', description: 'S', autocomplete: true, max_length: 50 },
        { type: 7, name: 'c', description: 'C', channel_types: [0, 5] },
      ],
      default_member_permissions: '8',
      nsfw: true,
      contexts: [0, 2],
      integration_types: [0, 1],
    });
  });

  it('omits description and options for context menu commands', () => {
    const payload = buildCommandPayload({
      ...createEmptyCommandDraft('message'),
      name: 'Report',
      description: 'ignored',
      options: [createOptionDraft('string', { name: 'x', description: 'x' })],
    });
    expect(payload).toEqual({
      name: 'Report',
      type: 3,
      default_member_permissions: null,
      contexts: [0],
      integration_types: [0],
    });
  });

  it('nests subcommand options', () => {
    const payload = buildCommandPayload(createExampleCommand('slash'));
    const options = payload.options as { type: number; options: unknown[] }[];
    expect(options.map((option) => option.type)).toEqual([1, 1]);
    expect(options[0]?.options).toHaveLength(3);
  });
});

describe('listCommandUsages', () => {
  it('returns one usage for a flat command', () => {
    expect(listCommandUsages(slash()).map((usage) => usage.path)).toEqual([['ping']]);
  });

  it('flattens subcommands and groups', () => {
    const draft = slash({
      name: 'cfg',
      options: [
        createOptionDraft('subcommand', { name: 'show', description: 'S' }),
        createOptionDraft('group', {
          name: 'role',
          description: 'R',
          options: [
            createOptionDraft('subcommand', { name: 'add', description: 'A' }),
            createOptionDraft('subcommand', { name: 'remove', description: 'B' }),
          ],
        }),
      ],
    });
    expect(listCommandUsages(draft).map((usage) => usage.path.join(' '))).toEqual([
      'cfg show',
      'cfg role add',
      'cfg role remove',
    ]);
  });
});

describe('helpers', () => {
  it('sanitizes slash names as the user types', () => {
    expect(sanitizeSlashName('Hello World')).toBe('hello-world');
  });

  it('builds a register cURL for global and guild scope', () => {
    const global = buildRegisterCurl({ name: "it's" }, 'global');
    expect(global).toContain('/applications/$APPLICATION_ID/commands"');
    expect(global).toContain(`it'\\''s`);
    expect(buildRegisterCurl({}, 'guild')).toContain('/guilds/$GUILD_ID/commands');
  });
});
