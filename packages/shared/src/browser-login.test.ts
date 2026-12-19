import { describe, expect, it } from 'vitest';
import {
  BROWSER_LOGIN_VIEWPORT_HEIGHT,
  BROWSER_LOGIN_VIEWPORT_WIDTH,
  BrowserLoginInputActionSchema,
  BrowserLoginSessionResponseSchema,
  CancelBrowserLoginResponseSchema,
  isTerminalBrowserLoginStatus,
  StartBrowserLoginRequestSchema,
} from './browser-login';

describe('browser-login shared schemas', () => {
  it('trims email while preserving exact password characters', () => {
    const parsed = StartBrowserLoginRequestSchema.parse({
      email: '  user@example.com  ',
      password: '  pass word 123  ',
    });

    expect(parsed).toEqual({
      email: 'user@example.com',
      password: '  pass word 123  ',
    });
  });

  it('rejects empty email or password', () => {
    expect(
      StartBrowserLoginRequestSchema.safeParse({ email: '   ', password: 'secret' }).success,
    ).toBe(false);
    expect(
      StartBrowserLoginRequestSchema.safeParse({ email: 'user@example.com', password: '' }).success,
    ).toBe(false);
  });

  it('validates pointer and keyboard actions within viewport bounds', () => {
    expect(
      BrowserLoginInputActionSchema.safeParse({
        type: 'click',
        x: 240,
        y: 320,
      }).success,
    ).toBe(true);

    expect(
      BrowserLoginInputActionSchema.safeParse({
        type: 'click',
        x: BROWSER_LOGIN_VIEWPORT_WIDTH + 1,
        y: 100,
      }).success,
    ).toBe(false);

    expect(
      BrowserLoginInputActionSchema.safeParse({
        type: 'wheel',
        x: 100,
        y: 100,
        deltaX: 0,
        deltaY: 120,
      }).success,
    ).toBe(true);

    expect(
      BrowserLoginInputActionSchema.safeParse({
        type: 'drag',
        fromX: 80,
        fromY: 300,
        toX: 320,
        toY: 305,
      }).success,
    ).toBe(true);

    expect(
      BrowserLoginInputActionSchema.safeParse({
        type: 'key',
        key: 'Enter',
      }).success,
    ).toBe(true);

    expect(
      BrowserLoginInputActionSchema.safeParse({
        type: 'key',
        key: 'F12',
      }).success,
    ).toBe(false);

    expect(
      BrowserLoginInputActionSchema.safeParse({
        type: 'type',
        text: '123456',
      }).success,
    ).toBe(true);
  });

  it('parses session responses and classifies terminal statuses', () => {
    const parsed = BrowserLoginSessionResponseSchema.parse({
      sessionId: 'sess_123',
      status: 'challenge',
      challengeKind: 'captcha',
      viewport: {
        width: BROWSER_LOGIN_VIEWPORT_WIDTH,
        height: BROWSER_LOGIN_VIEWPORT_HEIGHT,
      },
      expiresAt: '2026-12-19T18:00:00.000Z',
      errorCode: null,
      errorMessage: null,
      accountResult: null,
      frameDataUrl: 'data:image/jpeg;base64,/9j/4AAQ',
    });

    expect(parsed.status).toBe('challenge');
    expect(parsed.challengeKind).toBe('captcha');
    expect(CancelBrowserLoginResponseSchema.parse({ cancelled: true })).toEqual({
      cancelled: true,
    });

    expect(isTerminalBrowserLoginStatus('starting')).toBe(false);
    expect(isTerminalBrowserLoginStatus('submitting')).toBe(false);
    expect(isTerminalBrowserLoginStatus('challenge')).toBe(false);
    expect(isTerminalBrowserLoginStatus('saving')).toBe(false);
    expect(isTerminalBrowserLoginStatus('completed')).toBe(true);
    expect(isTerminalBrowserLoginStatus('cancelled')).toBe(true);
    expect(isTerminalBrowserLoginStatus('expired')).toBe(true);
    expect(isTerminalBrowserLoginStatus('failed')).toBe(true);
  });
});
