import { BadRequestException, NotFoundException } from '@nestjs/common';
import { Types } from 'mongoose';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { AccountsService } from '../../../src/modules/accounts/accounts.service';
import type { CustomRpcGatewayManager } from '../../../src/modules/custom-rpc/custom-rpc.gateway';
import { CustomRpcService } from '../../../src/modules/custom-rpc/custom-rpc.service';

const OWNER_ID = new Types.ObjectId();
const ACCOUNT_ID = new Types.ObjectId().toString();

const ACCOUNT_SUMMARY = {
  id: ACCOUNT_ID,
  discordId: '123456789012345678',
  username: 'tester',
  globalName: null,
  displayName: 'Tester',
  avatar: null,
  avatarUrl: 'https://cdn.discordapp.com/embed/avatars/0.png',
};

describe('CustomRpcService', () => {
  let accountsService: AccountsService;
  let gatewayManager: CustomRpcGatewayManager;
  let configModel: {
    findOne: ReturnType<typeof vi.fn>;
    findOneAndUpdate: ReturnType<typeof vi.fn>;
    deleteOne: ReturnType<typeof vi.fn>;
  };
  let service: CustomRpcService;

  beforeEach(() => {
    accountsService = {
      resolveAccountSummary: vi.fn().mockResolvedValue(ACCOUNT_SUMMARY),
      resolveDecryptedAccount: vi.fn().mockResolvedValue({
        account: ACCOUNT_SUMMARY,
        token: 'decrypted-token',
      }),
    } as unknown as AccountsService;

    gatewayManager = {
      getStatus: vi.fn().mockReturnValue({
        state: 'disconnected',
        connectedAt: null,
        lastUpdatedAt: null,
        lastError: null,
      }),
      startSession: vi.fn().mockResolvedValue({
        state: 'connecting',
        connectedAt: null,
        lastUpdatedAt: '2026-12-18T12:00:00.000Z',
        lastError: null,
      }),
      updatePresenceIfActive: vi.fn().mockResolvedValue({
        state: 'connected',
        connectedAt: '2026-12-18T11:59:00.000Z',
        lastUpdatedAt: '2026-12-18T12:00:00.000Z',
        lastError: null,
      }),
      stopSession: vi.fn().mockReturnValue({
        state: 'disconnected',
        connectedAt: null,
        lastUpdatedAt: null,
        lastError: null,
      }),
    } as unknown as CustomRpcGatewayManager;

    configModel = {
      findOne: vi.fn().mockReturnValue({ exec: vi.fn().mockResolvedValue(null) }),
      findOneAndUpdate: vi.fn(),
      deleteOne: vi.fn().mockReturnValue({ exec: vi.fn().mockResolvedValue({ deletedCount: 1 }) }),
    };

    service = new CustomRpcService(configModel as never, accountsService, gatewayManager);
  });

  it('returns null account and disconnected status when no connected account exists', async () => {
    vi.mocked(accountsService.resolveAccountSummary).mockResolvedValue(null);

    const result = await service.getForOwner(OWNER_ID);

    expect(result.account).toBeNull();
    expect(result.config).toBeNull();
    expect(result.enabled).toBe(false);
    expect(result.runtime.state).toBe('disconnected');
  });

  it('upserts validated config and pushes live update if active', async () => {
    const savedDoc = {
      enabled: true,
      applicationId: null,
      type: 0,
      appName: 'VS Code',
      details: 'Editing',
      state: null,
      streamUrl: null,
      timestampMode: 'none',
      startTime: null,
      endTime: null,
      imageBig: null,
      imageBigTooltip: null,
      imageSmall: null,
      imageSmallTooltip: null,
      buttons: [],
      partySize: null,
      partyMax: null,
      status: 'online',
      updatedAt: new Date('2026-12-18T12:00:00.000Z'),
    };
    configModel.findOneAndUpdate.mockReturnValue({
      exec: vi.fn().mockResolvedValue(savedDoc),
    });

    const result = await service.upsertConfig(OWNER_ID, {
      appName: 'VS Code',
      details: 'Editing',
    });

    expect(configModel.findOneAndUpdate).toHaveBeenCalledOnce();
    expect(gatewayManager.updatePresenceIfActive).toHaveBeenCalledOnce();
    expect(result.config?.appName).toBe('VS Code');
    expect(result.runtime.state).toBe('connected');
  });

  it('rejects invalid config payloads with BadRequestException', async () => {
    await expect(
      service.upsertConfig(OWNER_ID, {
        type: 1,
        appName: 'Streaming without URL',
      }),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it('starts RPC from saved config and rejects if no saved config exists', async () => {
    configModel.findOneAndUpdate.mockReturnValue({
      exec: vi.fn().mockResolvedValue(null),
    });

    await expect(service.startRpc(OWNER_ID)).rejects.toBeInstanceOf(BadRequestException);

    configModel.findOneAndUpdate.mockReturnValue({
      exec: vi.fn().mockResolvedValue({
        enabled: true,
        applicationId: null,
        type: 0,
        appName: 'Saved App',
        details: null,
        state: null,
        streamUrl: null,
        timestampMode: 'none',
        startTime: null,
        endTime: null,
        imageBig: null,
        imageBigTooltip: null,
        imageSmall: null,
        imageSmallTooltip: null,
        buttons: [],
        partySize: null,
        partyMax: null,
        status: 'online',
        updatedAt: new Date('2026-12-18T12:00:00.000Z'),
      }),
    });

    const started = await service.startRpc(OWNER_ID);
    expect(gatewayManager.startSession).toHaveBeenCalledOnce();
    expect(started.enabled).toBe(true);
    expect(started.runtime.state).toBe('connecting');
  });

  it('stops RPC and clears enabled flag', async () => {
    configModel.findOneAndUpdate.mockReturnValue({
      exec: vi.fn().mockResolvedValue(null),
    });

    const stopped = await service.stopRpc(OWNER_ID);
    expect(gatewayManager.stopSession).toHaveBeenCalledOnce();
    expect(stopped.enabled).toBe(false);
    expect(stopped.runtime.state).toBe('disconnected');
  });

  it('throws NotFoundException when deleting without a connected account', async () => {
    vi.mocked(accountsService.resolveAccountSummary).mockResolvedValue(null);

    await expect(service.deleteForOwner(OWNER_ID)).rejects.toBeInstanceOf(NotFoundException);
  });
});
