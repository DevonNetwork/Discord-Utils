import { describe, expect, it } from 'vitest';
import { CancelRemoteAuthResponseSchema, RemoteAuthSessionResponseSchema } from './remote-auth';

describe('remote-auth schemas', () => {
  it('parses a ready QR session response', () => {
    const parsed = RemoteAuthSessionResponseSchema.parse({
      sessionId: 'sess_abc123',
      status: 'ready',
      qrUrl: 'https://discord.com/ra/dGVzdC1maW5nZXJwcmludA',
      expiresAt: '2026-11-24T20:00:00.000Z',
      scannedUser: null,
      errorCode: null,
      errorMessage: null,
      accountResult: null,
    });

    expect(parsed.status).toBe('ready');
    expect(parsed.qrUrl).toBe('https://discord.com/ra/dGVzdC1maW5nZXJwcmludA');
  });

  it('parses a scanned session response with Discord user preview', () => {
    const parsed = RemoteAuthSessionResponseSchema.parse({
      sessionId: 'sess_scanned',
      status: 'scanned',
      qrUrl: 'https://discord.com/ra/dGVzdC1maW5nZXJwcmludA',
      expiresAt: '2026-11-24T20:00:00.000Z',
      scannedUser: {
        discordId: '175928847299117063',
        username: 'devon',
        avatarUrl: 'https://cdn.discordapp.com/avatars/175928847299117063/abc123.png?size=128',
      },
      errorCode: null,
      errorMessage: null,
      accountResult: null,
    });

    expect(parsed.scannedUser?.username).toBe('devon');
  });

  it('parses a completed session response with connected account result', () => {
    const account = {
      id: '673a00000000000000000001',
      discordId: '175928847299117063',
      username: 'devon',
      globalName: 'Devon',
      displayName: 'Devon',
      avatar: null,
      avatarUrl: 'https://cdn.discordapp.com/embed/avatars/0.png',
      banner: null,
      accentColor: null,
      isActive: true,
      addedAt: '2026-11-24T19:50:00.000Z',
      lastUsedAt: '2026-11-24T19:50:00.000Z',
    };

    const parsed = RemoteAuthSessionResponseSchema.parse({
      sessionId: 'sess_done',
      status: 'completed',
      qrUrl: null,
      expiresAt: null,
      scannedUser: {
        discordId: '175928847299117063',
        username: 'devon',
        avatarUrl: 'https://cdn.discordapp.com/embed/avatars/0.png',
      },
      errorCode: null,
      errorMessage: null,
      accountResult: {
        account,
        accounts: [account],
        activeAccountId: account.id,
      },
    });

    expect(parsed.accountResult?.activeAccountId).toBe(account.id);
  });

  it('rejects invalid statuses and malformed scanned Discord IDs', () => {
    expect(
      RemoteAuthSessionResponseSchema.safeParse({
        sessionId: 'sess_bad',
        status: 'unknown_state',
        qrUrl: null,
        expiresAt: null,
        scannedUser: null,
        errorCode: null,
        errorMessage: null,
        accountResult: null,
      }).success,
    ).toBe(false);

    expect(
      RemoteAuthSessionResponseSchema.safeParse({
        sessionId: 'sess_bad_user',
        status: 'scanned',
        qrUrl: null,
        expiresAt: null,
        scannedUser: {
          discordId: 'not-a-snowflake',
          username: 'devon',
          avatarUrl: 'https://cdn.discordapp.com/embed/avatars/0.png',
        },
        errorCode: null,
        errorMessage: null,
        accountResult: null,
      }).success,
    ).toBe(false);
  });

  it('parses cancel response', () => {
    expect(CancelRemoteAuthResponseSchema.parse({ cancelled: true })).toEqual({ cancelled: true });
  });
});
