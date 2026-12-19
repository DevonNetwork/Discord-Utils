import { NotFoundException, ServiceUnavailableException } from '@nestjs/common';
import type { ConfigService } from '@nestjs/config';
import type { AddConnectedAccountResponse, DiscordAccountProfile } from '@discord-utils/shared';
import { Types } from 'mongoose';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { AppEnv } from '../../../src/config/env.validation';
import type { AccountsService } from '../../../src/modules/accounts/accounts.service';
import {
  BrowserUnavailableError,
  type BrowserLoginAuthEvent,
  type BrowserLoginDriver,
  type BrowserLoginPageHandle,
  type OpenBrowserLoginPageOptions,
} from '../../../src/modules/browser-login/browser-login.driver';
import { BrowserLoginService } from '../../../src/modules/browser-login/browser-login.service';
import { TokenCryptoService } from '../../../src/modules/oauth/token-crypto.service';

const SAMPLE_TOKEN = 'MTIzNDU2Nzg5MDEyMzQ1Njc4.GhIjKl.MnOpQrStUvWxYz0123456789';

const SAMPLE_PROFILE: DiscordAccountProfile = {
  id: '123456789012345678',
  username: 'tester',
  global_name: 'Tester',
  avatar: 'avatarhash',
  banner: null,
  accent_color: null,
};

function createAccountResult(): AddConnectedAccountResponse {
  return {
    account: {
      id: new Types.ObjectId().toString(),
      discordId: SAMPLE_PROFILE.id,
      username: SAMPLE_PROFILE.username,
      globalName: SAMPLE_PROFILE.global_name ?? null,
      displayName: 'Tester',
      avatar: SAMPLE_PROFILE.avatar ?? null,
      avatarUrl: 'https://cdn.discordapp.com/avatars/123456789012345678/avatarhash.png',
      banner: null,
      accentColor: null,
      isActive: true,
      addedAt: '2026-12-19T15:00:00.000Z',
      lastUsedAt: '2026-12-19T15:00:00.000Z',
    },
    accounts: [],
    activeAccountId: 'acc-1',
  };
}

interface MockPageController {
  handle: BrowserLoginPageHandle;
  emitAuthEvent: (event: BrowserLoginAuthEvent) => void;
  emitPageClosed: () => void;
  closeSpy: ReturnType<typeof vi.fn>;
  fillSpy: ReturnType<typeof vi.fn>;
  dispatchSpy: ReturnType<typeof vi.fn>;
}

function createMockDriver(onOpen?: (controller: MockPageController) => void): {
  driver: BrowserLoginDriver;
  controllers: MockPageController[];
} {
  const controllers: MockPageController[] = [];

  const driver: BrowserLoginDriver = {
    openLoginPage: vi.fn(async (options: OpenBrowserLoginPageOptions) => {
      const closeSpy = vi.fn(async () => undefined);
      const fillSpy = vi.fn(async () => undefined);
      const dispatchSpy = vi.fn(async () => undefined);

      const handle: BrowserLoginPageHandle = {
        gotoLogin: vi.fn(async () => undefined),
        fillAndSubmitCredentials: fillSpy,
        dispatchInput: dispatchSpy,
        captureFrame: vi.fn(async () => 'data:image/jpeg;base64,/9j/4AAQSkZJRg=='),
        fetchCurrentUserProfile: vi.fn(async () => SAMPLE_PROFILE),
        inspectChallengeKind: vi.fn(async () => null),
        close: closeSpy,
      };

      const controller: MockPageController = {
        handle,
        emitAuthEvent: options.onAuthEvent,
        emitPageClosed: options.onPageClosed,
        closeSpy,
        fillSpy,
        dispatchSpy,
      };

      controllers.push(controller);
      onOpen?.(controller);
      return handle;
    }),
  };

  return { driver, controllers };
}

function createConfig(overrides: Partial<Record<keyof AppEnv, unknown>> = {}) {
  const values: Record<string, unknown> = {
    BROWSER_LOGIN_MAX_CONCURRENT_SESSIONS: 5,
    BROWSER_LOGIN_IDLE_ABORT_MS: 45_000,
    BROWSER_LOGIN_SESSION_TTL_MS: 180_000,
    LOG_MODE: 'normal',
    OAUTH_TOKEN_ENCRYPTION_KEY: 'test-encryption-key-with-at-least-32-characters',
    SESSION_SECRET: 'test-session-secret-with-at-least-32-characters',
    ...overrides,
  };
  return {
    get: vi.fn((key: string) => values[key]),
  } as unknown as ConfigService<AppEnv, true>;
}

describe('BrowserLoginService', () => {
  const servicesToDestroy: BrowserLoginService[] = [];

  afterEach(() => {
    while (servicesToDestroy.length > 0) {
      servicesToDestroy.pop()?.onModuleDestroy();
    }
    vi.restoreAllMocks();
  });

  it('completes immediately when Discord returns a token, closes Chromium, and encrypts token at rest', async () => {
    const ownerId = new Types.ObjectId();
    const accountResult = createAccountResult();
    const cryptoConfig = createConfig();
    const tokenCrypto = new TokenCryptoService(cryptoConfig);
    let storedEncryptedToken = '';

    const accountsService = {
      addAccount: vi.fn(
        async (
          _ownerUserId: Types.ObjectId,
          rawToken: string,
          _now?: Date,
          _profile?: DiscordAccountProfile,
        ) => {
          storedEncryptedToken = tokenCrypto.encrypt(rawToken);
          return accountResult;
        },
      ),
    } as unknown as AccountsService;

    const { driver, controllers } = createMockDriver((controller) => {
      controller.fillSpy.mockImplementation(async () => {
        controller.emitAuthEvent({ kind: 'token', token: SAMPLE_TOKEN });
      });
    });

    const service = new BrowserLoginService(driver, accountsService, cryptoConfig);
    servicesToDestroy.push(service);

    const response = await service.startSession(ownerId, {
      email: 'user@example.com',
      password: 'super-secret-password',
    });

    expect(response.status).toBe('completed');
    expect(response.accountResult).toEqual(accountResult);
    expect(response.frameDataUrl).toBeNull();
    expect(JSON.stringify(response)).not.toContain(SAMPLE_TOKEN);
    expect(JSON.stringify(response)).not.toContain('super-secret-password');
    expect(JSON.stringify(response)).not.toContain('user@example.com');

    expect(controllers[0]?.closeSpy).toHaveBeenCalledTimes(1);
    expect(accountsService.addAccount).toHaveBeenCalledWith(
      ownerId,
      SAMPLE_TOKEN,
      expect.any(Date),
      SAMPLE_PROFILE,
    );
    expect(storedEncryptedToken.startsWith('v1:')).toBe(true);
    expect(storedEncryptedToken).not.toContain(SAMPLE_TOKEN);
    expect(tokenCrypto.decrypt(storedEncryptedToken)).toBe(SAMPLE_TOKEN);
  });

  it('streams CAPTCHA challenge frames and completes after user interacts with viewport', async () => {
    const ownerId = new Types.ObjectId();
    const otherUserId = new Types.ObjectId();
    const accountResult = createAccountResult();

    const accountsService = {
      addAccount: vi.fn(async () => accountResult),
    } as unknown as AccountsService;

    const { driver, controllers } = createMockDriver((controller) => {
      controller.fillSpy.mockImplementation(async () => {
        controller.emitAuthEvent({ kind: 'captcha' });
      });
      controller.dispatchSpy.mockImplementation(async () => {
        controller.emitAuthEvent({ kind: 'token', token: SAMPLE_TOKEN });
      });
    });

    const service = new BrowserLoginService(driver, accountsService, createConfig());
    servicesToDestroy.push(service);

    const initial = await service.startSession(ownerId, {
      email: 'user@example.com',
      password: 'secret',
    });

    expect(initial.status).toBe('challenge');
    expect(initial.challengeKind).toBe('captcha');
    expect(initial.frameDataUrl).toMatch(/^data:image\/jpeg;base64,/);

    // Owner isolation check
    await expect(service.getSessionStatus(initial.sessionId, otherUserId)).rejects.toThrow(
      NotFoundException,
    );

    const afterClick = await service.dispatchInput(initial.sessionId, ownerId, {
      type: 'click',
      x: 240,
      y: 360,
      button: 'left',
      clickCount: 1,
    });

    expect(controllers[0]?.dispatchSpy).toHaveBeenCalledWith({
      type: 'click',
      x: 240,
      y: 360,
      button: 'left',
      clickCount: 1,
    });
    expect(afterClick.status).toBe('completed');
    expect(afterClick.accountResult).toEqual(accountResult);
    expect(controllers[0]?.closeSpy).toHaveBeenCalledTimes(1);
  });

  it('closes Chromium immediately when Discord rejects invalid credentials', async () => {
    const ownerId = new Types.ObjectId();
    const accountsService = { addAccount: vi.fn() } as unknown as AccountsService;

    const { driver, controllers } = createMockDriver((controller) => {
      controller.fillSpy.mockImplementation(async () => {
        controller.emitAuthEvent({
          kind: 'credentials_rejected',
          message: 'Login or password is invalid.',
        });
      });
    });

    const service = new BrowserLoginService(driver, accountsService, createConfig());
    servicesToDestroy.push(service);

    const response = await service.startSession(ownerId, {
      email: 'user@example.com',
      password: 'wrong-password',
    });

    expect(response.status).toBe('failed');
    expect(response.errorCode).toBe('credentials_rejected');
    expect(response.errorMessage).toBe('Login or password is invalid.');
    expect(controllers[0]?.closeSpy).toHaveBeenCalledTimes(1);
    expect(accountsService.addAccount).not.toHaveBeenCalled();
  });

  it('enforces max concurrent session limits and reaps idle sessions', async () => {
    const owner1 = new Types.ObjectId();
    const owner2 = new Types.ObjectId();
    const accountsService = { addAccount: vi.fn() } as unknown as AccountsService;

    const { driver, controllers } = createMockDriver((controller) => {
      controller.fillSpy.mockImplementation(async () => {
        controller.emitAuthEvent({ kind: 'mfa' });
      });
    });

    const service = new BrowserLoginService(
      driver,
      accountsService,
      createConfig({
        BROWSER_LOGIN_MAX_CONCURRENT_SESSIONS: 1,
        BROWSER_LOGIN_IDLE_ABORT_MS: 10_000,
      }),
    );
    servicesToDestroy.push(service);

    const first = await service.startSession(owner1, {
      email: 'one@example.com',
      password: 'secret',
    });
    expect(first.status).toBe('challenge');
    expect(first.challengeKind).toBe('mfa');

    await expect(
      service.startSession(owner2, {
        email: 'two@example.com',
        password: 'secret',
      }),
    ).rejects.toThrow(ServiceUnavailableException);

    // Reap stale idle session
    service.reapStaleSessions(Date.now() + 20_000);
    expect(controllers[0]?.closeSpy).toHaveBeenCalledTimes(1);

    const second = await service.startSession(owner2, {
      email: 'two@example.com',
      password: 'secret',
    });
    expect(second.status).toBe('challenge');
  });

  it('surfaces a 503 ServiceUnavailableException when Chromium is not available', async () => {
    const ownerId = new Types.ObjectId();
    const accountsService = { addAccount: vi.fn() } as unknown as AccountsService;
    const driver: BrowserLoginDriver = {
      openLoginPage: vi.fn(async () => {
        throw new BrowserUnavailableError('Chromium binary not installed.');
      }),
    };

    const service = new BrowserLoginService(driver, accountsService, createConfig());
    servicesToDestroy.push(service);

    await expect(
      service.startSession(ownerId, {
        email: 'user@example.com',
        password: 'secret',
      }),
    ).rejects.toThrow(ServiceUnavailableException);
  });

  it('transitions cleanly to failed instead of throwing 500 when Chromium crashes during input', async () => {
    const ownerId = new Types.ObjectId();
    const accountsService = { addAccount: vi.fn() } as unknown as AccountsService;

    const { driver, controllers } = createMockDriver((controller) => {
      controller.fillSpy.mockImplementation(async () => {
        controller.emitAuthEvent({ kind: 'captcha' });
      });
      controller.dispatchSpy.mockRejectedValue(new Error('mouse.move: Target crashed'));
    });

    const service = new BrowserLoginService(driver, accountsService, createConfig());
    servicesToDestroy.push(service);

    const initial = await service.startSession(ownerId, {
      email: 'user@example.com',
      password: 'secret',
    });
    expect(initial.status).toBe('challenge');

    const afterCrash = await service.dispatchInput(initial.sessionId, ownerId, {
      type: 'click',
      x: 200,
      y: 300,
    });

    expect(afterCrash.status).toBe('failed');
    expect(afterCrash.errorCode).toBe('navigation_failed');
    expect(controllers[0]?.closeSpy).toHaveBeenCalledTimes(1);
  });
});
