import type { AccountSession, SessionDevice } from '@discord-utils/shared';

export const ACTIVE_NOW_WINDOW_MS = 2 * 60 * 1000;

export interface SessionDeviceLabels {
  deviceOn: (browser: string, os: string) => string;
  unknownDevice: string;
}

export function formatSessionDeviceName(
  device: SessionDevice,
  labels: SessionDeviceLabels,
): string {
  const browser = device.browser
    ? [device.browser, device.browserVersion].filter(Boolean).join(' ')
    : null;

  if (browser && device.os) {
    return labels.deviceOn(browser, device.os);
  }
  return browser ?? device.os ?? labels.unknownDevice;
}

export function isSessionActiveNow(lastActiveAt: string, nowMs: number): boolean {
  const lastActiveMs = Date.parse(lastActiveAt);
  return Number.isFinite(lastActiveMs) && nowMs - lastActiveMs < ACTIVE_NOW_WINDOW_MS;
}

/**
 * Current session first, then the rest by most recent activity.
 */
export function sortSessionsForDisplay(sessions: readonly AccountSession[]): AccountSession[] {
  return [...sessions].sort((a, b) => {
    if (a.isCurrent !== b.isCurrent) {
      return a.isCurrent ? -1 : 1;
    }
    return Date.parse(b.lastActiveAt) - Date.parse(a.lastActiveAt);
  });
}
