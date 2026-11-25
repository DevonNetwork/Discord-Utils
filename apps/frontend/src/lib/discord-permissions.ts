export type PermissionGroup = 'General' | 'Moderation' | 'Text' | 'Voice';

export interface PermissionFlag {
  key: string;
  label: string;
  bit: number;
  group: PermissionGroup;
  description: string;
  dangerous?: boolean;
}

export const PERMISSION_FLAGS: readonly PermissionFlag[] = [
  {
    key: 'ADMINISTRATOR',
    label: 'Administrator',
    bit: 3,
    group: 'General',
    description: 'Grants every permission and bypasses all channel overwrites.',
    dangerous: true,
  },
  {
    key: 'VIEW_CHANNEL',
    label: 'View Channels',
    bit: 10,
    group: 'General',
    description: 'See channels and read their names.',
  },
  {
    key: 'MANAGE_CHANNELS',
    label: 'Manage Channels',
    bit: 4,
    group: 'General',
    description: 'Create, edit and delete channels.',
    dangerous: true,
  },
  {
    key: 'MANAGE_GUILD',
    label: 'Manage Server',
    bit: 5,
    group: 'General',
    description: 'Change the server name, region, icon and other settings.',
    dangerous: true,
  },
  {
    key: 'MANAGE_ROLES',
    label: 'Manage Roles',
    bit: 28,
    group: 'General',
    description: 'Create and edit roles below its own highest role.',
    dangerous: true,
  },
  {
    key: 'MANAGE_WEBHOOKS',
    label: 'Manage Webhooks',
    bit: 29,
    group: 'General',
    description: 'Create, edit and delete webhooks, which can post as anyone.',
    dangerous: true,
  },
  {
    key: 'VIEW_AUDIT_LOG',
    label: 'View Audit Log',
    bit: 7,
    group: 'General',
    description: 'Read the history of changes made in the server.',
  },
  {
    key: 'KICK_MEMBERS',
    label: 'Kick Members',
    bit: 1,
    group: 'Moderation',
    description: 'Remove members from the server. They can rejoin with an invite.',
    dangerous: true,
  },
  {
    key: 'BAN_MEMBERS',
    label: 'Ban Members',
    bit: 2,
    group: 'Moderation',
    description: 'Permanently ban members and delete their recent messages.',
    dangerous: true,
  },
  {
    key: 'MODERATE_MEMBERS',
    label: 'Timeout Members',
    bit: 40,
    group: 'Moderation',
    description: 'Temporarily stop members from chatting, reacting or speaking.',
  },
  {
    key: 'MANAGE_MESSAGES',
    label: 'Manage Messages',
    bit: 13,
    group: 'Moderation',
    description: 'Delete and pin other members’ messages.',
  },
  {
    key: 'SEND_MESSAGES',
    label: 'Send Messages',
    bit: 11,
    group: 'Text',
    description: 'Post messages in text channels.',
  },
  {
    key: 'EMBED_LINKS',
    label: 'Embed Links',
    bit: 14,
    group: 'Text',
    description: 'Show link previews and send embeds.',
  },
  {
    key: 'ATTACH_FILES',
    label: 'Attach Files',
    bit: 15,
    group: 'Text',
    description: 'Upload images and files.',
  },
  {
    key: 'READ_MESSAGE_HISTORY',
    label: 'Read Message History',
    bit: 16,
    group: 'Text',
    description: 'See messages sent before it joined the channel.',
  },
  {
    key: 'MENTION_EVERYONE',
    label: 'Mention @everyone',
    bit: 17,
    group: 'Text',
    description: 'Ping @everyone, @here and every role.',
    dangerous: true,
  },
  {
    key: 'ADD_REACTIONS',
    label: 'Add Reactions',
    bit: 6,
    group: 'Text',
    description: 'Add new emoji reactions to messages.',
  },
  {
    key: 'USE_APPLICATION_COMMANDS',
    label: 'Use Application Commands',
    bit: 31,
    group: 'Text',
    description: 'Run slash commands and context menu commands.',
  },
  {
    key: 'CONNECT',
    label: 'Connect',
    bit: 20,
    group: 'Voice',
    description: 'Join voice channels.',
  },
  {
    key: 'SPEAK',
    label: 'Speak',
    bit: 21,
    group: 'Voice',
    description: 'Talk in voice channels.',
  },
  {
    key: 'MUTE_MEMBERS',
    label: 'Mute Members',
    bit: 22,
    group: 'Voice',
    description: 'Server-mute other members in voice.',
  },
  {
    key: 'MOVE_MEMBERS',
    label: 'Move Members',
    bit: 24,
    group: 'Voice',
    description: 'Drag members between voice channels or disconnect them.',
  },
];

export const PERMISSION_GROUPS: readonly PermissionGroup[] = [
  'General',
  'Moderation',
  'Text',
  'Voice',
];

const MAX_BITFIELD = (1n << 64n) - 1n;

export function flagValue(flag: PermissionFlag): bigint {
  return 1n << BigInt(flag.bit);
}

export function computePermissions(keys: Iterable<string>): bigint {
  const selected = new Set(keys);
  return PERMISSION_FLAGS.reduce(
    (total, flag) => (selected.has(flag.key) ? total | flagValue(flag) : total),
    0n,
  );
}

export interface DecodedPermissions {
  value: bigint;
  flags: PermissionFlag[];
  unknownBits: bigint;
}

export function parsePermissionBitfield(raw: string): bigint | null {
  const trimmed = raw.trim();
  if (!/^\d{1,20}$/.test(trimmed)) return null;
  const value = BigInt(trimmed);
  return value <= MAX_BITFIELD ? value : null;
}

export function decodePermissions(value: bigint): DecodedPermissions {
  const flags = PERMISSION_FLAGS.filter((flag) => (value & flagValue(flag)) !== 0n);
  const known = flags.reduce((total, flag) => total | flagValue(flag), 0n);
  return { value, flags, unknownBits: value & ~known };
}

export function buildBotInviteUrl(clientId: string, permissions: bigint): string {
  const params = new URLSearchParams({
    client_id: clientId,
    permissions: permissions.toString(),
    scope: 'bot applications.commands',
  });
  return `https://discord.com/oauth2/authorize?${params.toString()}`;
}
