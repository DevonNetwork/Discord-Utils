import { BadRequestException, NotFoundException, UnauthorizedException } from '@nestjs/common';
import { decodeDiscordBrowserClientContext } from '@discord-utils/shared';
import { Types, type Model } from 'mongoose';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { AccountsService } from '../../../src/modules/accounts/accounts.service';
import type { DiscordAccountClient } from '../../../src/modules/accounts/discord-account.client';
import {
  getDiscordTokenBrowserContext,
  resetDiscordTokenBrowserContextsForTests,
} from '../../../src/modules/accounts/discord-desktop-headers';
import type { ConnectedAccountDocument } from '../../../src/modules/accounts/schemas/connected-account.schema';
import type { TokenCryptoService } from '../../../src/modules/oauth/token-crypto.service';

const BROWSER_CONTEXT = {
  browser: 'Chrome',
  browserVersion: '152.0.7977.167',
  userAgent:
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/152.0.7977.167 Safari/537.36',
  os: 'Windows',
  osVersion: '10',
  locale: 'en-US',
  timezone: 'Europe/London',
};

describe('AccountsService', () => {
  afterEach(() => {
    resetDiscordTokenBrowserContextsForTests();
  });

  it('verifies token, encrypts it at rest, activates account, and never returns raw or encrypted tokens', async () => {
    const ownerUserId = new Types.ObjectId();
    const accountId = new Types.ObjectId();
    const now = new Date('2026-11-23T19:00:00.000Z');

    const storedDoc = {
      _id: accountId,
      ownerUserId,
      discordId: '175928847299117063',
      username: 'alt_account',
      globalName: 'Alt Account',
      displayName: 'Alt Account',
      avatar: 'avatarhash',
      avatarUrl: 'https://cdn.discordapp.com/avatars/175928847299117063/avatarhash.png?size=128',
      banner: null,
      accentColor: 0x5865f2,
      encryptedToken: 'v1:iv:tag:ciphertext',
      isActive: true,
      addedAt: now,
      lastUsedAt: now,
    } as unknown as ConnectedAccountDocument;

    const model = {
      updateMany: vi
        .fn()
        .mockReturnValue({ exec: vi.fn().mockResolvedValue({ modifiedCount: 0 }) }),
      findOneAndUpdate: vi.fn().mockReturnValue({ exec: vi.fn().mockResolvedValue(storedDoc) }),
      find: vi.fn().mockReturnValue({
        sort: vi.fn().mockReturnValue({
          exec: vi.fn().mockResolvedValue([storedDoc]),
        }),
      }),
    } as unknown as Model<ConnectedAccountDocument>;

    const tokenCrypto = {
      encrypt: vi.fn().mockReturnValue('v1:iv:tag:ciphertext'),
      decrypt: vi.fn(),
    } as unknown as TokenCryptoService;

    const discordClient = {
      verifyTokenAndFetchProfile: vi.fn().mockResolvedValue({
        id: '175928847299117063',
        username: 'alt_account',
        global_name: 'Alt Account',
        discriminator: '0',
        avatar: 'avatarhash',
        banner: null,
        accent_color: 0x5865f2,
      }),
    } as unknown as DiscordAccountClient;

    const service = new AccountsService(model, tokenCrypto, discordClient);
    const result = await service.addAccount(
      ownerUserId,
      '  "raw.discord.user.token.value.1234567890"  ',
      now,
    );

    expect(discordClient.verifyTokenAndFetchProfile).toHaveBeenCalledWith(
      'raw.discord.user.token.value.1234567890',
    );
    expect(tokenCrypto.encrypt).toHaveBeenCalledWith('raw.discord.user.token.value.1234567890');
    expect(result.account.discordId).toBe('175928847299117063');
    expect(result.account.displayName).toBe('Alt Account');
    expect(result.activeAccountId).toBe(accountId.toString());
    expect(JSON.stringify(result)).not.toContain('raw.discord.user.token');
    expect(JSON.stringify(result)).not.toContain('v1:iv:tag:ciphertext');
  });

  it('rejects malformed tokens before contacting Discord', async () => {
    const discordClient = {
      verifyTokenAndFetchProfile: vi.fn(),
    } as unknown as DiscordAccountClient;

    const service = new AccountsService(
      {} as Model<ConnectedAccountDocument>,
      {} as TokenCryptoService,
      discordClient,
    );

    await expect(service.addAccount(new Types.ObjectId(), 'too-short')).rejects.toThrow(
      BadRequestException,
    );
    expect(discordClient.verifyTokenAndFetchProfile).not.toHaveBeenCalled();
  });

  it('propagates UnauthorizedException when Discord rejects the token', async () => {
    const discordClient = {
      verifyTokenAndFetchProfile: vi
        .fn()
        .mockRejectedValue(new UnauthorizedException('Discord rejected that account token.')),
    } as unknown as DiscordAccountClient;

    const service = new AccountsService(
      {} as Model<ConnectedAccountDocument>,
      {} as TokenCryptoService,
      discordClient,
    );

    await expect(
      service.addAccount(new Types.ObjectId(), 'invalid.discord.token.value.1234567890'),
    ).rejects.toThrow(UnauthorizedException);
  });

  it('decrypts the active account token for quest lookups and throws NotFound for unknown IDs', async () => {
    const ownerUserId = new Types.ObjectId();
    const accountId = new Types.ObjectId();
    const now = new Date('2026-11-23T19:30:00.000Z');

    const storedDoc = {
      _id: accountId,
      ownerUserId,
      discordId: '175928847299117063',
      username: 'devon',
      globalName: 'Devon',
      displayName: 'Devon',
      avatar: null,
      avatarUrl: 'https://cdn.discordapp.com/embed/avatars/0.png',
      encryptedToken: 'v1:iv:tag:secret',
      isActive: true,
      addedAt: now,
      lastUsedAt: null,
    } as unknown as ConnectedAccountDocument;

    const model = {
      findOne: vi
        .fn()
        .mockReturnValueOnce({ exec: vi.fn().mockResolvedValue(storedDoc) })
        .mockReturnValueOnce({ exec: vi.fn().mockResolvedValue(null) }),
      updateOne: vi.fn().mockReturnValue({ exec: vi.fn().mockResolvedValue({ modifiedCount: 1 }) }),
    } as unknown as Model<ConnectedAccountDocument>;

    const tokenCrypto = {
      decrypt: vi.fn().mockReturnValue('decrypted-token-value'),
    } as unknown as TokenCryptoService;

    const service = new AccountsService(model, tokenCrypto, {} as DiscordAccountClient);

    const resolved = await service.resolveDecryptedAccount(ownerUserId, undefined, now);
    expect(resolved?.token).toBe('decrypted-token-value');
    expect(resolved?.account.username).toBe('devon');

    await expect(
      service.resolveDecryptedAccount(ownerUserId, new Types.ObjectId().toString(), now),
    ).rejects.toThrow(NotFoundException);
  });

  it('deactivates the active token account and returns null activeAccountId without deleting accounts', async () => {
    const ownerUserId = new Types.ObjectId();
    const accountId = new Types.ObjectId();
    const now = new Date('2026-11-24T08:00:00.000Z');

    const inactiveDoc = {
      _id: accountId,
      ownerUserId,
      discordId: '175928847299117063',
      username: 'alt_account',
      globalName: 'Alt Account',
      displayName: 'Alt Account',
      avatar: null,
      avatarUrl: 'https://cdn.discordapp.com/embed/avatars/0.png',
      banner: null,
      accentColor: null,
      encryptedToken: 'v1:iv:tag:secret',
      isActive: false,
      addedAt: now,
      lastUsedAt: now,
    } as unknown as ConnectedAccountDocument;

    const model = {
      updateMany: vi
        .fn()
        .mockReturnValue({ exec: vi.fn().mockResolvedValue({ modifiedCount: 1 }) }),
      find: vi.fn().mockReturnValue({
        sort: vi.fn().mockReturnValue({
          exec: vi.fn().mockResolvedValue([inactiveDoc]),
        }),
      }),
      findOne: vi.fn().mockReturnValue({ exec: vi.fn().mockResolvedValue(null) }),
    } as unknown as Model<ConnectedAccountDocument>;

    const service = new AccountsService(
      model,
      {} as TokenCryptoService,
      {} as DiscordAccountClient,
    );

    const result = await service.deactivateActiveAccount(ownerUserId);

    expect(model.updateMany).toHaveBeenCalledWith(
      { ownerUserId, isActive: true },
      { $set: { isActive: false } },
    );
    expect(result.accounts).toHaveLength(1);
    expect(result.accounts[0]?.isActive).toBe(false);
    expect(result.activeAccountId).toBeNull();

    const resolved = await service.resolveDecryptedAccount(ownerUserId, undefined, now);
    expect(resolved).toBeNull();
  });

  it('saves a Local Mode browser-verified profile without calling Discord from the backend', async () => {
    const ownerUserId = new Types.ObjectId();
    const accountId = new Types.ObjectId();
    const now = new Date('2026-11-24T12:00:00.000Z');

    const storedDoc = {
      _id: accountId,
      ownerUserId,
      discordId: '175928847299117063',
      username: 'local_user',
      globalName: 'Local User',
      displayName: 'Local User',
      avatar: 'hash123',
      avatarUrl: 'https://cdn.discordapp.com/avatars/175928847299117063/hash123.png?size=128',
      banner: null,
      accentColor: 0x5865f2,
      encryptedToken: 'v1:iv:tag:ciphertext',
      isActive: true,
      addedAt: now,
      lastUsedAt: now,
    } as unknown as ConnectedAccountDocument;

    const model = {
      updateMany: vi
        .fn()
        .mockReturnValue({ exec: vi.fn().mockResolvedValue({ modifiedCount: 0 }) }),
      findOneAndUpdate: vi.fn().mockReturnValue({ exec: vi.fn().mockResolvedValue(storedDoc) }),
      find: vi.fn().mockReturnValue({
        sort: vi.fn().mockReturnValue({
          exec: vi.fn().mockResolvedValue([storedDoc]),
        }),
      }),
    } as unknown as Model<ConnectedAccountDocument>;

    const tokenCrypto = {
      encrypt: vi.fn().mockReturnValue('v1:iv:tag:ciphertext'),
      decrypt: vi.fn(),
    } as unknown as TokenCryptoService;

    const discordClient = {
      verifyTokenAndFetchProfile: vi.fn(),
    } as unknown as DiscordAccountClient;

    const service = new AccountsService(model, tokenCrypto, discordClient);
    const result = await service.addAccount(
      ownerUserId,
      'local.discord.token.value.1234567890',
      now,
      {
        id: '175928847299117063',
        username: 'local_user',
        global_name: 'Local User',
        discriminator: '0',
        avatar: 'hash123',
        banner: null,
        accent_color: 0x5865f2,
      },
    );

    expect(discordClient.verifyTokenAndFetchProfile).not.toHaveBeenCalled();
    expect(tokenCrypto.encrypt).toHaveBeenCalledWith('local.discord.token.value.1234567890');
    expect(result.account.username).toBe('local_user');
  });

  it('stores the browser context on the account and restores it before backend Discord calls', async () => {
    const ownerUserId = new Types.ObjectId();
    const accountId = new Types.ObjectId();
    const now = new Date('2026-11-24T12:10:00.000Z');
    const token = 'browser.discord.token.value.1234567890';
    const storedDoc = {
      _id: accountId,
      ownerUserId,
      discordId: '175928847299117063',
      username: 'browser_user',
      globalName: 'Browser User',
      displayName: 'Browser User',
      avatar: null,
      avatarUrl: 'https://cdn.discordapp.com/embed/avatars/0.png',
      banner: null,
      accentColor: null,
      encryptedToken: 'v1:iv:tag:ciphertext',
      browserContext: null,
      isActive: true,
      addedAt: now,
      lastUsedAt: now,
    } as unknown as ConnectedAccountDocument;

    const model = {
      updateMany: vi
        .fn()
        .mockReturnValue({ exec: vi.fn().mockResolvedValue({ modifiedCount: 0 }) }),
      findOneAndUpdate: vi.fn().mockReturnValue({ exec: vi.fn().mockResolvedValue(storedDoc) }),
      findOne: vi.fn().mockReturnValue({ exec: vi.fn().mockResolvedValue(storedDoc) }),
      find: vi.fn().mockReturnValue({
        sort: vi.fn().mockReturnValue({
          exec: vi.fn().mockResolvedValue([storedDoc]),
        }),
      }),
      updateOne: vi.fn().mockReturnValue({ exec: vi.fn().mockResolvedValue({ modifiedCount: 1 }) }),
    } as unknown as Model<ConnectedAccountDocument>;

    const tokenCrypto = {
      encrypt: vi.fn().mockReturnValue('v1:iv:tag:ciphertext'),
      decrypt: vi.fn().mockReturnValue(token),
    } as unknown as TokenCryptoService;

    const discordClient = {
      verifyTokenAndFetchProfile: vi.fn(),
    } as unknown as DiscordAccountClient;

    const service = new AccountsService(model, tokenCrypto, discordClient);
    await service.addAccount(
      ownerUserId,
      token,
      now,
      {
        id: '175928847299117063',
        username: 'browser_user',
        global_name: 'Browser User',
        discriminator: '0',
        avatar: null,
        banner: null,
        accent_color: null,
      },
      BROWSER_CONTEXT,
    );

    const update = vi.mocked(model.findOneAndUpdate).mock.calls[0]?.[1] as {
      $set?: { browserContext?: string | null };
    };
    expect(decodeDiscordBrowserClientContext(update.$set?.browserContext)).toEqual(BROWSER_CONTEXT);

    resetDiscordTokenBrowserContextsForTests();
    expect(getDiscordTokenBrowserContext(token)).toBeNull();

    (storedDoc as { browserContext?: string | null }).browserContext =
      update.$set?.browserContext ?? null;
    const resolved = await service.resolveDecryptedAccount(ownerUserId, undefined, now);
    expect(resolved?.token).toBe(token);
    expect(getDiscordTokenBrowserContext(token)).toEqual(BROWSER_CONTEXT);
  });

  it('rejects a browser-verified profile whose Discord ID does not match the token embedded Snowflake ID', async () => {
    const encodedDifferentUserId = Buffer.from('999999999999999999', 'utf8')
      .toString('base64')
      .replace(/=+$/, '');
    const discordClient = {
      verifyTokenAndFetchProfile: vi.fn(),
    } as unknown as DiscordAccountClient;
    const tokenCrypto = {
      encrypt: vi.fn(),
    } as unknown as TokenCryptoService;

    const service = new AccountsService(
      {} as Model<ConnectedAccountDocument>,
      tokenCrypto,
      discordClient,
    );

    await expect(
      service.addAccount(
        new Types.ObjectId(),
        `${encodedDifferentUserId}.G1a2b3.hmac_signature_value`,
        new Date('2026-11-24T12:00:00.000Z'),
        {
          id: '175928847299117063',
          username: 'local_user',
          global_name: 'Local User',
          discriminator: '0',
          avatar: null,
          banner: null,
          accent_color: null,
        },
      ),
    ).rejects.toThrow(BadRequestException);

    expect(discordClient.verifyTokenAndFetchProfile).not.toHaveBeenCalled();
    expect(tokenCrypto.encrypt).not.toHaveBeenCalled();
  });

  it('issues decrypted local token only for accounts owned by the caller', async () => {
    const ownerUserId = new Types.ObjectId();
    const accountId = new Types.ObjectId();
    const now = new Date('2026-11-24T12:30:00.000Z');

    const storedDoc = {
      _id: accountId,
      ownerUserId,
      discordId: '175928847299117063',
      username: 'local_user',
      globalName: 'Local User',
      displayName: 'Local User',
      avatar: null,
      avatarUrl: 'https://cdn.discordapp.com/embed/avatars/0.png',
      encryptedToken: 'v1:iv:tag:secret',
      isActive: true,
      addedAt: now,
      lastUsedAt: null,
    } as unknown as ConnectedAccountDocument;

    const model = {
      findOne: vi
        .fn()
        .mockReturnValueOnce({ exec: vi.fn().mockResolvedValue(storedDoc) })
        .mockReturnValueOnce({ exec: vi.fn().mockResolvedValue(null) }),
      updateOne: vi.fn().mockReturnValue({ exec: vi.fn().mockResolvedValue({ modifiedCount: 1 }) }),
    } as unknown as Model<ConnectedAccountDocument>;

    const tokenCrypto = {
      decrypt: vi.fn().mockReturnValue('decrypted-local-token'),
    } as unknown as TokenCryptoService;

    const service = new AccountsService(model, tokenCrypto, {} as DiscordAccountClient);

    const issued = await service.issueLocalToken(ownerUserId, accountId.toString(), now);
    expect(issued.token).toBe('decrypted-local-token');
    expect(issued.account.id).toBe(accountId.toString());

    await expect(
      service.issueLocalToken(ownerUserId, new Types.ObjectId().toString(), now),
    ).rejects.toThrow(NotFoundException);
  });

  it('syncs a matching connected account profile snapshot when listing accounts', async () => {
    const ownerUserId = new Types.ObjectId();
    const accountId = new Types.ObjectId();
    const now = new Date('2026-11-25T10:00:00.000Z');

    const staleConnectedDoc = {
      _id: accountId,
      ownerUserId,
      discordId: '175928847299117063',
      username: 'devon',
      globalName: 'Devon',
      displayName: 'Devon',
      avatar: 'old_avatar_hash',
      avatarUrl:
        'https://cdn.discordapp.com/avatars/175928847299117063/old_avatar_hash.png?size=128',
      banner: null,
      accentColor: 0x5865f2,
      encryptedToken: 'v1:iv:tag:secret',
      isActive: true,
      addedAt: now,
      lastUsedAt: now,
    } as unknown as ConnectedAccountDocument;

    const model = {
      find: vi.fn().mockReturnValue({
        sort: vi.fn().mockReturnValue({
          exec: vi.fn().mockResolvedValue([staleConnectedDoc]),
        }),
      }),
      updateOne: vi.fn().mockReturnValue({ exec: vi.fn().mockResolvedValue({ modifiedCount: 1 }) }),
    } as unknown as Model<ConnectedAccountDocument>;

    const service = new AccountsService(
      model,
      {} as TokenCryptoService,
      {} as DiscordAccountClient,
    );

    const listed = await service.listForOwner(ownerUserId, {
      discordId: '175928847299117063',
      username: 'devon',
      globalName: 'Devon Updated',
      displayName: 'Devon Updated',
      avatar: 'new_avatar_hash',
      avatarUrl:
        'https://cdn.discordapp.com/avatars/175928847299117063/new_avatar_hash.png?size=128',
      banner: 'new_banner_hash',
      accentColor: 0x5865f2,
    });

    expect(model.updateOne).toHaveBeenCalledWith(
      { _id: accountId, ownerUserId },
      {
        $set: expect.objectContaining({
          avatar: 'new_avatar_hash',
          avatarUrl:
            'https://cdn.discordapp.com/avatars/175928847299117063/new_avatar_hash.png?size=128',
          banner: 'new_banner_hash',
          displayName: 'Devon Updated',
        }),
      },
    );
    expect(listed.accounts[0]?.avatar).toBe('new_avatar_hash');
    expect(listed.accounts[0]?.banner).toBe('new_banner_hash');
    expect(listed.accounts[0]?.displayName).toBe('Devon Updated');
  });

  it('resolves connected account metadata summary without decrypting tokens or mutating lastUsedAt', async () => {
    const ownerUserId = new Types.ObjectId();
    const accountId = new Types.ObjectId();

    const storedDoc = {
      _id: accountId,
      ownerUserId,
      discordId: '175928847299117063',
      username: 'devon',
      globalName: 'Devon',
      displayName: 'Devon',
      avatar: null,
      avatarUrl: 'https://cdn.discordapp.com/embed/avatars/0.png',
      encryptedToken: 'v1:iv:tag:secret',
      isActive: true,
    } as unknown as ConnectedAccountDocument;

    const model = {
      findOne: vi.fn().mockReturnValue({ exec: vi.fn().mockResolvedValue(storedDoc) }),
      updateOne: vi.fn(),
    } as unknown as Model<ConnectedAccountDocument>;

    const tokenCrypto = {
      decrypt: vi.fn(),
    } as unknown as TokenCryptoService;

    const service = new AccountsService(model, tokenCrypto, {} as DiscordAccountClient);

    const summary = await service.resolveAccountSummary(ownerUserId);
    expect(summary).toEqual({
      id: accountId.toString(),
      discordId: '175928847299117063',
      username: 'devon',
      globalName: 'Devon',
      displayName: 'Devon',
      avatar: null,
      avatarUrl: 'https://cdn.discordapp.com/embed/avatars/0.png',
    });
    expect(tokenCrypto.decrypt).not.toHaveBeenCalled();
    expect(model.updateOne).not.toHaveBeenCalled();
  });

  it('deletes orphaned quest completions and badge unlocks when removing a connected account', async () => {
    const ownerUserId = new Types.ObjectId();
    const accountId = new Types.ObjectId();

    const deletedDoc = {
      _id: accountId,
      ownerUserId,
      discordId: '175928847299117063',
      isActive: false,
    } as unknown as ConnectedAccountDocument;

    const model = {
      findOneAndDelete: vi.fn().mockReturnValue({ exec: vi.fn().mockResolvedValue(deletedDoc) }),
      find: vi.fn().mockReturnValue({
        sort: vi.fn().mockReturnValue({
          exec: vi.fn().mockResolvedValue([]),
        }),
      }),
    } as unknown as Model<ConnectedAccountDocument>;

    const completionModel = {
      deleteMany: vi.fn().mockReturnValue({ exec: vi.fn().mockResolvedValue({ deletedCount: 2 }) }),
    };
    const unlockModel = {
      deleteMany: vi.fn().mockReturnValue({ exec: vi.fn().mockResolvedValue({ deletedCount: 1 }) }),
    };
    const customRpcConfigModel = {
      deleteMany: vi.fn().mockReturnValue({ exec: vi.fn().mockResolvedValue({ deletedCount: 1 }) }),
    };
    const listener = vi.fn();

    const service = new AccountsService(
      model,
      {} as TokenCryptoService,
      {} as DiscordAccountClient,
      completionModel as never,
      unlockModel as never,
      customRpcConfigModel as never,
    );
    service.onAccountChanged(listener);

    const result = await service.removeAccount(ownerUserId, accountId.toString());

    expect(result.removedId).toBe(accountId.toString());
    expect(completionModel.deleteMany).toHaveBeenCalledWith({
      ownerUserId,
      connectedAccountId: accountId,
    });
    expect(unlockModel.deleteMany).toHaveBeenCalledWith({
      ownerUserId,
      connectedAccountId: accountId,
    });
    expect(customRpcConfigModel.deleteMany).toHaveBeenCalledWith({
      ownerUserId,
      connectedAccountId: accountId,
    });
    expect(listener).toHaveBeenCalledWith({
      type: 'removed',
      ownerUserId,
      accountId: accountId.toString(),
    });
  });
});
