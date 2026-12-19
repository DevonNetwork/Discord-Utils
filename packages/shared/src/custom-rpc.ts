import { z } from 'zod';
import { ConnectedAccountSummarySchema } from './accounts';
import { SnowflakeIdSchema } from './snowflake';

/**
 * Discord Gateway Activity Types supported by Vencord's CustomRPC plugin.
 * - 0: Playing
 * - 1: Streaming
 * - 2: Listening
 * - 3: Watching
 * - 5: Competing
 */
export const CUSTOM_RPC_ACTIVITY_TYPES = [0, 1, 2, 3, 5] as const;
export const CustomRpcActivityTypeSchema = z.union([
  z.literal(0),
  z.literal(1),
  z.literal(2),
  z.literal(3),
  z.literal(5),
]);
export type CustomRpcActivityType = z.infer<typeof CustomRpcActivityTypeSchema>;

/**
 * Timestamp display modes matching Vencord's CustomRPC TimestampMode:
 * - 'none': No timestamp
 * - 'now': Elapsed since RPC started
 * - 'time': Elapsed since local/UTC midnight (shows current clock time)
 * - 'custom': Explicit startTime / endTime epoch milliseconds
 */
export const CustomRpcTimestampModeSchema = z.enum(['none', 'now', 'time', 'custom']);
export type CustomRpcTimestampMode = z.infer<typeof CustomRpcTimestampModeSchema>;

/** Discord online status values accepted in Gateway OP 3 Presence Update. */
export const CustomRpcStatusSchema = z.enum(['online', 'idle', 'dnd', 'invisible']);
export type CustomRpcStatus = z.infer<typeof CustomRpcStatusSchema>;

/** Live Gateway connection state for a connected account's Custom RPC session. */
export const CustomRpcConnectionStateSchema = z.enum([
  'disconnected',
  'connecting',
  'connected',
  'error',
]);
export type CustomRpcConnectionState = z.infer<typeof CustomRpcConnectionStateSchema>;

const optionalTrimmedString = (maxLength: number) =>
  z
    .string()
    .trim()
    .max(maxLength)
    .optional()
    .nullable()
    .transform((value) => (value && value.length > 0 ? value : null));

const HTTP_URL_PATTERN = /^https?:\/\/\S+$/i;

function isValidHttpUrl(value: string): boolean {
  return HTTP_URL_PATTERN.test(value) && z.string().url().safeParse(value).success;
}

const optionalHttpUrl = (maxLength = 512) =>
  z
    .string()
    .trim()
    .max(maxLength)
    .optional()
    .nullable()
    .transform((value) => (value && value.length > 0 ? value : null))
    .refine((value) => value === null || isValidHttpUrl(value), {
      message: 'Must be a valid http:// or https:// URL.',
    });

export const CustomRpcButtonSchema = z.object({
  label: z.string().trim().min(1).max(32),
  url: z
    .string()
    .trim()
    .max(512)
    .refine((value) => isValidHttpUrl(value), {
      message: 'Button URL must be a valid http:// or https:// URL.',
    }),
});
export type CustomRpcButton = z.infer<typeof CustomRpcButtonSchema>;

export const CustomRpcConfigInputSchema = z
  .object({
    applicationId: z
      .string()
      .trim()
      .optional()
      .nullable()
      .transform((value) => (value && value.length > 0 ? value : null))
      .refine((value) => value === null || SnowflakeIdSchema.safeParse(value).success, {
        message: 'applicationId must be a valid Discord Snowflake ID (17-20 digits).',
      }),
    type: CustomRpcActivityTypeSchema.default(0),
    appName: z
      .string()
      .trim()
      .min(1, 'Activity name is required.')
      .max(128, 'Activity name must be at most 128 characters.'),
    details: optionalTrimmedString(128),
    state: optionalTrimmedString(128),
    streamUrl: optionalHttpUrl(512),
    timestampMode: CustomRpcTimestampModeSchema.default('none'),
    startTime: z.number().int().nonnegative().nullable().optional().default(null),
    endTime: z.number().int().nonnegative().nullable().optional().default(null),
    imageBig: optionalTrimmedString(512),
    imageBigTooltip: optionalTrimmedString(128),
    imageSmall: optionalTrimmedString(512),
    imageSmallTooltip: optionalTrimmedString(128),
    buttons: z.array(CustomRpcButtonSchema).max(2).optional().default([]),
    partySize: z.number().int().min(1).max(999_999).nullable().optional().default(null),
    partyMax: z.number().int().min(1).max(999_999).nullable().optional().default(null),
    status: CustomRpcStatusSchema.default('online'),
  })
  .superRefine((data, ctx) => {
    if (data.type === 1 && !data.streamUrl) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['streamUrl'],
        message: 'A stream URL (Twitch or YouTube) is required when activity type is Streaming.',
      });
    }
    if (data.partySize !== null && data.partyMax !== null && data.partySize > data.partyMax) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['partySize'],
        message: 'partySize cannot exceed partyMax.',
      });
    }
    if ((data.partySize !== null) !== (data.partyMax !== null)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['partyMax'],
        message: 'Both partySize and partyMax must be set together.',
      });
    }
    if (
      data.timestampMode === 'custom' &&
      data.startTime !== null &&
      data.endTime !== null &&
      data.endTime < data.startTime
    ) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['endTime'],
        message: 'endTime cannot be earlier than startTime.',
      });
    }
  });

export type CustomRpcConfigInput = z.input<typeof CustomRpcConfigInputSchema>;
export type CustomRpcConfig = z.output<typeof CustomRpcConfigInputSchema>;

export const CustomRpcRuntimeStatusSchema = z.object({
  state: CustomRpcConnectionStateSchema,
  connectedAt: z.string().nullable(),
  lastUpdatedAt: z.string().nullable(),
  lastError: z.string().nullable(),
});
export type CustomRpcRuntimeStatus = z.infer<typeof CustomRpcRuntimeStatusSchema>;

export const CustomRpcResponseSchema = z.object({
  account: ConnectedAccountSummarySchema.nullable(),
  config: CustomRpcConfigInputSchema.nullable(),
  enabled: z.boolean(),
  runtime: CustomRpcRuntimeStatusSchema,
  updatedAt: z.string().nullable(),
});
export type CustomRpcResponse = z.infer<typeof CustomRpcResponseSchema>;

export interface DiscordGatewayActivityAssets {
  large_image?: string;
  large_text?: string;
  small_image?: string;
  small_text?: string;
}

export interface DiscordGatewayActivityTimestamps {
  start?: number;
  end?: number;
}

export interface DiscordGatewayActivityParty {
  size: [number, number];
}

export interface DiscordGatewayActivityMetadata {
  button_urls?: string[];
}

export interface DiscordGatewayActivity {
  name: string;
  type: CustomRpcActivityType;
  application_id?: string;
  url?: string;
  details?: string;
  state?: string;
  timestamps?: DiscordGatewayActivityTimestamps;
  assets?: DiscordGatewayActivityAssets;
  party?: DiscordGatewayActivityParty;
  buttons?: string[];
  metadata?: DiscordGatewayActivityMetadata;
}

export interface ResolvedRpcAssets {
  imageBig?: string | null;
  imageSmall?: string | null;
}

/**
 * Computes the Discord Gateway `timestamps` object for a CustomRPC config
 * according to the selected `TimestampMode`.
 */
export function buildCustomRpcTimestamps(
  config: Pick<CustomRpcConfig, 'timestampMode' | 'startTime' | 'endTime'>,
  nowMs: number = Date.now(),
): DiscordGatewayActivityTimestamps | undefined {
  switch (config.timestampMode) {
    case 'none':
      return undefined;
    case 'now':
      return { start: nowMs };
    case 'time': {
      const date = new Date(nowMs);
      const midnightMs = Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate());
      return { start: midnightMs };
    }
    case 'custom': {
      const timestamps: DiscordGatewayActivityTimestamps = {};
      if (config.startTime !== null) {
        timestamps.start = config.startTime;
      }
      if (config.endTime !== null) {
        timestamps.end = config.endTime;
      }
      return timestamps.start !== undefined || timestamps.end !== undefined
        ? timestamps
        : undefined;
    }
  }
}

/**
 * Builds the Discord Gateway OP 3 `activity` payload from a validated CustomRPC
 * configuration and optionally pre-resolved external image asset keys.
 */
export function buildDiscordGatewayActivity(
  config: CustomRpcConfig,
  options: { nowMs?: number; resolvedAssets?: ResolvedRpcAssets } = {},
): DiscordGatewayActivity {
  const activity: DiscordGatewayActivity = {
    name: config.appName,
    type: config.type,
  };

  if (config.applicationId) {
    activity.application_id = config.applicationId;
  }

  if (config.type === 1 && config.streamUrl) {
    activity.url = config.streamUrl;
  }

  if (config.details) {
    activity.details = config.details;
  }

  if (config.state) {
    activity.state = config.state;
  }

  const timestamps = buildCustomRpcTimestamps(config, options.nowMs);
  if (timestamps) {
    activity.timestamps = timestamps;
  }

  const largeImage =
    options.resolvedAssets && 'imageBig' in options.resolvedAssets
      ? (options.resolvedAssets.imageBig ?? undefined)
      : (config.imageBig ?? undefined);
  const smallImage =
    options.resolvedAssets && 'imageSmall' in options.resolvedAssets
      ? (options.resolvedAssets.imageSmall ?? undefined)
      : (config.imageSmall ?? undefined);

  const assets: DiscordGatewayActivityAssets = {};
  if (largeImage) {
    assets.large_image = largeImage;
  }
  if (config.imageBigTooltip) {
    assets.large_text = config.imageBigTooltip;
  }
  if (smallImage) {
    assets.small_image = smallImage;
  }
  if (config.imageSmallTooltip) {
    assets.small_text = config.imageSmallTooltip;
  }
  if (Object.keys(assets).length > 0) {
    activity.assets = assets;
  }

  if (config.partySize !== null && config.partyMax !== null) {
    activity.party = { size: [config.partySize, config.partyMax] };
  }

  if (config.buttons.length > 0) {
    activity.buttons = config.buttons.map((button) => button.label);
    activity.metadata = {
      button_urls: config.buttons.map((button) => button.url),
    };
  }

  return activity;
}
