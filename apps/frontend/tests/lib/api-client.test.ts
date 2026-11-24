import { afterEach, beforeEach, describe, expect, it, vi, type Mock } from 'vitest';
import { ApiClientError, completeQuest, deactivateConnectedAccount } from '@/lib/api-client';

const QUEST_ID = '1553154139435835392';

describe('completeQuest', () => {
  let fetchMock: Mock<typeof fetch>;

  beforeEach(() => {
    fetchMock = vi.fn<typeof fetch>();
    vi.stubGlobal('fetch', fetchMock);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('posts to the quest completion endpoint with the session cookie', async () => {
    fetchMock.mockResolvedValue(
      Response.json({
        questId: QUEST_ID,
        status: 'completed',
        taskType: 'WATCH_VIDEO',
        message: 'Completed the watch video quest.',
      }),
    );

    const result = await completeQuest(QUEST_ID, 'account-1');

    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0] ?? [];
    expect(String(url)).toContain(`/quests/${QUEST_ID}/complete?accountId=account-1`);
    expect(init?.method).toBe('POST');
    expect(init?.credentials).toBe('include');
    expect(result.status).toBe('completed');
  });

  it('throws an ApiClientError for backend failures', async () => {
    fetchMock.mockResolvedValue(
      Response.json(
        {
          message: 'That quest is no longer available for this account.',
          error: 'Not Found',
          statusCode: 404,
        },
        { status: 404 },
      ),
    );

    await expect(completeQuest(QUEST_ID)).rejects.toBeInstanceOf(ApiClientError);
  });

  it('posts to /accounts/deactivate and returns activeAccountId null', async () => {
    fetchMock.mockResolvedValue(
      Response.json({
        accounts: [
          {
            id: 'account-1',
            discordId: '175928847299117063',
            username: 'alt_user',
            globalName: 'Alt User',
            displayName: 'Alt User',
            avatar: null,
            avatarUrl: 'https://cdn.discordapp.com/embed/avatars/0.png',
            banner: null,
            accentColor: null,
            isActive: false,
            addedAt: '2026-11-24T00:00:00.000Z',
            lastUsedAt: null,
          },
        ],
        activeAccountId: null,
      }),
    );

    const result = await deactivateConnectedAccount();

    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0] ?? [];
    expect(String(url)).toContain('/accounts/deactivate');
    expect(init?.method).toBe('POST');
    expect(init?.credentials).toBe('include');
    expect(result.activeAccountId).toBeNull();
    expect(result.accounts).toHaveLength(1);
  });
});
