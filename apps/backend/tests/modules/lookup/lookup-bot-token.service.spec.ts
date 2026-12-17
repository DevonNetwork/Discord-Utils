import { BadRequestException, ConflictException, NotFoundException } from '@nestjs/common';
import { Types, type Model } from 'mongoose';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { DiscordBotClient } from '../../../src/modules/lookup/discord-bot.client';
import { LookupBotTokenService } from '../../../src/modules/lookup/lookup-bot-token.service';
import type { LookupBotTokenDocument } from '../../../src/modules/lookup/schemas/lookup-bot-token.schema';
import type { TokenCryptoService } from '../../../src/modules/oauth/token-crypto.service';

const OWNER_ID = new Types.ObjectId();
const BOT_TOKEN = 'raw-bot-token';
const NOW = new Date('2026-12-18T00:00:00.000Z');
const BOT_USER = { id: '218779355461976064', username: 'helper', bot: true };

describe('LookupBotTokenService', () => {
  const updateOne = vi.fn();
  const findOne = vi.fn();
  const deleteOne = vi.fn();
  const fetchUserWithToken = vi.fn();
  const decrypt = vi.fn();
  let service: LookupBotTokenService;

  beforeEach(() => {
    vi.resetAllMocks();
    updateOne.mockReturnValue({ exec: vi.fn().mockResolvedValue({}) });
    deleteOne.mockReturnValue({ exec: vi.fn().mockResolvedValue({}) });
    findOne.mockReturnValue({ exec: vi.fn().mockResolvedValue(null) });
    fetchUserWithToken.mockResolvedValue({ status: 'ok', payload: BOT_USER });
    decrypt.mockReturnValue(BOT_TOKEN);
    service = new LookupBotTokenService(
      { updateOne, findOne, deleteOne } as unknown as Model<LookupBotTokenDocument>,
      { encrypt: () => 'v1:encrypted', decrypt } as unknown as TokenCryptoService,
      { fetchUserWithToken } as unknown as DiscordBotClient,
    );
  });

  it('verifies the token, stores only the encrypted value, and returns the bot', async () => {
    const result = await service.save(OWNER_ID, BOT_TOKEN, NOW);

    expect(fetchUserWithToken).toHaveBeenCalledWith('@me', BOT_TOKEN);
    const [filter, update, options] = updateOne.mock.calls[0] ?? [];
    expect(filter).toEqual({ ownerUserId: OWNER_ID });
    expect(options).toEqual({ upsert: true });
    expect(JSON.stringify(update)).toContain('v1:encrypted');
    expect(JSON.stringify(update)).not.toContain(BOT_TOKEN);
    expect(result.bot).toMatchObject({ id: BOT_USER.id, username: 'helper' });
    expect(JSON.stringify(result)).not.toMatch(/raw-bot-token|v1:encrypted/);
  });

  it('does not store rejected tokens or tokens of normal accounts', async () => {
    fetchUserWithToken.mockResolvedValueOnce({ status: 'unauthorized' });
    await expect(service.save(OWNER_ID, BOT_TOKEN)).rejects.toBeInstanceOf(BadRequestException);
    fetchUserWithToken.mockResolvedValueOnce({
      status: 'ok',
      payload: { ...BOT_USER, bot: false },
    });
    await expect(service.save(OWNER_ID, BOT_TOKEN)).rejects.toBeInstanceOf(BadRequestException);
    expect(updateOne).not.toHaveBeenCalled();
  });

  it('never returns the token when showing the saved bot', async () => {
    findOne.mockReturnValue({
      exec: vi.fn().mockResolvedValue({
        botId: BOT_USER.id,
        username: 'helper',
        avatarUrl: 'https://cdn.discordapp.com/embed/avatars/0.png',
        encryptedToken: 'v1:encrypted',
        savedAt: NOW,
      }),
    });
    const result = await service.getSavedBot(OWNER_ID);
    expect(result.bot?.savedAt).toBe(NOW.toISOString());
    expect(JSON.stringify(result)).not.toContain('v1:encrypted');
  });

  it('resolves the token only for its owner and reports missing or unreadable tokens', async () => {
    await expect(service.resolveToken(OWNER_ID)).rejects.toBeInstanceOf(NotFoundException);
    expect(findOne).toHaveBeenCalledWith({ ownerUserId: OWNER_ID });

    findOne.mockReturnValue({
      exec: vi.fn().mockResolvedValue({ encryptedToken: 'v1:encrypted' }),
    });
    await expect(service.resolveToken(OWNER_ID)).resolves.toBe(BOT_TOKEN);
    decrypt.mockImplementationOnce(() => {
      throw new Error('bad key');
    });
    await expect(service.resolveToken(OWNER_ID)).rejects.toBeInstanceOf(ConflictException);
  });

  it('deletes the saved token', async () => {
    await expect(service.remove(OWNER_ID)).resolves.toEqual({ bot: null });
    expect(deleteOne).toHaveBeenCalledWith({ ownerUserId: OWNER_ID });
  });
});
