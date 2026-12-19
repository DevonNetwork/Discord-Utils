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

  it('records error state when Discord closes with 4004 auth failure and frees the session slot', async () => {
    const limitedManager = new CustomRpcGatewayManager(gatewayClient, {
      get: vi.fn().mockReturnValue(1),
    } as never);

    await limitedManager.startSession('owner:acc1', 'bad-token', baseConfig);
    const socket = sockets[0]!;
    socket.emit('close', 4004, Buffer.from('Authentication failed'));

    const status = limitedManager.getStatus('owner:acc1');
    expect(status.state).toBe('error');
    expect(status.lastError).toContain('rejected');

    // Slot was freed immediately so another account can start.
    const nextStatus = await limitedManager.startSession('owner:acc2', 'good-token', baseConfig);
    expect(nextStatus.state).toBe('connecting');
    limitedManager.onModuleDestroy();
  });

  it('sanitizes socket open errors and frees the session slot', async () => {
    vi.mocked(gatewayClient.openGatewaySocket).mockImplementationOnce(() => {
      throw new Error('internal secret host failure');
    });

    const status = await manager.startSession('owner:acc1', 'token-1', baseConfig);
    expect(status.state).toBe('error');
    expect(status.lastError).toBe('Failed to open Discord Gateway connection.');
    expect(manager.isSessionActive('owner:acc1')).toBe(false);
  });

  it('reserves session slots before async asset resolution to enforce the concurrency cap', async () => {
    let releaseAssets!: () => void;
    vi.mocked(gatewayClient.resolveExternalAssets).mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          releaseAssets = () => resolve({});
        }),
    );

    const limitedManager = new CustomRpcGatewayManager(gatewayClient, {
      get: vi.fn().mockReturnValue(1),
    } as never);

    const firstStart = limitedManager.startSession('owner:acc1', 'token-1', baseConfig);
    await expect(
      limitedManager.startSession('owner:acc2', 'token-2', baseConfig),
    ).rejects.toBeInstanceOf(ServiceUnavailableException);

    releaseAssets();
    await firstStart;
    limitedManager.onModuleDestroy();
  });

  it('does not resurrect a session stopped while external assets are resolving', async () => {
    let releaseAssets!: () => void;
    vi.mocked(gatewayClient.resolveExternalAssets).mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          releaseAssets = () => resolve({});
        }),
    );

    const startPromise = manager.startSession('owner:acc1', 'token-1', baseConfig);
    manager.stopSession('owner:acc1');
    releaseAssets();

    const status = await startPromise;
    expect(status.state).toBe('disconnected');
    expect(sockets).toHaveLength(0);
  });

  it('reconnects with backoff on OP 7 / OP 9, resets sequence on OP 9, and stops after max retries', async () => {
    await manager.startSession('owner:acc1', 'token-1', baseConfig);
    let socket = sockets[0]!;
    socket.emit('message', JSON.stringify({ op: 0, t: 'READY', s: 42, d: {} }));

    // OP 9 should not reconnect synchronously and should reset sequence.
    socket.emit('message', JSON.stringify({ op: 9, d: false }));
    expect(sockets).toHaveLength(1);
    expect(manager.getStatus('owner:acc1').state).toBe('connecting');

    vi.advanceTimersByTime(1_600);
    expect(sockets).toHaveLength(2);
    socket = sockets[1]!;
    socket.emit('message', JSON.stringify({ op: 10, d: { heartbeat_interval: 10_000 } }));
    vi.advanceTimersByTime(10_000);
    expect(socket.sentPayloads.some((p) => p.op === 1 && p.d === null)).toBe(true);

    // Exhaust remaining reconnect attempts.
    for (let i = 0; i < 4; i += 1) {
      socket.emit('message', JSON.stringify({ op: 7 }));
      vi.advanceTimersByTime(31_000);
      socket = sockets[sockets.length - 1]!;
    }
    socket.emit('message', JSON.stringify({ op: 7 }));
    expect(manager.getStatus('owner:acc1').state).toBe('error');
    expect(manager.isSessionActive('owner:acc1')).toBe(false);
  });

  it('reconnects zombie sockets when HEARTBEAT_ACK is missing', async () => {
    await manager.startSession('owner:acc1', 'token-1', baseConfig);
    const socket = sockets[0]!;
    socket.emit('message', JSON.stringify({ op: 10, d: { heartbeat_interval: 10_000 } }));

    // First tick sends heartbeat, second tick notices missing ACK.
    vi.advanceTimersByTime(10_000);
    vi.advanceTimersByTime(10_000);
    expect(socket.close).toHaveBeenCalled();
    expect(manager.getStatus('owner:acc1').state).toBe('connecting');
    vi.advanceTimersByTime(1_600);
    expect(sockets).toHaveLength(2);
  });

  it('omits unresolved external image URLs instead of sending raw URLs to Discord', async () => {
    vi.mocked(gatewayClient.resolveExternalAssets).mockResolvedValueOnce({});
    await manager.startSession('owner:acc1', 'token-1', baseConfig);
    const socket = sockets[0]!;
    socket.emit('message', JSON.stringify({ op: 10, d: { heartbeat_interval: 10_000 } }));

    expect(JSON.stringify(socket.sentPayloads[0])).not.toContain('https://example.com/cover.png');
  });

  it('ignores malformed Gateway JSON payloads', async () => {
    await manager.startSession('owner:acc1', 'token-1', baseConfig);
    const socket = sockets[0]!;
    expect(() => socket.emit('message', JSON.stringify({ notOp: true }))).not.toThrow();
    expect(() => socket.emit('message', 'null')).not.toThrow();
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
