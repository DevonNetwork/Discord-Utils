import { DiscordQuestRewardType } from '@discord-utils/shared';
import { afterEach, beforeEach, describe, expect, it, vi, type Mock } from 'vitest';
import { DiscordAccountClient } from '../../../src/modules/accounts/discord-account.client';

const TOKEN = 'user-token-secret';

describe('DiscordAccountClient', () => {
  let fetchMock: Mock<typeof fetch>;

  beforeEach(() => {
    fetchMock = vi.fn<typeof fetch>();
    vi.stubGlobal('fetch', fetchMock);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('fetches quests from stable discord.com with desktop client headers and retains watch video quests', async () => {
    fetchMock.mockImplementation(async (input) => {
      const url = String(input);
      if (url === 'https://discord.com/app') {
        return new Response('<script>BUILD_NUMBER:"123456"</script>', { status: 200 });
      }
      return Response.json({
        quests: [
          {
            id: '1553154139435835392',
            config: {
              id: '1553154139435835392',
              config_version: 2,
              starts_at: '2026-10-14T17:00:00+00:00',
              expires_at: '2026-11-29T00:00:00+00:00',
              features: [15],
              application: { id: '545364944258990091', name: 'Discord' },
              assets: { hero: 'quests/1553154139435835392/hero.jpg' },
              colors: null,
              messages: {
                quest_name: 'Watch Promo',
                game_title: '',
                game_publisher: 'Sponsor',
              },
              task_config_v2: {
                tasks: {
                  WATCH_VIDEO: {
                    type: 'WATCH_VIDEO',
                    target: 30,
                    assets: {
                      video_hls: {
                        url: 'quests/1553154139435835392/master.m3u8',
                        width: null,
                        height: null,
                      },
                    },
                  },
                },
                join_operator: 'or',
              },
              rewards_config: {
                assignment_method: 1,
                rewards: [
                  {
                    type: DiscordQuestRewardType.VIRTUAL_CURRENCY,
                    sku_id: '1287881739531976815',
                    orb_quantity: 200,
                    messages: {
                      name: '200 Orbs',
                      name_with_article: '200 Orbs',
                    },
                  },
                ],
                platforms: [0],
              },
            },
            user_status: {
              stream_progress_seconds: null,
              enrolled_at: null,
              completed_at: null,
              claimed_at: null,
            },
            targeted_content: [],
            preview: false,
          },
          { invalid: true },
        ],
      });
    });

    const quests = await new DiscordAccountClient().fetchAvailableQuests(TOKEN);

    expect(quests).toHaveLength(1);
    expect(quests[0]?.id).toBe('1553154139435835392');

    const questsCall = fetchMock.mock.calls.find((entry) =>
      String(entry[0]).includes('/quests/@me'),
    );
    expect(questsCall).toBeDefined();
    expect(String(questsCall?.[0])).toBe('https://discord.com/api/v9/quests/@me');
    const headers = (questsCall?.[1]?.headers ?? {}) as Record<string, string>;
    expect(headers.authorization).toBe(TOKEN);
    expect(headers['x-super-properties']).toBeTruthy();
    expect(headers['user-agent']).toContain('discord/');
    expect(headers['content-type']).toBeUndefined();
  });

  it('verifies tokens against /users/@me with Discord desktop headers instead of bare client headers', async () => {
    fetchMock.mockImplementation(async (input) => {
      const url = String(input);
      if (url === 'https://discord.com/app') {
        return new Response('<script>BUILD_NUMBER:"123456"</script>', { status: 200 });
      }
      return Response.json({
        id: '175928847299117063',
        username: 'devon',
        global_name: 'Devon',
        discriminator: '0',
        avatar: 'abc123',
        banner: null,
        accent_color: 0x5865f2,
      });
    });

    const profile = await new DiscordAccountClient().verifyTokenAndFetchProfile(TOKEN);
    expect(profile.username).toBe('devon');

    const meCall = fetchMock.mock.calls.find((entry) => String(entry[0]).includes('/users/@me'));
    expect(meCall).toBeDefined();
    const headers = (meCall?.[1]?.headers ?? {}) as Record<string, string>;
    expect(headers.authorization).toBe(TOKEN);
    expect(headers['user-agent']).toContain('discord/');
    expect(headers['x-super-properties']).toBeTruthy();
    expect(headers.origin).toBe('https://discord.com');
    expect(headers.referer).toBe('https://discord.com/channels/@me');
    expect(headers['content-type']).toBeUndefined();
  });
});
