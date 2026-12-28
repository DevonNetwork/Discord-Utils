# AGENTS.md

Guide and engineering rules for coding agents working in the **Discord-Utils** repository. Read this before editing files, installing dependencies, or opening a pull request.

## 1. Project Scope

- Discord-Utils is a TypeScript monorepo containing tools that improve the Discord experience, built strictly for personal and educational purposes.
- Personal-account utilities that use a user-supplied Discord account token (for example, fetching the user's own Discord Quests) are permitted within this repository's educational/personal scope, provided tokens are encrypted at rest, never logged, never stored in browser persistence (`localStorage`/`sessionStorage`/cookies), never committed to git, and only returned to their authenticated owner over a non-cacheable `POST /api/v1/accounts/:id/local-token` handoff for strictly in-memory Local Mode execution.

## 2. Monorepo Layout and Initial Setup

Longer-form project documentation lives in [`docs/`](./docs). Read it to understand what is being built before making structural changes, and update it when you change behavior:

- [`docs/architecture.md`](./docs/architecture.md): repo layout, data flow, auth, design decisions.
- [`docs/development.md`](./docs/development.md): setup, scripts, environment variables, testing.
- [`docs/api.md`](./docs/api.md): every backend endpoint.

The `README.md` stays short and human-written. Put detail in `docs/`, not the README.

The repository uses **pnpm workspaces** and **Turborepo**. Each app and package has its own `src/` folder and its own `.gitignore` layered on top of the root `.gitignore`.

```text
Discord-Utils/
├── .github/
│   └── workflows/ci.yml             # CI: format, lint, typecheck, test, build
├── apps/
│   ├── frontend/                    # @discord-utils/frontend (Next.js App Router + Tailwind v4)
│   │   ├── .env.example             # NEXT_PUBLIC_API_URL
│   │   ├── .gitignore               # Ignores .next, out, next-env.d.ts, .env*, .turbo
│   │   ├── eslint.config.mjs        # eslint-config-next (core-web-vitals + typescript)
│   │   ├── next.config.ts           # Standalone output, AVIF/WebP, security headers, package opt
│   │   ├── postcss.config.mjs       # @tailwindcss/postcss
│   │   ├── tsconfig.json            # Extends ../../tsconfig.base.json (@/* -> ./src/*)
│   │   ├── vitest.config.mts        # Vitest unit test runner (tests/**/*.test.ts)
│   │   ├── src/
│   │   │   ├── app/                 # App Router pages, layout, globals.css, loading, error, not-found
│   │   │   ├── components/          # Isolated 'use client' interactive components
│   │   │   └── lib/                 # Typed API client with Zod runtime validation
│   │   └── tests/                   # Frontend unit tests mirroring src/ structure
│   └── backend/                     # @discord-utils/backend (NestJS + Fastify + SWC)
│       ├── .env.example             # Server, CORS, throttler, and Swagger env vars
│       ├── .gitignore               # Ignores dist, coverage, .env*, .turbo
│       ├── .swcrc                   # SWC decorator metadata compilation config
│       ├── eslint.config.mjs        # Flat ESLint + typescript-eslint rules
│       ├── nest-cli.json            # SWC builder with typeCheck enabled
│       ├── tsconfig.json            # Extends ../../tsconfig.base.json (CommonJS + decorators)
│       ├── tsconfig.build.json      # Excludes tests from production dist build
│       ├── vitest.config.mts        # Vitest + unplugin-swc for decorator-aware tests (tests/**/*.spec.ts)
│       ├── src/
│       │   ├── main.ts              # Fastify bootstrap, Helmet, Compress, Cookie, CORS, Swagger, Versioning
│       │   ├── app.module.ts        # ConfigModule (Zod), DatabaseModule, ThrottlerModule, global guards/filters/interceptors
│       │   ├── config/              # env.validation.ts (startup Zod schema)
│       │   ├── database/            # database.module.ts (Mongoose async connection)
│       │   ├── common/
│       │   │   ├── filters/         # all-exceptions.filter.ts (unified ApiError envelope)
│       │   │   ├── guards/          # client-ip-throttler.guard.ts (rate limits keyed on the real client IP)
│       │   │   ├── http/            # client-ip.ts (real visitor IP behind Railway and Cloudflare)
│       │   │   ├── interceptors/    # logging.interceptor.ts (timing + requestId logs)
│       │   │   └── logging/         # log-utils.ts (redacted request and Discord log formatting)
│       │   └── modules/
│       │       ├── accounts/        # Connected Discord token accounts (/api/v1/accounts/*)
│       │       ├── auth/            # Discord OAuth2 (/api/v1/auth/*)
│       │       ├── remote-auth/     # Discord Remote Auth v2 QR account linking (/api/v1/accounts/qr/*)
│       │       ├── users/           # Mongoose `users` schema and UsersService
│       │       ├── sessions/        # Mongoose `sessions` schema (soft-logout history)
│       │       ├── oauth/           # Mongoose `oauth` schema + AES-256-GCM token encryption
│       │       ├── quests/          # Live Discord Quests & completion (/api/v1/quests/*)
│       │       ├── badges/          # Quest-level badge unlocks (/api/v1/badges/*)
│       │       ├── custom-rpc/      # Custom Rich Presence over the Discord Gateway (/api/v1/custom-rpc/*)
│       │       ├── lookup/          # User lookups with each user's own bot token (/api/v1/lookup/*)
│       │       ├── health/          # GET /api/v1/health
│       │       └── snowflake/       # GET /api/v1/snowflake/:id
│       └── tests/                   # Backend unit tests mirroring src/ structure
├── packages/
│   └── shared/                      # @discord-utils/shared (Zod schemas, DTOs, pure utils)
│       ├── .gitignore               # Ignores dist, coverage, .turbo
│       ├── eslint.config.mjs
│       ├── tsconfig.json
│       ├── vitest.config.mts
│       └── src/
│           ├── index.ts                   # Public barrel exports
│           ├── accounts.ts                # Connected account schemas and browser-context handoff types
│           ├── api.ts                     # HealthResponseSchema, ApiErrorSchema
│           ├── auth.ts                    # AuthUserSchema, AuthMeResponseSchema, LogoutResponseSchema, buildDiscordAvatarUrl()
│           ├── badge-progress.ts          # Badge quantity parsing and tier progress
│           ├── badges.ts                  # Badge catalog, account levels, quest-level thresholds
│           ├── custom-rpc.ts              # Custom RPC config schema, activity types, connection states
│           ├── discord-browser-context.ts # X-DU-Browser-Context encode/decode
│           ├── discord-client.ts          # Desktop client identity profiles (phoenix, electron)
│           ├── i18n.ts                    # Supported languages, directions, language parsing
│           ├── invites.ts                 # Discord invite payload schema and preview mapping
│           ├── quest-completion.ts        # Quest completion helpers and video/play step constants
│           ├── quests.ts                  # Discord Quest schemas, CDN helpers, sorting and filters
│           ├── remote-auth.ts             # Remote Auth v2 session and status schemas
│           ├── sessions.ts                # Session, device, and revoke schemas
│           ├── snowflake.ts               # DISCORD_EPOCH, SnowflakeIdSchema, decodeSnowflake()
│           └── user-lookup.ts             # User lookup modes, bot token validation, public flags
├── .editorconfig                    # UTF-8, LF, 2 spaces
├── .gitignore                       # Root monorepo ignores
├── .prettierignore / .prettierrc    # Formatting config
├── package.json                     # Root Turborepo scripts and pnpm packageManager pin
├── pnpm-workspace.yaml              # Declares apps/*, packages/*, and allowBuilds
├── tsconfig.base.json               # Shared strict TypeScript baseline
├── turbo.json                       # Task graph (build, lint, typecheck, test, dev, clean)
├── README.md                        # Project overview and quickstart
├── CONTRIBUTING.md                  # Contributor workflow and standards
├── SECURITY.md                      # Security policy and controls
└── AGENTS.md                        # This file
```

### Key Design Decisions

1. **`apps/` + `packages/` split:** Keeps deployable apps (`frontend`, `backend`) separate from internal libraries (`shared`) so Turborepo can cache and run builds in dependency order (`^build`).
2. **Per-workspace `.gitignore` and `src/`:** Each workspace isolates its own source files and build outputs while sharing root hygiene rules.
3. **Fastify + SWC on NestJS:** Uses `@nestjs/platform-fastify` and SWC for lower HTTP overhead and fast builds/tests.
4. **Shared Zod package (`@discord-utils/shared`):** Compiles cleanly for NestJS (CommonJS) and Next.js (`transpilePackages`) so schemas, types, and pure helpers live in one place.

## 3. Common Commands

Run commands from the repository root with `pnpm`:

```bash
# Install dependencies
pnpm install

# Development
pnpm dev
pnpm dev:frontend
pnpm dev:backend

# Full verification suite (must pass before finishing work)
pnpm format:check
pnpm lint
pnpm typecheck
pnpm test
pnpm build

# Auto-format files
pnpm format

# Install a dependency into a specific workspace
pnpm --filter @discord-utils/frontend add <pkg>
pnpm --filter @discord-utils/backend add <pkg>
pnpm --filter @discord-utils/shared add <pkg>
```

## 4. Coding Rules

### General and TypeScript

1. **No `any`:** Do not introduce `any` or `@ts-ignore` / `@ts-expect-error`. Use `unknown` with Zod validation or explicit type guards.
2. **Keep strict compiler options:** `tsconfig.base.json` enables `strict`, `noUncheckedIndexedAccess`, `noImplicitOverride`, and `noFallthroughCasesInSwitch`. Never weaken these flags.
3. **Share contracts in `packages/shared`:** Put any Zod schema, DTO, enum, or pure helper used by both frontend and backend in `packages/shared/src/` and export it from `packages/shared/src/index.ts`.
4. **Keep code clean and focused:** Write small, readable functions and reuse existing helpers instead of duplicating fetch or error-mapping logic. Avoid dead code, commented-out blocks, temporary debug/test hooks (such as stray `data-*` attributes), and comments that just restate the syntax.
5. **Use pnpm only:** Always install dependencies via `pnpm` so `pnpm-lock.yaml` stays in sync. Never add `package-lock.json`, `yarn.lock`, or `npm-shrinkwrap.json` anywhere in the repo (enforced by `.gitignore` and CI).
6. **Avoid blunt fallbacks that hide real data:** When reconciling mismatched upstream payloads (for example, Discord badges or profiles), match explicitly rather than silently dropping unrecognized IDs whenever a list is non-empty.

### Frontend (`apps/frontend`)

1. **Server Components by default:** Keep pages and layouts as Server Components. Add `'use client'` only to leaf components that need state, effects, or browser APIs.
2. **Validate API responses:** Parse every response in `src/lib/` with a Zod schema from `@discord-utils/shared` and accept an optional `AbortSignal`.
3. **Keep performance settings intact:**
   - Use `next/font` for fonts and `next/image` for raster images.
   - Keep security headers, `poweredByHeader: false`, `compress: true`, and `output: 'standalone'` in `next.config.ts`.
   - Avoid adding heavy client libraries when built-in APIs or CSS work.
4. **Handle all UI states:** Cover loading, empty, validation error, and backend-offline states cleanly.
5. **Accessibility:** Use semantic elements (`<main>`, `<header>`, `<section>`, `<button type="button">`), pair every `<input>` with a `<label>`, mark decorative icons `aria-hidden="true"`, and keep keyboard navigation intact.
6. **Follow DESIGN.md:** Keep colors, typography (`Geist` / `Geist Mono`), tonal surfaces, tactile button patterns, and motion rules aligned with [DESIGN.md](./DESIGN.md).
7. **Public env variables:** Never expose secrets through `NEXT_PUBLIC_*`. Add every new env variable to `apps/frontend/.env.example`.
8. **Cross-browser and async safety:**
   - Use standard cross-browser APIs when handling sensitive input (for example, `type="password"` instead of WebKit-only `-webkit-text-security`, which leaves secrets visible in Firefox).
   - Feature-guard newer DOM APIs before calling them (for example, `if (typeof el.showPopover === 'function') el.showPopover()`).
   - Re-check abort/cancellation flags after every `await` in effects and async sequences before updating state.
   - Be honest about client-side guard limits (a browser check cannot prove ownership of arbitrary tokens; keep the server authoritative).

### Backend (`apps/backend`)

1. **Feature modules:** Place each domain under `src/modules/<feature>/` with `<feature>.module.ts`, `<feature>.controller.ts`, `<feature>.service.ts`, and DTOs. Mirror unit tests under `tests/modules/<feature>/*.spec.ts`.
2. **Thin controllers, testable services:** Controllers handle routing, input validation, and Swagger decorators. Business logic belongs in injectable services.
3. **Fastify only:** The backend runs on `@nestjs/platform-fastify`, not Express. Never install Express middleware (`express`, `helmet`, `cors`, `compression`, `@types/express`). Use `@fastify/*` plugins and `FastifyRequest` / `FastifyReply`.
4. **Validation, normalization, and error handling:**
   - Validate params, queries, and bodies with DTOs (`class-validator`) or Zod schemas from `@discord-utils/shared`.
   - Keep input normalization consistent between frontend and backend (if the client trims or strips a prefix such as `Bot `, accept and normalize it on the backend too).
   - Throw NestJS `HttpException` subclasses (`BadRequestException`, `NotFoundException`, etc.) so `AllExceptionsFilter` formats responses consistently, and document each thrown status code with `@nestjs/swagger` decorators.
   - Never expose stack traces, internal hostnames, or secrets in responses.
   - Invalidate or key per-owner caches whenever underlying credentials (such as a saved token) are replaced or removed.
5. **Typed environment config:** Register every new env var in `src/config/env.validation.ts` and document it in `apps/backend/.env.example`. Read env values through `ConfigService<AppEnv, true>`, never raw `process.env` inside modules.
6. **Versioning and Swagger:** Keep routes under `/api/v1` and annotate controllers/handlers with `@nestjs/swagger` decorators.
7. **Security middleware:** Keep `@fastify/helmet`, `@fastify/cors`, `@fastify/compress`, and global `ThrottlerGuard` enabled. Only adjust rate limits per route with `@Throttle()` when justified.

### Testing

1. **Write unit tests for new logic and boundaries:**
   - Shared schemas, regexes, and helpers in `packages/shared/src/*.test.ts`.
   - Backend controllers and services in `apps/backend/tests/**/*.spec.ts` (mirroring `src/`).
   - New API client wrappers and non-trivial frontend helpers/components (including client-side validation and secret-clearing flows) in `apps/frontend/tests/**/*.test.ts` (mirroring `src/`).
2. **Cover edge cases:** Test valid inputs, boundary values, and invalid inputs.
3. **Keep tests deterministic:** Mock external network calls so unit tests stay fast and reliable.

### Git and Pull Requests

1. **Never commit to `main`:** Work on a feature or fix branch (`feat/...`, `fix/...`, `chore/...`).
2. **Keep PRs small and scoped:** Focus each PR on one cohesive change. Do not bundle unrelated refactors, extra markdown specs, or stray files into the same PR.
3. **Conventional Commits:** Format commits and PR titles as `<type>(<scope>): <imperative summary>` (add `!` or a `BREAKING CHANGE:` footer when changing existing API contracts).
4. **Review your diff before committing:** Check `git status` / `git diff` to confirm no `.env` files, secrets, `package-lock.json`, `yarn.lock`, `npm-shrinkwrap.json`, scratch files, `node_modules`, `.next`, `dist`, or leftover debug/test attributes are included.
5. **Keep docs and PR descriptions honest:** Update `README.md`, `.env.example`, `docs/`, and `AGENTS.md` when changing structure, scripts, endpoints, or env vars. Verify every claim in the PR description matches the actual diff, including known limitations and breaking changes.

## 5. Required Verification Before Finishing

Every agent must run these five commands and verify zero errors before finishing a task or opening a PR:

```bash
pnpm format:check
pnpm lint
pnpm typecheck
pnpm test
pnpm build
```

Fix the root cause of any failure. Do not bypass lint rules, skip tests, or suppress type errors.

## 6. Do Not

- Do not use `npm` or `yarn` in this repo, and never commit `package-lock.json`, `yarn.lock`, or `npm-shrinkwrap.json`.
- Do not install Express middleware in `apps/backend`.
- Do not duplicate schemas or types between frontend and backend; move them to `packages/shared`.
- Do not put `'use client'` at the top of `page.tsx` or `layout.tsx` unless required.
- Do not read `process.env` directly inside NestJS services; use `ConfigService<AppEnv, true>`.
- Do not commit `.env`, `.env.local`, scratch files, temporary debug/test hooks (`data-*` attributes), or real credentials.
- Do not use non-standard CSS (such as `-webkit-text-security`) to mask secrets or call newer DOM APIs without feature guards.
- Do not silently suppress unrecognized upstream data with blanket fallback checks.
- Do not bundle unrelated changes into one PR or over-claim guarantees (like client-side security checks) in PR descriptions.
- Do not log, persist in browser storage (`localStorage`, `sessionStorage`, IndexedDB, cookies), or expose user-supplied Discord tokens in error payloads or general API responses (the sole exception is the owner-authenticated, `Cache-Control: no-store` Local Mode in-memory handoff endpoint `POST /api/v1/accounts/:id/local-token`).
- Do not build spam/raid tools, third-party credential harvesters, or features that scrape other users' private data.
