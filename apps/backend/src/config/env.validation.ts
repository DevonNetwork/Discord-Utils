import { z } from 'zod';

const DEV_FALLBACK_SESSION_SECRET = 'dev-only-session-secret-change-me-32-chars-minimum';

const optionalNonEmptyString = z
  .string()
  .optional()
  .transform((value) => {
    const trimmed = value?.trim();
    return trimmed && trimmed.length > 0 ? trimmed : undefined;
  });

const optionalPositiveInteger = z.preprocess(
  (value) => (typeof value === 'string' && value.trim() === '' ? undefined : value),
  z.coerce.number().int().positive().optional(),
);

const EnvSchema = z
  .object({
    NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
    LOG_MODE: z
      .string()
      .optional()
      .transform((value) => {
        const normalized = value?.trim().toLowerCase();
        if (!normalized || normalized === 'normal') {
          return 'normal' as const;
        }
        if (normalized === 'dev' || normalized === 'development' || normalized === 'debug') {
          return 'dev' as const;
        }
        return normalized;
      })
      .pipe(z.enum(['normal', 'dev'])),
    HOST: z.string().min(1).default('0.0.0.0'),
    PORT: z.coerce.number().int().min(1).max(65535).default(4000),
    CORS_ORIGINS: z
      .string()
      .default('http://localhost:3000')
      .transform((value) =>
        value
          .split(',')
          .map((origin) => origin.trim())
          .filter(Boolean),
      ),
    FRONTEND_URL: z
      .string()
      .url()
      .default('http://localhost:3000')
      .transform((value) => value.replace(/\/+$/, '')),
    THROTTLE_TTL_MS: z.coerce.number().int().positive().default(60_000),
    THROTTLE_LIMIT: z.coerce.number().int().positive().default(100),
    SWAGGER_ENABLED: z
      .string()
      .optional()
      .transform((value) => (value === undefined ? undefined : value === 'true')),

    // MongoDB
    MONGODB_URI: z.string().min(1).default('mongodb://127.0.0.1:27017/discord-utils'),
    MONGODB_DB_NAME: optionalNonEmptyString,

    // Sessions & encryption
    SESSION_COOKIE_NAME: z.string().min(1).default('du_session'),
    SESSION_TTL_MS: z.coerce
      .number()
      .int()
      .positive()
      .default(7 * 24 * 60 * 60 * 1000),
    SESSION_SECRET: z.string().min(32).default(DEV_FALLBACK_SESSION_SECRET),
    OAUTH_TOKEN_ENCRYPTION_KEY: optionalNonEmptyString,

    // Discord OAuth2
    DISCORD_CLIENT_ID: optionalNonEmptyString,
    DISCORD_CLIENT_SECRET: optionalNonEmptyString,
    DISCORD_REDIRECT_URI: z
      .string()
      .url()
      .default('http://localhost:4000/api/v1/auth/discord/callback'),
    DISCORD_OAUTH_SCOPES: z
      .string()
      .default('identify email')
      .transform((value) => {
        const parsed = value
          .split(/[\s,]+/)
          .map((scope) => scope.trim())
          .filter(Boolean);
        return parsed.length > 0 ? Array.from(new Set(parsed)) : ['identify'];
      }),

    DISCORD_BOT_TOKEN: optionalNonEmptyString,

    // Discord desktop client identity used for backend Discord API requests.
    // Defaults to the Rust/Phoenix client; switch to "electron" for legacy
    // Electron installs. Individual fields can be overridden after client updates.
    DISCORD_CLIENT_PROFILE: z.enum(['phoenix', 'electron']).default('phoenix'),
    DISCORD_CLIENT_VERSION: optionalNonEmptyString,
    DISCORD_CLIENT_BUILD_NUMBER: optionalPositiveInteger,
    DISCORD_NATIVE_BUILD_NUMBER: optionalPositiveInteger,
    DISCORD_CHROME_VERSION: optionalNonEmptyString,
    DISCORD_ELECTRON_VERSION: optionalNonEmptyString,
    DISCORD_OS_VERSION: optionalNonEmptyString,
    DISCORD_OS_SDK_VERSION: optionalNonEmptyString,
    DISCORD_OS_BUILD_REVISION: optionalNonEmptyString,

    SHOWCASE_USER_ID: z
      .string()
      .trim()
      .regex(/^\d{17,20}$/, 'SHOWCASE_USER_ID must be a Discord user ID')
      .default('218779355461976064'),

    // Discord Remote Auth (QR Code Login)
    REMOTE_AUTH_MAX_CONCURRENT_SESSIONS: z.coerce.number().int().min(1).max(500).default(50),
    REMOTE_AUTH_IDLE_ABORT_MS: z.coerce.number().int().min(5_000).max(120_000).default(15_000),

    // Custom RPC (Discord Gateway Presence)
    CUSTOM_RPC_MAX_CONCURRENT_SESSIONS: z.coerce.number().int().min(1).max(500).default(50),
  })
  .superRefine((env, ctx) => {
    if (env.NODE_ENV !== 'production') {
      return;
    }

    if (env.SESSION_SECRET === DEV_FALLBACK_SESSION_SECRET) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['SESSION_SECRET'],
        message: 'SESSION_SECRET must be explicitly configured in production',
      });
    }

    if (!env.OAUTH_TOKEN_ENCRYPTION_KEY || env.OAUTH_TOKEN_ENCRYPTION_KEY.length < 32) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['OAUTH_TOKEN_ENCRYPTION_KEY'],
        message: 'OAUTH_TOKEN_ENCRYPTION_KEY must be at least 32 characters in production',
      });
    }

    if (!env.DISCORD_CLIENT_ID) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['DISCORD_CLIENT_ID'],
        message: 'DISCORD_CLIENT_ID is required in production',
      });
    }

    if (!env.DISCORD_CLIENT_SECRET) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['DISCORD_CLIENT_SECRET'],
        message: 'DISCORD_CLIENT_SECRET is required in production',
      });
    }
  });

export type AppEnv = z.infer<typeof EnvSchema>;

/**
 * Validates environment variables at application boot time.
 * Fails fast with descriptive errors if configuration is invalid.
 */
export function validateEnv(rawConfig: Record<string, unknown>): AppEnv {
  const parsed = EnvSchema.safeParse(rawConfig);

  if (!parsed.success) {
    const formatted = parsed.error.issues
      .map((issue) => `${issue.path.join('.') || 'env'}: ${issue.message}`)
      .join('; ');
    throw new Error(`Invalid environment configuration: ${formatted}`);
  }

  return parsed.data;
}
