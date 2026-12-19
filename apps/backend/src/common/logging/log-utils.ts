import type { ConfigService } from '@nestjs/config';
import type { AppEnv } from '../../config/env.validation';

const SENSITIVE_KEY_PATTERN =
  /^(authorization|cookie|set-cookie|token|access_token|refresh_token|secret|password|passcode|email|login|code|mfa|mfa_code|mfacode|authcode|auth_code|ticket|credential|credentials|x-auth-token|session|framedataurl)$/i;
const SENSITIVE_SUBSTRING_PATTERN =
  /(token|secret|password|passcode|email|credential|authorization|cookie|ticket|authcode|auth_code|framedataurl)/i;
const MAX_STRING_LENGTH = 500;
const MAX_DEPTH = 5;

const DISCORD_DEBUG_HEADER_NAMES = [
  'retry-after',
  'x-ratelimit-limit',
  'x-ratelimit-remaining',
  'x-ratelimit-reset',
  'x-ratelimit-reset-after',
  'x-ratelimit-bucket',
  'x-ratelimit-global',
  'x-ratelimit-scope',
  'cf-ray',
  'via',
  'content-type',
] as const;

/**
 * Returns true when verbose development logging is enabled via LOG_MODE=dev.
 */
export function isDevLogMode(config?: ConfigService<AppEnv, true>): boolean {
  return config?.get('LOG_MODE', { infer: true }) === 'dev';
}

/**
 * Recursively redacts sensitive fields (tokens, secrets, cookies, auth codes)
 * and truncates oversized values so logs stay safe and readable.
 */
export function sanitizeForLog(value: unknown, depth = 0, seen = new WeakSet<object>()): unknown {
  if (value === null || value === undefined) {
    return value;
  }

  if (typeof value === 'string') {
    return value.length > MAX_STRING_LENGTH
      ? `${value.slice(0, MAX_STRING_LENGTH)}...(${value.length} chars)`
      : value;
  }

  if (typeof value === 'number' || typeof value === 'boolean') {
    return value;
  }

  if (typeof value === 'bigint') {
    return value.toString();
  }

  if (value instanceof Error) {
    return {
      name: value.name,
      message: value.message,
    };
  }

  if (typeof value !== 'object') {
    return String(value);
  }

  if (seen.has(value)) {
    return '[Circular]';
  }

  if (depth >= MAX_DEPTH) {
    return '[Truncated]';
  }

  seen.add(value);

  if (Array.isArray(value)) {
    return value.slice(0, 20).map((item) => sanitizeForLog(item, depth + 1, seen));
  }

  const sanitized: Record<string, unknown> = {};
  for (const [key, entry] of Object.entries(value as Record<string, unknown>)) {
    if (SENSITIVE_KEY_PATTERN.test(key) || SENSITIVE_SUBSTRING_PATTERN.test(key)) {
      sanitized[key] = '[REDACTED]';
    } else {
      sanitized[key] = sanitizeForLog(entry, depth + 1, seen);
    }
  }
  return sanitized;
}

/**
 * Serializes a sanitized payload for single-line structured log output.
 */
export function formatLogPayload(value: unknown, maxLength = 1500): string {
  try {
    const serialized = JSON.stringify(sanitizeForLog(value));
    if (!serialized) {
      return '';
    }
    return serialized.length > maxLength
      ? `${serialized.slice(0, maxLength)}...(${serialized.length} chars)`
      : serialized;
  } catch {
    return '[Unserializable]';
  }
}

/**
 * Extracts non-sensitive rate-limit and proxy headers from an upstream HTTP response.
 */
export function extractDiscordDebugHeaders(headers: Headers): Record<string, string> {
  const result: Record<string, string> = {};
  for (const name of DISCORD_DEBUG_HEADER_NAMES) {
    const value = headers.get(name);
    if (value !== null) {
      result[name] = value;
    }
  }
  return result;
}

/**
 * Reads an HTTP response body as text without throwing if the stream cannot be read.
 */
export async function readResponseTextSafe(response: Response, maxLength = 2000): Promise<string> {
  try {
    const text = await response.text();
    if (text.length <= maxLength) {
      return text;
    }
    return `${text.slice(0, maxLength)}...(${text.length} chars)`;
  } catch {
    return '<unreadable response body>';
  }
}
