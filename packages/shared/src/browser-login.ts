import { z } from 'zod';
import { AddConnectedAccountResponseSchema } from './accounts';

export const BROWSER_LOGIN_VIEWPORT_WIDTH = 520;
export const BROWSER_LOGIN_VIEWPORT_HEIGHT = 680;

export const BrowserLoginStatusSchema = z.enum([
  'starting',
  'submitting',
  'challenge',
  'saving',
  'completed',
  'cancelled',
  'expired',
  'failed',
]);
export type BrowserLoginStatus = z.infer<typeof BrowserLoginStatusSchema>;

export const BrowserLoginChallengeKindSchema = z.enum([
  'captcha',
  'mfa',
  'email_verification',
  'unknown',
]);
export type BrowserLoginChallengeKind = z.infer<typeof BrowserLoginChallengeKindSchema>;

export const BrowserLoginErrorCodeSchema = z.enum([
  'browser_unavailable',
  'session_capacity_reached',
  'navigation_failed',
  'credentials_rejected',
  'rate_limited',
  'token_capture_failed',
  'expired',
  'cancelled',
]);
export type BrowserLoginErrorCode = z.infer<typeof BrowserLoginErrorCodeSchema>;

export const StartBrowserLoginRequestSchema = z.object({
  email: z
    .string()
    .transform((value) => value.trim())
    .pipe(
      z
        .string()
        .min(1, 'Enter your Discord email or phone number.')
        .max(320, 'Email or phone number is too long.'),
    ),
  password: z.string().min(1, 'Enter your Discord password.').max(512, 'Password is too long.'),
});
export type StartBrowserLoginRequest = z.infer<typeof StartBrowserLoginRequestSchema>;

export const BROWSER_LOGIN_ALLOWED_KEYS = [
  'Enter',
  'Backspace',
  'Tab',
  'Escape',
  'Delete',
  'ArrowLeft',
  'ArrowRight',
  'ArrowUp',
  'ArrowDown',
  'Home',
  'End',
  'PageUp',
  'PageDown',
  'Space',
] as const;

export const BrowserLoginAllowedKeySchema = z.enum(BROWSER_LOGIN_ALLOWED_KEYS);
export type BrowserLoginAllowedKey = z.infer<typeof BrowserLoginAllowedKeySchema>;

const MouseButtonSchema = z.enum(['left', 'right', 'middle']).default('left');
const CoordXSchema = z.number().finite().min(0).max(BROWSER_LOGIN_VIEWPORT_WIDTH);
const CoordYSchema = z.number().finite().min(0).max(BROWSER_LOGIN_VIEWPORT_HEIGHT);

export const BrowserLoginInputActionSchema = z.discriminatedUnion('type', [
  z.object({
    type: z.literal('click'),
    x: CoordXSchema,
    y: CoordYSchema,
    button: MouseButtonSchema.optional(),
    clickCount: z.number().int().min(1).max(3).optional(),
  }),
  z.object({
    type: z.literal('move'),
    x: CoordXSchema,
    y: CoordYSchema,
  }),
  z.object({
    type: z.literal('down'),
    x: CoordXSchema,
    y: CoordYSchema,
    button: MouseButtonSchema.optional(),
  }),
  z.object({
    type: z.literal('up'),
    x: CoordXSchema,
    y: CoordYSchema,
    button: MouseButtonSchema.optional(),
  }),
  z.object({
    type: z.literal('drag'),
    fromX: CoordXSchema,
    fromY: CoordYSchema,
    toX: CoordXSchema,
    toY: CoordYSchema,
    button: MouseButtonSchema.optional(),
  }),
  z.object({
    type: z.literal('wheel'),
    x: CoordXSchema,
    y: CoordYSchema,
    deltaX: z.number().finite().min(-2000).max(2000),
    deltaY: z.number().finite().min(-2000).max(2000),
  }),
  z.object({
    type: z.literal('type'),
    text: z.string().min(1).max(256),
  }),
  z.object({
    type: z.literal('key'),
    key: BrowserLoginAllowedKeySchema,
  }),
]);
export type BrowserLoginInputAction = z.infer<typeof BrowserLoginInputActionSchema>;

export const BrowserLoginViewportSchema = z.object({
  width: z.number().int().positive(),
  height: z.number().int().positive(),
});
export type BrowserLoginViewport = z.infer<typeof BrowserLoginViewportSchema>;

export const BrowserLoginSessionResponseSchema = z.object({
  sessionId: z.string().min(1),
  status: BrowserLoginStatusSchema,
  challengeKind: BrowserLoginChallengeKindSchema.nullable(),
  viewport: BrowserLoginViewportSchema,
  expiresAt: z.string().nullable(),
  errorCode: BrowserLoginErrorCodeSchema.nullable(),
  errorMessage: z.string().nullable(),
  accountResult: AddConnectedAccountResponseSchema.nullable(),
  frameDataUrl: z.string().nullable(),
});
export type BrowserLoginSessionResponse = z.infer<typeof BrowserLoginSessionResponseSchema>;

export const CancelBrowserLoginResponseSchema = z.object({
  cancelled: z.literal(true),
});
export type CancelBrowserLoginResponse = z.infer<typeof CancelBrowserLoginResponseSchema>;

/**
 * Returns true when a browser-login session has reached a terminal state
 * and no further polling or input is needed.
 */
export function isTerminalBrowserLoginStatus(status: BrowserLoginStatus): boolean {
  return (
    status === 'completed' || status === 'cancelled' || status === 'expired' || status === 'failed'
  );
}
