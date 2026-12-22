import { describe, expect, it } from 'vitest';
import {
  deriveDiscordSessionId,
  DISCORD_CHROME_VERSION,
  DISCORD_CLIENT_VERSION,
  DISCORD_DESKTOP_BUILD_NUMBER,
  DISCORD_DESKTOP_USER_AGENT,
  DISCORD_ELECTRON_VERSION,
  DISCORD_NATIVE_BUILD_NUMBER,
  DISCORD_WEB_FALLBACK_BUILD_NUMBER,
  resolveDiscordDesktopIdentity,
} from './discord-client';

const UUID_V4_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

describe('discord-client', () => {
  it('exposes the current Rust/Phoenix Discord client identity by default', () => {
    expect(DISCORD_CLIENT_VERSION).toBe('1.0.175');
    expect(DISCORD_CHROME_VERSION).toBe('152.0.7977.169');
    expect(DISCORD_ELECTRON_VERSION).toBe('44.12.1');
    expect(DISCORD_DESKTOP_BUILD_NUMBER).toBe(698_224);
    expect(DISCORD_NATIVE_BUILD_NUMBER).toBe(101_989);
    expect(DISCORD_WEB_FALLBACK_BUILD_NUMBER).toBe(698_700);
    expect(DISCORD_DESKTOP_USER_AGENT).toContain(`discord/${DISCORD_CLIENT_VERSION}`);
    expect(DISCORD_DESKTOP_USER_AGENT).toContain(`Chrome/${DISCORD_CHROME_VERSION}`);
    expect(DISCORD_DESKTOP_USER_AGENT).toContain(`Electron/${DISCORD_ELECTRON_VERSION}`);
  });

  it('keeps the legacy Electron profile available and allows explicit overrides', () => {
    const electron = resolveDiscordDesktopIdentity('electron');
    expect(electron.clientVersion).toBe('1.0.9275');
    expect(electron.electronVersion).toBe('44.13.2');
    expect(electron.clientBuildNumber).toBe(698_700);
    expect(electron.nativeBuildNumber).toBe(101_988);
    expect(electron.designId).toBeUndefined();
    expect(electron.userAgent).toContain('discord/1.0.9275');
    expect(electron.userAgent).toContain('Electron/44.13.2');

    const custom = resolveDiscordDesktopIdentity('phoenix', {
      clientVersion: '1.0.200',
      clientBuildNumber: 700_000,
      nativeBuildNumber: 102_000,
    });
    expect(custom.clientVersion).toBe('1.0.200');
    expect(custom.clientBuildNumber).toBe(700_000);
    expect(custom.nativeBuildNumber).toBe(102_000);
    expect(custom.userAgent).toContain('discord/1.0.200');
  });

  it('keeps profile defaults when optional override fields are undefined', () => {
    const identity = resolveDiscordDesktopIdentity('phoenix', {
      clientVersion: undefined,
      chromeVersion: undefined,
      electronVersion: undefined,
      clientBuildNumber: undefined,
      nativeBuildNumber: undefined,
      osVersion: undefined,
      osSdkVersion: undefined,
      osBuildRevision: undefined,
    });
    expect(identity.clientVersion).toBe('1.0.175');
    expect(identity.chromeVersion).toBe('152.0.7977.169');
    expect(identity.electronVersion).toBe('44.12.1');
    expect(identity.clientBuildNumber).toBe(698_224);
    expect(identity.nativeBuildNumber).toBe(101_989);
    expect(identity.osVersion).toBe('10.0.26300');
    expect(identity.userAgent).toContain('discord/1.0.175');
  });

  it('derives deterministic RFC 4122 v4-shaped session IDs from the same seed', () => {
    const first = deriveDiscordSessionId('token-account-a');
    const second = deriveDiscordSessionId('token-account-a');
    const other = deriveDiscordSessionId('token-account-b');

    expect(first).toMatch(UUID_V4_PATTERN);
    expect(first).toBe(second);
    expect(other).toMatch(UUID_V4_PATTERN);
    expect(other).not.toBe(first);
  });
});
