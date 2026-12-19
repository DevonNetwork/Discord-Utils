import { EventEmitter } from 'node:events';
import type { ConfigService } from '@nestjs/config';
import type { BrowserLoginSessionResponse } from '@discord-utils/shared';
import type { FastifyReply, FastifyRequest } from 'fastify';
import { Types } from 'mongoose';
import { describe, expect, it, vi } from 'vitest';
import type { AppEnv } from '../../../src/config/env.validation';
import type { AuthService } from '../../../src/modules/auth/auth.service';
import { BrowserLoginController } from '../../../src/modules/browser-login/browser-login.controller';
import type { BrowserLoginService } from '../../../src/modules/browser-login/browser-login.service';

function createSampleResponse(): BrowserLoginSessionResponse {
  return {
    sessionId: 'sess-123',
    status: 'challenge',
    challengeKind: 'captcha',
    viewport: { width: 520, height: 680 },
    expiresAt: '2026-12-19T16:00:00.000Z',
    errorCode: null,
    errorMessage: null,
    accountResult: null,
    frameDataUrl: 'data:image/jpeg;base64,/9j/4AAQ',
  };
}

describe('BrowserLoginController', () => {
  const userId = new Types.ObjectId();

  function createController() {
    const authService = {
      resolveAuthenticatedContext: vi.fn(async () => ({
        user: { _id: userId },
      })),
    } as unknown as AuthService;

    const browserLoginService = {
      startSession: vi.fn(async () => createSampleResponse()),
      getSessionStatus: vi.fn(async () => createSampleResponse()),
      dispatchInput: vi.fn(async () => createSampleResponse()),
      cancelSession: vi.fn(() => ({ cancelled: true as const })),
    } as unknown as BrowserLoginService;

    const configService = {
      get: vi.fn(() => 'du_session'),
    } as unknown as ConfigService<AppEnv, true>;

    const controller = new BrowserLoginController(authService, browserLoginService, configService);
    return { controller, authService, browserLoginService };
  }

  function createRequest() {
    return {
      cookies: { du_session: 'session-cookie-value' },
      headers: { 'accept-language': 'en-US,en;q=0.9' },
      ip: '127.0.0.1',
    } as unknown as FastifyRequest;
  }

  function createReply() {
    const raw = Object.assign(new EventEmitter(), { writableEnded: false });
    return { raw } as unknown as FastifyReply;
  }

  it('starts a browser login session for the authenticated owner', async () => {
    const { controller, authService, browserLoginService } = createController();
    const response = await controller.startLoginSession(createRequest(), createReply(), {
      email: 'user@example.com',
      password: 'secret',
    });

    expect(authService.resolveAuthenticatedContext).toHaveBeenCalledWith(
      'session-cookie-value',
      '127.0.0.1',
    );
    expect(browserLoginService.startSession).toHaveBeenCalledWith(
      userId,
      { email: 'user@example.com', password: 'secret' },
      expect.objectContaining({ locale: 'en-US' }),
    );
    expect(response.sessionId).toBe('sess-123');
  });

  it('parses includeFrame query parameter when polling status', async () => {
    const { controller, browserLoginService } = createController();
    await controller.getLoginSessionStatus(createRequest(), 'sess-123', 'true');

    expect(browserLoginService.getSessionStatus).toHaveBeenCalledWith('sess-123', userId, {
      includeFrame: true,
    });
  });

  it('forwards interactive viewport input and cancellations to BrowserLoginService', async () => {
    const { controller, browserLoginService } = createController();
    await controller.sendLoginSessionInput(createRequest(), 'sess-123', {
      type: 'click',
      x: 100,
      y: 200,
    });
    expect(browserLoginService.dispatchInput).toHaveBeenCalledWith('sess-123', userId, {
      type: 'click',
      x: 100,
      y: 200,
    });

    const cancelResult = await controller.cancelLoginSession(createRequest(), 'sess-123');
    expect(browserLoginService.cancelSession).toHaveBeenCalledWith('sess-123', userId);
    expect(cancelResult).toEqual({ cancelled: true });
  });
});
