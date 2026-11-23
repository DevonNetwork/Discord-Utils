<div align="center">

# 🧰 Discord-Utils

**Small, honest tools for understanding Discord, built on the official APIs.**

![TypeScript](https://img.shields.io/badge/TypeScript-5.9-3178c6?logo=typescript&logoColor=white&style=flat-square)
![Next.js](https://img.shields.io/badge/Next.js-App_Router-000000?logo=nextdotjs&logoColor=white&style=flat-square)
![NestJS](https://img.shields.io/badge/NestJS-Fastify-e0234e?logo=nestjs&logoColor=white&style=flat-square)
![MongoDB](https://img.shields.io/badge/MongoDB-Mongoose-47a248?logo=mongodb&logoColor=white&style=flat-square)
![pnpm](https://img.shields.io/badge/pnpm-workspaces-f69220?logo=pnpm&logoColor=white&style=flat-square)
![Turborepo](https://img.shields.io/badge/Turborepo-cached-ef4444?logo=turborepo&logoColor=white&style=flat-square)

[Getting started](#-getting-started) · [What's inside](#-whats-inside) · [Docs](#-docs) · [Contributing](./CONTRIBUTING.md)

</div>

> [!IMPORTANT]
> This project is for learning. It only uses official Discord APIs, and it will never include self-bots, token grabbers, spam tools, or anything else that breaks the [Discord Terms of Service](https://discord.com/terms).

## ✨ What it does

Discord-Utils is a web app and API for poking at Discord data in a way that's useful and safe. Right now you can:

- 🔎 **Decode a Snowflake ID** into its timestamp, worker, process and increment.
- 🔐 **Sign in with Discord** through the standard OAuth2 flow.
- 👤 **Keep a session**, with tokens encrypted at rest and logout history preserved.

More tools will land here over time.

## 🧱 What's inside

This is a pnpm and Turborepo monorepo with three workspaces:

| Workspace                              | Stack                                        | Role                                  |
| -------------------------------------- | -------------------------------------------- | ------------------------------------- |
| [`apps/frontend`](./apps/frontend)     | Next.js (App Router), React, Tailwind CSS v4 | The web UI                            |
| [`apps/backend`](./apps/backend)       | NestJS on Fastify, MongoDB (Mongoose), SWC   | REST API, Discord OAuth2, sessions    |
| [`packages/shared`](./packages/shared) | Zod, TypeScript                              | Schemas and helpers used by both apps |

The frontend and backend never define the same type twice. Anything they both need lives in `packages/shared`.

For the full folder layout and how the pieces fit together, see [docs/architecture.md](./docs/architecture.md).

## 🚀 Getting started

You'll need **Node.js 22+**, **pnpm 10+**, a **MongoDB** instance (local or Atlas), and a [Discord application](https://discord.com/developers/applications) if you want sign-in to work.

```bash
# 1. Install dependencies
pnpm install

# 2. Create your env files (use Copy-Item on PowerShell)
cp apps/backend/.env.example apps/backend/.env
cp apps/frontend/.env.example apps/frontend/.env.local

# 3. Build the shared package once, then start everything
pnpm --filter @discord-utils/shared build
pnpm dev
```

Then open:

| What         | URL                                 |
| ------------ | ----------------------------------- |
| Frontend     | http://localhost:3000               |
| Health check | http://localhost:4000/api/v1/health |
| Swagger UI   | http://localhost:4000/api/docs      |

Before Discord sign-in works, fill in `DISCORD_CLIENT_ID` and `DISCORD_CLIENT_SECRET` in `apps/backend/.env`, and add the redirect URI from that file to your Discord app. The [development guide](./docs/development.md) covers every environment variable.

## 🛠️ Everyday commands

```bash
pnpm dev            # frontend + backend + shared watcher
pnpm lint           # ESLint
pnpm typecheck      # tsc --noEmit
pnpm test           # Vitest
pnpm build          # production build
pnpm format         # Prettier
```

Run `pnpm format:check && pnpm lint && pnpm typecheck && pnpm test && pnpm build` before opening a pull request. That's exactly what CI runs.

## 📚 Docs

| Guide                                  | What's in it                                         |
| -------------------------------------- | ---------------------------------------------------- |
| [Architecture](./docs/architecture.md) | Repo layout, how the apps talk, key design decisions |
| [Development](./docs/development.md)   | Environment variables, scripts, testing              |
| [API reference](./docs/api.md)         | Every endpoint, with auth and response notes         |
| [Design system](./DESIGN.md)           | Colors, typography, and UI rules                     |
| [Contributing](./CONTRIBUTING.md)      | Branching, commit style, pull request checklist      |
| [Security](./SECURITY.md)              | How we handle secrets, and how to report a problem   |
| [AGENTS.md](./AGENTS.md)               | Project context and rules for coding agents          |
