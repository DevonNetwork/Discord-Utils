import { describe, expect, it } from 'vitest';
import {
  addUtcMonths,
  BOOST_BADGE_CATALOG,
  buildDiscordBadgesSnapshot,
  calculateCompletedMonths,
  getAccountLevelProgress,
  getBadgeCountdownParts,
  LEVEL_BADGE_CATALOG,
  NITRO_BADGE_CATALOG,
  parseDiscordUserBadgesPayload,
  parseDiscordUserProfileBadgesPayload,
  resolveBoostBadgeIds,
  resolveCatalogUnlockDates,
  resolveLevelBadgeIds,
  resolveLocalDiscordBadgeIcon,
  resolveNextDiscordBadgeTierUnlock,
  resolveNextTenureBadgeUnlock,
  resolveNitroBadgeIds,
  sanitizeDiscordBadgeIconUrl,
  isSameDiscordBadge,
  selectOverviewProfileBadges,
  SyncBadgesRequestSchema,
  UserBadgesResponseSchema,
} from './badges';

describe('badge progression', () => {
  it('computes level progress from completed quests', () => {
    expect(getAccountLevelProgress(0).level).toBe(1);
    expect(getAccountLevelProgress(3).level).toBe(2);
    expect(getAccountLevelProgress(40).level).toBe(6);
    expect(getAccountLevelProgress(8).remaining).toBe(7);
  });

  it('resolves level badge ids for milestones', () => {
    expect(resolveLevelBadgeIds(0)).toEqual(['level-1']);
    expect(resolveLevelBadgeIds(3)).toEqual(['level-1', 'level-2']);
    expect(resolveLevelBadgeIds(40)).toEqual(LEVEL_BADGE_CATALOG.map((badge) => badge.id));
  });

  it('resolves Nitro and Server Boost milestone ids from tenure months', () => {
    expect(resolveNitroBadgeIds(false, 24)).toEqual([]);
    expect(resolveNitroBadgeIds(true, 0)).toEqual(['nitro']);
    expect(resolveNitroBadgeIds(true, 12)).toEqual([
      'nitro',
      'nitro-1',
      'nitro-3',
      'nitro-6',
      'nitro-12',
    ]);
    expect(resolveBoostBadgeIds(false, 12)).toEqual([]);
    expect(resolveBoostBadgeIds(true, 9)).toEqual([
      'boost-1',
      'boost-2',
      'boost-3',
      'boost-6',
      'boost-9',
    ]);
  });

  it('calculates completed UTC months accurately across boundaries', () => {
    const nowMs = Date.parse('2026-11-27T00:00:00.000Z');
    expect(calculateCompletedMonths('2025-11-27T00:00:00.000Z', nowMs)).toBe(12);
    expect(calculateCompletedMonths('2025-11-28T00:00:00.000Z', nowMs)).toBe(11);
    expect(calculateCompletedMonths('not-a-date', nowMs)).toBeNull();
  });

  it('sanitizes badge icon URLs and resolves local fallback icons', () => {
    expect(sanitizeDiscordBadgeIconUrl('https://cdn.discordapp.com/badge-icons/abc.png')).toBe(
      'https://cdn.discordapp.com/badge-icons/abc.png',
    );
    expect(sanitizeDiscordBadgeIconUrl('/nitro/premium.png')).toBe('/nitro/premium.png');
    expect(sanitizeDiscordBadgeIconUrl('//evil.example.com/x.png')).toBeNull();
    expect(sanitizeDiscordBadgeIconUrl('https://evil.example.com/x.png')).toBeNull();
    expect(sanitizeDiscordBadgeIconUrl('javascript:alert(1)')).toBeNull();

    expect(resolveLocalDiscordBadgeIcon({ id: 'legacy_username' })).toBe(
      '/discord-badges/legacy_username.png',
    );
    expect(resolveLocalDiscordBadgeIcon({ name: 'Gifting', tierName: 'Patron' })).toBe(
      '/discord-badges/gifting_patron.png',
    );
    expect(resolveLocalDiscordBadgeIcon({ id: 'premium_tenure_24_month_v2' })).toBe(
      '/nitro/premium_tenure_24_month_v2.png',
    );
    expect(resolveLocalDiscordBadgeIcon({ id: 'guild_booster_lvl5' })).toBe(
      '/boost/icon_5_done.png',
    );
  });

  it('parses Discord /users/{id}/badges payload including tiered badges and skips invalid items', () => {
    const parsed = parseDiscordUserBadgesPayload({
      badges: [
        {
          badge_id: 17,
          name: 'Gifting',
          description: 'Unlocked by sending gifts to others.',
          info_label: '1 gift given',
          rarity: 2,
          simple_icon_url: 'https://cdn.discordapp.com/assets/content/patron.png',
          simple_icon_raster_url: 'https://cdn.discordapp.com/assets/content/patron.png',
          complex_icon_static_url: 'https://cdn.discordapp.com/assets/content/patron-complex.png',
          is_earnable: true,
          owned: true,
          obtained_at: '2026-05-29T09:25:02.643365+00:00',
          current_tier: '1495878284498440192',
          next_tier: '1495878348587536515',
          tier_obtained_at: {
            '1495878284498440192': '2026-05-29T09:25:02.643358+00:00',
          },
          tiers: [
            {
              key: '1495878284498440192',
              name: 'Patron',
              rarity: 2,
              simple_icon_url: 'https://cdn.discordapp.com/assets/content/patron.png',
              owned: true,
              milestone_text: '1 gift',
            },
            {
              key: '1495878348587536515',
              name: 'Champion',
              rarity: 2,
              simple_icon_url: 'https://cdn.discordapp.com/assets/content/champion.png',
              owned: false,
              milestone_text: '2 gifts',
            },
          ],
          progress: null,
        },
        {
          badge_id: 13,
          name: 'Legacy Username',
          description: 'Unlocked with the release of the username system.',
          info_label: 'julian2012#5708',
          rarity: 1,
          simple_icon_url: 'https://cdn.discordapp.com/assets/content/legacy.svg',
          simple_icon_raster_url: 'https://cdn.discordapp.com/badge-icons/legacy.png',
          is_earnable: false,
          owned: true,
          progress: null,
        },
        { invalid: true },
      ],
    });

    expect(parsed).not.toBeNull();
    expect(parsed?.badges).toHaveLength(2);
    expect(parsed?.skippedIssues).toHaveLength(1);

    const profile = parseDiscordUserProfileBadgesPayload({
      badges: [
        {
          id: 'premium_tenure_24_month_v2',
          description: 'Subscriber since Jan 10, 2024',
          icon: 'abc123',
        },
        {
          id: 'guild_booster_lvl5',
          description: 'Server boosting since Feb 1, 2025',
          icon: 'def456',
        },
      ],
      premium_type: 2,
      premium_since: '2024-01-10T12:00:00.000Z',
      premium_guild_since: '2025-02-01T08:00:00.000Z',
    });

    const snapshot = buildDiscordBadgesSnapshot({
      rawBadges: parsed?.badges,
      profile,
      now: new Date('2026-06-01T00:00:00.000Z'),
    });

    expect(snapshot.status).toBe('loaded');
    expect(snapshot.nitro.active).toBe(true);
    expect(snapshot.nitro.currentBadgeId).toBe('nitro-24');
    expect(snapshot.nitro.unlockedBadgeIds).toContain('nitro-24');
    expect(snapshot.boost.active).toBe(true);
    expect(snapshot.boost.currentBadgeId).toBe('boost-15');
    expect(snapshot.boost.unlockedBadgeIds).toContain('boost-9');

    const giftingBadge = snapshot.badges.find((badge) => badge.name === 'Gifting');
    expect(giftingBadge?.currentTierName).toBe('Patron');
    expect(giftingBadge?.tiers).toHaveLength(2);

    const overviewBadges = selectOverviewProfileBadges(snapshot);
    expect(overviewBadges.length).toBeGreaterThanOrEqual(4);
    expect(overviewBadges.some((item) => item.name === 'Gifting')).toBe(true);
    expect(overviewBadges.some((item) => item.name === 'Legacy Username')).toBe(true);
  });

  it('lists a badge once when the profile and the collection name it differently', () => {
    const parsed = parseDiscordUserBadgesPayload({
      badges: ['Nitro', 'Game Time', 'Gifting', 'Server Booster', 'Account Age', 'Quests', 'Orbs']
        .map((name, index) => ({
          badge_id: index + 1,
          name,
          owned: true,
          simple_icon_url: `https://cdn.discordapp.com/assets/content/${index}.png`,
        }))
        .concat({
          badge_id: 99,
          name: 'Streaming',
          owned: false,
          simple_icon_url: 'https://cdn.discordapp.com/assets/content/99.png',
        }),
    });
    const profile = parseDiscordUserProfileBadgesPayload({
      badges: [
        { id: 'premium_tenure_12_month_v2', description: 'Subscriber since 2025', icon: 'a' },
        { id: 'gifting_tier_2', description: '2 gifts given', icon: 'b' },
        { id: 'guild_booster_lvl4', description: 'Server boosting since 2026', icon: 'c' },
        { id: 'quest_completed', description: 'Completed a Quest', icon: 'd' },
        { id: 'orb_profile_badge', description: 'Collected the Orb Profile Badge', icon: 'e' },
        { id: 'some_new_id', description: 'Member since 2016', icon: 'f' },
        { id: 'staff', description: 'Discord Staff', icon: 'g' },
      ],
    });
    const badges = selectOverviewProfileBadges(
      buildDiscordBadgesSnapshot({ rawBadges: parsed?.badges, profile }),
    );
    expect(badges.map((badge) => badge.name)).toEqual([
      'Nitro',
      'Game Time',
      'Gifting',
      'Server Booster',
      'Account Age',
      'Quests',
      'Orbs',
      'Discord Staff',
    ]);

    const profileOnly = buildDiscordBadgesSnapshot({ rawBadges: null, profile });
    expect(selectOverviewProfileBadges(profileOnly)).toHaveLength(7);
  });

  it('keeps separate badges with similar names apart', () => {
    const collection = (name: string) => ({ badgeId: '1', name, infoLabel: null });
    const bugHunterGold = { id: 'bug_hunter_level_2', description: 'Discord Bug Hunter' };
    expect(isSameDiscordBadge(bugHunterGold, collection('Bug Hunter Gold'))).toBe(true);
    expect(isSameDiscordBadge(bugHunterGold, collection('Quests'))).toBe(false);
    const quest = { id: 'quest_completed', description: 'Completed a Quest' };
    expect(isSameDiscordBadge(quest, collection('Quests'))).toBe(true);
    expect(isSameDiscordBadge(quest, collection('Orbs'))).toBe(false);
    expect(isSameDiscordBadge(quest, collection('Game Time'))).toBe(false);
  });

  it('does not treat Gifting badge as a Nitro subscription', () => {
    const parsed = parseDiscordUserBadgesPayload({
      badges: [
        {
          badge_id: 17,
          name: 'Gifting',
          info_label: '1 gift given',
          owned: true,
          tiers: [],
        },
      ],
    });
    const snapshot = buildDiscordBadgesSnapshot({ rawBadges: parsed?.badges });
    expect(snapshot.nitro.active).toBe(false);
    expect(snapshot.boost.active).toBe(false);
  });

  it('validates sync and response envelopes', () => {
    expect(
      SyncBadgesRequestSchema.parse({
        questIds: ['1553154139435835392', '1554267506372255815'],
      }).questIds,
    ).toHaveLength(2);
    expect(SyncBadgesRequestSchema.safeParse({ questIds: ['not-a-snowflake'] }).success).toBe(
      false,
    );
    expect(SyncBadgesRequestSchema.safeParse({ questIds: ['   '] }).success).toBe(false);
    expect(
      UserBadgesResponseSchema.parse({
        account: null,
        completedQuests: 0,
        level: getAccountLevelProgress(0),
        catalog: LEVEL_BADGE_CATALOG,
        unlocked: [],
      }).newlyUnlocked,
    ).toEqual([]);
  });

  it('computes calendar-accurate UTC month additions and countdown breakdowns', () => {
    // Month-end clamping: Jan 31 + 1 month -> Feb 28 (non-leap year)
    expect(addUtcMonths('2026-01-31T15:30:45.000Z', 1)?.toISOString()).toBe(
      '2026-02-28T15:30:45.000Z',
    );
    // Exact 3 hours, 50 minutes, 30 seconds countdown
    const nowMs = Date.parse('2026-11-27T01:00:00.000Z');
    const shortTarget = '2026-11-27T04:50:30.000Z';
    expect(getBadgeCountdownParts(shortTarget, nowMs)).toEqual({
      totalMs: (3 * 3600 + 50 * 60 + 30) * 1000,
      years: 0,
      months: 0,
      days: 0,
      hours: 3,
      minutes: 50,
      seconds: 30,
    });

    // Exact 3 months countdown
    expect(getBadgeCountdownParts('2027-02-27T01:00:00.000Z', nowMs)).toEqual({
      totalMs: Date.parse('2027-02-27T01:00:00.000Z') - nowMs,
      years: 0,
      months: 3,
      days: 0,
      hours: 0,
      minutes: 0,
      seconds: 0,
    });

    // Past target clamps cleanly to zero
    expect(getBadgeCountdownParts('2026-11-26T00:00:00.000Z', nowMs)?.totalMs).toBe(0);
  });

  it('resolves next Nitro, Server Boost, and Account Age unlock timestamps', () => {
    const nowMs = Date.parse('2026-06-01T00:00:00.000Z');
    const nitroTenure = {
      active: true,
      months: 24,
      currentBadgeId: 'nitro-24',
      unlockedBadgeIds: ['nitro', 'nitro-1', 'nitro-3', 'nitro-6', 'nitro-12', 'nitro-24'],
      since: '2024-01-10T12:30:00.000Z',
    };
    const nextNitro = resolveNextTenureBadgeUnlock(NITRO_BADGE_CATALOG, nitroTenure, nowMs);
    expect(nextNitro).toEqual({
      badgeId: 'nitro-36',
      label: '3 years',
      iconUrl: '/nitro/premium_tenure_36_month_v2.png',
      unlockAt: '2027-01-10T12:30:00.000Z',
    });

    const lockedDates = resolveCatalogUnlockDates(NITRO_BADGE_CATALOG, nitroTenure);
    expect(lockedDates.get('nitro-36')).toBe('2027-01-10T12:30:00.000Z');
    expect(lockedDates.get('nitro-72')).toBe('2030-01-10T12:30:00.000Z');
    expect(lockedDates.has('nitro-24')).toBe(false);

    const maxBoostTenure = {
      active: true,
      months: 24,
      currentBadgeId: 'boost-24',
      unlockedBadgeIds: BOOST_BADGE_CATALOG.map((badge) => badge.id),
      since: '2024-01-01T00:00:00.000Z',
    };
    expect(resolveNextTenureBadgeUnlock(BOOST_BADGE_CATALOG, maxBoostTenure, nowMs)).toBeNull();

    const accountAgeUnlock = resolveNextDiscordBadgeTierUnlock(
      {
        id: 'discord-badge-account-age',
        badgeId: '99',
        name: 'Account Age',
        description: null,
        levelingInstructions: null,
        infoLabel: null,
        rarity: null,
        iconUrl: null,
        simpleIconUrl: null,
        complexIconUrl: null,
        isEarnable: true,
        owned: true,
        obtainedAt: null,
        currentTierKey: 'tier-1',
        currentTierName: 'Veteran',
        nextTierKey: 'tier-2',
        tiers: [
          {
            key: 'tier-1',
            name: 'Veteran',
            rarity: null,
            iconUrl: null,
            owned: true,
            milestoneText: '5 years',
            obtainedAt: null,
          },
          {
            key: 'tier-2',
            name: 'Legend',
            rarity: null,
            iconUrl: null,
            owned: false,
            milestoneText: '10 years',
            obtainedAt: null,
          },
        ],
      },
      { discordUserId: '218779355461976064', nowMs },
    );
    expect(accountAgeUnlock?.badgeId).toBe('tier-2');
    expect(accountAgeUnlock?.unlockAt.startsWith('2026-08-26T')).toBe(true);
  });
});
