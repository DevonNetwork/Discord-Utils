import { describe, expect, it } from 'vitest';
import {
  buildBotInviteUrl,
  computePermissions,
  decodePermissions,
  parsePermissionBitfield,
} from '@/lib/discord-permissions';

describe('discord-permissions', () => {
  it('computes official bit values', () => {
    expect(computePermissions(['ADMINISTRATOR'])).toBe(8n);
    expect(computePermissions(['VIEW_CHANNEL', 'SEND_MESSAGES'])).toBe(3072n);
    expect(computePermissions(['MODERATE_MEMBERS'])).toBe(1n << 40n);
    expect(computePermissions([])).toBe(0n);
  });

  it('decodes known flags and reports unknown bits', () => {
    const decoded = decodePermissions(8n | (1n << 11n) | (1n << 9n));
    expect(decoded.flags.map((flag) => flag.key)).toEqual(['ADMINISTRATOR', 'SEND_MESSAGES']);
    expect(decoded.unknownBits).toBe(1n << 9n);
  });

  it('parses bitfields within the unsigned 64-bit range', () => {
    expect(parsePermissionBitfield(' 2048 ')).toBe(2048n);
    expect(parsePermissionBitfield('18446744073709551615')).toBe((1n << 64n) - 1n);
    expect(parsePermissionBitfield('18446744073709551616')).toBeNull();
    expect(parsePermissionBitfield('-1')).toBeNull();
    expect(parsePermissionBitfield('abc')).toBeNull();
  });

  it('builds a bot invite URL', () => {
    const url = new URL(buildBotInviteUrl('123456789012345678', 3072n));
    expect(url.origin + url.pathname).toBe('https://discord.com/oauth2/authorize');
    expect(url.searchParams.get('permissions')).toBe('3072');
    expect(url.searchParams.get('scope')).toBe('bot applications.commands');
  });
});
