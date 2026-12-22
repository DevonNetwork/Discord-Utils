import {
  decodeDiscordBrowserClientContext,
  DISCORD_BROWSER_CONTEXT_HEADER,
} from '@discord-utils/shared';
import { afterEach, beforeEach, describe, expect, it, vi, type Mock } from 'vitest';
import {
  addConnectedAccount,
  ApiClientError,
  cancelAccountQrSession,
  completeAchievementProxy,
  completeQuest,
  deactivateConnectedAccount,
  fetchAccountQrSession,
  fetchCurrentUser,
  fetchLocalAccountToken,
  fetchUserBadges,
  sendQuestHeartbeatProxy,
  startAccountQrSession,
  syncAllUserBadges,
} from '@/lib/api-client';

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

  it('starts, polls, and cancels an account QR remote-auth session', async () => {
    fetchMock
      .mockResolvedValueOnce(
        Response.json(
          {
            sessionId: 'qr-session-1',
            status: 'ready',
            qrUrl: 'https://discord.com/ra/abc123fingerprint',
            expiresAt: '2026-11-24T20:00:00.000Z',
            scannedUser: null,
            errorCode: null,
            errorMessage: null,
            accountResult: null,
          },
          { status: 201 },
        ),
      )
      .mockResolvedValueOnce(
        Response.json({
          sessionId: 'qr-session-1',
          status: 'scanned',
          qrUrl: 'https://discord.com/ra/abc123fingerprint',
          expiresAt: '2026-11-24T20:00:00.000Z',
          scannedUser: {
            discordId: '175928847299117063',
            username: 'qr_tester',
            avatarUrl: 'https://cdn.discordapp.com/embed/avatars/0.png',
          },
          errorCode: null,
          errorMessage: null,
          accountResult: null,
        }),
      )
      .mockResolvedValueOnce(Response.json({ cancelled: true }));

    const started = await startAccountQrSession();
    expect(started.status).toBe('ready');
    expect(started.qrUrl).toBe('https://discord.com/ra/abc123fingerprint');
    expect(String(fetchMock.mock.calls[0]?.[0])).toContain('/accounts/qr');
    expect(fetchMock.mock.calls[0]?.[1]?.method).toBe('POST');
    expect(fetchMock.mock.calls[0]?.[1]?.credentials).toBe('include');

    const polled = await fetchAccountQrSession('qr-session-1');
    expect(polled.status).toBe('scanned');
    expect(polled.scannedUser?.username).toBe('qr_tester');
    expect(String(fetchMock.mock.calls[1]?.[0])).toContain('/accounts/qr/qr-session-1');
    expect(fetchMock.mock.calls[1]?.[1]?.method).toBe('GET');

    const cancelled = await cancelAccountQrSession('qr-session-1', { keepalive: true });
    expect(cancelled.cancelled).toBe(true);
    expect(fetchMock.mock.calls[2]?.[1]?.method).toBe('DELETE');
    expect(fetchMock.mock.calls[2]?.[1]?.keepalive).toBe(true);
  });

  it('fetches a local-mode in-memory token, forwards verifiedProfile on addConnectedAccount, and calls achievement-proxy', async () => {
    fetchMock
      .mockResolvedValueOnce(
        Response.json({
          account: {
            id: 'account-1',
            discordId: '175928847299117063',
            username: 'local_user',
            globalName: 'Local User',
            displayName: 'Local User',
            avatar: null,
            avatarUrl: 'https://cdn.discordapp.com/embed/avatars/0.png',
          },
          token: 'decrypted-local-token-value',
        }),
      )
      .mockResolvedValueOnce(
        Response.json(
          {
            account: {
              id: 'account-1',
              discordId: '175928847299117063',
              username: 'local_user',
              globalName: 'Local User',
              displayName: 'Local User',
              avatar: null,
              avatarUrl: 'https://cdn.discordapp.com/embed/avatars/0.png',
              banner: null,
              accentColor: null,
              isActive: true,
              addedAt: '2026-11-24T00:00:00.000Z',
              lastUsedAt: null,
            },
            accounts: [],
            activeAccountId: 'account-1',
          },
          { status: 201 },
        ),
      )
      .mockResolvedValueOnce(Response.json({ completed: true }));

    const localToken = await fetchLocalAccountToken('account-1');
    expect(localToken.token).toBe('decrypted-local-token-value');
    expect(String(fetchMock.mock.calls[0]?.[0])).toContain('/accounts/account-1/local-token');
    expect(fetchMock.mock.calls[0]?.[1]?.method).toBe('POST');
    expect(fetchMock.mock.calls[0]?.[1]?.credentials).toBe('include');

    await addConnectedAccount('sample.discord.token.value.1234567890', {
      verifiedProfile: {
        id: '175928847299117063',
        username: 'local_user',
        global_name: 'Local User',
      },
    });
    const addInit = fetchMock.mock.calls[1]?.[1];
    const addBody = JSON.parse(String(addInit?.body ?? '{}')) as {
      verifiedProfile?: { username?: string };
    };
    expect(addBody.verifiedProfile?.username).toBe('local_user');
    const browserContextHeader = (addInit?.headers as Record<string, string> | undefined)?.[
      DISCORD_BROWSER_CONTEXT_HEADER
    ];
    const decodedBrowserContext = decodeDiscordBrowserClientContext(browserContextHeader);
    expect(decodedBrowserContext).not.toBeNull();
    expect(decodedBrowserContext?.browser).toBeTruthy();
    expect(decodedBrowserContext?.userAgent).toBeTruthy();

    const proxy = await completeAchievementProxy(QUEST_ID, {
      applicationId: '545364944258990091',
      authCode: 'ValidAuthCode123',
      progress: 100,
    });
    expect(proxy.completed).toBe(true);
    expect(String(fetchMock.mock.calls[2]?.[0])).toContain(`/quests/${QUEST_ID}/achievement-proxy`);
  });

  it('relays Local Mode play-quest heartbeats via POST /quests/:questId/heartbeat', async () => {
    fetchMock.mockResolvedValueOnce(
      Response.json({
        userStatus: {
          quest_id: QUEST_ID,
          progress: { PLAY_ON_DESKTOP: { value: 30 } },
        },
      }),
    );

    const response = await sendQuestHeartbeatProxy(QUEST_ID, {
      accountId: 'account-1',
      applicationId: '545364944258990091',
      applicationName: 'Test Game',
      terminal: false,
    });

    expect(response.userStatus?.progress?.['PLAY_ON_DESKTOP']?.value).toBe(30);
    const [url, init] = fetchMock.mock.calls[0] ?? [];
    expect(String(url)).toContain(`/quests/${QUEST_ID}/heartbeat`);
    expect(init?.method).toBe('POST');
    expect(init?.credentials).toBe('include');
    expect(JSON.parse(String(init?.body ?? '{}'))).toEqual({
      accountId: 'account-1',
      applicationId: '545364944258990091',
      applicationName: 'Test Game',
      terminal: false,
    });
  });

  it('fetches /auth/me normally and appends refresh=true when force refreshing profile', async () => {
    const authPayload = {
      authenticated: true,
      user: {
        id: 'user-1',
        discordId: '175928847299117063',
        username: 'devon',
        globalName: 'Devon',
        displayName: 'Devon',
        avatar: 'fresh_hash',
        avatarUrl: 'https://cdn.discordapp.com/avatars/175928847299117063/fresh_hash.png?size=128',
        banner: null,
        accentColor: null,
        firstLoginAt: '2026-11-23T04:00:00.000Z',
        lastLoginAt: '2026-11-23T05:00:00.000Z',
      },
      session: {
        sessionId: 'session-1',
        isActive: true,
        status: 'active',
        firstLoginAt: '2026-11-23T05:00:00.000Z',
        lastActiveAt: '2026-11-25T10:00:00.000Z',
        expiresAt: '2026-11-30T05:00:00.000Z',
      },
    };

    fetchMock
      .mockResolvedValueOnce(Response.json(authPayload))
      .mockResolvedValueOnce(Response.json(authPayload));

    const normal = await fetchCurrentUser();
    const forced = await fetchCurrentUser({ refresh: true });

    expect(normal?.user.avatar).toBe('fresh_hash');
    expect(forced?.user.avatar).toBe('fresh_hash');
    expect(String(fetchMock.mock.calls[0]?.[0])).toMatch(/\/auth\/me$/);
    expect(String(fetchMock.mock.calls[1]?.[0])).toMatch(/\/auth\/me\?refresh=true$/);
  });

  it('filters invalid quest IDs, chunks >500 IDs across sync calls, and falls back to GET /badges when empty', async () => {
    const baseResponse = {
      account: {
        id: 'account-1',
        discordId: '175928847299117063',
        username: 'devon',
        globalName: 'Devon',
        displayName: 'Devon',
        avatar: null,
        avatarUrl: 'https://cdn.discordapp.com/embed/avatars/0.png',
      },
      completedQuests: 501,
      level: {
        level: 6,
        completed: 501,
        currentThreshold: 40,
        nextThreshold: null,
        progress: 1,
        remaining: 0,
      },
      catalog: [],
      unlocked: [],
      newlyUnlocked: ['level-1'],
    };

    const ids = Array.from({ length: 501 }, (_, i) => String(1553154139435835000n + BigInt(i)));
    fetchMock
      .mockResolvedValueOnce(Response.json({ ...baseResponse, newlyUnlocked: ['level-1'] }))
      .mockResolvedValueOnce(Response.json({ ...baseResponse, newlyUnlocked: ['level-2'] }))
      .mockResolvedValueOnce(Response.json({ ...baseResponse, newlyUnlocked: [] }));

    const synced = await syncAllUserBadges(['not-valid', ...ids, ids[0] ?? QUEST_ID], 'account-1');
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(String(fetchMock.mock.calls[0]?.[0])).toContain('/badges/sync?accountId=account-1');
    const firstBody = JSON.parse(String(fetchMock.mock.calls[0]?.[1]?.body ?? '{}')) as {
      questIds: string[];
    };
    const secondBody = JSON.parse(String(fetchMock.mock.calls[1]?.[1]?.body ?? '{}')) as {
      questIds: string[];
    };
    expect(firstBody.questIds).toHaveLength(500);
    expect(secondBody.questIds).toHaveLength(1);
    expect(synced.newlyUnlocked).toEqual(['level-1', 'level-2']);

    await syncAllUserBadges(['invalid-only'], 'account-1');
    expect(fetchMock).toHaveBeenCalledTimes(3);
    expect(String(fetchMock.mock.calls[2]?.[0])).toContain('/badges?accountId=account-1');
    expect(fetchMock.mock.calls[2]?.[1]?.method).toBe('GET');
  });

  it('forwards includeDiscord and target query parameters in fetchUserBadges', async () => {
    fetchMock.mockResolvedValueOnce(
      Response.json({
        account: null,
        completedQuests: 0,
        level: {
          level: 1,
          completed: 0,
          currentThreshold: 0,
          nextThreshold: 3,
          progress: 0,
          remaining: 3,
        },
        catalog: [],
        unlocked: [],
        newlyUnlocked: [],
      }),
    );

    await fetchUserBadges({
      accountId: 'account-1',
      includeDiscord: false,
      target: 'self',
    });

    const [url] = fetchMock.mock.calls[0] ?? [];
    expect(String(url)).toContain('/badges?accountId=account-1&includeDiscord=false&target=self');
  });
});
