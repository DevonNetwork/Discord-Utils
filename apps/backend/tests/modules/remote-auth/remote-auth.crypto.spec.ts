import { constants, createHash, createPublicKey, publicEncrypt } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import {
  computeNonceProof,
  decryptRemoteAuthPayload,
  generateRemoteAuthKeyPair,
  parseDecryptedUserPayload,
} from '../../../src/modules/remote-auth/remote-auth.crypto';

describe('remote-auth.crypto', () => {
  it('generates a 2048-bit RSA keypair and round-trips RSA-OAEP SHA-256 encryption', async () => {
    const keyPair = await generateRemoteAuthKeyPair();
    const derBuffer = Buffer.from(keyPair.encodedPublicKey, 'base64');

    const recomputedFingerprint = createHash('sha256').update(derBuffer).digest('base64url');
    expect(keyPair.expectedFingerprint).toBe(recomputedFingerprint);
    expect(keyPair.encodedPublicKey).not.toContain('BEGIN PUBLIC KEY');

    const publicKeyObj = createPublicKey({
      key: derBuffer,
      format: 'der',
      type: 'spki',
    });

    const plaintext = Buffer.from('remote-auth-test-secret-payload', 'utf8');
    const encrypted = publicEncrypt(
      {
        key: publicKeyObj,
        padding: constants.RSA_PKCS1_OAEP_PADDING,
        oaepHash: 'sha256',
      },
      plaintext,
    ).toString('base64');

    const decrypted = decryptRemoteAuthPayload(keyPair.privateKeyPem, encrypted);
    expect(decrypted.toString('utf8')).toBe('remote-auth-test-secret-payload');
  });

  it('computes an unpadded base64url SHA-256 nonce proof', () => {
    const nonce = Buffer.from('nonce-bytes-123456', 'utf8');
    const proof = computeNonceProof(nonce);

    expect(proof).not.toContain('+');
    expect(proof).not.toContain('/');
    expect(proof).not.toContain('=');
    expect(proof).toBe(createHash('sha256').update(nonce).digest('base64url'));
  });

  it('parses modern and legacy decrypted Discord user payloads', () => {
    const modern = parseDecryptedUserPayload('175928847299117063:0:a_customhash:devon_user');
    expect(modern).toEqual({
      discordId: '175928847299117063',
      username: 'devon_user',
      avatarUrl: 'https://cdn.discordapp.com/avatars/175928847299117063/a_customhash.gif?size=128',
    });

    const defaultAvatar = parseDecryptedUserPayload('175928847299117063:0:0:no_avatar_user');
    expect(defaultAvatar?.username).toBe('no_avatar_user');
    expect(defaultAvatar?.avatarUrl).toMatch(
      /^https:\/\/cdn\.discordapp\.com\/embed\/avatars\/\d+\.png$/,
    );

    const legacy = parseDecryptedUserPayload('175928847299117063:1234::legacy_user');
    expect(legacy?.avatarUrl).toBe('https://cdn.discordapp.com/embed/avatars/4.png');

    expect(parseDecryptedUserPayload('not-a-snowflake:0:0:user')).toBeNull();
    expect(parseDecryptedUserPayload('175928847299117063:0:0:')).toBeNull();
  });
});
