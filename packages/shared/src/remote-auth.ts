import { z } from 'zod';
import { AddConnectedAccountResponseSchema } from './accounts';
import { SnowflakeIdSchema } from './snowflake';

export const RemoteAuthStatusSchema = z.enum([
  'connecting',
  'ready',
  'scanned',
  'exchanging',
  'completed',
  'cancelled',
  'expired',
  'failed',
]);
export type RemoteAuthStatus = z.infer<typeof RemoteAuthStatusSchema>;

export const RemoteAuthErrorCodeSchema = z.enum([
  'gateway_unreachable',
  'handshake_failed',
  'captcha_required',
  'rate_limited',
  'ticket_exchange_failed',
  'session_capacity_reached',
  'expired',
  'cancelled',
]);
export type RemoteAuthErrorCode = z.infer<typeof RemoteAuthErrorCodeSchema>;

export const RemoteAuthScannedUserSchema = z.object({
  discordId: SnowflakeIdSchema,
  username: z.string().min(1),
  avatarUrl: z.string().url(),
});
export type RemoteAuthScannedUser = z.infer<typeof RemoteAuthScannedUserSchema>;

export const RemoteAuthSessionResponseSchema = z.object({
  sessionId: z.string().min(1),
  status: RemoteAuthStatusSchema,
  qrUrl: z.string().url().nullable(),
  expiresAt: z.string().nullable(),
  scannedUser: RemoteAuthScannedUserSchema.nullable(),
  errorCode: RemoteAuthErrorCodeSchema.nullable(),
  errorMessage: z.string().nullable(),
  accountResult: AddConnectedAccountResponseSchema.nullable(),
});
export type RemoteAuthSessionResponse = z.infer<typeof RemoteAuthSessionResponseSchema>;

export const CancelRemoteAuthResponseSchema = z.object({
  cancelled: z.literal(true),
});
export type CancelRemoteAuthResponse = z.infer<typeof CancelRemoteAuthResponseSchema>;
