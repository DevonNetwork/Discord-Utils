import {
  DiscordRateLimitSchema,
  DiscordWebhookInfoSchema,
  DiscordWebhookMessageSchema,
  type DiscordWebhookInfo,
  type DiscordWebhookMessage,
} from '@discord-utils/shared';
import { isDiscordWebhookUrl } from '@/lib/discord-payloads';

export const SUPPRESS_NOTIFICATIONS_FLAG = 1 << 12;

export type WebhookErrorKind = 'not_found' | 'rate_limited' | 'rejected' | 'network';

export class WebhookRequestError extends Error {
  readonly kind: WebhookErrorKind;
  readonly status: number | null;
  readonly retryAfterSeconds: number | null;

  constructor(
    kind: WebhookErrorKind,
    message: string,
    status: number | null = null,
    retryAfterSeconds: number | null = null,
  ) {
    super(message);
    this.name = 'WebhookRequestError';
    this.kind = kind;
    this.status = status;
    this.retryAfterSeconds = retryAfterSeconds;
  }
}

export interface WebhookAttachment {
  filename: string;
  blob: Blob;
}

export interface ExecuteWebhookOptions {
  attachments?: readonly WebhookAttachment[];
  silent?: boolean;
  signal?: AbortSignal;
}

type JsonPayload = Record<string, unknown>;

export function normalizeWebhookUrl(raw: string): string | null {
  const trimmed = raw
    .trim()
    .replace(/[?#].*$/, '')
    .replace(/\/+$/, '');
  return isDiscordWebhookUrl(trimmed) ? trimmed : null;
}

export function buildWebhookAvatarUrl(
  info: Pick<DiscordWebhookInfo, 'id' | 'avatar'>,
): string | null {
  return info.avatar
    ? `https://cdn.discordapp.com/avatars/${info.id}/${info.avatar}.png?size=128`
    : null;
}

export function withMessageFlags(payload: JsonPayload, silent: boolean): JsonPayload {
  if (!silent) return payload;
  const existing = typeof payload.flags === 'number' ? payload.flags : 0;
  return { ...payload, flags: existing | SUPPRESS_NOTIFICATIONS_FLAG };
}

export function withoutPings(payload: JsonPayload): JsonPayload {
  return 'allowed_mentions' in payload ? payload : { ...payload, allowed_mentions: { parse: [] } };
}

export function buildWebhookRequestBody(
  payload: JsonPayload,
  attachments: readonly WebhookAttachment[] = [],
): { body: BodyInit; headers: Record<string, string> } {
  if (attachments.length === 0) {
    return { body: JSON.stringify(payload), headers: { 'Content-Type': 'application/json' } };
  }

  const form = new FormData();
  form.append(
    'payload_json',
    JSON.stringify({
      ...payload,
      attachments: attachments.map((attachment, index) => ({
        id: index,
        filename: attachment.filename,
      })),
    }),
  );
  attachments.forEach((attachment, index) => {
    form.append(`files[${index}]`, attachment.blob, attachment.filename);
  });
  return { body: form, headers: {} };
}

async function request(url: string, init: RequestInit): Promise<Response> {
  let response: Response;
  try {
    response = await fetch(url, { ...init, cache: 'no-store', credentials: 'omit' });
  } catch (caught: unknown) {
    if (caught instanceof DOMException && caught.name === 'AbortError') throw caught;
    throw new WebhookRequestError('network', 'Could not reach Discord.');
  }

  if (response.ok) return response;

  if (response.status === 404 || response.status === 401) {
    throw new WebhookRequestError('not_found', 'Unknown webhook.', response.status);
  }
  if (response.status === 429) {
    const parsed = DiscordRateLimitSchema.safeParse(await response.json().catch(() => null));
    const retryAfter = parsed.success ? Math.ceil(parsed.data.retry_after) : null;
    throw new WebhookRequestError('rate_limited', 'Rate limited.', 429, retryAfter);
  }
  throw new WebhookRequestError(
    'rejected',
    `Discord answered with status ${response.status}.`,
    response.status,
  );
}

export async function fetchWebhookInfo(
  url: string,
  signal?: AbortSignal,
): Promise<DiscordWebhookInfo> {
  const response = await request(url, { method: 'GET', signal });
  return DiscordWebhookInfoSchema.parse(await response.json());
}

export async function executeWebhook(
  url: string,
  payload: JsonPayload,
  options: ExecuteWebhookOptions = {},
): Promise<DiscordWebhookMessage> {
  const query = new URLSearchParams({ wait: 'true' });
  if (Array.isArray(payload.components) && payload.components.length > 0) {
    query.set('with_components', 'true');
  }

  const { body, headers } = buildWebhookRequestBody(
    withMessageFlags(withoutPings(payload), options.silent ?? false),
    options.attachments,
  );
  const response = await request(`${url}?${query.toString()}`, {
    method: 'POST',
    headers,
    body,
    signal: options.signal,
  });
  return DiscordWebhookMessageSchema.parse(await response.json());
}

export async function deleteWebhookMessage(
  url: string,
  messageId: string,
  signal?: AbortSignal,
): Promise<void> {
  await request(`${url}/messages/${encodeURIComponent(messageId)}`, {
    method: 'DELETE',
    signal,
  });
}
