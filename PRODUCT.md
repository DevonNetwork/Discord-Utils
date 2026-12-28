# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

Two audiences, served equally:

- Everyday Discord users who want small frictions handled: finishing Discord Quests, checking badges, looking up a user, decoding IDs, writing timestamps that read correctly in every time zone.
- Server admins and bot developers who build things for Discord: embeds, webhooks, slash commands, permission bitfields, formatted messages.

Both arrive from Discord itself, usually with the Discord app open in another window, and judge the product by whether it feels as trustworthy and native as Discord.

## Product Purpose

Discord-Utils puts many Discord tools behind one sign-in, so people stop collecting single-purpose sites and scripts. Success is a visitor trying a tool on the landing page, then signing in with Discord to use the rest from one dashboard.

## Positioning

Everything in one place: Quests, account utilities, and developer builders in a single toolkit that feels like Discord itself, built only on official Discord sign-in and APIs.

## Operating Context

- Sign-in uses Discord OAuth2 or a Discord QR code. Some features use a connected account token, which is encrypted at rest (AES-256-GCM), never logged, and never stored in browser storage.
- Quests can run in Local Mode (the browser talks to Discord directly) or Server Mode (the backend does it).
- Several tools work without sign-in and are demoed live on the landing page.
- The interface ships in English and Arabic, with right-to-left layout.

## Capabilities and Constraints

- Workspace: Overview, Quests (live list, progress, one-click and queued completion), Custom RPC (live Rich Presence over the Discord Gateway), and Settings (profile, language, Local Mode, signed-in sessions).
- Utilities: Snowflake decoder, Timestamp builder, User Lookup (basic and advanced), Embed builder, Permissions calculator, Badges.
- Developer: Webhooks, Markdown (with ANSI color studio), Slash command builder.
- Built only on official Discord APIs; no spam, raid, token-grabbing or credential-harvesting tools.

## Brand Commitments

- Name: Discord-Utils (also written "Discord Utils" in UI copy).
- The landing page must state clearly that this is a personal, educational project and not affiliated with or endorsed by Discord.

## Evidence on Hand

- Live, no-sign-in demos already built: Snowflake decoder, Timestamp builder, Embed builder, Markdown, Permissions, Webhook (`apps/frontend/src/components/landing/`).
- Real Discord badge, boost, Nitro and level assets in `apps/frontend/public/`.
- No user counts, testimonials, press, or usage statistics exist. Do not invent them.

## Product Principles

1. One place, one sign-in: every tool should feel like part of the same toolkit, not a link farm.
2. Show, don't claim: let visitors use a tool before asking them to sign in.
3. The account stays yours: safety is stated plainly and backed by how the product actually works.
4. Native to Discord: familiar Discord conventions beat novelty when a user is mid-task.
5. Honest scope: personal and educational, unaffiliated, no fabricated proof.
