import { z } from 'zod';

export const DISCORD_BROWSER_CONTEXT_HEADER = 'x-du-browser-context';

/**
 * Browser client identity forwarded by the frontend so the backend can claim
 * the same browser web-client fingerprint as the token's origin instead of a
 * desktop Electron/Phoenix fingerprint when it calls Discord on the user's behalf.
 */
export const DiscordBrowserClientContextSchema = z.object({
  browser: z.string().min(1).max(32),
  browserVersion: z.string().min(1).max(64),
  userAgent: z.string().min(1).max(512),
  os: z.string().min(1).max(32),
  osVersion: z.string().max(32),
  locale: z.string().min(1).max(35),
  timezone: z.string().min(1).max(64),
});

export type DiscordBrowserClientContext = z.infer<typeof DiscordBrowserClientContextSchema>;

interface WebCodecGlobals {
  readonly btoa?: (data: string) => string;
  readonly atob?: (data: string) => string;
  readonly TextEncoder?: new () => { encode(input?: string): Uint8Array };
  readonly TextDecoder?: new () => { decode(input?: Uint8Array): string };
}

function encodeBase64Utf8(value: string): string {
  const { btoa, TextEncoder } = globalThis as WebCodecGlobals;
  if (typeof btoa !== 'function' || typeof TextEncoder !== 'function') {
    throw new Error('Base64 encoder is unavailable.');
  }
  const bytes = new TextEncoder().encode(value);
  let binary = '';
  for (const byte of bytes) {
    binary += String.fromCharCode(byte);
  }
  return btoa(binary);
}

function decodeBase64Utf8(value: string): string {
  const { atob, TextDecoder } = globalThis as WebCodecGlobals;
  if (typeof atob !== 'function' || typeof TextDecoder !== 'function') {
    throw new Error('Base64 decoder is unavailable.');
  }
  const binary = atob(value);
  const bytes = new Uint8Array(binary.length);
  for (let index = 0; index < binary.length; index += 1) {
    bytes[index] = binary.charCodeAt(index);
  }
  return new TextDecoder().decode(bytes);
}

export function encodeDiscordBrowserClientContext(context: DiscordBrowserClientContext): string {
  return encodeBase64Utf8(JSON.stringify(context));
}

export function decodeDiscordBrowserClientContext(
  rawValue: string | null | undefined,
): DiscordBrowserClientContext | null {
  const trimmed = rawValue?.trim();
  if (!trimmed) {
    return null;
  }
  try {
    const decoded = decodeBase64Utf8(trimmed);
    const parsed = DiscordBrowserClientContextSchema.safeParse(JSON.parse(decoded));
    return parsed.success ? parsed.data : null;
  } catch {
    return null;
  }
}
