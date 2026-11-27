import { describe, expect, it } from 'vitest';
import {
  buildBotInviteUrl,
  computePermissions,
  decodePermissions,
  formatPermissionHex,
  matchesPermissionQuery,
  parsePermissionBitfield,
  PERMISSION_FLAGS,
  PERMISSION_GROUPS,
  PERMISSION_PRESETS,
} from '@/lib/discord-permissions';

function flag(key: string) {
  const found = PERMISSION_FLAGS.find((item) => item.key === key);
  if (!found) throw new Error(`missing flag ${key}`);
  return found;
}

describe('discord-permissions', () => {
  it('computes official bit values', () => {
    expect(computePermissions(['ADMINISTRATOR'])).toBe(8n);
    expect(computePermissions(['VIEW_CHANNEL', 'SEND_MESSAGES'])).toBe(3072n);
    expect(computePermissions(['MODERATE_MEMBERS'])).toBe(1n << 40n);
    expect(computePermissions(['PIN_MESSAGES', 'BYPASS_SLOWMODE'])).toBe((1n << 51n) | (1n << 52n));
    expect(computePermissions([])).toBe(0n);
  });

  it('covers every official permission exactly once', () => {
    const bits = PERMISSION_FLAGS.map((item) => item.bit);
    const keys = PERMISSION_FLAGS.map((item) => item.key);
    expect(new Set(bits).size).toBe(bits.length);
    expect(new Set(keys).size).toBe(keys.length);
    expect(PERMISSION_FLAGS).toHaveLength(52);
    expect(bits.every((bit) => bit >= 0 && bit <= 52 && bit !== 47)).toBe(true);
    expect(PERMISSION_FLAGS.every((item) => PERMISSION_GROUPS.includes(item.group))).toBe(true);
  });

  it('decodes known flags and reports unknown bits', () => {
    const decoded = decodePermissions(8n | (1n << 11n) | (1n << 47n));
    expect(decoded.flags.map((item) => item.key)).toEqual(['SEND_MESSAGES', 'ADMINISTRATOR']);
    expect(decoded.unknownBits).toBe(1n << 47n);
  });

  it('parses bitfields within the unsigned 64-bit range', () => {
    expect(parsePermissionBitfield(' 2048 ')).toBe(2048n);
    expect(parsePermissionBitfield('18446744073709551615')).toBe((1n << 64n) - 1n);
    expect(parsePermissionBitfield('18446744073709551616')).toBeNull();
    expect(parsePermissionBitfield('-1')).toBeNull();
    expect(parsePermissionBitfield('abc')).toBeNull();
  });

  it('formats values as uppercase hex', () => {
    expect(formatPermissionHex(0n)).toBe('0x0');
    expect(formatPermissionHex(3072n)).toBe('0xC00');
  });

  it('only references real flags in presets', () => {
    const known = new Set(PERMISSION_FLAGS.map((item) => item.key));
    for (const preset of PERMISSION_PRESETS) {
      expect(preset.keys.every((key) => known.has(key))).toBe(true);
    }
  });

  it('matches search queries on key, label, and translated label', () => {
    expect(matchesPermissionQuery(flag('MODERATE_MEMBERS'), 'timeout')).toBe(true);
    expect(matchesPermissionQuery(flag('MODERATE_MEMBERS'), 'moderate members')).toBe(true);
    expect(matchesPermissionQuery(flag('MODERATE_MEMBERS'), 'مهلة', 'مهلة للأعضاء')).toBe(true);
    expect(matchesPermissionQuery(flag('SPEAK'), 'ban')).toBe(false);
    expect(matchesPermissionQuery(flag('SPEAK'), '   ')).toBe(true);
  });

  it('builds a bot invite URL with the default scopes', () => {
    const url = new URL(buildBotInviteUrl('123456789012345678', 3072n));
    expect(url.origin + url.pathname).toBe('https://discord.com/oauth2/authorize');
    expect(url.searchParams.get('permissions')).toBe('3072');
    expect(url.searchParams.get('scope')).toBe('bot applications.commands');
  });

  it('omits permissions when the bot scope is not requested', () => {
    const url = new URL(buildBotInviteUrl('123456789012345678', 3072n, ['applications.commands']));
    expect(url.searchParams.get('permissions')).toBeNull();
    expect(url.searchParams.get('scope')).toBe('applications.commands');
  });
});
