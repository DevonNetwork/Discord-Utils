import { describe, expect, it } from 'vitest';
import {
  getAccountLevelProgress,
  LEVEL_BADGE_CATALOG,
  resolveLevelBadgeIds,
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
});
