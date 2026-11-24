import { constants, createHash, createPublicKey, publicEncrypt, type KeyObject } from 'node:crypto';
import { EventEmitter } from 'node:events';
import { NotFoundException, ServiceUnavailableException } from '@nestjs/common';
import type { ConfigService } from '@nestjs/config';
import type { AddConnectedAccountResponse } from '@discord-utils/shared';
import { Types } from 'mongoose';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { AppEnv } from '../../../src/config/env.validation';
import type { AccountsService } from '../../../src/modules/accounts/accounts.service';
import {
  DISCORD_REMOTE_AUTH_BASE_URL,
  WS_READY_STATE_OPEN,
  type DiscordRemoteAuthClient,
  type RemoteAuthSocket,
} from '../../../src/modules/remote-auth/discord-remote-auth.client';
import { RemoteAuthService } from '../../../src/modules/remote-auth/remote-auth.service';

class MockRemoteAuthSocket extends EventEmitter implements RemoteAuthSocket {
  readyState: number = WS_READY_STATE_OPEN;
  sentPayloads: Array<Record<string, unknown>> = [];
  closed = false;
  terminated = false;

  send(data: string): void {
    this.sentPayloads.push(JSON.parse(data) as Record<string, unknown>);
    this.emit('client_send', JSON.parse(data));
  }

  close(code = 1000): void {
    if (this.closed) {
      return;
    }
    this.closed = true;
    this.readyState = 3;
    this.emit('close', code, Buffer.alloc(0));
  }

  terminate(): void {
    this.terminated = true;
    this.readyState = 3;
    this.emit('close', 1006, Buffer.alloc(0));
  }

  emitServerMessage(payload: Record<string, unknown>): void {
    this.emit('message', Buffer.from(JSON.stringify(payload), 'utf8'));
  }
}

function encryptForClient(publicKey: KeyObject, text: string): string {
  return publicEncrypt(
    {
      key: publicKey,
      padding: constants.RSA_PKCS1_OAEP_PADDING,
      oaepHash: 'sha256',
    },
    Buffer.from(text, 'utf8'),
  ).toString('base64');
}

function wireAutoHandshake(socket: MockRemoteAuthSocket): {
  getClientPublicKey: () => KeyObject;
  getFingerprint: () => string;
} {
  let clientPublicKey: KeyObject | null = null;
  let fingerprint = '';
  const noncePlaintext = 'test-discord-nonce-payload';
  const expectedProof = createHash('sha256')
    .update(Buffer.from(noncePlaintext, 'utf8'))
    .digest('base64url');

  socket.on('client_send', (msg: Record<string, unknown>) => {
    if (msg.op === 'init' && typeof msg.encoded_public_key === 'string') {
      const der = Buffer.from(msg.encoded_public_key, 'base64');
      fingerprint = createHash('sha256').update(der).digest('base64url');
      clientPublicKey = createPublicKey({ key: der, format: 'der', type: 'spki' });
      socket.emitServerMessage({
        op: 'nonce_proof',
        encrypted_nonce: encryptForClient(clientPublicKey, noncePlaintext),
      });
    } else if (msg.op === 'nonce_proof') {
      expect(msg.proof).toBe(expectedProof);
      socket.emitServerMessage({
        op: 'pending_remote_init',
        fingerprint,
      });
    }
  });

  queueMicrotask(() => {
    socket.emit('open');
    socket.emitServerMessage({
      op: 'hello',
      timeout_ms: 120_000,
      heartbeat_interval: 41_250,
    });
  });

  return {
    getClientPublicKey: () => {
      if (!clientPublicKey) {
        throw new Error('Client public key was not received yet');
      }
      return clientPublicKey;
    },
    getFingerprint: () => fingerprint,
  };
}

function createFakeAccountResult(): AddConnectedAccountResponse {
  const account = {
    id: new Types.ObjectId().toString(),
    discordId: '175928847299117063',
    username: 'qr_user',
    globalName: 'QR User',
    displayName: 'QR User',
    avatar: 'avatarhash',
    avatarUrl: 'https://cdn.discordapp.com/avatars/175928847299117063/avatarhash.png?size=128',
    banner: null,
    accentColor: null,
    isActive: true,
    addedAt: '2026-11-24T19:50:00.000Z',
    lastUsedAt: '2026-11-24T19:50:00.000Z',
  };
  return {
    account,
    accounts: [account],
    activeAccountId: account.id,
  };
}

function createConfigStub(overrides: { maxSessions?: number; idleAbortMs?: number } = {}) {
  const map: Record<string, unknown> = {
    REMOTE_AUTH_MAX_CONCURRENT_SESSIONS: overrides.maxSessions ?? 50,
    REMOTE_AUTH_IDLE_ABORT_MS: overrides.idleAbortMs ?? 15_000,
    LOG_MODE: 'normal',
  };
  return {
    get: (key: string) => map[key],
  } as unknown as ConfigService<AppEnv, true>;
}

describe('RemoteAuthService', () => {
  const servicesToDestroy: RemoteAuthService[] = [];

  afterEach(() => {
    while (servicesToDestroy.length > 0) {
      servicesToDestroy.pop()?.onModuleDestroy();
    }
  });

  it('completes the full Remote Auth v2 flow, saves the encrypted account, and never returns raw tokens', async () => {
    const ownerUserId = new Types.ObjectId();
    const socket = new MockRemoteAuthSocket();
    const handshake = wireAutoHandshake(socket);
    const fakeResult = createFakeAccountResult();

    const remoteAuthClient = {
      openGatewaySocket: vi.fn().mockReturnValue(socket),
      exchangeTicketForEncryptedToken: vi.fn().mockImplementation(async (ticket: string) => {
        expect(ticket).toBe('approved-remote-ticket');
        return encryptForClient(
          handshake.getClientPublicKey(),
          'decrypted.discord.user.token.value.999999',
        );
      }),
    } as unknown as DiscordRemoteAuthClient;

    const accountsService = {
      addAccount: vi.fn().mockResolvedValue(fakeResult),
    } as unknown as AccountsService;

    const service = new RemoteAuthService(remoteAuthClient, accountsService, createConfigStub());
    servicesToDestroy.push(service);

    const started = await service.startAccountSession(ownerUserId);
    expect(started.status).toBe('ready');
    expect(started.qrUrl).toBe(`${DISCORD_REMOTE_AUTH_BASE_URL}${handshake.getFingerprint()}`);
    expect(started.expiresAt).toBeTruthy();

    // Simulate mobile scan (pending_ticket)
    socket.emitServerMessage({
      op: 'pending_ticket',
      encrypted_user_payload: encryptForClient(
        handshake.getClientPublicKey(),
        '175928847299117063:0:avatarhash:qr_user',
      ),
    });

    await vi.waitFor(() => {
      const scanned = service.getAccountSessionStatus(started.sessionId, ownerUserId);
      expect(scanned.status).toBe('scanned');
      expect(scanned.scannedUser?.username).toBe('qr_user');
      expect(scanned.scannedUser?.discordId).toBe('175928847299117063');
    });

    // Simulate mobile confirmation (pending_login)
    socket.emitServerMessage({
      op: 'pending_login',
      ticket: 'approved-remote-ticket',
    });

    await vi.waitFor(() => {
      const done = service.getAccountSessionStatus(started.sessionId, ownerUserId);
      expect(done.status).toBe('completed');
      expect(done.accountResult?.activeAccountId).toBe(fakeResult.activeAccountId);
      expect(JSON.stringify(done)).not.toContain('decrypted.discord.user.token');
    });

    expect(accountsService.addAccount).toHaveBeenCalledWith(
      ownerUserId,
      'decrypted.discord.user.token.value.999999',
    );
    expect(socket.closed).toBe(true);
  });

  it('handles mobile cancellation and closes the WebSocket cleanly', async () => {
    const ownerUserId = new Types.ObjectId();
    const socket = new MockRemoteAuthSocket();
    wireAutoHandshake(socket);

    const remoteAuthClient = {
      openGatewaySocket: vi.fn().mockReturnValue(socket),
      exchangeTicketForEncryptedToken: vi.fn(),
    } as unknown as DiscordRemoteAuthClient;

    const service = new RemoteAuthService(
      remoteAuthClient,
      {} as AccountsService,
      createConfigStub(),
    );
    servicesToDestroy.push(service);

    const started = await service.startAccountSession(ownerUserId);
    socket.emitServerMessage({ op: 'cancel' });

    await vi.waitFor(() => {
      const status = service.getAccountSessionStatus(started.sessionId, ownerUserId);
      expect(status.status).toBe('cancelled');
      expect(status.errorCode).toBe('cancelled');
    });
    expect(socket.closed).toBe(true);
  });

  it('enforces owner isolation, per-user replacement, global concurrency cap, and idle reaping', async () => {
    const userA = new Types.ObjectId();
    const userB = new Types.ObjectId();
    const socket1 = new MockRemoteAuthSocket();
    const socket2 = new MockRemoteAuthSocket();

    let callIndex = 0;
    const remoteAuthClient = {
      openGatewaySocket: vi.fn().mockImplementation(() => {
        callIndex++;
        const nextSocket = callIndex === 1 ? socket1 : socket2;
        wireAutoHandshake(nextSocket);
        return nextSocket;
      }),
      exchangeTicketForEncryptedToken: vi.fn(),
    } as unknown as DiscordRemoteAuthClient;

    const service = new RemoteAuthService(
      remoteAuthClient,
      {} as AccountsService,
      createConfigStub({ maxSessions: 1, idleAbortMs: 10_000 }),
    );
    servicesToDestroy.push(service);

    const session1 = await service.startAccountSession(userA);

    // Another user cannot read userA's session
    expect(() => service.getAccountSessionStatus(session1.sessionId, userB)).toThrow(
      NotFoundException,
    );

    // Global cap of 1 blocks userB while userA's session is active
    await expect(service.startAccountSession(userB)).rejects.toThrow(ServiceUnavailableException);

    // Starting a new session for userA automatically closes & replaces socket1
    const session2 = await service.startAccountSession(userA);
    expect(socket1.closed).toBe(true);
    expect(session2.sessionId).not.toBe(session1.sessionId);

    // Idle reaper cleans up abandoned session2 after idleAbortMs
    service.reapStaleSessions(Date.now() + 20_000);
    expect(socket2.closed).toBe(true);
    expect(() => service.getAccountSessionStatus(session2.sessionId, userA)).toThrow(
      NotFoundException,
    );
  });

  it('coalesces concurrent connecting requests (StrictMode double-mount) and survives first-caller abort', async () => {
    const ownerUserId = new Types.ObjectId();
    const socket = new MockRemoteAuthSocket();
    let releaseHello = () => {};
    const handshakeGate = new Promise<void>((resolve) => {
      releaseHello = resolve;
    });

    const remoteAuthClient = {
      openGatewaySocket: vi.fn().mockImplementation(() => {
        void handshakeGate.then(() => {
          wireAutoHandshake(socket);
        });
        return socket;
      }),
      exchangeTicketForEncryptedToken: vi.fn(),
    } as unknown as DiscordRemoteAuthClient;

    const service = new RemoteAuthService(
      remoteAuthClient,
      {} as AccountsService,
      createConfigStub(),
    );
    servicesToDestroy.push(service);

    const firstAbort = new AbortController();
    const secondAbort = new AbortController();

    const firstPromise = service.startAccountSession(ownerUserId, firstAbort.signal);
    const secondPromise = service.startAccountSession(ownerUserId, secondAbort.signal);

    // Only one upstream Discord WebSocket should have been opened.
    expect(remoteAuthClient.openGatewaySocket).toHaveBeenCalledTimes(1);

    // First caller aborts (simulating React StrictMode unmount) while second stays live.
    firstAbort.abort();
    await expect(firstPromise).rejects.toThrow(ServiceUnavailableException);
    expect(socket.closed).toBe(false);

    // Handshake finishes and resolves cleanly for the live second caller.
    releaseHello();
    const ready = await secondPromise;
    expect(ready.status).toBe('ready');
    expect(ready.qrUrl).toMatch(/^https:\/\/discord\.com\/ra\//);
  });

  it('closes the upstream WebSocket immediately when all callers abort during handshake', async () => {
    const ownerUserId = new Types.ObjectId();
    const socket = new MockRemoteAuthSocket();

    const remoteAuthClient = {
      openGatewaySocket: vi.fn().mockReturnValue(socket),
      exchangeTicketForEncryptedToken: vi.fn(),
    } as unknown as DiscordRemoteAuthClient;

    const service = new RemoteAuthService(
      remoteAuthClient,
      {} as AccountsService,
      createConfigStub(),
    );
    servicesToDestroy.push(service);

    const abortController = new AbortController();
    const startPromise = service.startAccountSession(ownerUserId, abortController.signal);
    abortController.abort();

    await expect(startPromise).rejects.toThrow(ServiceUnavailableException);
    expect(socket.closed).toBe(true);
  });
});
