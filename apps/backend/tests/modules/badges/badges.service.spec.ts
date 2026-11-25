import { NotFoundException } from '@nestjs/common';
import { Types } from 'mongoose';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { AccountsService } from '../../../src/modules/accounts/accounts.service';
import { BadgesService } from '../../../src/modules/badges/badges.service';

const OWNER_ID = new Types.ObjectId();
const ACCOUNT_ID = new Types.ObjectId().toString();

function createModelMock() {
  return {
    countDocuments: vi.fn(),
    bulkWrite: vi.fn().mockResolvedValue(undefined),
    find: vi.fn(),
    insertMany: vi.fn().mockResolvedValue([]),
  };
}

describe('BadgesService', () => {
  let accountsService: AccountsService;
  let completionModel: ReturnType<typeof createModelMock>;
  let unlockModel: ReturnType<typeof createModelMock>;
  let service: BadgesService;

  beforeEach(() => {
    accountsService = {
      resolveDecryptedAccount: vi.fn().mockResolvedValue({
        account: {
          id: ACCOUNT_ID,
          discordId: '123456789012345678',
          username: 'tester',
          globalName: null,
          displayName: 'Tester',
          avatar: null,
          avatarUrl: 'https://cdn.discordapp.com/embed/avatars/0.png',
        },
        token: 'token',
      }),
    } as unknown as AccountsService;

    completionModel = createModelMock();
    unlockModel = createModelMock();
    unlockModel.find.mockReturnValue({
      select: vi.fn().mockReturnValue({
        lean: vi.fn().mockReturnValue({
          exec: vi.fn().mockResolvedValue([]),
        }),
      }),
      sort: vi.fn().mockReturnValue({
        lean: vi.fn().mockReturnValue({
          exec: vi.fn().mockResolvedValue([]),
        }),
      }),
    });

    service = new BadgesService(accountsService, completionModel as never, unlockModel as never);
  });

  it('returns empty progress when no connected account exists', async () => {
    vi.mocked(accountsService.resolveDecryptedAccount).mockResolvedValue(null);

    const result = await service.getBadgesForOwner(OWNER_ID);

    expect(result.account).toBeNull();
    expect(result.completedQuests).toBe(0);
    expect(result.unlocked).toEqual([]);
    expect(result.catalog.length).toBeGreaterThan(0);
  });

  it('records quest completions and unlocks level badges', async () => {
    completionModel.countDocuments.mockResolvedValue(3);

    const newlyUnlocked = await service.recordQuestCompletionForOwner(
      OWNER_ID,
      '1553154139435835392',
      ACCOUNT_ID,
    );

    expect(completionModel.bulkWrite).toHaveBeenCalledOnce();
    expect(unlockModel.insertMany).toHaveBeenCalledOnce();
    expect(newlyUnlocked).toEqual(['level-1', 'level-2']);
  });

  it('throws when syncing without a connected account', async () => {
    vi.mocked(accountsService.resolveDecryptedAccount).mockResolvedValue(null);

    await expect(service.syncQuestCompletionsForOwner(OWNER_ID, ['1'])).rejects.toBeInstanceOf(
      NotFoundException,
    );
  });
});
