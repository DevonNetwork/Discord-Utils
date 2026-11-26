export const SIDEBAR_COLLAPSED_WIDTH = 72;
export const SIDEBAR_DEFAULT_WIDTH = 328;
export const SIDEBAR_MIN_WIDTH = 220;
export const SIDEBAR_MAX_WIDTH = 480;
export const SIDEBAR_RESIZE_STEP = 16;
export const SIDEBAR_RESIZE_STEP_LARGE = 32;
export const SIDEBAR_WIDTH_STORAGE_KEY = 'discord-utils.sidebar-width';
export const SIDEBAR_COLLAPSED_GROUPS_STORAGE_KEY = 'discord-utils.sidebar-collapsed-groups';

const widthListeners = new Set<() => void>();
const collapsedGroupsListeners = new Set<() => void>();
const EMPTY_COLLAPSED_GROUPS: readonly string[] = [];

let cachedCollapsedGroupsRaw: string | null | undefined;
let cachedCollapsedGroups: readonly string[] = EMPTY_COLLAPSED_GROUPS;
let collapsedGroupsStorageFallback = false;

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

export function normalizeCollapsedSidebarGroups(groupIds: readonly string[]): readonly string[] {
  const unique = new Set<string>();
  for (const id of groupIds) {
    const trimmed = id.trim();
    if (trimmed.length > 0) {
      unique.add(trimmed);
    }
  }
  if (unique.size === 0) {
    return EMPTY_COLLAPSED_GROUPS;
  }
  return Array.from(unique).sort();
}

export function parseStoredCollapsedSidebarGroups(raw: string | null): readonly string[] {
  if (raw === null || raw.trim().length === 0) {
    return EMPTY_COLLAPSED_GROUPS;
  }
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) {
      return EMPTY_COLLAPSED_GROUPS;
    }
    const validIds = parsed.filter((value): value is string => typeof value === 'string');
    return normalizeCollapsedSidebarGroups(validIds);
  } catch {
    return EMPTY_COLLAPSED_GROUPS;
  }
}

export function toggleCollapsedSidebarGroup(
  current: readonly string[],
  groupId: string,
): readonly string[] {
  const trimmed = groupId.trim();
  const normalizedCurrent = normalizeCollapsedSidebarGroups(current);
  if (trimmed.length === 0) {
    return normalizedCurrent;
  }
  if (normalizedCurrent.includes(trimmed)) {
    return normalizeCollapsedSidebarGroups(normalizedCurrent.filter((id) => id !== trimmed));
  }
  return normalizeCollapsedSidebarGroups([...normalizedCurrent, trimmed]);
}

export function getServerCollapsedSidebarGroupsSnapshot(): readonly string[] {
  return EMPTY_COLLAPSED_GROUPS;
}

export function getClientCollapsedSidebarGroupsSnapshot(): readonly string[] {
  if (typeof window === 'undefined') {
    return EMPTY_COLLAPSED_GROUPS;
  }
  if (collapsedGroupsStorageFallback) {
    return cachedCollapsedGroups;
  }
  try {
    const raw = window.localStorage.getItem(SIDEBAR_COLLAPSED_GROUPS_STORAGE_KEY);
    if (raw === cachedCollapsedGroupsRaw) {
      return cachedCollapsedGroups;
    }
    cachedCollapsedGroupsRaw = raw;
    cachedCollapsedGroups = parseStoredCollapsedSidebarGroups(raw);
    return cachedCollapsedGroups;
  } catch {
    return cachedCollapsedGroups;
  }
}

export function writeStoredCollapsedSidebarGroups(groupIds: readonly string[]): readonly string[] {
  const normalized = normalizeCollapsedSidebarGroups(groupIds);
  const serialized = JSON.stringify(normalized);
  cachedCollapsedGroups = normalized;
  cachedCollapsedGroupsRaw = serialized;
  collapsedGroupsStorageFallback = false;

  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(SIDEBAR_COLLAPSED_GROUPS_STORAGE_KEY, serialized);
    } catch {
      collapsedGroupsStorageFallback = true;
    }
  }

  for (const listener of collapsedGroupsListeners) {
    listener();
  }
  return normalized;
}

export function subscribeCollapsedSidebarGroups(listener: () => void): () => void {
  collapsedGroupsListeners.add(listener);

  if (typeof window === 'undefined') {
    return () => {
      collapsedGroupsListeners.delete(listener);
    };
  }

  const handleStorage = (event: StorageEvent) => {
    if (event.key === null || event.key === SIDEBAR_COLLAPSED_GROUPS_STORAGE_KEY) {
      cachedCollapsedGroupsRaw = undefined;
      collapsedGroupsStorageFallback = false;
      listener();
    }
  };

  window.addEventListener('storage', handleStorage);
  return () => {
    collapsedGroupsListeners.delete(listener);
    window.removeEventListener('storage', handleStorage);
  };
}

export function resetCollapsedSidebarGroupsStoreForTests(): void {
  cachedCollapsedGroupsRaw = undefined;
  cachedCollapsedGroups = EMPTY_COLLAPSED_GROUPS;
  collapsedGroupsStorageFallback = false;
  collapsedGroupsListeners.clear();
}
