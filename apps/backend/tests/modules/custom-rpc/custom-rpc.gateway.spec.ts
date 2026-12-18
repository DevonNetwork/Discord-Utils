import { EventEmitter } from 'node:events';
import { ServiceUnavailableException } from '@nestjs/common';
import { CustomRpcConfigInputSchema } from '@discord-utils/shared';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  WS_READY_STATE_OPEN,
  type CustomRpcGatewayClient,
  type RpcGatewaySocket,
} from '../../../src/modules/custom-rpc/custom-rpc-gateway.client';
import { CustomRpcGatewayManager } from '../../../src/modules/custom-rpc/custom-rpc.gateway';

class MockGatewaySocket extends EventEmitter implements RpcGatewaySocket {
  readyState = WS_READY_STATE_OPEN;
  sentPayloads: Array<{ op: number; d?: unknown }> = [];
  close = vi.fn((code?: number) => {
    this.readyState = 3;
    this.emit('close', code ?? 1000, Buffer.alloc(0));
  });
  terminate = vi.fn(() => {
    this.readyState = 3;
  });

  send(data: string): void {
    this.sentPayloads.push(JSON.parse(data) as { op: number; d?: unknown });
  }
}

describe('CustomRpcGatewayManager', () => {
  let sockets: MockGatewaySocket[];
  let gatewayClient: CustomRpcGatewayClient;
  let manager: CustomRpcGatewayManager;

  const baseConfig = CustomRpcConfigInputSchema.parse({
    applicationId: '123456789012345678',
    appName: 'Custom Game',
    details: 'Playing solo',
    imageBig: 'https://example.com/cover.png',
    status: 'dnd',
  });

  beforeEach(() => {
    vi.useFakeTimers();
    sockets = [];
    gatewayClient = {
      openGatewaySocket: vi.fn(() => {
        const socket = new MockGatewaySocket();
        sockets.push(socket);
        return socket;
      }),
      resolveExternalAssets: vi.fn().mockResolvedValue({
        'https://example.com/cover.png': 'mp:external/resolved/cover.png',
      }),
    } as unknown as CustomRpcGatewayClient;

    manager = new CustomRpcGatewayManager(gatewayClient);
  });

  afterEach(() => {
    manager.onModuleDestroy();
    vi.useRealTimers();
  });

  it('completes HELLO -> IDENTIFY -> READY -> PRESENCE_UPDATE handshake and resolves external assets', async () => {
    const startStatus = await manager.startSession('owner:acc1', 'discord-token-123', baseConfig);
    expect(startStatus.state).toBe('connecting');
    expect(sockets).toHaveLength(1);

    const socket = sockets[0]!;
    socket.emit('message', JSON.stringify({ op: 10, d: { heartbeat_interval: 10_000 } }));

    expect(socket.sentPayloads).toHaveLength(1);
    expect(socket.sentPayloads[0]?.op).toBe(2);
    expect(JSON.stringify(socket.sentPayloads[0])).toContain('mp:external/resolved/cover.png');

    socket.emit('message', JSON.stringify({ op: 0, t: 'READY', s: 1, d: {} }));
    expect(manager.getStatus('owner:acc1').state).toBe('connected');
    expect(socket.sentPayloads.some((p) => p.op === 3)).toBe(true);

    // Heartbeat fires on interval
    vi.advanceTimersByTime(10_000);
    expect(socket.sentPayloads.some((p) => p.op === 1 && p.d === 1)).toBe(true);
  });

  it('pushes OP 3 presence update immediately when config updates while connected', async () => {
    await manager.startSession('owner:acc1', 'discord-token-123', baseConfig);
    const socket = sockets[0]!;
    socket.emit('message', JSON.stringify({ op: 10, d: { heartbeat_interval: 20_000 } }));
    socket.emit('message', JSON.stringify({ op: 0, t: 'READY', s: 1, d: {} }));

    const beforeCount = socket.sentPayloads.length;
    const updatedConfig = CustomRpcConfigInputSchema.parse({
      appName: 'Updated Game',
      status: 'idle',
    });

    const runtime = await manager.updatePresenceIfActive(
      'owner:acc1',
      'discord-token-123',
      updatedConfig,
    );

    expect(runtime.state).toBe('connected');
    expect(socket.sentPayloads.length).toBe(beforeCount + 1);
    const lastPayload = socket.sentPayloads[socket.sentPayloads.length - 1];
    expect(lastPayload?.op).toBe(3);
    expect(JSON.stringify(lastPayload)).toContain('Updated Game');
  });

  it('clears presence and closes socket cleanly when stopped', async () => {
    await manager.startSession('owner:acc1', 'discord-token-123', baseConfig);
    const socket = sockets[0]!;
    socket.emit('message', JSON.stringify({ op: 10, d: { heartbeat_interval: 20_000 } }));
    socket.emit('message', JSON.stringify({ op: 0, t: 'READY', s: 1, d: {} }));

    const stoppedStatus = manager.stopSession('owner:acc1');
    expect(stoppedStatus.state).toBe('disconnected');
    expect(socket.close).toHaveBeenCalledWith(1000, 'Custom RPC stopped');

    const lastPayload = socket.sentPayloads[socket.sentPayloads.length - 1] as {
      op: number;
      d: { activities: unknown[] };
    };
    expect(lastPayload.op).toBe(3);
    expect(lastPayload.d.activities).toEqual([]);
  });

  it('records error state when Discord closes with 4004 auth failure', async () => {
    await manager.startSession('owner:acc1', 'bad-token', baseConfig);
    const socket = sockets[0]!;
    socket.emit('close', 4004, Buffer.from('Authentication failed'));

    const status = manager.getStatus('owner:acc1');
    expect(status.state).toBe('error');
    expect(status.lastError).toContain('rejected');
  });

  it('enforces max concurrent sessions limit', async () => {
    const limitedConfig = {
      get: vi.fn().mockReturnValue(1),
    };
    const limitedManager = new CustomRpcGatewayManager(gatewayClient, limitedConfig as never);

    await limitedManager.startSession('owner:acc1', 'token-1', baseConfig);
    await expect(
      limitedManager.startSession('owner:acc2', 'token-2', baseConfig),
    ).rejects.toBeInstanceOf(ServiceUnavailableException);

    limitedManager.onModuleDestroy();
  });
});
