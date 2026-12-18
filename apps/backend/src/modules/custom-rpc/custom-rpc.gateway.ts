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
  lastSequence: number | null;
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
  }

  getStatus(key: string): CustomRpcRuntimeStatus {
    const session = this.sessions.get(key);
    if (!session) {
      return { ...DISCONNECTED_STATUS };
    }
    return { ...session.status };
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

    const resolvedAssets = await this.resolveAssetsForConfig(token, config);

    if (existing && existing.socket && existing.status.state === 'connected') {
      existing.token = token;
      existing.config = config;
      existing.resolvedAssets = resolvedAssets;
      this.sendPresenceUpdate(existing);
      return { ...existing.status };
    }

    if (existing) {
      this.teardownSession(existing, false);
    }

    const session: ActiveRpcSession = {
      key,
      token,
      config,
      resolvedAssets,
      socket: null,
      heartbeatTimer: null,
      lastSequence: null,
      status: {
        state: 'connecting',
        connectedAt: null,
        lastUpdatedAt: new Date().toISOString(),
        lastError: null,
      },
      manuallyStopped: false,
    };

    this.sessions.set(key, session);
    this.connectSocket(session);
    return { ...session.status };
  }

  async updatePresenceIfActive(
    key: string,
    token: string,
    config: CustomRpcConfig,
  ): Promise<CustomRpcRuntimeStatus> {
    const session = this.sessions.get(key);
    if (!session || session.status.state === 'disconnected' || session.status.state === 'error') {
      return this.getStatus(key);
    }

    session.token = token;
    session.config = config;
    session.resolvedAssets = await this.resolveAssetsForConfig(token, config);

    if (session.status.state === 'connected' && session.socket) {
      this.sendPresenceUpdate(session);
    } else {
      session.status.lastUpdatedAt = new Date().toISOString();
    }

    return { ...session.status };
  }

  stopSession(key: string): CustomRpcRuntimeStatus {
    const session = this.sessions.get(key);
    if (!session) {
      return { ...DISCONNECTED_STATUS };
    }

    this.teardownSession(session, true);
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
      (value): value is string =>
        typeof value === 'string' && (value.startsWith('http://') || value.startsWith('https://')),
    );

    if (urlsToResolve.length === 0) {
      return {};
    }

    const resolvedMap = await this.gatewayClient.resolveExternalAssets(
      token,
      config.applicationId,
      urlsToResolve,
    );

    return {
      imageBig: config.imageBig ? (resolvedMap[config.imageBig] ?? config.imageBig) : null,
      imageSmall: config.imageSmall ? (resolvedMap[config.imageSmall] ?? config.imageSmall) : null,
    };
  }

  private connectSocket(session: ActiveRpcSession): void {
    let socket: RpcGatewaySocket;
    try {
      socket = this.gatewayClient.openGatewaySocket();
    } catch (error: unknown) {
      const message =
        error instanceof Error ? error.message : 'Failed to open Discord Gateway connection.';
      session.status = {
        state: 'error',
        connectedAt: null,
        lastUpdatedAt: new Date().toISOString(),
        lastError: message,
      };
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
      session.socket = null;

      if (session.manuallyStopped) {
        return;
      }

      if (code === GATEWAY_CLOSE_AUTH_FAILED) {
        session.status = {
          state: 'error',
          connectedAt: null,
          lastUpdatedAt: new Date().toISOString(),
          lastError: 'Discord rejected the account token for Gateway connection.',
        };
        return;
      }

      session.status = {
        state: 'disconnected',
        connectedAt: null,
        lastUpdatedAt: new Date().toISOString(),
        lastError: code === 1000 ? null : `Gateway closed with code ${code}.`,
      };
    });
  }

  private handleGatewayMessage(session: ActiveRpcSession, raw: RawData): void {
    let payload: GatewayPayload;
    try {
      const text = typeof raw === 'string' ? raw : raw.toString('utf8');
      payload = JSON.parse(text) as GatewayPayload;
    } catch {
      return;
    }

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
        this.sendHeartbeat(session);
        break;
      }

      case GATEWAY_OP_HEARTBEAT_ACK: {
        break;
      }

      case GATEWAY_OP_RECONNECT:
      case GATEWAY_OP_INVALID_SESSION: {
        this.teardownSession(session, false);
        session.status = {
          state: 'connecting',
          connectedAt: null,
          lastUpdatedAt: new Date().toISOString(),
          lastError: null,
        };
        this.connectSocket(session);
        break;
      }
    }
  }

  private startHeartbeat(session: ActiveRpcSession, intervalMs: number): void {
    this.clearHeartbeat(session);
    const safeInterval = Math.max(5_000, intervalMs);
    session.heartbeatTimer = setInterval(() => {
      this.sendHeartbeat(session);
    }, safeInterval);
  }

  private clearHeartbeat(session: ActiveRpcSession): void {
    if (session.heartbeatTimer) {
      clearInterval(session.heartbeatTimer);
      session.heartbeatTimer = null;
    }
  }

  private sendHeartbeat(session: ActiveRpcSession): void {
    this.sendJson(session.socket, {
      op: GATEWAY_OP_HEARTBEAT,
      d: session.lastSequence,
    });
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
