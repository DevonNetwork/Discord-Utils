import { describe, expect, it } from 'vitest';
import { DiscordInvitePayloadSchema, toInvitePreview } from './invites';

const PAYLOAD = {
  code: 'devon',
  approximate_member_count: 13755,
  approximate_presence_count: 1282,
  guild: {
    id: '230432553092382720',
    name: 'Devon Network',
    icon: 'a_8d252cfbd4c7794d8e611e992aba7ac4',
    banner: 'cea7844b3cf06c413fb985088f608ea4',
    description: '  Arabic community server  ',
  },
  profile: { tag: 'DEVO', badge_hash: '723f9e19e5a65a7ee484a517b159e3cf' },
};

describe('toInvitePreview', () => {
  it('builds asset URLs, counts, tag and creation date', () => {
    const preview = toInvitePreview(DiscordInvitePayloadSchema.parse(PAYLOAD));
    expect(preview.iconUrl).toBe(
      'https://cdn.discordapp.com/icons/230432553092382720/a_8d252cfbd4c7794d8e611e992aba7ac4.gif?size=128',
    );
    expect(preview.bannerUrl).toContain(
      '/banners/230432553092382720/cea7844b3cf06c413fb985088f608ea4.png',
    );
    expect(preview.description).toBe('Arabic community server');
    expect(preview.onlineCount).toBe(1282);
    expect(preview.tag).toBe('DEVO');
    expect(preview.tagBadgeUrl).toContain('/guild-tag-badges/230432553092382720/');
    expect(preview.createdAt.startsWith('2016-09')).toBe(true);
  });

  it('tolerates missing optional parts and rejects bad hashes', () => {
    const preview = toInvitePreview(
      DiscordInvitePayloadSchema.parse({
        code: 'x',
        guild: { id: '230432553092382720', name: 'X', icon: '../evil', banner: null },
      }),
    );
    expect(preview.iconUrl).toBeNull();
    expect(preview.memberCount).toBeNull();
    expect(preview.tag).toBeNull();
  });
});
