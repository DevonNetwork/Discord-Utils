import { describe, expect, it } from 'vitest';
import { DiscordQuestsResponseSchema, filterAndSortQuests } from '@discord-utils/shared';
import {
  STATIC_DISCORD_QUESTS_RESPONSE,
  STATIC_NORMALIZED_QUESTS,
} from '@/components/dashboard/quests/static-quests';

describe('static quests catalog', () => {
  it('conforms to the Discord /quests/@me response schema', () => {
    const parsed = DiscordQuestsResponseSchema.safeParse(STATIC_DISCORD_QUESTS_RESPONSE);
    expect(parsed.success).toBe(true);
  });

  it('provides unique quest IDs and covers play, video, and activity tasks', () => {
    const ids = STATIC_NORMALIZED_QUESTS.map((quest) => quest.id);
    expect(new Set(ids).size).toBe(STATIC_NORMALIZED_QUESTS.length);

    const taskCategories = new Set(STATIC_NORMALIZED_QUESTS.map((quest) => quest.taskCategory));
    expect(taskCategories).toEqual(new Set(['play', 'watch_video', 'launch_activity']));

    const rewardCategories = new Set(STATIC_NORMALIZED_QUESTS.map((quest) => quest.rewardCategory));
    expect(rewardCategories).toEqual(new Set(['orbs', 'decoration']));
  });

  it('filters cleanly across static quests', () => {
    const videoOnly = filterAndSortQuests(
      STATIC_NORMALIZED_QUESTS,
      { rewardCategories: [], taskCategories: ['watch_video'] },
      'suggested',
    );
    expect(videoOnly.length).toBeGreaterThan(0);
    expect(videoOnly.every((quest) => quest.taskCategory === 'watch_video')).toBe(true);
  });
});
