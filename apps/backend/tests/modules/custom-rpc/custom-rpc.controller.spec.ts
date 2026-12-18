import { ConfigService } from '@nestjs/config';
import type { FastifyRequest } from 'fastify';
import { Types } from 'mongoose';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { AppEnv } from '../../../src/config/env.validation';
import type { AuthService } from '../../../src/modules/auth/auth.service';
import { CustomRpcController } from '../../../src/modules/custom-rpc/custom-rpc.controller';
import type { CustomRpcService } from '../../../src/modules/custom-rpc/custom-rpc.service';

const OWNER_ID = new Types.ObjectId();

function makeRequest(): FastifyRequest {
  return {
    cookies: { du_session: 'session-token' },
    ip: '127.0.0.1',
    headers: {},
  } as unknown as FastifyRequest;
}

describe('CustomRpcController', () => {
  let authService: AuthService;
  let customRpcService: CustomRpcService;
  let configService: ConfigService<AppEnv, true>;
  let controller: CustomRpcController;

  beforeEach(() => {
    authService = {
      resolveAuthenticatedContext: vi.fn().mockResolvedValue({
        user: { _id: OWNER_ID },
      }),
    } as unknown as AuthService;

    customRpcService = {
      getForOwner: vi.fn().mockResolvedValue({ account: null, config: null, enabled: false }),
      upsertConfig: vi.fn().mockResolvedValue({ account: null, config: null, enabled: false }),
      startRpc: vi.fn().mockResolvedValue({ account: null, config: null, enabled: true }),
      stopRpc: vi.fn().mockResolvedValue({ account: null, config: null, enabled: false }),
      deleteForOwner: vi.fn().mockResolvedValue({ account: null, config: null, enabled: false }),
    } as unknown as CustomRpcService;

    configService = {
      get: vi.fn().mockReturnValue('du_session'),
    } as unknown as ConfigService<AppEnv, true>;

    controller = new CustomRpcController(authService, customRpcService, configService);
  });

  it('delegates GET /custom-rpc with optional accountId', async () => {
    await controller.getCustomRpc(makeRequest(), 'acc-1');
    expect(customRpcService.getForOwner).toHaveBeenCalledWith(OWNER_ID, 'acc-1');
  });

  it('delegates PUT /custom-rpc with body and optional accountId', async () => {
    const body = { appName: 'VS Code' };
    await controller.upsertCustomRpc(makeRequest(), body, 'acc-1');
    expect(customRpcService.upsertConfig).toHaveBeenCalledWith(OWNER_ID, body, 'acc-1');
  });

  it('delegates POST /custom-rpc/start with undefined body when body is empty', async () => {
    await controller.startCustomRpc(makeRequest(), 'acc-1', {});
    expect(customRpcService.startRpc).toHaveBeenCalledWith(OWNER_ID, 'acc-1', undefined);
  });

  it('delegates POST /custom-rpc/start with body when provided', async () => {
    const body = { appName: 'VS Code' };
    await controller.startCustomRpc(makeRequest(), 'acc-1', body);
    expect(customRpcService.startRpc).toHaveBeenCalledWith(OWNER_ID, 'acc-1', body);
  });

  it('delegates POST /custom-rpc/stop and DELETE /custom-rpc', async () => {
    await controller.stopCustomRpc(makeRequest(), 'acc-1');
    expect(customRpcService.stopRpc).toHaveBeenCalledWith(OWNER_ID, 'acc-1');

    await controller.deleteCustomRpc(makeRequest(), 'acc-1');
    expect(customRpcService.deleteForOwner).toHaveBeenCalledWith(OWNER_ID, 'acc-1');
  });
});
