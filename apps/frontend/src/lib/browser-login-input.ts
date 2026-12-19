import {
  BROWSER_LOGIN_ALLOWED_KEYS,
  type BrowserLoginAllowedKey,
  type BrowserLoginInputAction,
  type BrowserLoginViewport,
} from '@discord-utils/shared';

const ALLOWED_KEY_SET: ReadonlySet<string> = new Set(BROWSER_LOGIN_ALLOWED_KEYS);

export interface RectBounds {
  left: number;
  top: number;
  width: number;
  height: number;
}

/**
 * Maps a DOM pointer event's client coordinates onto the remote Chromium
 * viewport coordinate space, clamped safely to `[0, viewport.width/height]`.
 */
export function mapClientPointToViewport(
  clientX: number,
  clientY: number,
  rect: RectBounds,
  viewport: BrowserLoginViewport,
): { x: number; y: number } | null {
  if (rect.width <= 0 || rect.height <= 0 || viewport.width <= 0 || viewport.height <= 0) {
    return null;
  }

  const ratioX = (clientX - rect.left) / rect.width;
  const ratioY = (clientY - rect.top) / rect.height;

  const x = Math.round(Math.min(viewport.width, Math.max(0, ratioX * viewport.width)));
  const y = Math.round(Math.min(viewport.height, Math.max(0, ratioY * viewport.height)));

  return { x, y };
}

/**
 * Maps a DOM KeyboardEvent onto a validated `BrowserLoginInputAction` suitable
 * for forwarding to the interactive Discord challenge viewport, or `null` when
 * the key should not be forwarded.
 */
export function mapKeyboardEventToBrowserAction(event: {
  key: string;
  ctrlKey: boolean;
  metaKey: boolean;
  altKey: boolean;
}): BrowserLoginInputAction | null {
  if (event.ctrlKey || event.metaKey || event.altKey) {
    return null;
  }

  if (event.key === ' ') {
    return { type: 'key', key: 'Space' };
  }

  if (ALLOWED_KEY_SET.has(event.key)) {
    return { type: 'key', key: event.key as BrowserLoginAllowedKey };
  }

  if (event.key.length === 1) {
    return { type: 'type', text: event.key };
  }

  return null;
}
