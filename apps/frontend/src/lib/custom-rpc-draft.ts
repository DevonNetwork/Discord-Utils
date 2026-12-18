import {
  CustomRpcConfigInputSchema,
  type CustomRpcActivityType,
  type CustomRpcConfig,
  type CustomRpcConfigInput,
  type CustomRpcStatus,
  type CustomRpcTimestampMode,
} from '@discord-utils/shared';

export const RPC_LIMITS = {
  appName: 128,
  details: 128,
  state: 128,
  tooltip: 128,
  image: 512,
  buttonLabel: 32,
  buttonUrl: 512,
  buttons: 2,
} as const;

export interface CustomRpcButtonDraft {
  label: string;
  url: string;
}

export interface CustomRpcDraft {
  applicationId: string;
  type: CustomRpcActivityType;
  appName: string;
  details: string;
  state: string;
  streamUrl: string;
  timestampMode: CustomRpcTimestampMode;
  startTime: number | null;
  endTime: number | null;
  imageBig: string;
  imageBigTooltip: string;
  imageSmall: string;
  imageSmallTooltip: string;
  buttons: CustomRpcButtonDraft[];
  partySize: string;
  partyMax: string;
  status: CustomRpcStatus;
}

export type CustomRpcIssues = Readonly<Record<string, string>>;

export function createEmptyRpcDraft(): CustomRpcDraft {
  return {
    applicationId: '',
    type: 0,
    appName: '',
    details: '',
    state: '',
    streamUrl: '',
    timestampMode: 'now',
    startTime: null,
    endTime: null,
    imageBig: '',
    imageBigTooltip: '',
    imageSmall: '',
    imageSmallTooltip: '',
    buttons: [],
    partySize: '',
    partyMax: '',
    status: 'online',
  };
}

export function draftFromConfig(config: CustomRpcConfig): CustomRpcDraft {
  return {
    applicationId: config.applicationId ?? '',
    type: config.type,
    appName: config.appName,
    details: config.details ?? '',
    state: config.state ?? '',
    streamUrl: config.streamUrl ?? '',
    timestampMode: config.timestampMode,
    startTime: config.startTime,
    endTime: config.endTime,
    imageBig: config.imageBig ?? '',
    imageBigTooltip: config.imageBigTooltip ?? '',
    imageSmall: config.imageSmall ?? '',
    imageSmallTooltip: config.imageSmallTooltip ?? '',
    buttons: config.buttons.map((button) => ({ label: button.label, url: button.url })),
    partySize: config.partySize === null ? '' : String(config.partySize),
    partyMax: config.partyMax === null ? '' : String(config.partyMax),
    status: config.status,
  };
}

function parseCount(value: string): number | null {
  const trimmed = value.trim();
  if (trimmed.length === 0) {
    return null;
  }
  return /^\d+$/.test(trimmed) ? Number(trimmed) : Number.NaN;
}

export function draftToInput(draft: CustomRpcDraft): CustomRpcConfigInput {
  const custom = draft.timestampMode === 'custom';
  return {
    applicationId: draft.applicationId,
    type: draft.type,
    appName: draft.appName,
    details: draft.details,
    state: draft.state,
    streamUrl: draft.type === 1 ? draft.streamUrl : null,
    timestampMode: draft.timestampMode,
    startTime: custom ? draft.startTime : null,
    endTime: custom ? draft.endTime : null,
    imageBig: draft.imageBig,
    imageBigTooltip: draft.imageBigTooltip,
    imageSmall: draft.imageSmall,
    imageSmallTooltip: draft.imageSmallTooltip,
    buttons: draft.buttons.map((button) => ({ label: button.label, url: button.url })),
    partySize: parseCount(draft.partySize),
    partyMax: parseCount(draft.partyMax),
    status: draft.status,
  };
}

export function validateRpcDraft(draft: CustomRpcDraft): {
  config: CustomRpcConfig | null;
  issues: CustomRpcIssues;
} {
  const parsed = CustomRpcConfigInputSchema.safeParse(draftToInput(draft));
  if (parsed.success) {
    return { config: parsed.data, issues: {} };
  }
  const issues: Record<string, string> = {};
  for (const issue of parsed.error.issues) {
    const key = issue.path.join('.') || 'root';
    if (!(key in issues)) {
      issues[key] = issue.message;
    }
  }
  return { config: null, issues };
}

export function isSameRpcDraft(left: CustomRpcDraft, right: CustomRpcDraft): boolean {
  return JSON.stringify(draftToInput(left)) === JSON.stringify(draftToInput(right));
}

const DISCORD_EXTERNAL_PREFIX = 'mp:external/';
const ASSET_KEY_PATTERN = /^[a-z0-9_\-.]+$/i;

export function resolveRpcImageUrl(value: string, applicationId: string): string | null {
  const trimmed = value.trim();
  if (trimmed.length === 0) {
    return null;
  }
  if (/^https?:\/\//i.test(trimmed)) {
    return trimmed;
  }
  if (trimmed.startsWith(DISCORD_EXTERNAL_PREFIX)) {
    return `https://media.discordapp.net/external/${trimmed.slice(DISCORD_EXTERNAL_PREFIX.length)}`;
  }
  const appId = applicationId.trim();
  if (/^\d{17,20}$/.test(appId) && ASSET_KEY_PATTERN.test(trimmed)) {
    return `https://cdn.discordapp.com/app-assets/${appId}/${encodeURIComponent(trimmed)}.png`;
  }
  return null;
}

export function formatRpcDuration(totalMs: number): string {
  const totalSeconds = Math.max(0, Math.floor(totalMs / 1000));
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;
  const pad = (value: number) => String(value).padStart(2, '0');
  return hours > 0 ? `${hours}:${pad(minutes)}:${pad(seconds)}` : `${pad(minutes)}:${pad(seconds)}`;
}

export type RpcPresetId = 'gaming' | 'listening' | 'watching' | 'coding';

export const RPC_PRESETS: Readonly<
  Record<RpcPresetId, Pick<CustomRpcDraft, 'type' | 'timestampMode'> & { party: boolean }>
> = {
  gaming: { type: 0, timestampMode: 'now', party: true },
  listening: { type: 2, timestampMode: 'now', party: false },
  watching: { type: 3, timestampMode: 'now', party: false },
  coding: { type: 0, timestampMode: 'time', party: false },
};
