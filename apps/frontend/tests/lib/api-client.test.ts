import { afterEach, beforeEach, describe, expect, it, vi, type Mock } from 'vitest';
import { ApiClientError, completeQuest } from '@/lib/api-client';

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
});
