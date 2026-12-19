import {
  Inject,
  Injectable,
  Logger,
  OnModuleDestroy,
  Optional,
  ServiceUnavailableException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  buildDiscordGatewayActivity,
  type CustomRpcConfig,
  type CustomRpcRuntimeStatus,
  type ResolvedRpcAssets,
} from '@discord-utils/shared';
import type { RawData } from 'ws';
import type { AppEnv } from '../../config/env.validation';
import {
  CustomRpcGatewayClient,
  WS_READY_STATE_OPEN,
  type RpcGatewaySocket,
} from './custom-rpc-gateway.client';

const GATEWAY_OP_DISPATCH = 0;
const GATEWAY_OP_HEARTBEAT = 1;
const GATEWAY_OP_IDENTIFY = 2;
const GATEWAY_OP_PRESENCE_UPDATE = 3;
const GATEWAY_OP_RECONNECT = 7;
const GATEWAY_OP_INVALID_SESSION = 9;
const GATEWAY_OP_HELLO = 10;
const GATEWAY_OP_HEARTBEAT_ACK = 11;

const GATEWAY_CLOSE_AUTH_FAILED = 4004;
const DEFAULT_MAX_CONCURRENT_SESSIONS = 50;
const MAX_RECONNECT_ATTEMPTS = 5;
const RECONNECT_BASE_DELAY_MS = 1_000;
const RECONNECT_MAX_DELAY_MS = 30_000;
const RECONNECT_JITTER_MS = 500;
const MAX_STATUS_ENTRIES = 500;
const HTTP_URL_PATTERN = /^https?:\/\//i;

interface GatewayPayload {
  op: number;
  d?: unknown;
  s?: number | null;
  t?: string | null;
}

interface ActiveRpcSession {
  key: string;
  token: string;
  config: CustomRpcConfig;
  resolvedAssets: ResolvedRpcAssets;
  socket: RpcGatewaySocket | null;
  heartbeatTimer: ReturnType<typeof setInterval> | null;
  reconnectTimer: ReturnType<typeof setTimeout> | null;
  awaitingHeartbeatAck: boolean;
  reconnectAttempts: number;
  lastSequence: number | null;
  updateVersion: number;
  status: CustomRpcRuntimeStatus;
  manuallyStopped: boolean;
}

const DISCONNECTED_STATUS: CustomRpcRuntimeStatus = {
  state: 'disconnected',
  connectedAt: null,
  lastUpdatedAt: null,
  lastError: null,
};

/**
 * Manages live Discord Gateway WebSocket connections for active Custom RPC
 * sessions. Tokens are held strictly in memory while the session is active
 * and never logged.
 */
@Injectable()
export class CustomRpcGatewayManager implements OnModuleDestroy {
  private readonly logger = new Logger(CustomRpcGatewayManager.name);
  private readonly sessions = new Map<string, ActiveRpcSession>();
  private readonly lastStatuses = new Map<string, CustomRpcRuntimeStatus>();
  private readonly generations = new Map<string, number>();
  private readonly maxConcurrentSessions: number;

  constructor(
    private readonly gatewayClient: CustomRpcGatewayClient,
    @Optional() @Inject(ConfigService) config?: ConfigService<AppEnv, true>,
  ) {
    this.maxConcurrentSessions =
      config?.get('CUSTOM_RPC_MAX_CONCURRENT_SESSIONS', { infer: true }) ??
      DEFAULT_MAX_CONCURRENT_SESSIONS;
  }

  onModuleDestroy(): void {
    for (const key of Array.from(this.sessions.keys())) {
      this.stopSession(key);
    }
    this.lastStatuses.clear();
    this.generations.clear();
  }

  isSessionActive(key: string): boolean {
    const session = this.sessions.get(key);
    return Boolean(
      session &&
      !session.manuallyStopped &&
      (session.status.state === 'connecting' || session.status.state === 'connected'),
    );
  }

  getStatus(key: string): CustomRpcRuntimeStatus {
    const session = this.sessions.get(key);
    if (session) {
      return { ...session.status };
    }
    const last = this.lastStatuses.get(key);
    if (last) {
      return { ...last };
    }
    return { ...DISCONNECTED_STATUS };
  }

  async startSession(
    key: string,
    token: string,
    config: CustomRpcConfig,
  ): Promise<CustomRpcRuntimeStatus> {
    const existing = this.sessions.get(key);
    if (!existing && this.sessions.size >= this.maxConcurrentSessions) {
      throw new ServiceUnavailableException(
        'Too many active Custom RPC Gateway sessions. Stop an existing session and try again.',
      );
    }

    const generation = (this.generations.get(key) ?? 0) + 1;
    this.generations.set(key, generation);
    this.lastStatuses.delete(key);

    // Reserve the session slot before awaiting asset resolution so concurrent
    // starts cannot bypass CUSTOM_RPC_MAX_CONCURRENT_SESSIONS or resurrect a stopped session.
    const session: ActiveRpcSession =
      existing && existing.socket && existing.status.state === 'connected'
        ? existing
        : {
            key,
            token,
            config,
            resolvedAssets: {},
            socket: null,
            heartbeatTimer: null,
            reconnectTimer: null,
            awaitingHeartbeatAck: false,
            reconnectAttempts: 0,
            lastSequence: null,
            updateVersion: 0,
            status: {
              state: 'connecting',
              connectedAt: null,
              lastUpdatedAt: new Date().toISOString(),
              lastError: null,
            },
            manuallyStopped: false,
          };

    if (session !== existing) {
      if (existing) {
        this.teardownSession(existing, false);
      }
      this.sessions.set(key, session);
    }

    const resolvedAssets = await this.resolveAssetsForConfig(token, config);

    if (this.generations.get(key) !== generation || this.sessions.get(key) !== session) {
      return this.getStatus(key);
    }

    session.token = token;
    session.config = config;
    session.resolvedAssets = resolvedAssets;
    session.manuallyStopped = false;

    if (session === existing && session.socket && session.status.state === 'connected') {
      this.sendPresenceUpdate(session);
      return { ...session.status };
    }

    this.connectSocket(session);
    return this.getStatus(key);
  }

  async updatePresenceIfActive(
    key: string,
    token: string,
    config: CustomRpcConfig,
  ): Promise<CustomRpcRuntimeStatus> {
    const session = this.sessions.get(key);
    if (!session || session.manuallyStopped || !this.isSessionActive(key)) {
      return this.getStatus(key);
    }

    const version = ++session.updateVersion;
    const resolvedAssets = await this.resolveAssetsForConfig(token, config);

    if (
      this.sessions.get(key) !== session ||
      session.manuallyStopped ||
      session.updateVersion !== version
    ) {
      return this.getStatus(key);
    }

    session.token = token;
    session.config = config;
    session.resolvedAssets = resolvedAssets;

    if (session.status.state === 'connected' && session.socket) {
      this.sendPresenceUpdate(session);
    } else {
      session.status = {
        ...session.status,
        lastUpdatedAt: new Date().toISOString(),
      };
    }

    return { ...session.status };
  }

  stopSession(key: string): CustomRpcRuntimeStatus {
    this.generations.set(key, (this.generations.get(key) ?? 0) + 1);
    this.lastStatuses.delete(key);

    const session = this.sessions.get(key);
    if (!session) {
      return { ...DISCONNECTED_STATUS };
    }

    this.teardownSession(session, true);
    session.token = '';
    this.sessions.delete(key);
    return { ...DISCONNECTED_STATUS };
  }

  private async resolveAssetsForConfig(
    token: string,
    config: CustomRpcConfig,
  ): Promise<ResolvedRpcAssets> {
    if (!config.applicationId) {
      return {};
    }

    const urlsToResolve = [config.imageBig, config.imageSmall].filter(
      (value): value is string => typeof value === 'string' && HTTP_URL_PATTERN.test(value),
    );

    if (urlsToResolve.length === 0) {
      return {};
    }

    const resolvedMap = await this.gatewayClient.resolveExternalAssets(
      token,
      config.applicationId,
      urlsToResolve,
    );

    const resolved: ResolvedRpcAssets = {};
    if (config.imageBig && HTTP_URL_PATTERN.test(config.imageBig)) {
      resolved.imageBig = resolvedMap[config.imageBig] ?? null;
    }
    if (config.imageSmall && HTTP_URL_PATTERN.test(config.imageSmall)) {
      resolved.imageSmall = resolvedMap[config.imageSmall] ?? null;
    }
    return resolved;
  }

  private connectSocket(session: ActiveRpcSession): void {
    this.clearReconnect(session);

    let socket: RpcGatewaySocket;
    try {
      socket = this.gatewayClient.openGatewaySocket();
    } catch (error: unknown) {
      const detail = error instanceof Error ? error.message : String(error);
      this.logger.warn(`Failed to open Custom RPC Gateway socket: ${detail}`);
      this.terminateIntoStatus(session, {
        state: 'error',
        connectedAt: null,
        lastUpdatedAt: new Date().toISOString(),
        lastError: 'Failed to open Discord Gateway connection.',
      });
      return;
    }

    session.socket = socket;

    socket.on('message', (data: RawData) => {
      if (session.socket !== socket || session.manuallyStopped) {
        return;
      }
      this.handleGatewayMessage(session, data);
    });

    socket.on('error', (error: Error) => {
      if (session.socket !== socket || session.manuallyStopped) {
        return;
      }
      this.logger.warn(`Custom RPC Gateway socket error: ${error.message}`);
      session.status = {
        ...session.status,
        state: 'error',
        lastUpdatedAt: new Date().toISOString(),
        lastError: 'Discord Gateway connection error.',
      };
    });

    socket.on('close', (code: number) => {
      if (session.socket !== socket) {
        return;
      }
      this.clearHeartbeat(session);
      socket.removeAllListeners?.();
      session.socket = null;

      if (session.manuallyStopped) {
        return;
      }

      if (code === GATEWAY_CLOSE_AUTH_FAILED) {
        this.terminateIntoStatus(session, {
          state: 'error',
          connectedAt: null,
          lastUpdatedAt: new Date().toISOString(),
          lastError: 'Discord rejected the account token for Gateway connection.',
        });
        return;
      }

      this.terminateIntoStatus(session, {
        state: 'disconnected',
        connectedAt: null,
        lastUpdatedAt: new Date().toISOString(),
        lastError: code === 1000 ? null : `Gateway closed with code ${code}.`,
      });
    });
  }

  private handleGatewayMessage(session: ActiveRpcSession, raw: RawData): void {
    let parsed: unknown;
    try {
      const text = typeof raw === 'string' ? raw : raw.toString('utf8');
      parsed = JSON.parse(text);
    } catch {
      return;
    }

    if (
      typeof parsed !== 'object' ||
      parsed === null ||
      !('op' in parsed) ||
      typeof (parsed as { op: unknown }).op !== 'number'
    ) {
      return;
    }

    const payload = parsed as GatewayPayload;
    if (typeof payload.s === 'number') {
      session.lastSequence = payload.s;
    }

    switch (payload.op) {
      case GATEWAY_OP_HELLO: {
        const intervalMs =
          typeof payload.d === 'object' &&
          payload.d !== null &&
          'heartbeat_interval' in payload.d &&
          typeof (payload.d as { heartbeat_interval: unknown }).heartbeat_interval === 'number'
            ? (payload.d as { heartbeat_interval: number }).heartbeat_interval
            : 41_250;

        this.startHeartbeat(session, intervalMs);
        this.sendIdentify(session);
        break;
      }

      case GATEWAY_OP_DISPATCH: {
        if (payload.t === 'READY') {
          session.reconnectAttempts = 0;
          const nowIso = new Date().toISOString();
          session.status = {
            state: 'connected',
            connectedAt: nowIso,
            lastUpdatedAt: nowIso,
            lastError: null,
          };
          this.sendPresenceUpdate(session);
        }
        break;
      }

      case GATEWAY_OP_HEARTBEAT: {
        this.sendHeartbeat(session, false);
        break;
      }

      case GATEWAY_OP_HEARTBEAT_ACK: {
        session.awaitingHeartbeatAck = false;
        break;
      }

      case GATEWAY_OP_RECONNECT:
      case GATEWAY_OP_INVALID_SESSION: {
        if (payload.op === GATEWAY_OP_INVALID_SESSION || payload.d !== true) {
          session.lastSequence = null;
        }
        this.scheduleReconnect(session);
        break;
      }
    }
  }

  private scheduleReconnect(session: ActiveRpcSession): void {
    if (session.manuallyStopped || this.sessions.get(session.key) !== session) {
      return;
    }

    this.teardownSession(session, false);

    if (session.reconnectAttempts >= MAX_RECONNECT_ATTEMPTS) {
      this.terminateIntoStatus(session, {
        state: 'error',
        connectedAt: null,
        lastUpdatedAt: new Date().toISOString(),
        lastError: 'Lost connection to Discord Gateway after multiple retries.',
      });
      return;
    }

    const attempt = session.reconnectAttempts++;
    const delayMs =
      Math.min(RECONNECT_MAX_DELAY_MS, RECONNECT_BASE_DELAY_MS * 2 ** attempt) +
      Math.floor(Math.random() * RECONNECT_JITTER_MS);

    session.status = {
      state: 'connecting',
      connectedAt: null,
      lastUpdatedAt: new Date().toISOString(),
      lastError: null,
    };

    session.reconnectTimer = setTimeout(() => {
      session.reconnectTimer = null;
      if (session.manuallyStopped || this.sessions.get(session.key) !== session) {
        return;
      }
      this.connectSocket(session);
    }, delayMs);
  }

  private terminateIntoStatus(session: ActiveRpcSession, status: CustomRpcRuntimeStatus): void {
    this.clearHeartbeat(session);
    this.clearReconnect(session);
    session.status = status;
    session.token = '';
    if (this.sessions.get(session.key) === session) {
      this.sessions.delete(session.key);
    }
    if (this.lastStatuses.size >= MAX_STATUS_ENTRIES) {
      const oldest = this.lastStatuses.keys().next().value;
      if (oldest !== undefined) {
        this.lastStatuses.delete(oldest);
      }
    }
    this.lastStatuses.set(session.key, { ...status });
  }

  private startHeartbeat(session: ActiveRpcSession, intervalMs: number): void {
    this.clearHeartbeat(session);
    session.awaitingHeartbeatAck = false;
    const safeInterval = Math.max(5_000, intervalMs);
    session.heartbeatTimer = setInterval(() => {
      if (session.awaitingHeartbeatAck) {
        this.logger.warn('Custom RPC Gateway heartbeat timed out; scheduling reconnect.');
        this.scheduleReconnect(session);
        return;
      }
      this.sendHeartbeat(session, true);
    }, safeInterval);
  }

  private clearHeartbeat(session: ActiveRpcSession): void {
    if (session.heartbeatTimer) {
      clearInterval(session.heartbeatTimer);
      session.heartbeatTimer = null;
    }
    session.awaitingHeartbeatAck = false;
  }

  private clearReconnect(session: ActiveRpcSession): void {
    if (session.reconnectTimer) {
      clearTimeout(session.reconnectTimer);
      session.reconnectTimer = null;
    }
  }

  private sendHeartbeat(session: ActiveRpcSession, expectAck: boolean): void {
    const sent = this.sendJson(session.socket, {
      op: GATEWAY_OP_HEARTBEAT,
      d: session.lastSequence,
    });
    if (sent && expectAck) {
      session.awaitingHeartbeatAck = true;
    }
  }

  private sendIdentify(session: ActiveRpcSession): void {
    const activity = buildDiscordGatewayActivity(session.config, {
      resolvedAssets: session.resolvedAssets,
    });

    this.sendJson(session.socket, {
      op: GATEWAY_OP_IDENTIFY,
      d: {
        token: session.token,
        capabilities: 16381,
        properties: {
          os: 'Windows',
          browser: 'Discord Client',
          device: '',
        },
        presence: {
          status: session.config.status,
          since: 0,
          activities: [activity],
          afk: false,
        },
        compress: false,
      },
    });
  }

  private sendPresenceUpdate(session: ActiveRpcSession): void {
    const activity = buildDiscordGatewayActivity(session.config, {
      resolvedAssets: session.resolvedAssets,
    });

    const sent = this.sendJson(session.socket, {
      op: GATEWAY_OP_PRESENCE_UPDATE,
      d: {
        status: session.config.status,
        since: 0,
        activities: [activity],
        afk: false,
      },
    });

    if (sent) {
      session.status = {
        ...session.status,
        lastUpdatedAt: new Date().toISOString(),
        lastError: null,
      };
    }
  }

  private teardownSession(session: ActiveRpcSession, clearPresence: boolean): void {
    session.manuallyStopped = clearPresence;
    this.clearHeartbeat(session);
    this.clearReconnect(session);

    const socket = session.socket;
    session.socket = null;
    if (!socket) {
      return;
    }

    if (clearPresence && socket.readyState === WS_READY_STATE_OPEN) {
      this.sendJson(socket, {
        op: GATEWAY_OP_PRESENCE_UPDATE,
        d: {
          status: 'online',
          since: 0,
          activities: [],
          afk: false,
        },
      });
    }

    socket.removeAllListeners?.();
    try {
      socket.close(1000, 'Custom RPC stopped');
    } catch {
      socket.terminate();
    }
  }

  private sendJson(socket: RpcGatewaySocket | null, payload: unknown): boolean {
    if (!socket || socket.readyState !== WS_READY_STATE_OPEN) {
      return false;
    }
    try {
      socket.send(JSON.stringify(payload));
      return true;
    } catch {
      return false;
    }
  }
}
