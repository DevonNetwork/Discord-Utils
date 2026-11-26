import { z } from 'zod';

export const SessionDeviceTypeSchema = z.enum(['desktop', 'mobile', 'tablet', 'unknown']);
export type SessionDeviceType = z.infer<typeof SessionDeviceTypeSchema>;

export const SessionDeviceSchema = z.object({
  browser: z.string().nullable(),
  browserVersion: z.string().nullable(),
  os: z.string().nullable(),
  deviceType: SessionDeviceTypeSchema,
});
export type SessionDevice = z.infer<typeof SessionDeviceSchema>;

export const AccountSessionSchema = z.object({
  sessionId: z.string().min(1),
  isCurrent: z.boolean(),
  ipAddress: z.string().nullable(),
  lastIpAddress: z.string().nullable(),
  userAgent: z.string().nullable(),
  device: SessionDeviceSchema,
  firstLoginAt: z.string(),
  lastActiveAt: z.string(),
  expiresAt: z.string(),
});
export type AccountSession = z.infer<typeof AccountSessionSchema>;

export const AccountSessionsResponseSchema = z.object({
  currentSessionId: z.string().min(1),
  sessions: z.array(AccountSessionSchema),
});
export type AccountSessionsResponse = z.infer<typeof AccountSessionsResponseSchema>;

export const RevokeSessionsResponseSchema = z.object({
  revokedCount: z.number().int().min(0),
  revokedAt: z.string(),
});
export type RevokeSessionsResponse = z.infer<typeof RevokeSessionsResponseSchema>;

interface UserAgentRule {
  name: string;
  pattern: RegExp;
}

const BROWSER_RULES: readonly UserAgentRule[] = [
  { name: 'Discord', pattern: /\bdiscord\/(\d+)/i },
  { name: 'Edge', pattern: /\bEdg(?:e|A|iOS)?\/(\d+)/ },
  { name: 'Opera', pattern: /\b(?:OPR|Opera)\/(\d+)/ },
  { name: 'Samsung Internet', pattern: /\bSamsungBrowser\/(\d+)/ },
  { name: 'Firefox', pattern: /\b(?:Firefox|FxiOS)\/(\d+)/ },
  { name: 'Chrome', pattern: /\b(?:CriOS|Chrome)\/(\d+)/ },
  { name: 'Safari', pattern: /\bVersion\/(\d+)(?:[\d.]*)\s(?:Mobile\/\S+\s)?Safari\// },
];

const OS_RULES: readonly UserAgentRule[] = [
  { name: 'Windows', pattern: /\bWindows NT\b/ },
  { name: 'iPadOS', pattern: /\biPad\b/ },
  { name: 'iOS', pattern: /\b(?:iPhone|iPod)\b/ },
  { name: 'Android', pattern: /\bAndroid\b/ },
  { name: 'ChromeOS', pattern: /\bCrOS\b/ },
  { name: 'macOS', pattern: /\bMac OS X\b/ },
  { name: 'Linux', pattern: /\bLinux\b/ },
];

const DESKTOP_OS = new Set(['Windows', 'macOS', 'Linux', 'ChromeOS']);

const UNKNOWN_DEVICE: SessionDevice = {
  browser: null,
  browserVersion: null,
  os: null,
  deviceType: 'unknown',
};

function resolveDeviceType(userAgent: string, os: string | null): SessionDeviceType {
  if (
    /\b(?:iPad|Tablet)\b/i.test(userAgent) ||
    (os === 'Android' && !/\bMobile\b/.test(userAgent))
  ) {
    return 'tablet';
  }
  if (/\b(?:Mobi|iPhone|iPod)\b/.test(userAgent) || os === 'Android') {
    return 'mobile';
  }
  if (os && DESKTOP_OS.has(os)) {
    return 'desktop';
  }
  return 'unknown';
}

/**
 * Derives a readable browser, OS, and device class from a raw User-Agent header.
 * Unrecognized parts resolve to null instead of guessing.
 */
export function parseUserAgent(userAgent: string | null | undefined): SessionDevice {
  const value = userAgent?.trim();
  if (!value) {
    return UNKNOWN_DEVICE;
  }

  let browser: string | null = null;
  let browserVersion: string | null = null;
  for (const rule of BROWSER_RULES) {
    const match = rule.pattern.exec(value);
    if (match) {
      browser = rule.name;
      browserVersion = match[1] ?? null;
      break;
    }
  }

  const os = OS_RULES.find((rule) => rule.pattern.test(value))?.name ?? null;

  return {
    browser,
    browserVersion,
    os,
    deviceType: resolveDeviceType(value, os),
  };
}
