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
 * Computes the painted sub-rectangle of an `object-contain` image inside a
 * container rectangle. When the container already matches the viewport aspect
 * ratio, this returns the container rectangle unchanged.
 */
export function resolveContainedImageRect(
  containerRect: RectBounds,
  viewport: BrowserLoginViewport,
): RectBounds | null {
  if (
    containerRect.width <= 0 ||
    containerRect.height <= 0 ||
    viewport.width <= 0 ||
    viewport.height <= 0
  ) {
    return null;
  }

  const containerAspect = containerRect.width / containerRect.height;
  const viewportAspect = viewport.width / viewport.height;

  if (Math.abs(containerAspect - viewportAspect) < 0.001) {
    return containerRect;
  }

  if (containerAspect > viewportAspect) {
    // Letterboxed horizontally (empty bars on left/right).
    const renderedWidth = containerRect.height * viewportAspect;
    const offsetX = (containerRect.width - renderedWidth) / 2;
    return {
      left: containerRect.left + offsetX,
      top: containerRect.top,
      width: renderedWidth,
      height: containerRect.height,
    };
  }

  // Letterboxed vertically (empty bars on top/bottom).
  const renderedHeight = containerRect.width / viewportAspect;
  const offsetY = (containerRect.height - renderedHeight) / 2;
  return {
    left: containerRect.left,
    top: containerRect.top + offsetY,
    width: containerRect.width,
    height: renderedHeight,
  };
}

/**
 * Maps a DOM pointer event's client coordinates onto the remote Chromium
 * viewport coordinate space, accounting for any `object-contain` letterboxing
 * and clamping safely to `[0, viewport.width/height]`.
 */
export function mapClientPointToViewport(
  clientX: number,
  clientY: number,
  rect: RectBounds,
  viewport: BrowserLoginViewport,
): { x: number; y: number } | null {
  const imageRect = resolveContainedImageRect(rect, viewport);
  if (!imageRect) {
    return null;
  }

  const ratioX = (clientX - imageRect.left) / imageRect.width;
  const ratioY = (clientY - imageRect.top) / imageRect.height;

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
