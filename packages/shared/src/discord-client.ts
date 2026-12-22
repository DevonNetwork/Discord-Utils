/**
 * Shared Discord client identity profiles and deterministic session ID helper.
 *
 * Keeping these values in one place prevents the browser, shared fingerprint,
 * and backend relay from claiming different Discord clients for the same token.
 *
 * Discord is migrating from the legacy Electron desktop client to the Rust
 * Phoenix client. The backend can switch profiles through environment
 * variables, so both clients (and future version bumps) stay supported without
 * mixing fingerprints for the same token.
 */
export type DiscordDesktopClientProfileName = 'phoenix' | 'electron';

export interface DiscordDesktopClientProfile {
  readonly name: DiscordDesktopClientProfileName;
  readonly clientVersion: string;
  readonly chromeVersion: string;
  readonly electronVersion: string;
  readonly clientBuildNumber: number;
  readonly nativeBuildNumber: number;
  readonly osVersion: string;
  readonly osSdkVersion: string;
  readonly osBuildRevision: string;
  readonly designId?: number;
}

export interface DiscordDesktopClientIdentity extends DiscordDesktopClientProfile {
  readonly chromeMajorVersion: string;
  readonly userAgent: string;
  readonly secChUa: string;
}

export type DiscordDesktopClientProfileOverrides = Partial<
  Omit<DiscordDesktopClientProfile, 'name'>
>;

// Current stable Windows 11 host build (10.0.26300.10251).
const WINDOWS_OS_VERSION = '10.0.26300';
const WINDOWS_OS_SDK_VERSION = '26300';
const WINDOWS_OS_BUILD_REVISION = '10251';

// Discord Phoenix (Rust client, host 2.0.101989): client build 698224,
// native build 101989, web client version 1.0.175, Chromium 152.0.7977.169,
// Electron-compatible UA layer 44.12.1, design_id 4.
export const DISCORD_PHOENIX_PROFILE: DiscordDesktopClientProfile = Object.freeze({
  name: 'phoenix',
  clientVersion: '1.0.175',
  chromeVersion: '152.0.7977.169',
  electronVersion: '44.12.1',
  clientBuildNumber: 698_224,
  nativeBuildNumber: 101_989,
  osVersion: WINDOWS_OS_VERSION,
  osSdkVersion: WINDOWS_OS_SDK_VERSION,
  osBuildRevision: WINDOWS_OS_BUILD_REVISION,
  designId: 4,
});

// Legacy Discord Electron client (app-1.0.9275, host 1.0.9275, native build
// 101988) used when the launcher distribution is "app".
export const DISCORD_LEGACY_ELECTRON_PROFILE: DiscordDesktopClientProfile = Object.freeze({
  name: 'electron',
  clientVersion: '1.0.9275',
  chromeVersion: '152.0.7977.169',
  electronVersion: '44.13.2',
  clientBuildNumber: 698_700,
  nativeBuildNumber: 101_988,
  osVersion: WINDOWS_OS_VERSION,
  osSdkVersion: WINDOWS_OS_SDK_VERSION,
  osBuildRevision: WINDOWS_OS_BUILD_REVISION,
});

export const DISCORD_DESKTOP_PROFILES: Readonly<
  Record<DiscordDesktopClientProfileName, DiscordDesktopClientProfile>
> = Object.freeze({
  phoenix: DISCORD_PHOENIX_PROFILE,
  electron: DISCORD_LEGACY_ELECTRON_PROFILE,
});

function buildDesktopUserAgent(profile: DiscordDesktopClientProfile): string {
  return (
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) ' +
    `discord/${profile.clientVersion} Chrome/${profile.chromeVersion} Electron/${profile.electronVersion} Safari/537.36`
  );
}

function buildDesktopSecChUa(chromeVersion: string): string {
  const major = chromeVersion.split('.')[0] ?? '152';
  return `"Chromium";v="${major}", "Google Chrome";v="${major}", "Not-A.Brand";v="99"`;
}

function applyDefinedOverrides(
  base: DiscordDesktopClientProfile,
  overrides: DiscordDesktopClientProfileOverrides,
  profileName: DiscordDesktopClientProfileName,
): DiscordDesktopClientProfile {
  const merged: DiscordDesktopClientProfile = {
    name: profileName,
    clientVersion: overrides.clientVersion ?? base.clientVersion,
    chromeVersion: overrides.chromeVersion ?? base.chromeVersion,
    electronVersion: overrides.electronVersion ?? base.electronVersion,
    clientBuildNumber: overrides.clientBuildNumber ?? base.clientBuildNumber,
    nativeBuildNumber: overrides.nativeBuildNumber ?? base.nativeBuildNumber,
    osVersion: overrides.osVersion ?? base.osVersion,
    osSdkVersion: overrides.osSdkVersion ?? base.osSdkVersion,
    osBuildRevision: overrides.osBuildRevision ?? base.osBuildRevision,
  };
  const designId = overrides.designId ?? base.designId;
  return designId === undefined ? merged : { ...merged, designId };
}

export function resolveDiscordDesktopIdentity(
  profileName: DiscordDesktopClientProfileName = 'phoenix',
  overrides: DiscordDesktopClientProfileOverrides = {},
): DiscordDesktopClientIdentity {
  const base = DISCORD_DESKTOP_PROFILES[profileName];
  const merged = applyDefinedOverrides(base, overrides, profileName);
  const chromeMajorVersion = merged.chromeVersion.split('.')[0] ?? '152';
  return Object.freeze({
    ...merged,
    chromeMajorVersion,
    userAgent: buildDesktopUserAgent(merged),
    secChUa: buildDesktopSecChUa(merged.chromeVersion),
  });
}

// Default identity = current Rust/Phoenix client. Backend can override the
// profile and individual fields through environment configuration.
export const DEFAULT_DISCORD_DESKTOP_IDENTITY = resolveDiscordDesktopIdentity('phoenix');

export const DISCORD_CLIENT_VERSION = DEFAULT_DISCORD_DESKTOP_IDENTITY.clientVersion;
export const DISCORD_CHROME_VERSION = DEFAULT_DISCORD_DESKTOP_IDENTITY.chromeVersion;
export const DISCORD_CHROME_MAJOR_VERSION = DEFAULT_DISCORD_DESKTOP_IDENTITY.chromeMajorVersion;
export const DISCORD_ELECTRON_VERSION = DEFAULT_DISCORD_DESKTOP_IDENTITY.electronVersion;
export const DISCORD_DESKTOP_BUILD_NUMBER = DEFAULT_DISCORD_DESKTOP_IDENTITY.clientBuildNumber;
export const DISCORD_NATIVE_BUILD_NUMBER = DEFAULT_DISCORD_DESKTOP_IDENTITY.nativeBuildNumber;
export const DISCORD_WEB_FALLBACK_BUILD_NUMBER = 698_700;
export const DISCORD_FALLBACK_BUILD_NUMBER = DISCORD_DESKTOP_BUILD_NUMBER;
export const DISCORD_DESKTOP_USER_AGENT = DEFAULT_DISCORD_DESKTOP_IDENTITY.userAgent;
export const DISCORD_DESKTOP_SEC_CH_UA = DEFAULT_DISCORD_DESKTOP_IDENTITY.secChUa;

function hash32(value: string, seed: number): number {
  let hash = seed >>> 0;
  for (let index = 0; index < value.length; index += 1) {
    hash ^= value.charCodeAt(index);
    hash = Math.imul(hash, 0x01000193);
  }
  hash ^= hash >>> 16;
  hash = Math.imul(hash, 0x85ebca6b);
  hash ^= hash >>> 13;
  hash = Math.imul(hash, 0xc2b2ae35);
  hash ^= hash >>> 16;
  return hash >>> 0;
}

/**
 * Derives a stable RFC 4122 v4-shaped UUID from a token/account seed.
 * The helper is pure JavaScript so both browser and Node can produce the same
 * session ID without persisting the token or relying on process-random salts.
 */
export function deriveDiscordSessionId(seed: string): string {
  const parts = [
    hash32(`discord-session-launch:${seed}`, 0x9e3779b9),
    hash32(`discord-session-heartbeat:${seed}`, 0x85ebca6b),
    hash32(`discord-session-device:${seed}`, 0xc2b2ae35),
    hash32(`discord-session-client:${seed}`, 0x27d4eb2f),
  ];
  const bytes = new Uint8Array(16);
  for (let index = 0; index < parts.length; index += 1) {
    const part = parts[index] ?? 0;
    bytes[index * 4] = (part >>> 24) & 0xff;
    bytes[index * 4 + 1] = (part >>> 16) & 0xff;
    bytes[index * 4 + 2] = (part >>> 8) & 0xff;
    bytes[index * 4 + 3] = part & 0xff;
  }
  bytes[6] = ((bytes[6] ?? 0) & 0x0f) | 0x40;
  bytes[8] = ((bytes[8] ?? 0) & 0x3f) | 0x80;
  const hex = Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('');
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20, 32)}`;
}
