# Contributing to Discord-Utils

Thanks for contributing to Discord-Utils. This guide covers local setup, code standards, commit rules, and the PR review process.

## Project Scope

Discord-Utils is for educational purposes only. All tools and API endpoints must respect the Discord Terms of Service and Developer Policy.

Pull requests that add self-bots, token extractors, spam/raid tools, rate-limit bypasses, or credential harvesters will be closed.

## Local Setup

### Requirements

- Node.js `>= 22.0.0`
- pnpm `>= 10.0.0`
- Git

### Steps

```bash
git clone https://github.com/DevonNetwork/Discord-Utils.git
cd Discord-Utils

pnpm install

cp apps/backend/.env.example apps/backend/.env
cp apps/frontend/.env.example apps/frontend/.env.local

pnpm build
pnpm lint
pnpm typecheck
pnpm test
```

## Workspace Structure

- `apps/frontend` (`@discord-utils/frontend`): Next.js App Router UI, pages, and client components.
- `apps/backend` (`@discord-utils/backend`): NestJS + Fastify API, validation, and server logic.
- `packages/shared` (`@discord-utils/shared`): Shared Zod schemas, TypeScript types, and pure helper functions used by both apps.

If a schema, type, or Discord helper is needed on both the frontend and backend, put it in `packages/shared` instead of copying it into both apps.

## Branching and Commits

### Branches

Branch off an up-to-date `main` branch and use a clear prefix:

- `feat/<short-name>`: New feature
- `fix/<short-name>`: Bug fix
- `perf/<short-name>`: Performance improvement
- `refactor/<short-name>`: Code cleanup with no behavior change
- `docs/<short-name>`: Documentation updates
- `chore/<short-name>`: Config, CI, or dependency changes
- `test/<short-name>`: New or updated tests

Do not commit directly to `main`.

### Commit Messages

Follow [Conventional Commits](https://www.conventionalcommits.org/):

```text
<type>(<optional-scope>): <short imperative summary>

[optional body explaining why the change was made]
```

Examples:

- `feat(frontend): add Discord timestamp formatter tool`
- `feat(backend): add permission bitfield decoder endpoint`
- `fix(shared): handle upper 64-bit boundary in snowflake validation`
- `chore(ci): enable pnpm cache in GitHub Actions`

## Coding Standards

### TypeScript

- Keep strict compiler settings intact (`strict`, `noUncheckedIndexedAccess`, `noImplicitOverride`).
- Avoid `any`. Use `unknown` and narrow with Zod schemas or type guards.
- Add explicit return types on exported functions, service methods, and controller routes.

### Frontend (`apps/frontend`)

- Keep routes and layouts as Server Components by default. Only add `'use client'` on leaf components that need state, effects, or browser APIs.
- Validate API responses in `src/lib/` using schemas from `@discord-utils/shared`.
- Use semantic HTML, associate labels with inputs, and keep keyboard navigation working.
- Keep client bundles small and avoid adding extra packages when built-in APIs or CSS work fine.

### Backend (`apps/backend`)

- Put each feature in its own module under `src/modules/<feature>/`.
- Keep controllers thin (routing, validation, Swagger decorators) and move logic into injectable services.
- Validate all incoming params, queries, request bodies, and env variables.
- Document endpoints with `@nestjs/swagger` decorators.
- Never expose stack traces or secrets in API error responses.

### Formatting and Linting

- Prettier (`.prettierrc`) and `.editorconfig` handle formatting.
- Each workspace has its own flat ESLint config (`eslint.config.mjs`).

## Checks Before Opening a PR

Run these from the repo root before pushing:

```bash
pnpm format:check
pnpm lint
pnpm typecheck
pnpm test
pnpm build
```

GitHub Actions runs the same checks on every pull request.

## Pull Request Guidelines

1. Keep PRs small and focused on one change.
2. Add tests for new shared utilities, services, and controllers.
3. Include screenshots when changing UI components.
4. Do not commit `.env` files, tokens, or build output.
