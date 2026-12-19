import {
  BadRequestException,
  NotFoundException,
  ServiceUnavailableException,
} from '@nestjs/common';
import { Types } from 'mongoose';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type {
  AccountChangedListener,
  AccountsService,
} from '../../../src/modules/accounts/accounts.service';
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
  let accountChangeListener: AccountChangedListener | null;
  let service: CustomRpcService;

  beforeEach(() => {
    accountChangeListener = null;
    accountsService = {
      resolveAccountSummary: vi.fn().mockResolvedValue(ACCOUNT_SUMMARY),
      resolveDecryptedAccount: vi.fn().mockResolvedValue({
        account: ACCOUNT_SUMMARY,
        token: 'decrypted-token',
      }),
      onAccountChanged: vi.fn((listener: AccountChangedListener) => {
        accountChangeListener = listener;
        return () => {
          accountChangeListener = null;
        };
      }),
    } as unknown as AccountsService;

    gatewayManager = {
      isSessionActive: vi.fn().mockReturnValue(true),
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
    configModel.findOne.mockReturnValue({
      exec: vi.fn().mockResolvedValue(null),
    });

    await expect(service.startRpc(OWNER_ID)).rejects.toBeInstanceOf(BadRequestException);

    const savedDoc = {
      enabled: false,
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
    };
    configModel.findOne.mockReturnValue({
      exec: vi.fn().mockResolvedValue(savedDoc),
    });
    configModel.findOneAndUpdate.mockReturnValue({
      exec: vi.fn().mockResolvedValue({ ...savedDoc, enabled: true }),
    });

    const started = await service.startRpc(OWNER_ID);
    expect(gatewayManager.startSession).toHaveBeenCalledOnce();
    expect(started.enabled).toBe(true);
    expect(started.runtime.state).toBe('connecting');
  });

  it('does not persist enabled: true when gateway start fails', async () => {
    const savedDoc = {
      enabled: false,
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
    };
    configModel.findOne.mockReturnValue({
      exec: vi.fn().mockResolvedValue(savedDoc),
    });
    vi.mocked(gatewayManager.startSession).mockRejectedValueOnce(
      new ServiceUnavailableException('cap reached'),
    );

    await expect(service.startRpc(OWNER_ID)).rejects.toBeInstanceOf(ServiceUnavailableException);
    expect(configModel.findOneAndUpdate).not.toHaveBeenCalled();
  });

  it('skips token decryption on upsert when no Gateway session is active', async () => {
    vi.mocked(gatewayManager.isSessionActive).mockReturnValue(false);
    configModel.findOneAndUpdate.mockReturnValue({
      exec: vi.fn().mockResolvedValue({
        enabled: false,
        applicationId: null,
        type: 0,
        appName: 'VS Code',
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

    await service.upsertConfig(OWNER_ID, { appName: 'VS Code' });
    expect(accountsService.resolveDecryptedAccount).not.toHaveBeenCalled();
    expect(gatewayManager.updatePresenceIfActive).not.toHaveBeenCalled();
  });

  it('stops active Gateway sessions when an account is removed or its token changes', () => {
    service.onModuleInit();
    expect(accountChangeListener).not.toBeNull();

    accountChangeListener?.({ type: 'removed', ownerUserId: OWNER_ID, accountId: ACCOUNT_ID });
    expect(gatewayManager.stopSession).toHaveBeenCalledWith(`${OWNER_ID.toString()}:${ACCOUNT_ID}`);

    accountChangeListener?.({
      type: 'token_updated',
      ownerUserId: OWNER_ID,
      accountId: ACCOUNT_ID,
    });
    expect(gatewayManager.stopSession).toHaveBeenCalledTimes(2);

    service.onModuleDestroy();
    expect(accountChangeListener).toBeNull();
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
