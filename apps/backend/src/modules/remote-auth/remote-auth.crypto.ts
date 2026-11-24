import { constants, createHash, generateKeyPair, privateDecrypt } from 'node:crypto';
import { promisify } from 'node:util';
import {
  buildDiscordAvatarUrl,
  SnowflakeIdSchema,
  type RemoteAuthScannedUser,
} from '@discord-utils/shared';

const generateKeyPairAsync = promisify(generateKeyPair);

export interface RemoteAuthKeyPair {
  /** Base64-encoded SPKI DER public key (identical to PEM without header/footer lines). */
  encodedPublicKey: string;
  /** Unpadded base64url SHA-256 digest of the SPKI DER public key, matching Discord's fingerprint. */
  expectedFingerprint: string;
  /** Ephemeral PKCS#8 PEM private key kept strictly in memory for the session lifetime. */
  privateKeyPem: string;
}

/**
 * Generates an ephemeral 2048-bit RSA keypair on Node's libuv threadpool so the
 * Fastify event loop stays responsive under concurrent QR requests.
 */
export async function generateRemoteAuthKeyPair(): Promise<RemoteAuthKeyPair> {
  const { publicKey, privateKey } = await generateKeyPairAsync('rsa', {
    modulusLength: 2048,
    publicKeyEncoding: {
      type: 'spki',
      format: 'der',
    },
    privateKeyEncoding: {
      type: 'pkcs8',
      format: 'pem',
    },
  });

  const encodedPublicKey = publicKey.toString('base64');
  const expectedFingerprint = createHash('sha256').update(publicKey).digest('base64url');

  return {
    encodedPublicKey,
    expectedFingerprint,
    privateKeyPem: privateKey,
  };
}

/**
 * Decrypts a base64-encoded RSA-OAEP (SHA-256) payload from Discord's Remote Auth v2 gateway
 * or `/users/@me/remote-auth/login` response using the session's ephemeral private key.
 */
export function decryptRemoteAuthPayload(privateKeyPem: string, base64Ciphertext: string): Buffer {
  const ciphertext = Buffer.from(base64Ciphertext, 'base64');
  return privateDecrypt(
    {
      key: privateKeyPem,
      padding: constants.RSA_PKCS1_OAEP_PADDING,
      oaepHash: 'sha256',
    },
    ciphertext,
  );
}

/**
 * Computes the unpadded base64url SHA-256 proof required for Discord's `nonce_proof` opcode.
 */
export function computeNonceProof(decryptedNonce: Buffer): string {
  return createHash('sha256').update(decryptedNonce).digest('base64url');
}

/**
 * Parses Discord's decrypted `pending_ticket` user payload (`id:discriminator:avatar:username`)
 * into a validated public user preview safe to show in the UI.
 */
export function parseDecryptedUserPayload(payloadText: string): RemoteAuthScannedUser | null {
  const [rawId, rawDiscriminator, rawAvatar, ...usernameParts] = payloadText.split(':');
  const parsedId = SnowflakeIdSchema.safeParse(rawId?.trim());
  const username = usernameParts.join(':').trim();

  if (!parsedId.success || username.length === 0) {
    return null;
  }

  const trimmedAvatar = rawAvatar?.trim() ?? '';
  const avatarHash = trimmedAvatar.length > 0 && trimmedAvatar !== '0' ? trimmedAvatar : null;
  const trimmedDiscriminator = rawDiscriminator?.trim() ?? '';
  const discriminator = trimmedDiscriminator.length > 0 ? trimmedDiscriminator : null;

  return {
    discordId: parsedId.data,
    username,
    avatarUrl: buildDiscordAvatarUrl(parsedId.data, avatarHash, discriminator),
  };
}
