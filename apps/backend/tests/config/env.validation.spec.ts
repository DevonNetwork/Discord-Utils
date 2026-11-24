import { describe, expect, it } from 'vitest';
import { validateEnv } from '../../src/config/env.validation';

describe('validateEnv', () => {
  it('provides safe defaults in development mode', () => {
    const env = validateEnv({});

    expect(env.NODE_ENV).toBe('development');
    expect(env.LOG_MODE).toBe('normal');
    expect(env.MONGODB_URI).toBe('mongodb://127.0.0.1:27017/discord-utils');
    expect(env.FRONTEND_URL).toBe('http://localhost:3000');
    expect(env.SESSION_COOKIE_NAME).toBe('du_session');
    expect(env.DISCORD_OAUTH_SCOPES).toEqual(['identify', 'email']);
    expect(env.DISCORD_CLIENT_ID).toBeUndefined();
  });

  it('requires Discord OAuth and encryption secrets in production', () => {
    expect(() =>
      validateEnv({
        NODE_ENV: 'production',
      }),
    ).toThrow(/SESSION_SECRET/);

    const prodEnv = validateEnv({
      NODE_ENV: 'production',
      MONGODB_URI: 'mongodb+srv://cluster.example.net/discord-utils',
      FRONTEND_URL: 'https://discord-utils.example.com/',
      SESSION_SECRET: 'a-very-long-production-session-secret-32-chars',
      OAUTH_TOKEN_ENCRYPTION_KEY: 'a-very-long-production-oauth-key-32-chars-min',
      DISCORD_CLIENT_ID: '123456789012345678',
      DISCORD_CLIENT_SECRET: 'super-secret-discord-client-secret',
      DISCORD_REDIRECT_URI: 'https://api.discord-utils.example.com/api/v1/auth/discord/callback',
      DISCORD_OAUTH_SCOPES: 'identify, email identify',
    });

    expect(prodEnv.FRONTEND_URL).toBe('https://discord-utils.example.com');
    expect(prodEnv.DISCORD_OAUTH_SCOPES).toEqual(['identify', 'email']);
  });

  it('normalizes LOG_MODE aliases and rejects invalid values', () => {
    expect(validateEnv({ LOG_MODE: 'dev' }).LOG_MODE).toBe('dev');
    expect(validateEnv({ LOG_MODE: 'DEV' }).LOG_MODE).toBe('dev');
    expect(validateEnv({ LOG_MODE: 'development' }).LOG_MODE).toBe('dev');
    expect(validateEnv({ LOG_MODE: 'debug' }).LOG_MODE).toBe('dev');
    expect(validateEnv({ LOG_MODE: 'normal' }).LOG_MODE).toBe('normal');

    expect(() => validateEnv({ LOG_MODE: 'verbose' })).toThrow(/LOG_MODE/);
  });
});
