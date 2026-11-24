export const SIDEBAR_COLLAPSED_WIDTH = 72;
export const SIDEBAR_DEFAULT_WIDTH = 328;
export const SIDEBAR_MIN_WIDTH = 220;
export const SIDEBAR_MAX_WIDTH = 480;
export const SIDEBAR_RESIZE_STEP = 16;
export const SIDEBAR_RESIZE_STEP_LARGE = 32;
export const SIDEBAR_WIDTH_STORAGE_KEY = 'discord-utils.sidebar-width';

const widthListeners = new Set<() => void>();

export function clampSidebarWidth(width: number): number {
  if (!Number.isFinite(width)) {
    return SIDEBAR_DEFAULT_WIDTH;
  }
  const rounded = Math.round(width);
  return Math.min(SIDEBAR_MAX_WIDTH, Math.max(SIDEBAR_MIN_WIDTH, rounded));
}

export function parseStoredSidebarWidth(raw: string | null): number {
  if (raw === null) {
    return SIDEBAR_DEFAULT_WIDTH;
  }
  const trimmed = raw.trim();
  if (trimmed.length === 0) {
    return SIDEBAR_DEFAULT_WIDTH;
  }
  const parsed = Number(trimmed);
  if (!Number.isFinite(parsed)) {
    return SIDEBAR_DEFAULT_WIDTH;
  }
  return clampSidebarWidth(parsed);
}

export function getServerSidebarWidthSnapshot(): number {
  return SIDEBAR_DEFAULT_WIDTH;
}

export function getClientSidebarWidthSnapshot(): number {
  if (typeof window === 'undefined') {
    return SIDEBAR_DEFAULT_WIDTH;
  }
  try {
    return parseStoredSidebarWidth(window.localStorage.getItem(SIDEBAR_WIDTH_STORAGE_KEY));
  } catch {
    return SIDEBAR_DEFAULT_WIDTH;
  }
}

export function writeStoredSidebarWidth(width: number): number {
  const clamped = clampSidebarWidth(width);
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(SIDEBAR_WIDTH_STORAGE_KEY, String(clamped));
    } catch {
      // Storage may be unavailable in restricted contexts.
    }
  }
  for (const listener of widthListeners) {
    listener();
  }
  return clamped;
}

export function subscribeSidebarWidth(listener: () => void): () => void {
  widthListeners.add(listener);

  if (typeof window === 'undefined') {
    return () => {
      widthListeners.delete(listener);
    };
  }

  const handleStorage = (event: StorageEvent) => {
    if (event.key === null || event.key === SIDEBAR_WIDTH_STORAGE_KEY) {
      listener();
    }
  };

  window.addEventListener('storage', handleStorage);
  return () => {
    widthListeners.delete(listener);
    window.removeEventListener('storage', handleStorage);
  };
}
