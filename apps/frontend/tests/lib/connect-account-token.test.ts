import type { AddConnectedAccountResponse, DiscordAccountProfile } from '@discord-utils/shared';
import { describe, expect, it, vi } from 'vitest';
import {
  connectAccountWithBrowserVerification,
  type ConnectAccountTokenDeps,
} from '@/lib/connect-account-token';
import { DiscordLocalError } from '@/lib/discord-local-client';

const TOKEN = 'sample.discord.token.value.1234567890';
const MATCHING_USER_ID = '175928847299117063';
const MATCHING_TOKEN = `${Buffer.from(MATCHING_USER_ID, 'utf8').toString('base64url')}.Gabcde.hmacsignature1234567890`;

const SAMPLE_PROFILE: DiscordAccountProfile = {
  id: '175928847299117063',
  username: 'devon',
  global_name: 'Devon',
  discriminator: '0',
  avatar: 'abc123',
  banner: null,
  accent_color: 0x5865f2,
};

const SAMPLE_RESPONSE: AddConnectedAccountResponse = {
  account: {
    id: 'acc-1',
    discordId: '175928847299117063',
    username: 'devon',
    globalName: 'Devon',
    displayName: 'Devon',
    avatar: 'abc123',
    avatarUrl: 'https://cdn.discordapp.com/avatars/175928847299117063/abc123.png?size=128',
    banner: null,
    accentColor: 0x5865f2,
    isActive: true,
    addedAt: '2026-11-25T10:00:00.000Z',
    lastUsedAt: '2026-11-25T10:00:00.000Z',
  },
  accounts: [],
  activeAccountId: 'acc-1',
};

function makeDeps(overrides: Partial<ConnectAccountTokenDeps> = {}): ConnectAccountTokenDeps {
  return {
    verifyLocally: vi.fn().mockResolvedValue(SAMPLE_PROFILE),
    saveAccount: vi.fn().mockResolvedValue(SAMPLE_RESPONSE),
    cacheLocalToken: vi.fn(),
    ...overrides,
  };
}

describe('connectAccountWithBrowserVerification', () => {
  it('verifies pasted tokens in the browser and caches in memory in Local Mode', async () => {
    const deps = makeDeps();

    const result = await connectAccountWithBrowserVerification(TOKEN, 'local', { deps });

    expect(result).toBe(SAMPLE_RESPONSE);
    expect(deps.verifyLocally).toHaveBeenCalledWith(TOKEN, undefined);
    expect(deps.saveAccount).toHaveBeenCalledWith(TOKEN, {
      signal: undefined,
      verifiedProfile: SAMPLE_PROFILE,
    });
    expect(deps.cacheLocalToken).toHaveBeenCalledWith(
      {
        id: 'acc-1',
        discordId: '175928847299117063',
        username: 'devon',
        globalName: 'Devon',
        displayName: 'Devon',
        avatar: 'abc123',
        avatarUrl: 'https://cdn.discordapp.com/avatars/175928847299117063/abc123.png?size=128',
      },
      TOKEN,
    );
  });

  it('also verifies pasted tokens from the user browser IP in Server Mode without caching locally', async () => {
    const deps = makeDeps();

    const result = await connectAccountWithBrowserVerification(TOKEN, 'server', { deps });

    expect(result).toBe(SAMPLE_RESPONSE);
    expect(deps.verifyLocally).toHaveBeenCalledWith(TOKEN, undefined);
    expect(deps.saveAccount).toHaveBeenCalledWith(TOKEN, {
      signal: undefined,
      verifiedProfile: SAMPLE_PROFILE,
    });
    expect(deps.cacheLocalToken).not.toHaveBeenCalled();
  });

  it('never falls back to backend server-IP verification when the browser cannot reach Discord in Server Mode', async () => {
    const networkDeps = makeDeps({
      verifyLocally: vi.fn().mockRejectedValue(new DiscordLocalError('Network error', 0)),
    });

    await expect(
      connectAccountWithBrowserVerification(TOKEN, 'server', { deps: networkDeps }),
    ).rejects.toThrow('Network error');
    expect(networkDeps.saveAccount).not.toHaveBeenCalled();
    expect(networkDeps.cacheLocalToken).not.toHaveBeenCalled();

    const timeoutDeps = makeDeps({
      verifyLocally: vi.fn().mockRejectedValue(new DiscordLocalError('Timed out', 504)),
    });

    await expect(
      connectAccountWithBrowserVerification(TOKEN, 'server', { deps: timeoutDeps }),
    ).rejects.toThrow('Timed out');
    expect(timeoutDeps.saveAccount).not.toHaveBeenCalled();
    expect(timeoutDeps.cacheLocalToken).not.toHaveBeenCalled();
  });

  it('never retries from the server IP when Discord rejects the token or rate-limits in Server Mode', async () => {
    const rejectedDeps = makeDeps({
      verifyLocally: vi.fn().mockRejectedValue(new DiscordLocalError('Rejected token', 401)),
    });

    await expect(
      connectAccountWithBrowserVerification(TOKEN, 'server', { deps: rejectedDeps }),
    ).rejects.toThrow('Rejected token');
    expect(rejectedDeps.saveAccount).not.toHaveBeenCalled();

    const rateLimitedDeps = makeDeps({
      verifyLocally: vi.fn().mockRejectedValue(new DiscordLocalError('Rate limited', 429)),
    });

    await expect(
      connectAccountWithBrowserVerification(TOKEN, 'server', { deps: rateLimitedDeps }),
    ).rejects.toThrow('Rate limited');
    expect(rateLimitedDeps.saveAccount).not.toHaveBeenCalled();
  });

  it('does not fall back to backend verification on network errors when Local Mode is active', async () => {
    const deps = makeDeps({
      verifyLocally: vi.fn().mockRejectedValue(new DiscordLocalError('Browser network error', 0)),
    });

    await expect(connectAccountWithBrowserVerification(TOKEN, 'local', { deps })).rejects.toThrow(
      'Browser network error',
    );
    expect(deps.saveAccount).not.toHaveBeenCalled();
  });

  it('skips calling Discord /users/@me when the token Snowflake matches a known profile', async () => {
    const deps = makeDeps();

    const result = await connectAccountWithBrowserVerification(MATCHING_TOKEN, 'server', {
      knownProfiles: [SAMPLE_PROFILE],
      deps,
    });

    expect(result).toBe(SAMPLE_RESPONSE);
    expect(deps.verifyLocally).not.toHaveBeenCalled();
    expect(deps.saveAccount).toHaveBeenCalledWith(MATCHING_TOKEN, {
      signal: undefined,
      verifiedProfile: SAMPLE_PROFILE,
    });
  });

  it('still verifies in the browser when the token Snowflake does not match any known profile', async () => {
    const deps = makeDeps();

    await connectAccountWithBrowserVerification(MATCHING_TOKEN, 'server', {
      knownProfiles: [{ ...SAMPLE_PROFILE, id: '999999999999999999' }],
      deps,
    });

    expect(deps.verifyLocally).toHaveBeenCalledWith(MATCHING_TOKEN, undefined);
    expect(deps.saveAccount).toHaveBeenCalledWith(MATCHING_TOKEN, {
      signal: undefined,
      verifiedProfile: SAMPLE_PROFILE,
    });
  });
});
