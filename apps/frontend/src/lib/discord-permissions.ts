export type PermissionGroup =
  'General' | 'Membership' | 'Text' | 'Voice' | 'Apps' | 'Events' | 'Advanced';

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
    key: 'MANAGE_ROLES',
    label: 'Manage Roles',
    bit: 28,
    group: 'General',
    description: 'Create and edit roles below its own highest role.',
    dangerous: true,
  },
  {
    key: 'CREATE_GUILD_EXPRESSIONS',
    label: 'Create Expressions',
    bit: 43,
    group: 'General',
    description: 'Add emojis, stickers and soundboard sounds, and edit its own.',
  },
  {
    key: 'MANAGE_GUILD_EXPRESSIONS',
    label: 'Manage Expressions',
    bit: 30,
    group: 'General',
    description: 'Edit and delete emojis, stickers and sounds added by anyone.',
    dangerous: true,
  },
  {
    key: 'VIEW_AUDIT_LOG',
    label: 'View Audit Log',
    bit: 7,
    group: 'General',
    description: 'Read the log of changes made in the server.',
  },
  {
    key: 'VIEW_GUILD_INSIGHTS',
    label: 'View Server Insights',
    bit: 19,
    group: 'General',
    description: 'See server analytics and growth stats.',
  },
  {
    key: 'VIEW_CREATOR_MONETIZATION_ANALYTICS',
    label: 'View Monetization Analytics',
    bit: 41,
    group: 'General',
    description: 'See role subscription insights.',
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
    key: 'MANAGE_GUILD',
    label: 'Manage Server',
    bit: 5,
    group: 'General',
    description: 'Change the server name, region, icon and other settings.',
    dangerous: true,
  },
  {
    key: 'CREATE_INSTANT_INVITE',
    label: 'Create Invite',
    bit: 0,
    group: 'Membership',
    description: 'Invite new people to the server.',
  },
  {
    key: 'CHANGE_NICKNAME',
    label: 'Change Nickname',
    bit: 26,
    group: 'Membership',
    description: 'Change its own nickname.',
  },
  {
    key: 'MANAGE_NICKNAMES',
    label: 'Manage Nicknames',
    bit: 27,
    group: 'Membership',
    description: 'Change the nicknames of other members.',
  },
  {
    key: 'KICK_MEMBERS',
    label: 'Kick Members',
    bit: 1,
    group: 'Membership',
    description: 'Remove members from the server.',
    dangerous: true,
  },
  {
    key: 'BAN_MEMBERS',
    label: 'Ban Members',
    bit: 2,
    group: 'Membership',
    description: 'Permanently ban members and delete their messages.',
    dangerous: true,
  },
  {
    key: 'MODERATE_MEMBERS',
    label: 'Timeout Members',
    bit: 40,
    group: 'Membership',
    description: 'Stop members from chatting, reacting or speaking for a while.',
    dangerous: true,
  },
  {
    key: 'SEND_MESSAGES',
    label: 'Send Messages',
    bit: 11,
    group: 'Text',
    description: 'Post messages in text channels and create forum posts.',
  },
  {
    key: 'SEND_MESSAGES_IN_THREADS',
    label: 'Send Messages in Threads',
    bit: 38,
    group: 'Text',
    description: 'Post messages inside threads.',
  },
  {
    key: 'CREATE_PUBLIC_THREADS',
    label: 'Create Public Threads',
    bit: 35,
    group: 'Text',
    description: 'Start public and announcement threads.',
  },
  {
    key: 'CREATE_PRIVATE_THREADS',
    label: 'Create Private Threads',
    bit: 36,
    group: 'Text',
    description: 'Start invite-only threads.',
  },
  {
    key: 'EMBED_LINKS',
    label: 'Embed Links',
    bit: 14,
    group: 'Text',
    description: 'Show rich embeds and link previews.',
  },
  {
    key: 'ATTACH_FILES',
    label: 'Attach Files',
    bit: 15,
    group: 'Text',
    description: 'Upload images and files.',
  },
  {
    key: 'ADD_REACTIONS',
    label: 'Add Reactions',
    bit: 6,
    group: 'Text',
    description: 'Add new emoji reactions to messages.',
  },
  {
    key: 'USE_EXTERNAL_EMOJIS',
    label: 'Use External Emojis',
    bit: 18,
    group: 'Text',
    description: 'Use custom emojis from other servers.',
  },
  {
    key: 'USE_EXTERNAL_STICKERS',
    label: 'Use External Stickers',
    bit: 37,
    group: 'Text',
    description: 'Use custom stickers from other servers.',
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
    key: 'MANAGE_MESSAGES',
    label: 'Manage Messages',
    bit: 13,
    group: 'Text',
    description: 'Delete other members’ messages.',
    dangerous: true,
  },
  {
    key: 'PIN_MESSAGES',
    label: 'Pin Messages',
    bit: 51,
    group: 'Text',
    description: 'Pin and unpin messages.',
  },
  {
    key: 'BYPASS_SLOWMODE',
    label: 'Bypass Slowmode',
    bit: 52,
    group: 'Text',
    description: 'Send messages without waiting for slowmode.',
  },
  {
    key: 'MANAGE_THREADS',
    label: 'Manage Threads',
    bit: 34,
    group: 'Text',
    description: 'Archive and delete threads and see every private thread.',
    dangerous: true,
  },
  {
    key: 'READ_MESSAGE_HISTORY',
    label: 'Read Message History',
    bit: 16,
    group: 'Text',
    description: 'Read messages sent before joining.',
  },
  {
    key: 'SEND_TTS_MESSAGES',
    label: 'Send Text-to-Speech Messages',
    bit: 12,
    group: 'Text',
    description: 'Send /tts messages that are read aloud.',
  },
  {
    key: 'SEND_VOICE_MESSAGES',
    label: 'Send Voice Messages',
    bit: 46,
    group: 'Text',
    description: 'Record and send voice messages.',
  },
  {
    key: 'SEND_POLLS',
    label: 'Create Polls',
    bit: 49,
    group: 'Text',
    description: 'Post polls in channels.',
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
    key: 'STREAM',
    label: 'Video',
    bit: 9,
    group: 'Voice',
    description: 'Share camera or screen and go live.',
  },
  {
    key: 'USE_SOUNDBOARD',
    label: 'Use Soundboard',
    bit: 42,
    group: 'Voice',
    description: 'Play soundboard sounds in voice channels.',
  },
  {
    key: 'USE_EXTERNAL_SOUNDS',
    label: 'Use External Sounds',
    bit: 45,
    group: 'Voice',
    description: 'Play soundboard sounds from other servers.',
  },
  {
    key: 'USE_VAD',
    label: 'Use Voice Activity',
    bit: 25,
    group: 'Voice',
    description: 'Talk without push-to-talk.',
  },
  {
    key: 'PRIORITY_SPEAKER',
    label: 'Priority Speaker',
    bit: 8,
    group: 'Voice',
    description: 'Lower other speakers’ volume while talking.',
  },
  {
    key: 'MUTE_MEMBERS',
    label: 'Mute Members',
    bit: 22,
    group: 'Voice',
    description: 'Server-mute other members in voice.',
  },
  {
    key: 'DEAFEN_MEMBERS',
    label: 'Deafen Members',
    bit: 23,
    group: 'Voice',
    description: 'Server-deafen other members in voice.',
  },
  {
    key: 'MOVE_MEMBERS',
    label: 'Move Members',
    bit: 24,
    group: 'Voice',
    description: 'Drag members between voice channels or disconnect them.',
  },
  {
    key: 'SET_VOICE_CHANNEL_STATUS',
    label: 'Set Voice Channel Status',
    bit: 48,
    group: 'Voice',
    description: 'Change the status shown on a voice channel.',
  },
  {
    key: 'REQUEST_TO_SPEAK',
    label: 'Request to Speak',
    bit: 32,
    group: 'Voice',
    description: 'Ask to speak in stage channels.',
  },
  {
    key: 'USE_APPLICATION_COMMANDS',
    label: 'Use Application Commands',
    bit: 31,
    group: 'Apps',
    description: 'Use slash commands and context menu commands.',
  },
  {
    key: 'USE_EMBEDDED_ACTIVITIES',
    label: 'Use Activities',
    bit: 39,
    group: 'Apps',
    description: 'Start and join Activities.',
  },
  {
    key: 'USE_EXTERNAL_APPS',
    label: 'Use External Apps',
    bit: 50,
    group: 'Apps',
    description: 'Let user-installed apps post public responses.',
  },
  {
    key: 'CREATE_EVENTS',
    label: 'Create Events',
    bit: 44,
    group: 'Events',
    description: 'Schedule events and edit its own.',
  },
  {
    key: 'MANAGE_EVENTS',
    label: 'Manage Events',
    bit: 33,
    group: 'Events',
    description: 'Edit and delete events created by anyone.',
  },
  {
    key: 'ADMINISTRATOR',
    label: 'Administrator',
    bit: 3,
    group: 'Advanced',
    description: 'Grants every permission and bypasses all channel overwrites.',
    dangerous: true,
  },
];

export const PERMISSION_GROUPS: readonly PermissionGroup[] = [
  'General',
  'Membership',
  'Text',
  'Voice',
  'Apps',
  'Events',
  'Advanced',
];

export type PermissionPresetId = 'basicBot' | 'moderator' | 'musicBot' | 'readOnly' | 'admin';

export interface PermissionPreset {
  id: PermissionPresetId;
  keys: readonly string[];
}

const BASIC_BOT_KEYS = [
  'VIEW_CHANNEL',
  'SEND_MESSAGES',
  'SEND_MESSAGES_IN_THREADS',
  'EMBED_LINKS',
  'ATTACH_FILES',
  'READ_MESSAGE_HISTORY',
  'ADD_REACTIONS',
  'USE_EXTERNAL_EMOJIS',
  'USE_APPLICATION_COMMANDS',
] as const;

export const PERMISSION_PRESETS: readonly PermissionPreset[] = [
  { id: 'basicBot', keys: BASIC_BOT_KEYS },
  {
    id: 'moderator',
    keys: [
      ...BASIC_BOT_KEYS,
      'VIEW_AUDIT_LOG',
      'MANAGE_MESSAGES',
      'MANAGE_THREADS',
      'PIN_MESSAGES',
      'MANAGE_NICKNAMES',
      'KICK_MEMBERS',
      'BAN_MEMBERS',
      'MODERATE_MEMBERS',
    ],
  },
  {
    id: 'musicBot',
    keys: [
      'VIEW_CHANNEL',
      'SEND_MESSAGES',
      'EMBED_LINKS',
      'READ_MESSAGE_HISTORY',
      'USE_APPLICATION_COMMANDS',
      'CONNECT',
      'SPEAK',
      'USE_VAD',
    ],
  },
  { id: 'readOnly', keys: ['VIEW_CHANNEL', 'READ_MESSAGE_HISTORY'] },
  { id: 'admin', keys: ['ADMINISTRATOR'] },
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

export function formatPermissionHex(value: bigint): string {
  return `0x${value.toString(16).toUpperCase()}`;
}

export function matchesPermissionQuery(
  flag: PermissionFlag,
  query: string,
  translatedLabel?: string,
): boolean {
  const needle = query.trim().toLowerCase();
  if (!needle) return true;
  return [flag.key.replace(/_/g, ' '), flag.label, translatedLabel ?? '']
    .map((value) => value.toLowerCase())
    .some((value) => value.includes(needle));
}

export type BotInviteScope = 'bot' | 'applications.commands';

export function buildBotInviteUrl(
  clientId: string,
  permissions: bigint,
  scopes: readonly BotInviteScope[] = ['bot', 'applications.commands'],
): string {
  const params = new URLSearchParams({ client_id: clientId });
  if (scopes.includes('bot')) {
    params.set('permissions', permissions.toString());
  }
  params.set('scope', scopes.join(' '));
  return `https://discord.com/oauth2/authorize?${params.toString()}`;
}
