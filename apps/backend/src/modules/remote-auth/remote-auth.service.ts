import { randomBytes } from 'node:crypto';
import {
  Inject,
  Injectable,
  Logger,
  NotFoundException,
  OnModuleDestroy,
  Optional,
  ServiceUnavailableException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type {
  AddConnectedAccountResponse,
  CancelRemoteAuthResponse,
  RemoteAuthErrorCode,
  RemoteAuthScannedUser,
  RemoteAuthSessionResponse,
  RemoteAuthStatus,
} from '@discord-utils/shared';
import type { Types } from 'mongoose';
import type { RawData } from 'ws';
import { z } from 'zod';
import { isDevLogMode } from '../../common/logging/log-utils';
import type { AppEnv } from '../../config/env.validation';
import { AccountsService } from '../accounts/accounts.service';
import {
  DISCORD_REMOTE_AUTH_BASE_URL,
  DiscordRemoteAuthClient,
  RemoteAuthProtocolError,
  WS_READY_STATE_OPEN,
  type RemoteAuthSocket,
} from './discord-remote-auth.client';
import {
  computeNonceProof,
  decryptRemoteAuthPayload,
  generateRemoteAuthKeyPair,
  parseDecryptedUserPayload,
} from './remote-auth.crypto';

const DEFAULT_MAX_CONCURRENT_SESSIONS = 50;
const DEFAULT_IDLE_ABORT_MS = 15_000;
const HANDSHAKE_WAIT_TIMEOUT_MS = 8_000;
const MAX_SESSION_TTL_MS = 150_000;
const MIN_HEARTBEAT_INTERVAL_MS = 5_000;
const TERMINAL_RETENTION_MS = 30_000;
const REAPER_INTERVAL_MS = 5_000;
const DISCORD_CLOSE_CODE_TIMEOUT = 4003;

const GatewayMessageSchema = z.discriminatedUnion('op', [
  z.object({
    op: z.literal('hello'),
    timeout_ms: z.number().int().positive(),
    heartbeat_interval: z.number().int().positive(),
  }),
  z.object({
    op: z.literal('nonce_proof'),
    encrypted_nonce: z.string().min(1),
  }),
  z.object({
    op: z.literal('pending_remote_init'),
    fingerprint: z.string().min(1),
  }),
  z.object({
    op: z.literal('heartbeat_ack'),
  }),
  z.object({
    op: z.literal('pending_ticket'),
    encrypted_user_payload: z.string().min(1),
  }),
  z.object({
    op: z.literal('pending_login'),
    ticket: z.string().min(1),
  }),
  z.object({
    op: z.literal('cancel'),
  }),
]);

type GatewayMessage = z.infer<typeof GatewayMessageSchema>;

interface InternalRemoteAuthSession {
  sessionId: string;
  ownerUserId: Types.ObjectId;
  status: RemoteAuthStatus;
  qrUrl: string | null;
  expiresAt: Date | null;
  scannedUser: RemoteAuthScannedUser | null;
  errorCode: RemoteAuthErrorCode | null;
  errorMessage: string | null;
  accountResult: AddConnectedAccountResponse | null;
  ws: RemoteAuthSocket | null;
  privateKeyPem: string | null;
  expectedFingerprint: string | null;
  heartbeatIntervalMs: number | null;
  heartbeatTimer: NodeJS.Timeout | null;
  expiryTimer: NodeJS.Timeout | null;
  lastPolledAt: number;
  terminalAt: number | null;
  cancelledByUser: boolean;
  readySettled: boolean;
  startupWaiters: number;
  readyPromise: Promise<RemoteAuthSessionResponse> | null;
  resolveReady: ((response: RemoteAuthSessionResponse) => void) | null;
  rejectReady: ((error: Error) => void) | null;
}

function isTerminalStatus(status: RemoteAuthStatus): boolean {
  return (
    status === 'completed' || status === 'cancelled' || status === 'expired' || status === 'failed'
  );
}

function rawDataToUtf8(data: RawData): string {
  if (typeof data === 'string') {
    return data;
  }
  if (Buffer.isBuffer(data)) {
    return data.toString('utf8');
  }
  if (Array.isArray(data)) {
    return Buffer.concat(data).toString('utf8');
  }
  return Buffer.from(data).toString('utf8');
}

/**
 * Manages ephemeral, low-RAM Discord Remote Auth v2 QR login sessions.
 *
 * Each active session holds a single WebSocket and an in-memory RSA-2048 keypair
 * (~0.5-1.5 MB). Decrypted tokens never leave the backend and are immediately
 * verified and encrypted at rest through `AccountsService.addAccount`.
 */
@Injectable()
export class RemoteAuthService implements OnModuleDestroy {
  private readonly logger = new Logger(RemoteAuthService.name);
  private readonly sessions = new Map<string, InternalRemoteAuthSession>();
  private readonly maxConcurrentSessions: number;
  private readonly idleAbortMs: number;
  private readonly isDevLogging: boolean;
  private readonly reaperTimer: NodeJS.Timeout;

  constructor(
    private readonly remoteAuthClient: DiscordRemoteAuthClient,
    private readonly accountsService: AccountsService,
    @Optional() @Inject(ConfigService) config?: ConfigService<AppEnv, true>,
  ) {
    this.maxConcurrentSessions =
      config?.get('REMOTE_AUTH_MAX_CONCURRENT_SESSIONS', { infer: true }) ??
      DEFAULT_MAX_CONCURRENT_SESSIONS;
    this.idleAbortMs =
      config?.get('REMOTE_AUTH_IDLE_ABORT_MS', { infer: true }) ?? DEFAULT_IDLE_ABORT_MS;
    this.isDevLogging = isDevLogMode(config);

    this.reaperTimer = setInterval(() => {
      this.reapStaleSessions();
    }, REAPER_INTERVAL_MS);
    this.reaperTimer.unref();
  }

  onModuleDestroy(): void {
    clearInterval(this.reaperTimer);
    for (const session of this.sessions.values()) {
      this.destroySession(session, true);
    }
    this.sessions.clear();
  }

  /**
   * Starts a new QR-code Remote Auth session for the authenticated user,
   * coalescing concurrent in-flight handshakes for the same user (for example
   * React StrictMode double-mounts or double-clicks), replacing any already-ready
   * session owned by that user, and resolving once Discord returns
   * `pending_remote_init` with the scannable QR URL.
   */
  async startAccountSession(
    ownerUserId: Types.ObjectId,
    signal?: AbortSignal,
  ): Promise<RemoteAuthSessionResponse> {
    if (signal?.aborted) {
      throw new ServiceUnavailableException('QR login request was cancelled before it started.');
    }

    this.reapStaleSessions();

    const connectingSession = this.findConnectingSessionForOwner(ownerUserId);
    if (connectingSession) {
      return this.awaitSessionReady(connectingSession, signal);
    }

    this.cancelExistingSessionsForOwner(ownerUserId);

    if (this.countActiveSessions() >= this.maxConcurrentSessions) {
      throw new ServiceUnavailableException(
        'Too many active QR login sessions right now. Wait a moment and try again.',
      );
    }

    const sessionId = randomBytes(24).toString('base64url');
    const now = Date.now();

    const session: InternalRemoteAuthSession = {
      sessionId,
      ownerUserId,
      status: 'connecting',
      qrUrl: null,
      expiresAt: null,
      scannedUser: null,
      errorCode: null,
      errorMessage: null,
      accountResult: null,
      ws: null,
      privateKeyPem: null,
      expectedFingerprint: null,
      heartbeatIntervalMs: null,
      heartbeatTimer: null,
      expiryTimer: null,
      lastPolledAt: now,
      terminalAt: null,
      cancelledByUser: false,
      readySettled: false,
      startupWaiters: 0,
      readyPromise: null,
      resolveReady: null,
      rejectReady: null,
    };

    this.sessions.set(sessionId, session);

    const readyPromise = new Promise<RemoteAuthSessionResponse>((resolve, reject) => {
      const handshakeTimer = setTimeout(() => {
        if (session.readySettled) {
          return;
        }
        this.failSession(
          session,
          'gateway_unreachable',
          'Discord Remote Auth took too long to generate a QR code. Try again.',
        );
        this.sessions.delete(sessionId);
        reject(
          new ServiceUnavailableException(
            'Discord Remote Auth took too long to generate a QR code. Try again.',
          ),
        );
      }, HANDSHAKE_WAIT_TIMEOUT_MS);
      handshakeTimer.unref();

      session.resolveReady = (response) => {
        if (session.readySettled) {
          return;
        }
        session.readySettled = true;
        clearTimeout(handshakeTimer);
        session.readyPromise = null;
        session.resolveReady = null;
        session.rejectReady = null;
        resolve(response);
      };

      session.rejectReady = (error) => {
        if (session.readySettled) {
          return;
        }
        session.readySettled = true;
        clearTimeout(handshakeTimer);
        session.readyPromise = null;
        session.resolveReady = null;
        session.rejectReady = null;
        this.sessions.delete(sessionId);
        reject(error);
      };

      let socket: RemoteAuthSocket;
      try {
        socket = this.remoteAuthClient.openGatewaySocket();
      } catch {
        this.failSession(
          session,
          'gateway_unreachable',
          'Could not connect to Discord Remote Auth. Try again.',
        );
        session.rejectReady(
          new ServiceUnavailableException('Could not connect to Discord Remote Auth. Try again.'),
        );
        return;
      }

      session.ws = socket;
      this.attachSocketListeners(session, socket);
    });

    // Prevent unhandled rejection warnings if all callers abort before settlement.
    readyPromise.catch(() => {});
    session.readyPromise = readyPromise;

    return this.awaitSessionReady(session, signal);
  }

  private findConnectingSessionForOwner(
    ownerUserId: Types.ObjectId,
  ): InternalRemoteAuthSession | null {
    for (const session of this.sessions.values()) {
      if (
        session.ownerUserId.equals(ownerUserId) &&
        session.status === 'connecting' &&
        !session.readySettled &&
        session.readyPromise !== null
      ) {
        return session;
      }
    }
    return null;
  }

  private awaitSessionReady(
    session: InternalRemoteAuthSession,
    signal?: AbortSignal,
  ): Promise<RemoteAuthSessionResponse> {
    const readyPromise = session.readyPromise;
    if (!readyPromise) {
      return Promise.resolve(this.toPublicResponse(session));
    }

    session.startupWaiters++;

    if (!signal) {
      return readyPromise.finally(() => {
        session.startupWaiters = Math.max(0, session.startupWaiters - 1);
      });
    }

    return new Promise<RemoteAuthSessionResponse>((resolve, reject) => {
      let settled = false;

      const onAbort = () => {
        if (settled) {
          return;
        }
        settled = true;
        signal.removeEventListener('abort', onAbort);
        session.startupWaiters = Math.max(0, session.startupWaiters - 1);

        if (
          session.startupWaiters === 0 &&
          session.status === 'connecting' &&
          !session.readySettled
        ) {
          session.cancelledByUser = true;
          this.destroySession(session, true);
          this.sessions.delete(session.sessionId);
        }

        reject(
          new ServiceUnavailableException('QR login request was cancelled before it finished.'),
        );
      };

      if (signal.aborted) {
        onAbort();
        return;
      }

      signal.addEventListener('abort', onAbort, { once: true });

      readyPromise.then(
        (response) => {
          if (settled) {
            return;
          }
          settled = true;
          signal.removeEventListener('abort', onAbort);
          session.startupWaiters = Math.max(0, session.startupWaiters - 1);
          resolve(response);
        },
        (error: unknown) => {
          if (settled) {
            return;
          }
          settled = true;
          signal.removeEventListener('abort', onAbort);
          session.startupWaiters = Math.max(0, session.startupWaiters - 1);
          reject(error instanceof Error ? error : new Error('QR login failed.'));
        },
      );
    });
  }

  getAccountSessionStatus(
    sessionId: string,
    ownerUserId: Types.ObjectId,
  ): RemoteAuthSessionResponse {
    const session = this.requireOwnedSession(sessionId, ownerUserId);
    session.lastPolledAt = Date.now();
    return this.toPublicResponse(session);
  }

  cancelAccountSession(sessionId: string, ownerUserId: Types.ObjectId): CancelRemoteAuthResponse {
    const session = this.sessions.get(sessionId);
    if (session && session.ownerUserId.equals(ownerUserId)) {
      session.cancelledByUser = true;
      this.destroySession(session, true);
      this.sessions.delete(sessionId);
    }

    return { cancelled: true };
  }

  /** Exposed for deterministic tests to trigger the stale-session reaper synchronously. */
  reapStaleSessions(nowMs: number = Date.now()): void {
    for (const [sessionId, session] of this.sessions.entries()) {
      if (isTerminalStatus(session.status)) {
        if (session.terminalAt !== null && nowMs - session.terminalAt >= TERMINAL_RETENTION_MS) {
          this.destroySession(session, false);
          this.sessions.delete(sessionId);
        }
        continue;
      }

      if (session.status !== 'exchanging' && nowMs - session.lastPolledAt >= this.idleAbortMs) {
        if (this.isDevLogging) {
          this.logger.debug(`Aborted idle remote-auth session ${sessionId}`);
        }
        session.cancelledByUser = true;
        this.destroySession(session, true);
        this.sessions.delete(sessionId);
      }
    }
  }

  private attachSocketListeners(
    session: InternalRemoteAuthSession,
    socket: RemoteAuthSocket,
  ): void {
    socket.on('open', () => {
      if (this.isDevLogging) {
        this.logger.debug(`Remote-auth WS opened (${session.sessionId})`);
      }
    });

    socket.on('message', (raw: RawData) => {
      if (session.ws !== socket || isTerminalStatus(session.status)) {
        return;
      }
      void this.handleGatewayMessage(session, socket, raw);
    });

    socket.on('error', (error: Error) => {
      if (session.ws !== socket || isTerminalStatus(session.status)) {
        return;
      }
      if (this.isDevLogging) {
        this.logger.warn(`Remote-auth WS error (${session.sessionId}): ${error.message}`);
      }
      this.failSession(
        session,
        'gateway_unreachable',
        'Could not maintain a connection to Discord Remote Auth. Generate a new QR code to try again.',
      );
      session.rejectReady?.(
        new ServiceUnavailableException(
          'Could not connect to Discord Remote Auth. Please try again.',
        ),
      );
    });

    socket.on('close', (code: number) => {
      if (session.ws !== socket) {
        return;
      }
      session.ws = null;
      this.clearTimers(session);

      if (isTerminalStatus(session.status) || session.status === 'exchanging') {
        return;
      }

      if (session.status === 'connecting') {
        this.failSession(
          session,
          'gateway_unreachable',
          'Discord closed the QR login connection before it could initialize. Try again.',
        );
        session.rejectReady?.(
          new ServiceUnavailableException(
            'Discord closed the QR login connection before it could initialize. Try again.',
          ),
        );
        return;
      }

      const isExpired =
        code === DISCORD_CLOSE_CODE_TIMEOUT ||
        (session.expiresAt !== null && Date.now() >= session.expiresAt.getTime());

      if (isExpired) {
        this.expireSession(session);
      } else {
        this.failSession(
          session,
          'gateway_unreachable',
          'Lost connection to Discord Remote Auth. Generate a new QR code to try again.',
        );
      }
    });
  }

  private async handleGatewayMessage(
    session: InternalRemoteAuthSession,
    socket: RemoteAuthSocket,
    raw: RawData,
  ): Promise<void> {
    let parsedJson: unknown;
    try {
      parsedJson = JSON.parse(rawDataToUtf8(raw));
    } catch {
      return;
    }

    const parsed = GatewayMessageSchema.safeParse(parsedJson);
    if (!parsed.success) {
      return;
    }

    const message: GatewayMessage = parsed.data;
    switch (message.op) {
      case 'hello':
        await this.onHello(session, socket, message.timeout_ms, message.heartbeat_interval);
        break;
      case 'nonce_proof':
        this.onNonceProof(session, socket, message.encrypted_nonce);
        break;
      case 'pending_remote_init':
        this.onPendingRemoteInit(session, message.fingerprint);
        break;
      case 'heartbeat_ack':
        this.scheduleNextHeartbeat(session, socket);
        break;
      case 'pending_ticket':
        this.onPendingTicket(session, message.encrypted_user_payload);
        break;
      case 'pending_login':
        await this.onPendingLogin(session, message.ticket);
        break;
      case 'cancel':
        this.markTerminal(
          session,
          'cancelled',
          'cancelled',
          'Login was cancelled in your Discord app. Generate a new QR code to try again.',
        );
        break;
    }
  }

  private async onHello(
    session: InternalRemoteAuthSession,
    socket: RemoteAuthSocket,
    timeoutMs: number,
    heartbeatIntervalMs: number,
  ): Promise<void> {
    const cappedTtlMs = Math.min(timeoutMs, MAX_SESSION_TTL_MS);
    session.expiresAt = new Date(Date.now() + cappedTtlMs);
    session.heartbeatIntervalMs = Math.max(heartbeatIntervalMs, MIN_HEARTBEAT_INTERVAL_MS);

    session.expiryTimer = setTimeout(() => {
      if (!isTerminalStatus(session.status) && session.status !== 'exchanging') {
        this.expireSession(session);
      }
    }, cappedTtlMs);
    session.expiryTimer.unref();

    let keyPair: Awaited<ReturnType<typeof generateRemoteAuthKeyPair>>;
    try {
      keyPair = await generateRemoteAuthKeyPair();
    } catch {
      this.failSession(
        session,
        'handshake_failed',
        'Could not initialize encryption keys for QR login. Try again.',
      );
      session.rejectReady?.(
        new ServiceUnavailableException('Could not initialize encryption keys for QR login.'),
      );
      return;
    }

    if (session.cancelledByUser || session.ws !== socket || isTerminalStatus(session.status)) {
      return;
    }

    session.privateKeyPem = keyPair.privateKeyPem;
    session.expectedFingerprint = keyPair.expectedFingerprint;

    this.scheduleNextHeartbeat(session, socket);
    this.sendGatewayPayload(socket, {
      op: 'init',
      encoded_public_key: keyPair.encodedPublicKey,
    });
  }

  private onNonceProof(
    session: InternalRemoteAuthSession,
    socket: RemoteAuthSocket,
    encryptedNonce: string,
  ): void {
    if (!session.privateKeyPem) {
      this.failHandshake(session, 'Missing ephemeral private key during QR login handshake.');
      return;
    }

    try {
      const decryptedNonce = decryptRemoteAuthPayload(session.privateKeyPem, encryptedNonce);
      const proof = computeNonceProof(decryptedNonce);
      this.sendGatewayPayload(socket, { op: 'nonce_proof', proof });
    } catch {
      this.failHandshake(session, 'Could not verify Discord Remote Auth handshake. Try again.');
    }
  }

  private onPendingRemoteInit(session: InternalRemoteAuthSession, fingerprint: string): void {
    if (!session.expectedFingerprint || fingerprint !== session.expectedFingerprint) {
      this.failHandshake(
        session,
        'Discord returned an unexpected QR fingerprint. Please try again.',
      );
      return;
    }

    session.qrUrl = `${DISCORD_REMOTE_AUTH_BASE_URL}${fingerprint}`;
    session.status = 'ready';
    session.lastPolledAt = Date.now();
    session.resolveReady?.(this.toPublicResponse(session));
  }

  private onPendingTicket(session: InternalRemoteAuthSession, encryptedUserPayload: string): void {
    if (!session.privateKeyPem) {
      return;
    }

    try {
      const decrypted = decryptRemoteAuthPayload(
        session.privateKeyPem,
        encryptedUserPayload,
      ).toString('utf8');
      session.scannedUser = parseDecryptedUserPayload(decrypted);
      session.status = 'scanned';
    } catch {
      // Even if preview parsing fails, keep waiting for pending_login or cancel.
      session.status = 'scanned';
    }
  }

  private async onPendingLogin(session: InternalRemoteAuthSession, ticket: string): Promise<void> {
    const privateKeyPem = session.privateKeyPem;
    session.status = 'exchanging';
    this.closeSocketAndTimers(session);

    if (!privateKeyPem) {
      this.failSession(
        session,
        'ticket_exchange_failed',
        'QR login session key was cleared before completion. Generate a new QR code and try again.',
      );
      return;
    }

    let decryptedToken: string | null = null;
    try {
      const encryptedToken = await this.remoteAuthClient.exchangeTicketForEncryptedToken(ticket);
      if (session.cancelledByUser) {
        return;
      }

      decryptedToken = decryptRemoteAuthPayload(privateKeyPem, encryptedToken)
        .toString('utf8')
        .trim();
    } catch (error: unknown) {
      if (session.cancelledByUser) {
        return;
      }
      if (error instanceof RemoteAuthProtocolError) {
        this.failSession(session, error.errorCode, error.message);
      } else {
        this.failSession(
          session,
          'ticket_exchange_failed',
          'Could not decrypt the login response from Discord. Generate a new QR code and try again.',
        );
      }
      return;
    } finally {
      session.privateKeyPem = null;
    }

    if (!decryptedToken) {
      this.failSession(
        session,
        'ticket_exchange_failed',
        'Discord returned an empty account token. Generate a new QR code and try again.',
      );
      return;
    }

    try {
      const accountResult = await this.accountsService.addAccount(
        session.ownerUserId,
        decryptedToken,
      );
      if (session.cancelledByUser) {
        return;
      }

      session.accountResult = accountResult;
      session.qrUrl = null;
      session.expiresAt = null;
      session.errorCode = null;
      session.errorMessage = null;
      session.status = 'completed';
      session.terminalAt = Date.now();
    } catch (error: unknown) {
      if (session.cancelledByUser) {
        return;
      }
      const message =
        error instanceof Error && error.message.trim().length > 0
          ? error.message
          : 'Could not verify the Discord account after QR approval. Try again.';
      this.failSession(session, 'ticket_exchange_failed', message);
    }
  }

  private scheduleNextHeartbeat(
    session: InternalRemoteAuthSession,
    socket: RemoteAuthSocket,
  ): void {
    if (session.heartbeatTimer) {
      clearTimeout(session.heartbeatTimer);
      session.heartbeatTimer = null;
    }
    if (!session.heartbeatIntervalMs || session.ws !== socket || isTerminalStatus(session.status)) {
      return;
    }

    session.heartbeatTimer = setTimeout(() => {
      session.heartbeatTimer = null;
      if (session.ws !== socket || isTerminalStatus(session.status)) {
        return;
      }
      this.sendGatewayPayload(socket, { op: 'heartbeat' });
    }, session.heartbeatIntervalMs);
    session.heartbeatTimer.unref();
  }

  private sendGatewayPayload(socket: RemoteAuthSocket, payload: Record<string, unknown>): void {
    if (socket.readyState !== WS_READY_STATE_OPEN) {
      return;
    }
    try {
      socket.send(JSON.stringify(payload));
    } catch {
      // Socket closed mid-write; close/error handler manages cleanup.
    }
  }

  private failHandshake(session: InternalRemoteAuthSession, message: string): void {
    this.failSession(session, 'handshake_failed', message);
    session.rejectReady?.(new ServiceUnavailableException(message));
  }

  private expireSession(session: InternalRemoteAuthSession): void {
    this.markTerminal(
      session,
      'expired',
      'expired',
      'This QR code expired. Generate a new one to try again.',
    );
  }

  private failSession(
    session: InternalRemoteAuthSession,
    errorCode: RemoteAuthErrorCode,
    message: string,
  ): void {
    this.markTerminal(session, 'failed', errorCode, message);
  }

  private markTerminal(
    session: InternalRemoteAuthSession,
    status: 'cancelled' | 'expired' | 'failed',
    errorCode: RemoteAuthErrorCode,
    errorMessage: string,
  ): void {
    this.destroySession(session, false);
    session.status = status;
    session.errorCode = errorCode;
    session.errorMessage = errorMessage;
    session.qrUrl = null;
    session.expiresAt = null;
    session.terminalAt = Date.now();
  }

  private cancelExistingSessionsForOwner(ownerUserId: Types.ObjectId): void {
    for (const [sessionId, session] of this.sessions.entries()) {
      if (session.ownerUserId.equals(ownerUserId)) {
        session.cancelledByUser = true;
        this.destroySession(session, true);
        this.sessions.delete(sessionId);
      }
    }
  }

  private countActiveSessions(): number {
    let active = 0;
    for (const session of this.sessions.values()) {
      if (!isTerminalStatus(session.status)) {
        active++;
      }
    }
    return active;
  }

  private requireOwnedSession(
    sessionId: string,
    ownerUserId: Types.ObjectId,
  ): InternalRemoteAuthSession {
    const session = this.sessions.get(sessionId);
    if (!session || !session.ownerUserId.equals(ownerUserId)) {
      throw new NotFoundException('QR login session was not found or has expired.');
    }
    return session;
  }

  private closeSocketAndTimers(session: InternalRemoteAuthSession): void {
    this.clearTimers(session);
    const socket = session.ws;
    session.ws = null;
    if (!socket) {
      return;
    }
    try {
      if (socket.readyState === WS_READY_STATE_OPEN) {
        socket.close(1000);
      } else {
        socket.terminate();
      }
    } catch {
      // Best-effort cleanup.
    }
  }

  private clearTimers(session: InternalRemoteAuthSession): void {
    if (session.heartbeatTimer) {
      clearTimeout(session.heartbeatTimer);
      session.heartbeatTimer = null;
    }
    if (session.expiryTimer) {
      clearTimeout(session.expiryTimer);
      session.expiryTimer = null;
    }
  }

  private destroySession(session: InternalRemoteAuthSession, rejectPendingReady: boolean): void {
    this.closeSocketAndTimers(session);
    session.privateKeyPem = null;
    if (rejectPendingReady && !session.readySettled) {
      session.rejectReady?.(
        new ServiceUnavailableException('QR login session was cancelled before it finished.'),
      );
    }
  }

  private toPublicResponse(session: InternalRemoteAuthSession): RemoteAuthSessionResponse {
    return {
      sessionId: session.sessionId,
      status: session.status,
      qrUrl: session.qrUrl,
      expiresAt: session.expiresAt ? session.expiresAt.toISOString() : null,
      scannedUser: session.scannedUser,
      errorCode: session.errorCode,
      errorMessage: session.errorMessage,
      accountResult: session.accountResult,
    };
  }
}
