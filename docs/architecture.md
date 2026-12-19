# 🏗️ Architecture

How Discord-Utils is organized and why.

## Overview

```mermaid
flowchart LR
    Browser --> Frontend["Next.js frontend<br/>:3000"]
    Browser -. "Local Mode (default): direct Quest API via user IP" .-> Discord["Discord API"]
    Frontend -->|"typed fetch + Zod"| Backend["NestJS + Fastify API<br/>:4000"]
    Backend --> Mongo[("MongoDB")]
    Backend -->|"OAuth2 / Server Mode / QR"| Discord
    Frontend -.-> Shared["@discord-utils/shared"]
    Backend -.-> Shared
```

By default, **Local Mode** is enabled for Discord Quests so the user's browser communicates directly with Discord (`https://discord.com/api/v9/*`) from the user's own IP address (preventing Discord from flagging a remote server location and ensuring region-specific quests appear). Pasted account tokens are always verified directly from the user's browser IP with consistent web-client `X-Super-Properties` (in both Local Mode and Server Mode) before being sent to the backend for AES-256-GCM encryption at rest; tokens are handed into transient browser JavaScript memory only via an owner-authenticated `Cache-Control: no-store` endpoint (never written to `localStorage` or cookies). Only browser-restricted sub-steps—play-quest heartbeats (which Discord rejects without an Electron desktop `User-Agent` header, using the browser's locally resolved executable path, locale, timezone, and per-session ID) and `discordsays.com` achievement proxy calls—are relayed through the backend. Users can switch to **Server Mode** at any time from Settings or the Quests toolbar to route Discord requests through the backend instead. Both workspaces import their contracts and quest-completion helpers from the shared package.

## Repository layout

```text
Discord-Utils/
├── .github/
│   ├── PULL_REQUEST_TEMPLATE.md
│   └── workflows/ci.yml          # format, lint, typecheck, test, build
├── apps/
│   ├── frontend/                 # Next.js App Router + Tailwind CSS v4
│   │   ├── src/
│   │   │   ├── app/              # pages, layout, loading, error, not-found
│   │   │   ├── components/       # interactive 'use client' components
│   │   │   └── lib/              # typed API client with Zod validation
│   │   └── tests/                # unit tests mirroring src/
│   └── backend/                  # NestJS + Fastify
│       ├── src/
│       │   ├── config/           # Zod env validation at startup
│       │   ├── database/         # Mongoose connection
│       │   ├── common/           # exception filter, logging interceptor
│       │   └── modules/          # auth, accounts, browser-login, remote-auth, quests, badges, users, sessions, oauth, health, snowflake
│       └── tests/                # unit specs mirroring src/
├── packages/
│   └── shared/                   # Zod schemas, DTOs, pure helpers
│       └── src/
├── docs/                         # you are here
├── AGENTS.md
├── CONTRIBUTING.md
├── DESIGN.md
├── SECURITY.md
├── package.json
├── pnpm-workspace.yaml
├── tsconfig.base.json
└── turbo.json
```

## Workspaces

### 🎨 Frontend

- Pages and layouts are Server Components. `'use client'` is only used on small interactive leaves.
- Every API response is parsed with a Zod schema from the shared package before the UI touches it.
- `next.config.ts` sets security headers, turns off `X-Powered-By`, and builds with `output: 'standalone'` for container deploys.
- Visual rules live in [DESIGN.md](../DESIGN.md).

### ⚙️ Backend

- NestJS running on the Fastify adapter, compiled with SWC.
- Each feature lives in `src/modules/<feature>/` with its own module, controller, and service; unit specs mirror `src/` under `tests/`.
- Middleware: Helmet, compression, cookies, an allow-listed CORS policy, and a global rate limiter.
- Environment variables are validated with Zod on boot and read through `ConfigService`, never `process.env`.
- Errors go through a single `AllExceptionsFilter`, so every failure has the same JSON shape and never leaks a stack trace.
- Routes are versioned under `/api/v1`. Swagger is served at `/api/docs` outside production.

### 📦 Shared

Zod schemas (`HealthResponseSchema`, `ApiErrorSchema`, `SnowflakeIdSchema`, `AuthMeResponseSchema`, `LogoutResponseSchema`), their inferred types, and pure helpers such as `decodeSnowflake` and `buildDiscordAvatarUrl`. It compiles to CommonJS for NestJS and is transpiled directly by Next.js.

## Authentication and data

Sign-in uses Discord's OAuth2 authorization code flow.

1. `GET /auth/discord` sets a CSRF `state` cookie and redirects to Discord.
2. `GET /auth/discord/callback` verifies the state, exchanges the code, and stores the result.
3. A random session ID is set as an HTTP-only cookie.

Core auth collections:

| Collection          | Holds                                                                                  |
| ------------------- | -------------------------------------------------------------------------------------- |
| `users`             | Discord profile data for each person who has signed in                                 |
| `oauth`             | Discord access and refresh tokens, encrypted with AES-256-GCM                          |
| `lookup_bot_tokens` | Each user's own bot token for Basic lookups, encrypted with AES-256-GCM                |
| `sessions`          | One row per login. Logging out flips `isActive` to `false` instead of deleting the row |

Badge progress is stored separately per connected Discord account:

| Collection                  | Holds                                                                    |
| --------------------------- | ------------------------------------------------------------------------ |
| `account_quest_completions` | Unique `(connectedAccountId, questId)` rows for completed Discord Quests |
| `user_badge_unlocks`        | Level (and future) badge unlocks awarded from quest milestones or sync   |

## Design decisions

- **`apps/` and `packages/`:** deployable things are kept apart from internal libraries, so Turborepo can build in dependency order (`^build`).
- **One `.gitignore` per workspace:** build output stays local to the workspace that creates it.
- **Fastify and SWC:** lower HTTP overhead, and fast builds and tests.
- **A shared Zod package:** one source of truth for request and response shapes, checked at runtime on both sides.
