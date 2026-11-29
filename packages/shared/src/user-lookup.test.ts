import { describe, expect, it } from 'vitest';
import {
  isRestrictedProfile,
  buildGuildTagBadgeUrl,
  buildAdvancedLookupResponse,
  buildBasicLookupResponse,
  decodePublicUserFlags,
  DiscordLookupProfilePayloadSchema,
  DiscordLookupUserPayloadSchema,
  parseUserLookupQuery,
  UserLookupResponseSchema,
} from './user-lookup';

const RAW_USER = {
  id: '175928847299117063',
  username: 'mod',
  global_name: 'Mod Team',
  discriminator: '0',
  avatar: 'a_abc',
  banner: 'def',
  accent_color: 5793266,
  public_flags: (1 << 6) | (1 << 22),
  avatar_decoration_data: { asset: 'deco', sku_id: '1' },
  primary_guild: {
    tag: 'DU',
    identity_enabled: true,
    identity_guild_id: '1234567890123456789',
    badge: '0123456789abcdef0123456789abcdef',
  },
};

describe('buildGuildTagBadgeUrl', () => {
  it('builds the CDN URL and rejects unsafe parts', () => {
    expect(buildGuildTagBadgeUrl('1234567890123456789', 'ABCDEF0123456789abcdef0123456789')).toBe(
      'https://cdn.discordapp.com/guild-tag-badges/1234567890123456789/ABCDEF0123456789abcdef0123456789.png?size=32',
    );
    expect(buildGuildTagBadgeUrl('1234567890123456789', '../x')).toBeNull();
    expect(buildGuildTagBadgeUrl(null, 'abc')).toBeNull();
  });
});

describe('parseUserLookupQuery', () => {
  it('accepts raw IDs and mentions', () => {
    expect(parseUserLookupQuery(' 175928847299117063 ')).toBe('175928847299117063');
    expect(parseUserLookupQuery('<@175928847299117063>')).toBe('175928847299117063');
    expect(parseUserLookupQuery('<@!175928847299117063>')).toBe('175928847299117063');
  });

  it('rejects anything else', () => {
    expect(parseUserLookupQuery('')).toBeNull();
    expect(parseUserLookupQuery('1234')).toBeNull();
    expect(parseUserLookupQuery('username')).toBeNull();
  });
});

describe('decodePublicUserFlags', () => {
  it('decodes known flags in bit order', () => {
    expect(decodePublicUserFlags((1 << 22) | (1 << 6) | 1)).toEqual([
      'STAFF',
      'HYPESQUAD_ONLINE_HOUSE_1',
      'ACTIVE_DEVELOPER',
    ]);
    expect(decodePublicUserFlags(0)).toEqual([]);
  });
});

describe('buildBasicLookupResponse', () => {
  it('maps a Discord user into the lookup response', () => {
    const response = buildBasicLookupResponse(DiscordLookupUserPayloadSchema.parse(RAW_USER));
    expect(UserLookupResponseSchema.parse(response)).toEqual(response);
    expect(response.user).toMatchObject({
      globalName: 'Mod Team',
      avatarUrl: 'https://cdn.discordapp.com/avatars/175928847299117063/a_abc.gif?size=256',
      bannerUrl: expect.stringContaining('/banners/175928847299117063/def.png') as unknown,
      guildTag: 'DU',
      guildTagBadgeUrl:
        'https://cdn.discordapp.com/guild-tag-badges/1234567890123456789/0123456789abcdef0123456789abcdef.png?size=32',
      createdAt: '2016-04-30T11:18:25.796Z',
    });
    expect(response.badges.map((badge) => badge.id)).toEqual([
      'HYPESQUAD_ONLINE_HOUSE_1',
      'ACTIVE_DEVELOPER',
    ]);
    expect(response.profile).toBeNull();
  });

  it('falls back to the default avatar', () => {
    const response = buildBasicLookupResponse(
      DiscordLookupUserPayloadSchema.parse({ id: '175928847299117063', username: 'x' }),
    );
    expect(response.user.avatarUrl).toMatch(/embed\/avatars\/\d\.png$/);
    expect(response.user.bannerUrl).toBeNull();
    expect(response.user.guildTag).toBeNull();
  });
});

describe('buildAdvancedLookupResponse', () => {
  it('includes profile badges and details', () => {
    const payload = DiscordLookupProfilePayloadSchema.parse({
      user: { ...RAW_USER, bio: 'old bio' },
      user_profile: { bio: 'Hello', pronouns: 'they/them', theme_colors: [1, 2] },
      badges: [{ id: 'premium', description: 'Subscriber since', icon: 'abc', link: null }],
      premium_type: 2,
      premium_since: '2020-01-01T00:00:00+00:00',
      premium_guild_since: null,
      legacy_username: 'mod#0001',
    });
    const response = buildAdvancedLookupResponse(payload);
    expect(UserLookupResponseSchema.parse(response)).toEqual(response);
    expect(response.badges).toEqual([
      {
        id: 'premium',
        description: 'Subscriber since',
        iconUrl: 'https://cdn.discordapp.com/badge-icons/abc.png',
        link: null,
      },
    ]);
    expect(response.profile).toEqual({
      bio: 'Hello',
      pronouns: 'they/them',
      themeColors: [1, 2],
      premiumType: 2,
      premiumSince: '2020-01-01T00:00:00+00:00',
      boostingSince: null,
      legacyUsername: 'mod#0001',
    });
  });
});

describe('isRestrictedProfile', () => {
  const base = {
    user: { id: '175928847299117063', username: 'mod', public_flags: 256 },
    user_profile: { theme_colors: [0, 0] },
    premium_type: 2,
    premium_since: '2024-01-01T00:00:00.000Z',
    badges: [{ id: 'hypesquad_house_2', description: 'HypeSquad Brilliance', icon: 'abc' }],
  };

  it('treats a full profile as visible', () => {
    const payload = DiscordLookupProfilePayloadSchema.parse(base);
    expect(isRestrictedProfile(payload)).toBe(false);
    expect(buildAdvancedLookupResponse(payload).privateProfile).toBe(false);
  });

  it('flags missing badges, missing Nitro date, or a missing badges field', () => {
    const noBadges = DiscordLookupProfilePayloadSchema.parse({ ...base, badges: [] });
    expect(isRestrictedProfile(noBadges)).toBe(true);
    expect(buildAdvancedLookupResponse(noBadges).badges.map((badge) => badge.id)).toEqual([
      'HYPESQUAD_ONLINE_HOUSE_3',
    ]);
    const noNitroDate = DiscordLookupProfilePayloadSchema.parse({ ...base, premium_since: null });
    expect(isRestrictedProfile(noNitroDate)).toBe(true);
    expect(isRestrictedProfile(DiscordLookupProfilePayloadSchema.parse(base), false)).toBe(true);
  });
});
