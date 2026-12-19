import { describe, expect, it } from 'vitest';
import {
  extractUserTokenFromAuthHeader,
  parseDiscordAuthResponsePayload,
} from '../../../src/modules/browser-login/browser-login.driver';

describe('browser-login driver parsers', () => {
  describe('parseDiscordAuthResponsePayload', () => {
    it('extracts a newly issued session token from a 200 login response', () => {
      const token = 'MTIzNDU2Nzg5MDEyMzQ1Njc4.GhIjKl.MnOpQrStUvWxYz0123456789';
      expect(parseDiscordAuthResponsePayload(200, { token })).toEqual({
        kind: 'token',
        token,
      });
    });

    it('detects MFA challenges', () => {
      expect(
        parseDiscordAuthResponsePayload(200, {
          mfa: true,
          totp: true,
          ticket: 'mfa-ticket-123',
        }),
      ).toEqual({ kind: 'mfa' });
    });

    it('detects CAPTCHA challenges', () => {
      expect(
        parseDiscordAuthResponsePayload(400, {
          captcha_key: ['captcha-required'],
          captcha_service: 'hcaptcha',
          captcha_sitekey: 'f5561ba9-8f1e-40ca-9b5b-a0b3f719ef34',
        }),
      ).toEqual({ kind: 'captcha' });
    });

    it('detects new-location email verification errors', () => {
      const event = parseDiscordAuthResponsePayload(400, {
        errors: {
          login: {
            _errors: [
              {
                code: 'ACCOUNT_LOGIN_VERIFICATION_EMAIL',
                message: 'New login location detected, please check your e-mail.',
              },
            ],
          },
        },
      });

      expect(event).toEqual({
        kind: 'email_verification',
        message: 'New login location detected, please check your e-mail.',
      });
    });

    it('extracts invalid login/password errors as credentials_rejected', () => {
      const event = parseDiscordAuthResponsePayload(400, {
        errors: {
          login: {
            _errors: [
              {
                code: 'INVALID_LOGIN',
                message: 'Login or password is invalid.',
              },
            ],
          },
        },
      });

      expect(event).toEqual({
        kind: 'credentials_rejected',
        message: 'Login or password is invalid.',
      });
    });

    it('classifies HTTP 429 as rate_limited', () => {
      expect(parseDiscordAuthResponsePayload(429, { retry_after: 5 })).toEqual({
        kind: 'rate_limited',
        message: 'Discord rate-limited login attempts. Wait a moment and try again.',
      });
    });
  });

  describe('extractUserTokenFromAuthHeader', () => {
    it('accepts standard 3-segment and mfa.* user tokens', () => {
      const standard = 'MTIzNDU2Nzg5MDEyMzQ1Njc4.GhIjKl.MnOpQrStUvWxYz0123456789';
      const mfa = 'mfa.ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789abcdefghijk';

      expect(extractUserTokenFromAuthHeader(standard)).toBe(standard);
      expect(extractUserTokenFromAuthHeader(mfa)).toBe(mfa);
    });

    it('ignores OAuth Bearer tokens, Bot tokens, and short headers', () => {
      expect(extractUserTokenFromAuthHeader('Bearer some-oauth-access-token-12345')).toBeNull();
      expect(extractUserTokenFromAuthHeader('Bot MTIz.GhIjKl.MnOpQrStUvWxYz')).toBeNull();
      expect(extractUserTokenFromAuthHeader('short')).toBeNull();
      expect(extractUserTokenFromAuthHeader(undefined)).toBeNull();
    });
  });
});
