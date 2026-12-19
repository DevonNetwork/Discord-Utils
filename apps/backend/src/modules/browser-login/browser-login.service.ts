import { randomBytes } from 'node:crypto';
import {
  BadRequestException,
  Inject,
  Injectable,
  Logger,
  NotFoundException,
  OnModuleDestroy,
  Optional,
  ServiceUnavailableException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  BROWSER_LOGIN_VIEWPORT_HEIGHT,
  BROWSER_LOGIN_VIEWPORT_WIDTH,
  BrowserLoginInputActionSchema,
  isTerminalBrowserLoginStatus,
  StartBrowserLoginRequestSchema,
  type AddConnectedAccountResponse,
  type BrowserLoginChallengeKind,
  type BrowserLoginErrorCode,
  type BrowserLoginInputAction,
  type BrowserLoginSessionResponse,
  type BrowserLoginStatus,
  type BrowserLoginViewport,
  type CancelBrowserLoginResponse,
} from '@discord-utils/shared';
import type { Types } from 'mongoose';
import { isDevLogMode } from '../../common/logging/log-utils';
import type { AppEnv } from '../../config/env.validation';
import { AccountsService } from '../accounts/accounts.service';
import {
  BROWSER_LOGIN_DRIVER,
  BrowserUnavailableError,
  type BrowserLoginAuthEvent,
  type BrowserLoginDriver,
  type BrowserLoginPageHandle,
} from './browser-login.driver';

const DEFAULT_MAX_CONCURRENT_SESSIONS = 5;
const DEFAULT_IDLE_ABORT_MS = 45_000;
const DEFAULT_SESSION_TTL_MS = 180_000;
const LOGIN_NAVIGATION_TIMEOUT_MS = 20_000;
const POST_SUBMIT_SETTLE_TIMEOUT_MS = 5_500;
const POST_INPUT_SETTLE_DELAY_MS = 220;
const TERMINAL_RETENTION_MS = 30_000;
const REAPER_INTERVAL_MS = 5_000;

const DEFAULT_VIEWPORT: BrowserLoginViewport = {
  width: BROWSER_LOGIN_VIEWPORT_WIDTH,
  height: BROWSER_LOGIN_VIEWPORT_HEIGHT,
};

interface InternalBrowserLoginSession {
  sessionId: string;
  ownerUserId: Types.ObjectId;
  status: BrowserLoginStatus;
  challengeKind: BrowserLoginChallengeKind | null;
  viewport: BrowserLoginViewport;
  expiresAt: Date | null;
  errorCode: BrowserLoginErrorCode | null;
  errorMessage: string | null;
  accountResult: AddConnectedAccountResponse | null;
  latestFrameDataUrl: string | null;
  pageHandle: BrowserLoginPageHandle | null;
  expiryTimer: NodeJS.Timeout | null;
  lastPolledAt: number;
  terminalAt: number | null;
  cancelledByUser: boolean;
  tokenSaveStarted: boolean;
  inFlightFrameCapture: Promise<string | null> | null;
  activeInputCount: number;
  inputChain: Promise<void>;
  notifySubmitOutcome: (() => void) | null;
}

/**
 * Manages ephemeral, isolated Playwright Chromium sessions for signing into
 * Discord with email/password while allowing the human user to complete any
 * CAPTCHA, 2FA, or email-verification challenge interactively.
 *
 * Security invariants:
 * - Email and password are NEVER stored on the session object, persisted to
 *   MongoDB, returned in responses, or logged.
 * - As soon as Discord issues a session token, the Chromium context is closed
 *   immediately and the token is encrypted at rest with AES-256-GCM via
 *   `AccountsService.addAccount`.
 */
@Injectable()
export class BrowserLoginService implements OnModuleDestroy {
  private readonly logger = new Logger(BrowserLoginService.name);
  private readonly sessions = new Map<string, InternalBrowserLoginSession>();
  private readonly maxConcurrentSessions: number;
  private readonly idleAbortMs: number;
  private readonly sessionTtlMs: number;
  private readonly isDevLogging: boolean;
  private readonly reaperTimer: NodeJS.Timeout;

  constructor(
    @Inject(BROWSER_LOGIN_DRIVER)
    private readonly driver: BrowserLoginDriver,
    private readonly accountsService: AccountsService,
    @Optional() @Inject(ConfigService) config?: ConfigService<AppEnv, true>,
  ) {
    this.maxConcurrentSessions =
      config?.get('BROWSER_LOGIN_MAX_CONCURRENT_SESSIONS', { infer: true }) ??
      DEFAULT_MAX_CONCURRENT_SESSIONS;
    this.idleAbortMs =
      config?.get('BROWSER_LOGIN_IDLE_ABORT_MS', { infer: true }) ?? DEFAULT_IDLE_ABORT_MS;
    this.sessionTtlMs =
      config?.get('BROWSER_LOGIN_SESSION_TTL_MS', { infer: true }) ?? DEFAULT_SESSION_TTL_MS;
    this.isDevLogging = isDevLogMode(config);

    this.reaperTimer = setInterval(() => {
      this.reapStaleSessions();
    }, REAPER_INTERVAL_MS);
    this.reaperTimer.unref();
  }

  onModuleDestroy(): void {
    clearInterval(this.reaperTimer);
    for (const session of this.sessions.values()) {
      this.destroySessionResources(session);
    }
    this.sessions.clear();
  }

  async startSession(
    ownerUserId: Types.ObjectId,
    rawInput: { email: string; password: string },
    options: { locale?: string; signal?: AbortSignal } = {},
  ): Promise<BrowserLoginSessionResponse> {
    if (options.signal?.aborted) {
      throw new ServiceUnavailableException('Login request was cancelled before it started.');
    }

    const parsed = StartBrowserLoginRequestSchema.safeParse(rawInput);
    if (!parsed.success) {
      throw new BadRequestException(
        parsed.error.issues[0]?.message ?? 'Enter a valid Discord email and password.',
      );
    }

    this.reapStaleSessions();
    this.cancelExistingSessionsForOwner(ownerUserId);

    if (this.countActiveSessions() >= this.maxConcurrentSessions) {
      throw new ServiceUnavailableException(
        'Too many active browser login sessions right now. Wait a moment or use Scan QR Code.',
      );
    }

    const sessionId = randomBytes(24).toString('base64url');
    const now = Date.now();
    const expiresAt = new Date(now + this.sessionTtlMs);

    const session: InternalBrowserLoginSession = {
      sessionId,
      ownerUserId,
      status: 'starting',
      challengeKind: null,
      viewport: { ...DEFAULT_VIEWPORT },
      expiresAt,
      errorCode: null,
      errorMessage: null,
      accountResult: null,
      latestFrameDataUrl: null,
      pageHandle: null,
      expiryTimer: null,
      lastPolledAt: now,
      terminalAt: null,
      cancelledByUser: false,
      tokenSaveStarted: false,
      inFlightFrameCapture: null,
      activeInputCount: 0,
      inputChain: Promise.resolve(),
      notifySubmitOutcome: null,
    };

    this.sessions.set(sessionId, session);

    session.expiryTimer = setTimeout(() => {
      if (!isTerminalBrowserLoginStatus(session.status) && session.status !== 'saving') {
        this.markTerminal(
          session,
          'expired',
          'expired',
          'This login session timed out. Sign in again to start a fresh session.',
        );
      }
    }, this.sessionTtlMs);
    session.expiryTimer.unref();

    const handleAbort = () => {
      if (!isTerminalBrowserLoginStatus(session.status) && session.status !== 'saving') {
        session.cancelledByUser = true;
        this.destroySessionResources(session);
        this.sessions.delete(sessionId);
      }
    };
    options.signal?.addEventListener('abort', handleAbort, { once: true });

    try {
      const pageHandle = await this.driver.openLoginPage({
        viewport: session.viewport,
        locale: options.locale,
        onAuthEvent: (event) => {
          this.handleAuthEvent(session, event);
        },
        onPageClosed: () => {
          if (
            !session.cancelledByUser &&
            !session.tokenSaveStarted &&
            !isTerminalBrowserLoginStatus(session.status)
          ) {
            this.markTerminal(
              session,
              'failed',
              'navigation_failed',
              'The embedded Discord login page closed unexpectedly. Try again.',
            );
          }
        },
      });

      if (session.cancelledByUser || options.signal?.aborted) {
        await pageHandle.close().catch(() => {});
        throw new ServiceUnavailableException('Login request was cancelled before it finished.');
      }

      session.pageHandle = pageHandle;
      await pageHandle.gotoLogin(LOGIN_NAVIGATION_TIMEOUT_MS);

      if (session.cancelledByUser || options.signal?.aborted) {
        this.destroySessionResources(session);
        this.sessions.delete(sessionId);
        throw new ServiceUnavailableException('Login request was cancelled before it finished.');
      }

      session.status = 'submitting';
      await pageHandle.fillAndSubmitCredentials(parsed.data.email, parsed.data.password);

      await this.waitForInitialSubmitOutcome(session, options.signal);

      if (session.status === 'submitting') {
        const detectedKind = await pageHandle.inspectChallengeKind();
        session.status = 'challenge';
        session.challengeKind = detectedKind ?? 'unknown';
      }

      if (session.status === 'challenge') {
        await this.refreshFrame(session);
      }

      session.lastPolledAt = Date.now();
      return this.toPublicResponse(session, session.status === 'challenge');
    } catch (error: unknown) {
      if (error instanceof BrowserUnavailableError) {
        this.markTerminal(session, 'failed', 'browser_unavailable', error.message);
        this.sessions.delete(sessionId);
        throw new ServiceUnavailableException(error.message);
      }
      if (error instanceof ServiceUnavailableException || error instanceof BadRequestException) {
        throw error;
      }

      if (this.isDevLogging) {
        const detail = error instanceof Error ? error.message : String(error);
        this.logger.warn(`Browser login navigation/submit failed (${sessionId}): ${detail}`);
      }

      this.markTerminal(
        session,
        'failed',
        'navigation_failed',
        'Could not load the Discord login page right now. Try again or use Scan QR Code.',
      );
      return this.toPublicResponse(session, false);
    } finally {
      options.signal?.removeEventListener('abort', handleAbort);
    }
  }

  async getSessionStatus(
    sessionId: string,
    ownerUserId: Types.ObjectId,
    options: { includeFrame?: boolean } = {},
  ): Promise<BrowserLoginSessionResponse> {
    const session = this.requireOwnedSession(sessionId, ownerUserId);
    session.lastPolledAt = Date.now();

    if (session.status === 'challenge' && session.pageHandle) {
      if (session.challengeKind === 'unknown' || session.challengeKind === null) {
        const detected = await session.pageHandle.inspectChallengeKind();
        if (detected) {
          session.challengeKind = detected;
        }
      }
      if (options.includeFrame && session.activeInputCount === 0) {
        await this.refreshFrame(session);
      }
    }

    return this.toPublicResponse(session, Boolean(options.includeFrame));
  }

  async dispatchInput(
    sessionId: string,
    ownerUserId: Types.ObjectId,
    rawAction: unknown,
  ): Promise<BrowserLoginSessionResponse> {
    const session = this.requireOwnedSession(sessionId, ownerUserId);
    session.lastPolledAt = Date.now();

    const parsed = BrowserLoginInputActionSchema.safeParse(rawAction);
    if (!parsed.success) {
      throw new BadRequestException(
        parsed.error.issues[0]?.message ?? 'Invalid interactive input action.',
      );
    }

    if (session.status !== 'challenge' || !session.pageHandle) {
      return this.toPublicResponse(session, false);
    }

    const action: BrowserLoginInputAction = parsed.data;
    const isTransientPointerStep = action.type === 'move' || action.type === 'down';
    session.activeInputCount += 1;

    const execute = async () => {
      try {
        if (session.status !== 'challenge' || !session.pageHandle) {
          return;
        }
        try {
          await session.pageHandle.dispatchInput(action);
        } catch (error: unknown) {
          const detail = error instanceof Error ? error.message : String(error);
          this.logger.warn(
            `Browser login input failed (${session.sessionId}, action=${action.type}): ${detail}`,
          );
          if (!session.cancelledByUser && !session.tokenSaveStarted) {
            this.markTerminal(
              session,
              'failed',
              'navigation_failed',
              'The embedded Discord login page crashed or closed. Try again or use Scan QR Code.',
            );
          }
          return;
        }
        if (!isTransientPointerStep) {
          await delay(POST_INPUT_SETTLE_DELAY_MS);
          if (session.status === 'challenge' && session.pageHandle) {
            const detected = await session.pageHandle.inspectChallengeKind();
            if (detected) {
              session.challengeKind = detected;
            }
            await this.refreshFrame(session);
          }
        }
      } finally {
        session.activeInputCount = Math.max(0, session.activeInputCount - 1);
      }
    };

    const next = session.inputChain.then(execute, execute);
    session.inputChain = next.catch(() => {});
    await next;

    return this.toPublicResponse(session, session.status === 'challenge');
  }

  cancelSession(sessionId: string, ownerUserId: Types.ObjectId): CancelBrowserLoginResponse {
    const session = this.sessions.get(sessionId);
    if (session && session.ownerUserId.equals(ownerUserId)) {
      session.cancelledByUser = true;
      this.destroySessionResources(session);
      this.sessions.delete(sessionId);
    }

    return { cancelled: true };
  }

  /** Exposed for deterministic tests to trigger the stale-session reaper synchronously. */
  reapStaleSessions(nowMs: number = Date.now()): void {
    for (const [sessionId, session] of this.sessions.entries()) {
      if (isTerminalBrowserLoginStatus(session.status)) {
        if (session.terminalAt !== null && nowMs - session.terminalAt >= TERMINAL_RETENTION_MS) {
          this.destroySessionResources(session);
          this.sessions.delete(sessionId);
        }
        continue;
      }

      if (session.status !== 'saving' && nowMs - session.lastPolledAt >= this.idleAbortMs) {
        if (this.isDevLogging) {
          this.logger.debug(`Aborted idle browser-login session ${sessionId}`);
        }
        session.cancelledByUser = true;
        this.destroySessionResources(session);
        this.sessions.delete(sessionId);
      }
    }
  }

  private handleAuthEvent(
    session: InternalBrowserLoginSession,
    event: BrowserLoginAuthEvent,
  ): void {
    if (session.cancelledByUser || isTerminalBrowserLoginStatus(session.status)) {
      return;
    }

    switch (event.kind) {
      case 'token':
        void this.completeWithCapturedToken(session, event.token);
        break;
      case 'captcha':
        if (!session.tokenSaveStarted) {
          session.status = 'challenge';
          session.challengeKind = 'captcha';
          session.errorCode = null;
          session.errorMessage = null;
          session.notifySubmitOutcome?.();
        }
        break;
      case 'mfa':
        if (!session.tokenSaveStarted) {
          session.status = 'challenge';
          session.challengeKind = 'mfa';
          session.errorCode = null;
          session.errorMessage = null;
          session.notifySubmitOutcome?.();
        }
        break;
      case 'email_verification':
        if (!session.tokenSaveStarted) {
          session.status = 'challenge';
          session.challengeKind = 'email_verification';
          session.errorCode = null;
          session.errorMessage = event.message ?? null;
          session.notifySubmitOutcome?.();
        }
        break;
      case 'credentials_rejected':
        if (!session.tokenSaveStarted) {
          this.markTerminal(session, 'failed', 'credentials_rejected', event.message);
          session.notifySubmitOutcome?.();
        }
        break;
      case 'rate_limited':
        if (!session.tokenSaveStarted) {
          this.markTerminal(session, 'failed', 'rate_limited', event.message);
          session.notifySubmitOutcome?.();
        }
        break;
    }
  }

  private async completeWithCapturedToken(
    session: InternalBrowserLoginSession,
    capturedToken: string,
  ): Promise<void> {
    if (session.tokenSaveStarted || session.cancelledByUser) {
      return;
    }

    session.tokenSaveStarted = true;
    session.status = 'saving';
    session.challengeKind = null;
    session.latestFrameDataUrl = null;
    session.errorCode = null;
    session.errorMessage = null;

    const handle = session.pageHandle;
    session.pageHandle = null;

    let verifiedProfile = null;
    if (handle) {
      try {
        verifiedProfile = await handle.fetchCurrentUserProfile(capturedToken);
      } catch {
        verifiedProfile = null;
      } finally {
        await handle.close().catch(() => {});
      }
    }

    if (session.cancelledByUser) {
      return;
    }

    try {
      const accountResult = await this.accountsService.addAccount(
        session.ownerUserId,
        capturedToken,
        new Date(),
        verifiedProfile ?? undefined,
      );

      if (session.cancelledByUser) {
        return;
      }

      this.clearTimers(session);
      session.accountResult = accountResult;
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
          : 'Could not save the connected Discord account after sign-in. Try again.';
      this.markTerminal(session, 'failed', 'token_capture_failed', message);
    } finally {
      session.notifySubmitOutcome?.();
    }
  }

  private waitForInitialSubmitOutcome(
    session: InternalBrowserLoginSession,
    signal?: AbortSignal,
  ): Promise<void> {
    if (session.status !== 'submitting' && session.status !== 'saving') {
      return Promise.resolve();
    }

    return new Promise<void>((resolve) => {
      let settled = false;

      const finish = () => {
        if (settled) {
          return;
        }
        settled = true;
        clearTimeout(timer);
        signal?.removeEventListener('abort', finish);
        if (session.notifySubmitOutcome === onOutcome) {
          session.notifySubmitOutcome = null;
        }
        resolve();
      };

      const onOutcome = () => {
        // Wait for `saving` to finish into `completed` or `failed` if token arrived immediately.
        if (session.status === 'saving') {
          return;
        }
        finish();
      };

      const timer = setTimeout(finish, POST_SUBMIT_SETTLE_TIMEOUT_MS);
      timer.unref();

      session.notifySubmitOutcome = onOutcome;
      if (signal) {
        if (signal.aborted) {
          finish();
          return;
        }
        signal.addEventListener('abort', finish, { once: true });
      }
    });
  }

  private async refreshFrame(session: InternalBrowserLoginSession): Promise<void> {
    if (!session.pageHandle || session.status !== 'challenge') {
      return;
    }

    if (session.inFlightFrameCapture) {
      await session.inFlightFrameCapture;
      return;
    }

    const capturePromise = session.pageHandle
      .captureFrame()
      .then((frame) => {
        if (frame && session.status === 'challenge') {
          session.latestFrameDataUrl = frame;
        }
        return frame;
      })
      .finally(() => {
        if (session.inFlightFrameCapture === capturePromise) {
          session.inFlightFrameCapture = null;
        }
      });

    session.inFlightFrameCapture = capturePromise;
    await capturePromise;
  }

  private cancelExistingSessionsForOwner(ownerUserId: Types.ObjectId): void {
    for (const [sessionId, session] of this.sessions.entries()) {
      if (session.ownerUserId.equals(ownerUserId)) {
        session.cancelledByUser = true;
        this.destroySessionResources(session);
        this.sessions.delete(sessionId);
      }
    }
  }

  private countActiveSessions(): number {
    let count = 0;
    for (const session of this.sessions.values()) {
      if (!isTerminalBrowserLoginStatus(session.status)) {
        count += 1;
      }
    }
    return count;
  }

  private requireOwnedSession(
    sessionId: string,
    ownerUserId: Types.ObjectId,
  ): InternalBrowserLoginSession {
    const session = this.sessions.get(sessionId);
    if (!session || !session.ownerUserId.equals(ownerUserId)) {
      throw new NotFoundException('Login session was not found or has expired.');
    }
    return session;
  }

  private markTerminal(
    session: InternalBrowserLoginSession,
    status: 'cancelled' | 'expired' | 'failed',
    errorCode: BrowserLoginErrorCode,
    errorMessage: string,
  ): void {
    this.destroySessionResources(session);
    session.status = status;
    session.challengeKind = null;
    session.errorCode = errorCode;
    session.errorMessage = errorMessage;
    session.expiresAt = null;
    session.latestFrameDataUrl = null;
    session.terminalAt = Date.now();
  }

  private clearTimers(session: InternalBrowserLoginSession): void {
    if (session.expiryTimer) {
      clearTimeout(session.expiryTimer);
      session.expiryTimer = null;
    }
  }

  private destroySessionResources(session: InternalBrowserLoginSession): void {
    this.clearTimers(session);
    const handle = session.pageHandle;
    session.pageHandle = null;
    if (handle) {
      void handle.close().catch(() => {});
    }
  }

  private toPublicResponse(
    session: InternalBrowserLoginSession,
    includeFrame: boolean,
  ): BrowserLoginSessionResponse {
    return {
      sessionId: session.sessionId,
      status: session.status,
      challengeKind: session.challengeKind,
      viewport: { ...session.viewport },
      expiresAt: session.expiresAt ? session.expiresAt.toISOString() : null,
      errorCode: session.errorCode,
      errorMessage: session.errorMessage,
      accountResult: session.accountResult,
      frameDataUrl:
        includeFrame && session.status === 'challenge' ? session.latestFrameDataUrl : null,
    };
  }
}

function delay(ms: number): Promise<void> {
  return new Promise((resolve) => {
    const timer = setTimeout(resolve, ms);
    timer.unref();
  });
}
