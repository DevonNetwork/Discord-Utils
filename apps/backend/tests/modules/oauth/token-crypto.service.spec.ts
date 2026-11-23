import type { ConfigService } from '@nestjs/config';
import { describe, expect, it } from 'vitest';
import type { AppEnv } from '../../../src/config/env.validation';
import { TokenCryptoService } from '../../../src/modules/oauth/token-crypto.service';

function createConfigStub(key: string): ConfigService<AppEnv, true> {
  return {
    get: (property: keyof AppEnv) => {
      if (property === 'OAUTH_TOKEN_ENCRYPTION_KEY') {
        return key;
      }
      if (property === 'SESSION_SECRET') {
        return 'fallback-session-secret-that-is-32-characters-long';
      }
      return undefined;
    },
  } as unknown as ConfigService<AppEnv, true>;
}

describe('TokenCryptoService', () => {
  it('encrypts and decrypts OAuth tokens round-trip with unique IVs', () => {
    const service = new TokenCryptoService(
      createConfigStub('unit-test-encryption-key-with-at-least-32-chars'),
    );

    const token = 'discord-oauth-access-token-sample-value';
    const encryptedA = service.encrypt(token);
    const encryptedB = service.encrypt(token);

    expect(encryptedA).not.toBe(token);
    expect(encryptedA).not.toBe(encryptedB);
    expect(encryptedA.startsWith('v1:')).toBe(true);
    expect(service.decrypt(encryptedA)).toBe(token);
    expect(service.decrypt(encryptedB)).toBe(token);
  });

  it('rejects tampered or malformed encrypted payloads', () => {
    const service = new TokenCryptoService(
      createConfigStub('unit-test-encryption-key-with-at-least-32-chars'),
    );

    const encrypted = service.encrypt('secret-token');
    const tampered = `${encrypted.slice(0, -2)}AA`;

    expect(() => service.decrypt('invalid-payload')).toThrow();
    expect(() => service.decrypt(tampered)).toThrow();
  });
});
