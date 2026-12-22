import { z } from 'zod';
import {
  DiscordQuestSchema,
  DiscordQuestUserStatusSchema,
  isDiscordQuestCompleted,
  resolveQuestTaskType,
  type DiscordQuest,
  type DiscordQuestUserStatus,
  type QuestCompletionResponse,
} from './quests';
import { SnowflakeIdSchema } from './snowflake';

export const DISCORD_API_BASE = 'https://discord.com/api/v9';

export const QUEST_ENROLL_LOCATION = 11;
export const QUEST_HOME_DESKTOP_LOCATION = 11;
export const QUEST_HOME_MOBILE_LOCATION = 24;

export const VIDEO_STEP_MIN_SECONDS = 6;
export const VIDEO_STEP_MAX_SECONDS = 8;
export const VIDEO_STEP_DELAY_MS = 250;
// Discord rejects video-progress timestamps that exceed elapsed time since
// enrollment by more than ~10 seconds. Keep a 1s safety buffer below that cap.
export const VIDEO_MAX_FUTURE_SECONDS = 9;
export const VIDEO_BAD_REQUEST_BACKOFF_MS = 2_000;
export const MAX_CONSECUTIVE_VIDEO_BAD_REQUESTS = 10;

// Matching the working Discord-Quests-Bot: heartbeats every 30s, with an 8
// minute no-progress stall timeout and a bounded number of consecutive errors.
export const HEARTBEAT_INTERVAL_MS = 30_000;
export const HEARTBEAT_STALL_TIMEOUT_MS = 8 * 60_000;
export const MAX_CONSECUTIVE_HEARTBEAT_ERRORS = 5;

// Complete All runs quests strictly one at a time with a 30-second cooldown
// between quests and stops early after repeated consecutive failures.
export const QUEST_COMPLETE_ALL_DELAY_MS = 30_000;
export const MAX_CONSECUTIVE_QUEUE_FAILURES = 2;

export const DISCORD_ERROR_UNKNOWN_QUEST = 260008;
export const DISCORD_ERROR_QUEST_EXPIRED = 260017;

export const DISCORD_AUTH_CODE_PATTERN = /^[A-Za-z0-9]+$/;
export const DISCORD_APP_AUTH_TOKEN_PATTERN = /^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/;

export const QuestExecutionModeSchema = z.enum(['local', 'server']);
export type QuestExecutionMode = z.infer<typeof QuestExecutionModeSchema>;

export const CompleteAchievementProxyRequestSchema = z.object({
  applicationId: SnowflakeIdSchema,
  authCode: z.string().regex(DISCORD_AUTH_CODE_PATTERN, 'Invalid quest authorization code.'),
  progress: z.number().nonnegative(),
  proxyTicket: z.string().min(1).max(2048).optional(),
});
export type CompleteAchievementProxyRequest = z.infer<typeof CompleteAchievementProxyRequestSchema>;

export const CompleteAchievementProxyResponseSchema = z.object({
  completed: z.boolean(),
});
export type CompleteAchievementProxyResponse = z.infer<
  typeof CompleteAchievementProxyResponseSchema
>;

export const QuestHeartbeatProxyRequestSchema = z.object({
  accountId: z.string().trim().min(1).max(64).optional(),
  applicationId: SnowflakeIdSchema.optional(),
  applicationName: z.string().trim().min(1).max(200).optional(),
  executablePath: z.string().trim().min(1).max(260).optional(),
  locale: z
    .string()
    .trim()
    .regex(/^[A-Za-z]{2,3}(?:-[A-Za-z0-9]{2,8})*$/, 'Invalid locale identifier.')
    .max(35)
    .optional(),
  timezone: z
    .string()
    .trim()
    .regex(/^[A-Za-z0-9_+-]+(?:\/[A-Za-z0-9_+-]+)*$/, 'Invalid timezone identifier.')
    .max(64)
    .optional(),
  clientSessionId: z.string().uuid().optional(),
  clientBuildNumber: z.number().int().positive().max(10_000_000).optional(),
  browser: z.string().trim().min(1).max(32).optional(),
  browserVersion: z.string().trim().min(1).max(64).optional(),
  browserUserAgent: z.string().trim().min(1).max(512).optional(),
  os: z.string().trim().max(32).optional(),
  osVersion: z.string().trim().max(32).optional(),
  terminal: z.boolean().optional(),
});
export type QuestHeartbeatProxyRequest = z.infer<typeof QuestHeartbeatProxyRequestSchema>;

export const QuestHeartbeatProxyResponseSchema = z.object({
  userStatus: DiscordQuestUserStatusSchema.nullable(),
});
export type QuestHeartbeatProxyResponse = z.infer<typeof QuestHeartbeatProxyResponseSchema>;

export type QuestCompletionKind = 'watch' | 'play' | 'achievement';

export interface QuestCompletionTask {
  type: string;
  kind: QuestCompletionKind;
  target: number;
  applicationId: string | null;
  applicationName: string | null;
}

export interface QuestEnrollOptions {
  location?: number;
  isTargeted?: boolean;
  trafficMetadataSealed?: string | null;
}

export interface ParsedDiscordQuestsPayload {
  quests: DiscordQuest[];
  skippedIssues: string[];
}

const RawQuestsEnvelopeSchema = z.object({
  quests: z.array(z.unknown()),
  excluded_quests: z.array(z.unknown()).nullable().optional(),
});

const QUEST_TASK_PRIORITY: Record<string, number> = {
  WATCH_VIDEO: 1,
  WATCH_VIDEO_ON_MOBILE: 2,
  PLAY_ON_DESKTOP: 3,
  PLAY_ACTIVITY: 4,
  PLAY_ON_XBOX: 5,
  PLAY_ON_PLAYSTATION: 6,
  ACHIEVEMENT_IN_ACTIVITY: 7,
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

export function getQuestCompletionKind(type: string): QuestCompletionKind | null {
  if (type === 'WATCH_VIDEO' || type === 'WATCH_VIDEO_ON_MOBILE') {
    return 'watch';
  }
  if (
    type === 'PLAY_ON_DESKTOP' ||
    type === 'PLAY_ON_XBOX' ||
    type === 'PLAY_ON_PLAYSTATION' ||
    type === 'PLAY_ACTIVITY'
  ) {
    return 'play';
  }
  if (type === 'ACHIEVEMENT_IN_ACTIVITY') {
    return 'achievement';
  }
  return null;
}

export function resolveQuestCompletionTask(quest: DiscordQuest): QuestCompletionTask | null {
  const config = quest.config.task_config_v2 ?? quest.config.task_config;
  if (!config) {
    return null;
  }

  const entries = Object.entries(config.tasks);
  // Questify skips multi-task "and" quests because completing one task cannot satisfy them.
  if (config.join_operator === 'and' && entries.length > 1) {
    return null;
  }

  const candidates: Array<{ priority: number; task: QuestCompletionTask }> = [];
  for (const [key, task] of entries) {
    const resolvedType = resolveQuestTaskType(key, task);
    const kind = getQuestCompletionKind(resolvedType);
    if (kind) {
      candidates.push({
        priority: QUEST_TASK_PRIORITY[resolvedType] ?? 99,
        task: {
          type: resolvedType,
          kind,
          target: task.target,
          applicationId: task.applications?.[0]?.id ?? quest.config.application?.id ?? null,
          applicationName: quest.config.application?.name ?? null,
        },
      });
    }
  }

  candidates.sort((left, right) => left.priority - right.priority);
  return candidates[0]?.task ?? null;
}

export function resolveExistingQuestProgress(
  userStatus: DiscordQuestUserStatus | null | undefined,
  taskType: string,
): number {
  const taskValue = userStatus?.progress?.[taskType]?.value;
  if (typeof taskValue === 'number' && Number.isFinite(taskValue) && taskValue > 0) {
    return taskValue;
  }
  const streamSeconds = userStatus?.stream_progress_seconds;
  if (typeof streamSeconds === 'number' && Number.isFinite(streamSeconds) && streamSeconds > 0) {
    return streamSeconds;
  }
  return 0;
}

export function resolveFallbackQuestEnrollOptions(
  quest: DiscordQuest,
  task: QuestCompletionTask,
): QuestEnrollOptions | null {
  const numericSurface = (quest.targeted_content ?? []).find(
    (entry): entry is number => typeof entry === 'number' && Number.isInteger(entry) && entry > 0,
  );
  const trafficMetadataSealed = quest.traffic_metadata_sealed ?? null;

  if (numericSurface !== undefined) {
    return {
      location: numericSurface,
      isTargeted: true,
      trafficMetadataSealed,
    };
  }
  if (task.type === 'WATCH_VIDEO_ON_MOBILE') {
    return {
      location: QUEST_HOME_MOBILE_LOCATION,
      isTargeted: false,
      trafficMetadataSealed,
    };
  }
  if (trafficMetadataSealed) {
    return {
      location: QUEST_HOME_DESKTOP_LOCATION,
      isTargeted: true,
      trafficMetadataSealed,
    };
  }
  return null;
}

export function extractDiscordQuestUserStatus(payload: unknown): DiscordQuestUserStatus | null {
  const status = isRecord(payload) && isRecord(payload.user_status) ? payload.user_status : payload;
  return DiscordQuestUserStatusSchema.safeParse(status).data ?? null;
}

export function parseDiscordApiErrorDetail(rawBody: string): { code?: number; message?: string } {
  try {
    const payload: unknown = JSON.parse(rawBody);
    if (!isRecord(payload)) {
      return {};
    }
    const code =
      typeof payload.code === 'number' && Number.isInteger(payload.code) ? payload.code : undefined;
    const rawMessage = typeof payload.message === 'string' ? payload.message.trim() : '';
    const message = rawMessage.length > 0 && rawMessage.length <= 200 ? rawMessage : undefined;
    return { code, message };
  } catch {
    return {};
  }
}

export function parseDiscordQuestsPayload(payload: unknown): ParsedDiscordQuestsPayload | null {
  const envelope = RawQuestsEnvelopeSchema.safeParse(payload);
  if (!envelope.success) {
    return null;
  }

  const excludedIds = new Set<string>();
  for (const entry of envelope.data.excluded_quests ?? []) {
    if (isRecord(entry) && typeof entry.id === 'string' && entry.id.trim().length > 0) {
      excludedIds.add(entry.id.trim());
    }
  }

  const quests: DiscordQuest[] = [];
  const skippedIssues: string[] = [];

  for (const [index, entry] of envelope.data.quests.entries()) {
    const parsed = DiscordQuestSchema.safeParse(entry);
    if (parsed.success) {
      if (excludedIds.has(parsed.data.id) && !isDiscordQuestCompleted(parsed.data)) {
        continue;
      }
      quests.push(parsed.data);
    } else {
      const issueSummary = parsed.error.issues
        .slice(0, 5)
        .map((issue) => `${issue.path.join('.') || '<root>'}:${issue.code}`)
        .join(', ');
      skippedIssues.push(`index ${index} (${issueSummary})`);
    }
  }

  return { quests, skippedIssues };
}

export function buildQuestCompletionResponse(
  questId: string,
  status: QuestCompletionResponse['status'],
  taskType: string,
  message: string,
): QuestCompletionResponse {
  return { questId, status, taskType, message };
}

export function deriveFallbackExecutablePath(applicationName?: string): string {
  const slug = (applicationName ?? 'game').toLowerCase().replace(/[^a-z0-9_-]/g, '') || 'game';
  return `win64/${slug}.exe`;
}

export function resolveWindowsExecutablePath(
  payload: unknown,
  applicationName?: string,
): string | null {
  if (!Array.isArray(payload)) {
    return null;
  }

  const apps = payload as Array<{
    executables?: Array<{ name?: unknown; os?: unknown; is_launcher?: unknown }>;
  }>;
  const executables = apps[0]?.executables ?? [];
  const windows =
    executables.find((item) => item.os === 'win32' && !item.is_launcher) ??
    executables.find((item) => item.os === 'win32') ??
    executables[0];

  if (typeof windows?.name === 'string' && windows.name.length > 0) {
    return windows.name.replace(/^>/, '');
  }

  return applicationName ? deriveFallbackExecutablePath(applicationName) : null;
}

export function extractDiscordAuthCodeFromAuthorizePayload(payload: unknown): string | null {
  if (!isRecord(payload) || typeof payload.location !== 'string') {
    return null;
  }

  const queryStart = payload.location.indexOf('?');
  if (queryStart === -1) {
    return null;
  }

  const hashStart = payload.location.indexOf('#', queryStart + 1);
  const rawQuery =
    hashStart === -1
      ? payload.location.slice(queryStart + 1)
      : payload.location.slice(queryStart + 1, hashStart);

  for (const pair of rawQuery.split('&')) {
    const equalsIndex = pair.indexOf('=');
    const key = equalsIndex === -1 ? pair : pair.slice(0, equalsIndex);
    if (key !== 'code') {
      continue;
    }
    const rawValue = equalsIndex === -1 ? '' : pair.slice(equalsIndex + 1);
    let decoded: string;
    try {
      decoded = decodeURIComponent(rawValue.replace(/\+/g, ' '));
    } catch {
      return null;
    }
    return decoded && DISCORD_AUTH_CODE_PATTERN.test(decoded) ? decoded : null;
  }

  return null;
}

export function extractDiscordProxyTicket(payload: unknown): string | undefined {
  if (isRecord(payload) && typeof payload.ticket === 'string' && payload.ticket.length > 0) {
    return payload.ticket;
  }
  return undefined;
}
