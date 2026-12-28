# 🧑‍💻 Development guide

## Requirements

- Node.js 22 or newer
- pnpm 10 or newer (the repo pins its exact version in `package.json`)
- MongoDB, either local or [Atlas](https://www.mongodb.com/atlas)
- A [Discord application](https://discord.com/developers/applications) for OAuth2 sign-in

## First run

```bash
pnpm install
cp apps/backend/.env.example apps/backend/.env
cp apps/frontend/.env.example apps/frontend/.env.local
pnpm --filter @discord-utils/shared build
pnpm dev
```

On PowerShell, use `Copy-Item` instead of `cp`. The shared package has to be built once so the apps can import it.

## Scripts

Run these from the repo root.

| Command             | What it does                                  |
| ------------------- | --------------------------------------------- |
| `pnpm dev`          | Frontend, backend and shared watcher together |
| `pnpm dev:frontend` | Only the Next.js dev server                   |
| `pnpm dev:backend`  | Only the NestJS API, in watch mode            |
| `pnpm build`        | Build every workspace in dependency order     |
| `pnpm lint`         | ESLint everywhere                             |
| `pnpm typecheck`    | `tsc --noEmit` everywhere                     |
| `pnpm test`         | Vitest everywhere                             |
| `pnpm format`       | Prettier, write mode                          |
| `pnpm format:check` | Prettier, check only                          |
| `pnpm clean`        | Remove build output and Turborepo caches      |

## Environment variables

### Frontend (`apps/frontend/.env.local`)

| Variable               | Default                        | Notes                                                                        |
| ---------------------- | ------------------------------ | ---------------------------------------------------------------------------- |
| `NEXT_PUBLIC_API_URL`  | `http://localhost:4000/api/v1` | Public. Never put secrets here                                               |
| `BACKEND_INTERNAL_URL` | unset                          | Optional build-time origin (e.g. `http://127.0.0.1:4000`) for `/api/*` proxy |

### Backend (`apps/backend/.env`)

| Variable                              | Default                                              | Notes                                                          |
| ------------------------------------- | ---------------------------------------------------- | -------------------------------------------------------------- |
| `NODE_ENV`                            | `development`                                        |                                                                |
| `LOG_MODE`                            | `normal`                                             | Set to `dev` for verbose HTTP and Discord debug logs           |
| `HOST` / `PORT`                       | `0.0.0.0` / `4000`                                   |                                                                |
| `CORS_ORIGINS`                        | `http://localhost:3000`                              | Comma-separated allow-list                                     |
| `FRONTEND_URL`                        | `http://localhost:3000`                              | Where the OAuth callback redirects                             |
| `THROTTLE_TTL_MS`                     | `60000`                                              | Rate-limit window                                              |
| `THROTTLE_LIMIT`                      | `100`                                                | Requests per window                                            |
| `SWAGGER_ENABLED`                     | `true`                                               | Ignored in production                                          |
| `MONGODB_URI`                         | `mongodb://127.0.0.1:27017/discord-utils`            |                                                                |
| `MONGODB_DB_NAME`                     | from the URI                                         | Optional override                                              |
| `SESSION_COOKIE_NAME`                 | `du_session`                                         |                                                                |
| `SESSION_TTL_MS`                      | `604800000` (7 days)                                 |                                                                |
| `SESSION_SECRET`                      | placeholder                                          | 32+ random characters                                          |
| `OAUTH_TOKEN_ENCRYPTION_KEY`          | placeholder                                          | 32+ random characters                                          |
| `DISCORD_CLIENT_ID`                   | empty                                                | From the Discord developer portal                              |
| `DISCORD_CLIENT_SECRET`               | empty                                                | From the Discord developer portal                              |
| `DISCORD_REDIRECT_URI`                | `http://localhost:4000/api/v1/auth/discord/callback` | Must match what you registered with Discord                    |
| `DISCORD_OAUTH_SCOPES`                | `identify email`                                     |                                                                |
| `DISCORD_BOT_TOKEN`                   | empty                                                | Optional. Landing page profile and private-profile fallback    |
| `DISCORD_CLIENT_PROFILE`              | `phoenix`                                            | Desktop client identity: `phoenix` or `electron`               |
| `DISCORD_CLIENT_VERSION`              | empty                                                | Optional override for Discord client updates                   |
| `DISCORD_CLIENT_BUILD_NUMBER`         | empty                                                | Optional override for Discord client updates                   |
| `DISCORD_NATIVE_BUILD_NUMBER`         | empty                                                | Optional override for Discord client updates                   |
| `DISCORD_CHROME_VERSION`              | empty                                                | Optional override for Discord client updates                   |
| `DISCORD_ELECTRON_VERSION`            | empty                                                | Optional override for Discord client updates                   |
| `DISCORD_OS_VERSION`                  | empty                                                | Optional override for Discord client updates                   |
| `DISCORD_OS_SDK_VERSION`              | empty                                                | Optional override for Discord client updates                   |
| `DISCORD_OS_BUILD_REVISION`           | empty                                                | Optional override for Discord client updates                   |
| `SHOWCASE_USER_ID`                    | `218779355461976064`                                 | Public account shown in the landing page profile previews      |
| `REMOTE_AUTH_MAX_CONCURRENT_SESSIONS` | `50`                                                 | Max concurrent in-memory QR login sessions (RAM cap)           |
| `REMOTE_AUTH_IDLE_ABORT_MS`           | `15000`                                              | Closes unpolled QR WebSocket sessions after this idle duration |
| `CUSTOM_RPC_MAX_CONCURRENT_SESSIONS`  | `50`                                                 | Max concurrent Custom RPC Gateway sessions (RAM cap)           |

The backend validates all of these on startup and refuses to boot if one is wrong. If you add a variable, register it in `src/config/env.validation.ts` and in `.env.example`.

## Testing

- Shared helpers: `packages/shared/src/*.test.ts`
- Backend controllers and services: `apps/backend/tests/**/*.spec.ts` (mirroring `src/`)
- Frontend helpers and UI logic: `apps/frontend/tests/**/*.test.ts` (mirroring `src/`)

Tests must not hit the network. Mock Discord and MongoDB.

## Before you open a PR

```bash
pnpm format:check
pnpm lint
pnpm typecheck
pnpm test
pnpm build
```

All five must pass. See [CONTRIBUTING.md](../CONTRIBUTING.md) for branch and commit conventions.

## Docker deployment

The root `Dockerfile` packages both `@discord-utils/frontend` (Next.js standalone) and `@discord-utils/backend` (NestJS + Fastify) into a single container:

- Next.js listens on `PORT` (`0.0.0.0:$PORT`, defaulting to `3000`) and proxies `/api/*` requests to the internal NestJS process (`127.0.0.1:4000`) via `BACKEND_INTERNAL_URL`.
- The `/api/*` rewrite uses `experimental.proxyTimeout = 1_200_000` (20 minutes) in `apps/frontend/next.config.ts`, overriding Next.js's 30-second default so long-running Server Mode quest completions (Play quests can take ~15 minutes) are not cut off with a `500` proxy error.
- `experimental.memoryBasedWorkersCount = true` in `apps/frontend/next.config.ts` scales Next.js static-page build workers to available memory (minimum 4) instead of spawning one per CPU core, preventing V8 OOM during `pnpm build` on low-memory hosts.
- `NEXT_PUBLIC_API_URL` defaults to `/api/v1` at image build time so browser requests and OAuth session cookies stay same-origin.
- Configure these required runtime environment variables in production (`NODE_ENV=production`):
  - `MONGODB_URI`
  - `SESSION_SECRET` (32+ random chars)
  - `OAUTH_TOKEN_ENCRYPTION_KEY` (32+ random chars)
  - `DISCORD_CLIENT_ID` & `DISCORD_CLIENT_SECRET`
  - `FRONTEND_URL` (e.g. `https://<your-domain>`)
  - `CORS_ORIGINS` (e.g. `https://<your-domain>`)
  - `DISCORD_REDIRECT_URI` (e.g. `https://<your-domain>/api/v1/auth/discord/callback`)
